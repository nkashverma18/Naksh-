import { ActionRowBuilder, Events, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle, } from 'discord.js';
import { getGuildConfig, setLogChannel, updateGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { addModlog, updateAutomodConfig } from '../database/repositories/moderationRepo.js';
import { logPremiumExecution } from '../database/repositories/premiumRepo.js';
import { getTicketByChannel, updateTicket } from '../database/repositories/ticketRepo.js';
import { getGiveaway, getGiveawayByMessageId } from '../database/repositories/giveawayRepo.js';
import { buildGiveawayEmbed, buildGiveawayRow, handleGiveawayEntryButton, } from '../services/giveawayService.js';
import { pendingNlConfirmations } from '../services/premiumService.js';
import { buildTicketControlRow, closeTicketChannel, generateAndDeliverTranscript, openTicketForMember, } from '../services/ticketService.js';
import { dispatchGuildLog, logger } from '../utils/logger.js';
import { botCanManageRole } from '../utils/permissions.js';
import { buildGuildResponse } from '../utils/responder.js';
export const event = {
    name: Events.InteractionCreate,
    async execute(client, interaction) {
        try {
            // 1. Slash Commands
            if (interaction.isChatInputCommand()) {
                const cmd = client.commands.get(interaction.commandName);
                if (!cmd)
                    return;
                if (cmd.permissions && interaction.guild && interaction.member) {
                    const member = await interaction.guild.members.fetch(interaction.user.id);
                    const missing = cmd.permissions.filter((p) => !member.permissions.has(p));
                    if (missing.length > 0) {
                        await interaction.reply(buildGuildResponse(interaction.guild.id, {
                            title: 'Missing Permissions',
                            description: 'You do not have the required Discord permissions to run this command.',
                            tone: 'danger',
                            ephemeral: true,
                        }));
                        return;
                    }
                }
                await cmd.execute(interaction, client);
                return;
            }
            // 2. Ticket Creation Modal Submit
            if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket_modal:')) {
                if (!interaction.guild)
                    return;
                const [, panelIdStr, categoryId] = interaction.customId.split(':');
                const customName = interaction.fields.getTextInputValue('ticket_custom_name');
                const member = await interaction.guild.members.fetch(interaction.user.id);
                await interaction.deferReply({ ephemeral: true });
                const res = await openTicketForMember(interaction.guild, member, Number(panelIdStr), categoryId, customName);
                if (!res.ok) {
                    await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Ticket Error', description: res.error, tone: 'danger' }));
                    return;
                }
                await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: '🎫 Ticket Opened', description: `Created your ticket: <#${res.channel.id}>`, tone: 'success' }));
                return;
            }
            // 3. String Select Menus
            if (interaction.isStringSelectMenu()) {
                if (!interaction.guild)
                    return;
                if (interaction.customId.startsWith('ticket_select:')) {
                    const panelId = interaction.customId.split(':')[1];
                    const categoryId = interaction.values[0];
                    const modal = new ModalBuilder()
                        .setCustomId(`ticket_modal:${panelId}:${categoryId}`)
                        .setTitle('Open Support Ticket');
                    const input = new TextInputBuilder()
                        .setCustomId('ticket_custom_name')
                        .setLabel('Short Ticket Name (your username is appended)')
                        .setStyle(TextInputStyle.Short)
                        .setPlaceholder('e.g. help, billing, report')
                        .setRequired(false)
                        .setMaxLength(25);
                    modal.addComponents(new ActionRowBuilder().addComponents(input));
                    await interaction.showModal(modal);
                    return;
                }
                if (interaction.customId === 'selfrole_select') {
                    const member = await interaction.guild.members.fetch(interaction.user.id);
                    const botMember = interaction.guild.members.me;
                    const optionRoleIds = interaction.component.options.map((o) => o.value);
                    const selected = new Set(interaction.values);
                    const added = [];
                    const removed = [];
                    for (const roleId of optionRoleIds) {
                        const role = interaction.guild.roles.cache.get(roleId);
                        if (!role || !botCanManageRole(botMember, role).ok)
                            continue;
                        if (selected.has(roleId) && !member.roles.cache.has(roleId)) {
                            await member.roles.add(role).catch(() => null);
                            added.push(`<@&${roleId}>`);
                        }
                        else if (!selected.has(roleId) && member.roles.cache.has(roleId)) {
                            await member.roles.remove(role).catch(() => null);
                            removed.push(`<@&${roleId}>`);
                        }
                    }
                    await interaction.reply({
                        content: `Roles updated. ${added.length ? `Added: ${added.join(', ')}` : ''} ${removed.length ? `Removed: ${removed.join(', ')}` : ''}`.trim() || 'No role changes.',
                        ephemeral: true,
                    });
                    return;
                }
            }
            // 4. Buttons
            if (interaction.isButton()) {
                if (!interaction.guild)
                    return;
                const id = interaction.customId;
                // Moderation Activation Buttons
                if (id.startsWith('mod_activate:') || id.startsWith('mod_cancel:')) {
                    const allowedAdminId = id.split(':')[1];
                    const member = await interaction.guild.members.fetch(interaction.user.id);
                    if (interaction.user.id !== allowedAdminId && !member.permissions.has(PermissionFlagsBits.Administrator)) {
                        await interaction.reply({ content: 'Only an authorized administrator can complete this setup.', ephemeral: true });
                        return;
                    }
                    if (id.startsWith('mod_cancel:')) {
                        await interaction.update({
                            ...buildGuildResponse(interaction.guild.id, {
                                title: 'Activation Cancelled',
                                description: 'Veltrix Moderation activation was cancelled. Run `/on-moderation-in-server` again when ready.',
                                tone: 'warning',
                                forceEmbed: true,
                            }),
                            components: [],
                        });
                        return;
                    }
                    const gCfg = getGuildConfig(interaction.guild.id);
                    if (gCfg.moderationActivated) {
                        await interaction.update({
                            ...buildGuildResponse(interaction.guild.id, {
                                title: 'Already Activated',
                                description: 'Moderation is already active in this server.',
                                tone: 'info',
                                forceEmbed: true,
                            }),
                            components: [],
                        });
                        return;
                    }
                    const now = Date.now();
                    updateGuildConfig(interaction.guild.id, {
                        moderationActivated: true,
                        activatedBy: interaction.user.id,
                        activatedAt: now,
                    });
                    updateAutomodConfig(interaction.guild.id, { enabled: true });
                    // Enable default moderation logging to the setup channel if not already configured
                    setLogChannel(interaction.guild.id, 'moderation', interaction.channelId);
                    await interaction.update({
                        ...buildGuildResponse(interaction.guild.id, {
                            title: '✅ Veltrix Moderation Activated',
                            description: `Moderation, Automod, and default Moderation Logging have been activated by <@${interaction.user.id}> at <t:${Math.floor(now / 1000)}:F>.\n\nYou can customize individual modules anytime via \`/automod\`, \`/security\`, \`/warn-settings\`, and \`/logs\`.`,
                            tone: 'success',
                            forceEmbed: true,
                        }),
                        components: [],
                    });
                    return;
                }
                // Ticket Panel Button
                if (id.startsWith('ticket_open:')) {
                    const [, panelId, categoryId] = id.split(':');
                    const modal = new ModalBuilder()
                        .setCustomId(`ticket_modal:${panelId}:${categoryId}`)
                        .setTitle('Open Support Ticket');
                    const input = new TextInputBuilder()
                        .setCustomId('ticket_custom_name')
                        .setLabel('Short Ticket Name (your username is appended)')
                        .setStyle(TextInputStyle.Short)
                        .setPlaceholder('e.g. help, billing, report')
                        .setRequired(false)
                        .setMaxLength(25);
                    modal.addComponents(new ActionRowBuilder().addComponents(input));
                    await interaction.showModal(modal);
                    return;
                }
                // Ticket Control Buttons
                if (id === 'ticket_claim' || id === 'ticket_unclaim' || id === 'ticket_close' || id === 'ticket_reopen' || id === 'ticket_transcript' || id === 'ticket_delete') {
                    const channel = interaction.channel;
                    const ticket = getTicketByChannel(channel.id);
                    if (!ticket) {
                        await interaction.reply({ content: 'Ticket record not found.', ephemeral: true });
                        return;
                    }
                    if (id === 'ticket_claim') {
                        if (ticket.claimedBy) {
                            await interaction.reply({ content: `Already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });
                            return;
                        }
                        updateTicket(channel.id, { claimedBy: interaction.user.id });
                        await interaction.update({ components: [buildTicketControlRow(interaction.user.id, 'open')] });
                        await channel.send(buildGuildResponse(interaction.guild.id, { title: 'Ticket Claimed', description: `<@${interaction.user.id}> claimed this ticket.`, tone: 'success' }));
                        return;
                    }
                    if (id === 'ticket_unclaim') {
                        updateTicket(channel.id, { claimedBy: null });
                        await interaction.update({ components: [buildTicketControlRow(null, 'open')] });
                        await channel.send(buildGuildResponse(interaction.guild.id, { title: 'Ticket Unclaimed', description: `<@${interaction.user.id}> unclaimed this ticket.`, tone: 'info' }));
                        return;
                    }
                    if (id === 'ticket_close') {
                        await interaction.deferReply();
                        const res = await closeTicketChannel(channel, interaction.user.id);
                        await interaction.editReply(res.ok ? 'Ticket closed.' : res.error || 'Failed to close.');
                        return;
                    }
                    if (id === 'ticket_reopen') {
                        await channel.permissionOverwrites.edit(ticket.ownerId, { SendMessages: true }).catch(() => null);
                        updateTicket(channel.id, { status: 'open', closedAt: null, closedBy: null });
                        await interaction.update({ components: [buildTicketControlRow(ticket.claimedBy, 'open')] });
                        await channel.send(buildGuildResponse(interaction.guild.id, { title: '🔓 Ticket Reopened', description: `Reopened by <@${interaction.user.id}>.`, tone: 'success' }));
                        return;
                    }
                    if (id === 'ticket_transcript') {
                        await interaction.deferReply({ ephemeral: true });
                        const att = await generateAndDeliverTranscript(channel);
                        await interaction.editReply({ content: 'Here is the HTML transcript:', files: att ? [att] : [] });
                        return;
                    }
                    if (id === 'ticket_delete') {
                        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Deleting Ticket', description: 'Generating transcript and deleting channel in 3s...', tone: 'danger' }));
                        await generateAndDeliverTranscript(channel);
                        updateTicket(channel.id, { status: 'deleted' });
                        await dispatchGuildLog(interaction.guild, 'tickets', { title: 'Ticket Deleted', description: `Ticket #${ticket.id} deleted by <@${interaction.user.id}>.`, tone: 'danger' });
                        setTimeout(() => channel.delete(`Deleted by ${interaction.user.tag}`).catch(() => null), 3000);
                        return;
                    }
                }
                // Giveaway Entry Button
                if (id.startsWith('giveaway_enter:')) {
                    const gwId = Number(id.split(':')[1]);
                    const res = await handleGiveawayEntryButton(client, gwId, interaction.guild.id, interaction.user.id);
                    await interaction.reply({ content: res.message, ephemeral: true });
                    if (res.ok && res.entriesCount !== undefined) {
                        const gw = getGiveaway(gwId) || getGiveawayByMessageId(interaction.message.id);
                        if (gw) {
                            await interaction.message
                                .edit({ embeds: [buildGiveawayEmbed(gw, res.entriesCount)], components: [buildGiveawayRow(gw.id, gw.ended)] })
                                .catch(() => null);
                        }
                    }
                    return;
                }
                // Self-Role Button
                if (id.startsWith('selfrole_btn:')) {
                    const roleId = id.split(':')[1];
                    const role = interaction.guild.roles.cache.get(roleId);
                    const member = await interaction.guild.members.fetch(interaction.user.id);
                    if (!role || !botCanManageRole(interaction.guild.members.me, role).ok) {
                        await interaction.reply({ content: 'This role cannot be managed right now.', ephemeral: true });
                        return;
                    }
                    if (member.roles.cache.has(roleId)) {
                        await member.roles.remove(role);
                        await interaction.reply({ content: `Removed <@&${roleId}>.`, ephemeral: true });
                    }
                    else {
                        await member.roles.add(role);
                        await interaction.reply({ content: `Added <@&${roleId}>.`, ephemeral: true });
                    }
                    return;
                }
                // Premium Natural Language Confirmation
                if (id.startsWith('nl_confirm:') || id.startsWith('nl_cancel:')) {
                    const confirmId = id.split(':')[1];
                    const pending = pendingNlConfirmations.get(confirmId);
                    if (!pending) {
                        await interaction.reply({ content: 'This confirmation has expired.', ephemeral: true });
                        return;
                    }
                    if (interaction.user.id !== pending.actorId) {
                        await interaction.reply({ content: 'Only the requesting moderator can confirm this action.', ephemeral: true });
                        return;
                    }
                    pendingNlConfirmations.delete(confirmId);
                    if (id.startsWith('nl_cancel:')) {
                        logPremiumExecution(pending.guildId, pending.actorId, pending.action.type, pending.action.type, 'CANCELLED');
                        await interaction.update({ content: 'Action cancelled.', embeds: [], components: [] });
                        return;
                    }
                    if (pending.action.type === 'ban') {
                        await interaction.guild.members.ban(pending.action.targetId, { reason: `${pending.action.reason} (Premium NL by ${interaction.user.tag})` });
                        addModlog(pending.guildId, 'BAN', pending.action.targetId, pending.actorId, pending.action.reason);
                        logPremiumExecution(pending.guildId, pending.actorId, `ban ${pending.action.targetId}`, 'ban', 'EXECUTED');
                        await interaction.update({
                            ...buildGuildResponse(pending.guildId, { title: 'Member Banned', description: `Banned <@${pending.action.targetId}>.\n**Reason:** ${pending.action.reason}`, tone: 'success' }),
                            components: [],
                        });
                    }
                    else if (pending.action.type === 'delete_ticket') {
                        const ch = interaction.channel;
                        await interaction.update({ content: 'Generating transcript and deleting ticket...', embeds: [], components: [] });
                        await generateAndDeliverTranscript(ch);
                        updateTicket(ch.id, { status: 'deleted' });
                        logPremiumExecution(pending.guildId, pending.actorId, 'delete ticket', 'delete_ticket', 'EXECUTED');
                        setTimeout(() => ch.delete().catch(() => null), 3000);
                    }
                }
            }
        }
        catch (err) {
            logger.error('Interaction error:', err);
            if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
                await interaction.reply({ content: 'An unexpected error occurred while executing that action.', ephemeral: true }).catch(() => null);
            }
        }
    },
};
//# sourceMappingURL=interactionCreate.js.map