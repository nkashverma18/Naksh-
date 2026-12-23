import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.DeafenMembers],
    data: new SlashCommandBuilder()
        .setName('deafen')
        .setDescription('Server-deafen a member in voice channels')
        .setDefaultMemberPermissions(PermissionFlagsBits.DeafenMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to deafen').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const reason = interaction.options.getString('reason') || 'Server deafened';
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target || !target.voice.channel) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not in Voice', description: 'Member must be in a voice channel to be deafened.', tone: 'warning', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Deafen', description: check.reason, tone: 'danger', ephemeral: true }));
            return;
        }
        await target.voice.setDeaf(true, `${reason} (by ${interaction.user.tag})`);
        addModlog(interaction.guild.id, 'DEAFEN', target.id, interaction.user.id, reason);
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Deafened', description: `Server-deafened <@${target.id}>.`, tone: 'success' }));
    },
};
//# sourceMappingURL=deafen.js.map