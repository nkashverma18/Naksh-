import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
import { formatDuration, parseDuration } from '../../utils/time.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('mute')
        .setDescription('Mute a member (using Discord timeout)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to mute').setRequired(true))
        .addStringOption((o) => o.setName('duration').setDescription('Duration (default 10m)'))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for mute')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const durationStr = interaction.options.getString('duration') || '10m';
        const reason = interaction.options.getString('reason') || 'No reason provided';
        const ms = parseDuration(durationStr);
        if (!ms || ms > 28 * 86_400_000) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Invalid Duration', description: 'Specify a valid duration up to 28d (e.g. `10m`, `1h`).', tone: 'warning', ephemeral: true }));
            return;
        }
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok || !target.moderatable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Mute', description: check.reason || 'Missing permissions.', tone: 'danger', ephemeral: true }));
            return;
        }
        await target.timeout(ms, `Muted: ${reason} (by ${interaction.user.tag})`);
        addModlog(interaction.guild.id, 'MUTE', target.id, interaction.user.id, reason, ms);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Member Muted',
            description: `<@${target.id}> muted for **${formatDuration(ms)}** by <@${interaction.user.id}>.\n**Reason:** ${reason}`,
            tone: 'warning',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Muted', description: `Muted <@${target.id}> for **${formatDuration(ms)}**.\n**Reason:** ${reason}`, tone: 'success' }));
    },
};
//# sourceMappingURL=mute.js.map