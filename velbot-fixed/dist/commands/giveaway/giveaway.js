import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createGiveaway, deleteGiveaway, getGiveaway, getGiveawayEntries, getGuildGiveaways, setGiveawayMessageId, } from '../../database/repositories/giveawayRepo.js';
import { buildGiveawayEmbed, buildGiveawayRow, endGiveawayById, pickWeightedWinners, scheduleGiveaway, } from '../../services/giveawayService.js';
import { buildGuildResponse } from '../../utils/responder.js';
import { parseDuration } from '../../utils/time.js';
export const command = {
    category: 'giveaway',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('giveaway')
        .setDescription('Create and manage persistent server giveaways')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand((s) => s
        .setName('create')
        .setDescription('Create a new giveaway')
        .addStringOption((o) => o.setName('prize').setDescription('Prize name').setRequired(true))
        .addStringOption((o) => o.setName('duration').setDescription('Duration (e.g. 30m, 2h, 3d)').setRequired(true))
        .addIntegerOption((o) => o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(20).setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Channel (defaults to current)').addChannelTypes(ChannelType.GuildText))
        .addAttachmentOption((o) => o.setName('image').setDescription('Upload a prize image directly from your device'))
        .addStringOption((o) => o.setName('description').setDescription('Giveaway description'))
        .addStringOption((o) => o.setName('end_message').setDescription('Custom ending message'))
        .addRoleOption((o) => o.setName('required_role').setDescription('Required role to enter'))
        .addIntegerOption((o) => o.setName('required_messages').setDescription('Minimum messages required').setMinValue(0))
        .addStringOption((o) => o.setName('required_server_id').setDescription('Required Discord server ID'))
        .addRoleOption((o) => o.setName('extra_entry_role').setDescription('Role that grants bonus entries'))
        .addIntegerOption((o) => o.setName('extra_entries').setDescription('Number of bonus entries for that role').setMinValue(1).setMaxValue(20)))
        .addSubcommand((s) => s
        .setName('end')
        .setDescription('End an active giveaway early')
        .addIntegerOption((o) => o.setName('id').setDescription('Giveaway ID').setRequired(true)))
        .addSubcommand((s) => s
        .setName('reroll')
        .setDescription('Reroll winners for an ended giveaway')
        .addIntegerOption((o) => o.setName('id').setDescription('Giveaway ID').setRequired(true))
        .addIntegerOption((o) => o.setName('winners').setDescription('Number of winners to reroll').setMinValue(1).setMaxValue(20)))
        .addSubcommand((s) => s.setName('list').setDescription('List giveaways in this server'))
        .addSubcommand((s) => s
        .setName('delete')
        .setDescription('Delete a giveaway')
        .addIntegerOption((o) => o.setName('id').setDescription('Giveaway ID').setRequired(true))),
    async execute(interaction, client) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        if (sub === 'create') {
            const prize = interaction.options.getString('prize', true);
            const durationStr = interaction.options.getString('duration', true);
            const winnersCount = interaction.options.getInteger('winners', true);
            const channel = (interaction.options.getChannel('channel') || interaction.channel);
            const imageAttachment = interaction.options.getAttachment('image');
            const description = interaction.options.getString('description') || '';
            const endMessage = interaction.options.getString('end_message') || '';
            const requiredRole = interaction.options.getRole('required_role');
            const requiredMessages = interaction.options.getInteger('required_messages') ?? 0;
            const requiredServerId = interaction.options.getString('required_server_id');
            const extraRole = interaction.options.getRole('extra_entry_role');
            const extraCount = interaction.options.getInteger('extra_entries') ?? 1;
            const ms = parseDuration(durationStr);
            if (!ms || ms < 10_000) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Invalid Duration', description: 'Provide a valid duration of at least 10s (e.g. `10m`, `2h`, `1d`).', tone: 'warning', ephemeral: true }));
                return;
            }
            const extraEntryRoles = {};
            if (extraRole)
                extraEntryRoles[extraRole.id] = extraCount;
            const gw = createGiveaway({
                guildId: interaction.guild.id,
                channelId: channel.id,
                messageId: null,
                hostId: interaction.user.id,
                prize,
                description,
                endMessage,
                imageUrl: imageAttachment?.url ?? null,
                winnersCount,
                requiredRoleId: requiredRole?.id ?? null,
                requiredMessages,
                requiredServerId,
                extraEntryRoles,
                endsAt: Date.now() + ms,
            });
            const msg = await channel.send({
                embeds: [buildGiveawayEmbed(gw, 0)],
                components: [buildGiveawayRow(gw.id, false)],
            });
            setGiveawayMessageId(gw.id, msg.id);
            scheduleGiveaway(client, gw);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '🎉 Giveaway Created', description: `Giveaway **#${gw.id}** (**${prize}**) started in <#${channel.id}>.`, tone: 'success', ephemeral: true }));
            return;
        }
        if (sub === 'list') {
            const list = getGuildGiveaways(interaction.guild.id, false);
            const desc = list.length
                ? list.map((g) => `• **#${g.id}** — ${g.prize} | ${g.ended ? 'Ended' : `Ends <t:${Math.floor(g.endsAt / 1000)}:R>`} | <#${g.channelId}>`).join('\n')
                : 'No giveaways found.';
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '🎉 Server Giveaways', description: desc, tone: 'info' }));
            return;
        }
        const id = interaction.options.getInteger('id', true);
        const gw = getGiveaway(id);
        if (!gw || gw.guildId !== interaction.guild.id) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: `Giveaway #${id} not found in this server.`, tone: 'danger', ephemeral: true }));
            return;
        }
        if (sub === 'end') {
            if (gw.ended) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Already Ended', description: `Giveaway #${id} has already ended.`, tone: 'warning', ephemeral: true }));
                return;
            }
            const winners = await endGiveawayById(client, id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Giveaway Ended', description: `Ended giveaway #${id}. Winners: ${winners.map((w) => `<@${w}>`).join(', ') || 'None'}.`, tone: 'success', ephemeral: true }));
            return;
        }
        if (sub === 'reroll') {
            const count = interaction.options.getInteger('winners') ?? gw.winnersCount;
            const entries = getGiveawayEntries(id);
            const winners = pickWeightedWinners(entries, count);
            const ch = interaction.guild.channels.cache.get(gw.channelId);
            if (ch?.isTextBased()) {
                await ch.send({
                    content: winners.length
                        ? `🎉 Reroll for **${gw.prize}** (#${id}): Congratulations ${winners.map((w) => `<@${w}>`).join(', ')}!`
                        : `No valid entries to reroll for **${gw.prize}** (#${id}).`,
                });
            }
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Giveaway Rerolled', description: `Rerolled giveaway #${id}.`, tone: 'success', ephemeral: true }));
            return;
        }
        if (sub === 'delete') {
            deleteGiveaway(id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Giveaway Deleted', description: `Deleted giveaway #${id}.`, tone: 'success', ephemeral: true }));
        }
    },
};
//# sourceMappingURL=giveaway.js.map