import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { applyWarningWithEscalation } from '../../services/automodService.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('warn')
        .setDescription('Warn a member (triggers automatic escalation policy)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to warn').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for warning').setRequired(true)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const reason = interaction.options.getString('reason', true);
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Warn', description: check.reason, tone: 'danger', ephemeral: true }));
            return;
        }
        const res = await applyWarningWithEscalation(target, interaction.user.id, reason);
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: 'Member Warned',
            description: `<@${target.id}> received warning **#${res.warningCount}**.\n**Reason:** ${reason}\n**Policy Action:** ${res.escalationTaken}`,
            tone: 'warning',
        }));
    },
};
//# sourceMappingURL=warn.js.map