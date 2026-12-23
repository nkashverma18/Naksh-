import { ChannelType, PermissionFlagsBits, SlashCommandBuilder, } from 'discord.js';
import { createTicketPanel, DEFAULT_TICKET_CATEGORIES, getGuildTicketPanels, getTicketByChannel, getTicketPanel, setTicketPanelMessageId, updateTicket, updateTicketPanelCategories, } from '../../database/repositories/ticketRepo.js';
import { buildImmutableTicketName, buildPanelComponents, buildTicketControlRow, closeTicketChannel, generateAndDeliverTranscript, } from '../../services/ticketService.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'tickets',
    data: new SlashCommandBuilder()
        .setName('ticket')
        .setDescription('Veltrix Advanced Ticket System')
        .addSubcommandGroup((g) => g
        .setName('panel')
        .setDescription('Manage ticket panels')
        .addSubcommand((s) => s
        .setName('create')
        .setDescription('Create and send a ticket panel in a channel')
        .addChannelOption((o) => o.setName('channel').setDescription('Target channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addStringOption((o) => o.setName('title').setDescription('Panel title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Panel description').setRequired(true))
        .addStringOption((o) => o
        .setName('style')
        .setDescription('Panel interaction style')
        .setRequired(true)
        .addChoices({ name: 'Dropdown Menu', value: 'dropdown' }, { name: 'Buttons', value: 'buttons' })))
        .addSubcommand((s) => s.setName('list').setDescription('List ticket panels in this server')))
        .addSubcommandGroup((g) => g
        .setName('category')
        .setDescription('Manage categories on a ticket panel')
        .addSubcommand((s) => s
        .setName('add')
        .setDescription('Add or update a category on a panel')
        .addIntegerOption((o) => o.setName('panel_id').setDescription('Panel ID').setRequired(true))
        .addStringOption((o) => o.setName('name').setDescription('Category name').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Category description').setRequired(true))
        .addStringOption((o) => o.setName('emoji').setDescription('Emoji'))
        .addRoleOption((o) => o.setName('staff_role').setDescription('Staff role to notify'))
        .addChannelOption((o) => o.setName('parent_category').setDescription('Discord channel category').addChannelTypes(ChannelType.GuildCategory))
        .addChannelOption((o) => o.setName('transcript_channel').setDescription('Channel to send HTML transcripts').addChannelTypes(ChannelType.GuildText))
        .addIntegerOption((o) => o.setName('max_open').setDescription('Max open tickets per user').setMinValue(1).setMaxValue(10))
        .addBooleanOption((o) => o.setName('require_claim').setDescription('Require staff claim')))
        .addSubcommand((s) => s
        .setName('remove')
        .setDescription('Remove a category from a panel')
        .addIntegerOption((o) => o.setName('panel_id').setDescription('Panel ID').setRequired(true))
        .addStringOption((o) => o.setName('name').setDescription('Category name to remove').setRequired(true))))
        .addSubcommand((s) => s.setName('claim').setDescription('Claim the current ticket'))
        .addSubcommand((s) => s.setName('unclaim').setDescription('Unclaim the current ticket'))
        .addSubcommand((s) => s.setName('close').setDescription('Close the current ticket and generate an HTML transcript'))
        .addSubcommand((s) => s.setName('reopen').setDescription('Reopen a closed ticket'))
        .addSubcommand((s) => s.setName('delete').setDescription('Delete the current ticket channel'))
        .addSubcommand((s) => s
        .setName('add')
        .setDescription('Add a member to the current ticket')
        .addUserOption((o) => o.setName('member').setDescription('Member to add').setRequired(true)))
        .addSubcommand((s) => s
        .setName('remove')
        .setDescription('Remove a member from the current ticket')
        .addUserOption((o) => o.setName('member').setDescription('Member to remove').setRequired(true)))
        .addSubcommand((s) => s
        .setName('rename')
        .setDescription('Rename the current ticket (owner identity is preserved)')
        .addStringOption((o) => o.setName('name').setDescription('New custom prefix').setRequired(true))),
    async execute(interaction) {
        if (!interaction.guild || !interaction.member)
            return;
        const group = interaction.options.getSubcommandGroup(false);
        const sub = interaction.options.getSubcommand();
        const member = await interaction.guild.members.fetch(interaction.user.id);
        // Admin panel & category commands
        if (group === 'panel' || group === 'category') {
            if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Permission Denied', description: 'Manage Server permission required.', tone: 'danger', ephemeral: true }));
                return;
            }
            if (group === 'panel' && sub === 'list') {
                const panels = getGuildTicketPanels(interaction.guild.id);
                const desc = panels.length
                    ? panels.map((p) => `• **ID ${p.id}** — ${p.title} (${p.style}) in <#${p.channelId}> • ${p.categories.length} categories`).join('\n')
                    : 'No ticket panels created yet.';
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Panels', description: desc, tone: 'info', ephemeral: true }));
                return;
            }
            if (group === 'panel' && sub === 'create') {
                const ch = interaction.options.getChannel('channel', true);
                const title = interaction.options.getString('title', true);
                const description = interaction.options.getString('description', true);
                const style = interaction.options.getString('style', true);
                const panel = createTicketPanel(interaction.guild.id, ch.id, title, description, style, DEFAULT_TICKET_CATEGORIES);
                const embed = createCyberEmbed(`🎫 ${title}`, description, 'primary').addFields({
                    name: 'Categories',
                    value: panel.categories.map((c) => `${c.emoji || '•'} **${c.name}** — ${c.description}`).join('\n'),
                });
                const msg = await ch.send({ embeds: [embed], components: buildPanelComponents(panel) });
                setTicketPanelMessageId(panel.id, msg.id);
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Panel Created', description: `Panel **#${panel.id}** sent to <#${ch.id}>.`, tone: 'success', ephemeral: true }));
                return;
            }
            if (group === 'category') {
                const panelId = interaction.options.getInteger('panel_id', true);
                const panel = getTicketPanel(panelId);
                if (!panel || panel.guildId !== interaction.guild.id) {
                    await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Ticket panel not found.', tone: 'danger', ephemeral: true }));
                    return;
                }
                if (sub === 'remove') {
                    const name = interaction.options.getString('name', true).toLowerCase();
                    const next = panel.categories.filter((c) => c.name.toLowerCase() !== name && c.id !== name);
                    updateTicketPanelCategories(panel.id, next);
                    await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Category Removed', description: `Removed category **${name}** from panel #${panel.id}.`, tone: 'success', ephemeral: true }));
                    return;
                }
                if (sub === 'add') {
                    const name = interaction.options.getString('name', true);
                    const description = interaction.options.getString('description', true);
                    const emoji = interaction.options.getString('emoji') || undefined;
                    const staffRole = interaction.options.getRole('staff_role');
                    const parentCat = interaction.options.getChannel('parent_category');
                    const transcriptCh = interaction.options.getChannel('transcript_channel');
                    const maxOpen = interaction.options.getInteger('max_open') ?? 2;
                    const requireClaim = interaction.options.getBoolean('require_claim') ?? false;
                    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                    const filtered = panel.categories.filter((c) => c.id !== id);
                    filtered.push({
                        id,
                        name,
                        description,
                        emoji,
                        staffRoleIds: staffRole ? [staffRole.id] : [],
                        parentCategoryId: parentCat?.id,
                        transcriptChannelId: transcriptCh?.id,
                        namingFormat: '{custom}-{user}',
                        maxOpenPerUser: maxOpen,
                        requireClaim,
                        transcriptsEnabled: true,
                    });
                    updateTicketPanelCategories(panel.id, filtered);
                    // Refresh panel message if possible
                    if (panel.messageId) {
                        const ch = interaction.guild.channels.cache.get(panel.channelId);
                        const msg = ch ? await ch.messages.fetch(panel.messageId).catch(() => null) : null;
                        const updated = getTicketPanel(panel.id);
                        if (msg) {
                            const embed = createCyberEmbed(`🎫 ${updated.title}`, updated.description, 'primary').addFields({
                                name: 'Categories',
                                value: updated.categories.map((c) => `${c.emoji || '•'} **${c.name}** — ${c.description}`).join('\n'),
                            });
                            await msg.edit({ embeds: [embed], components: buildPanelComponents(updated) }).catch(() => null);
                        }
                    }
                    await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Category Saved', description: `Saved category **${name}** on panel #${panel.id}.`, tone: 'success', ephemeral: true }));
                    return;
                }
            }
            return;
        }
        // In-ticket management commands
        const channel = interaction.channel;
        const ticket = getTicketByChannel(channel.id);
        if (!ticket) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not a Ticket', description: 'This command can only be used inside a ticket channel.', tone: 'warning', ephemeral: true }));
            return;
        }
        if (sub === 'claim') {
            if (ticket.claimedBy) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Already Claimed', description: `Already claimed by <@${ticket.claimedBy}>.`, tone: 'warning', ephemeral: true }));
                return;
            }
            updateTicket(channel.id, { claimedBy: interaction.user.id });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Claimed', description: `<@${interaction.user.id}> claimed this ticket.`, tone: 'success' }));
            return;
        }
        if (sub === 'unclaim') {
            updateTicket(channel.id, { claimedBy: null });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Unclaimed', description: `Ticket unclaimed by <@${interaction.user.id}>.`, tone: 'info' }));
            return;
        }
        if (sub === 'close') {
            await interaction.deferReply();
            const res = await closeTicketChannel(channel, interaction.user.id);
            if (!res.ok) {
                await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Error', description: res.error, tone: 'danger' }));
                return;
            }
            await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Closed', description: 'Ticket closed and HTML transcript generated.', tone: 'success' }));
            return;
        }
        if (sub === 'reopen') {
            if (ticket.status !== 'closed') {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Closed', description: 'This ticket is already open.', tone: 'warning', ephemeral: true }));
                return;
            }
            await channel.permissionOverwrites.edit(ticket.ownerId, { SendMessages: true }).catch(() => null);
            updateTicket(channel.id, { status: 'open', closedAt: null, closedBy: null });
            await interaction.reply({
                ...buildGuildResponse(interaction.guild.id, { title: '🔓 Ticket Reopened', description: `Reopened by <@${interaction.user.id}>.`, tone: 'success' }),
                components: [buildTicketControlRow(ticket.claimedBy, 'open')],
            });
            return;
        }
        if (sub === 'delete') {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Deleting Ticket', description: 'Generating final transcript and deleting channel in 3 seconds...', tone: 'danger' }));
            await generateAndDeliverTranscript(channel);
            updateTicket(channel.id, { status: 'deleted' });
            await dispatchGuildLog(interaction.guild, 'tickets', { title: 'Ticket Deleted', description: `Ticket #${ticket.id} deleted by <@${interaction.user.id}>.`, tone: 'danger' });
            setTimeout(() => channel.delete(`Deleted by ${interaction.user.tag}`).catch(() => null), 3000);
            return;
        }
        if (sub === 'add') {
            const target = interaction.options.getUser('member', true);
            await channel.permissionOverwrites.edit(target.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Added', description: `Added <@${target.id}> to the ticket.`, tone: 'success' }));
            return;
        }
        if (sub === 'remove') {
            const target = interaction.options.getUser('member', true);
            if (target.id === ticket.ownerId) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Remove Owner', description: 'You cannot remove the ticket owner.', tone: 'danger', ephemeral: true }));
                return;
            }
            await channel.permissionOverwrites.delete(target.id).catch(() => null);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Removed', description: `Removed <@${target.id}> from the ticket.`, tone: 'success' }));
            return;
        }
        if (sub === 'rename') {
            const customPrefix = interaction.options.getString('name', true);
            const ownerMember = await interaction.guild.members.fetch(ticket.ownerId).catch(() => null);
            const newName = ownerMember
                ? buildImmutableTicketName(customPrefix, ownerMember)
                : `${customPrefix.toLowerCase().replace(/[^a-z0-9-]/g, '-')}-${ticket.ownerId.slice(-6)}`.slice(0, 95);
            await channel.setName(newName, `Ticket renamed by ${interaction.user.tag}`);
            updateTicket(channel.id, { customName: newName });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Renamed', description: `Renamed channel to **#${newName}** (owner identity preserved).`, tone: 'success' }));
        }
    },
};
//# sourceMappingURL=ticket.js.map