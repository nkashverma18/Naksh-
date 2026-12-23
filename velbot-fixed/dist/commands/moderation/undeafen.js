import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.DeafenMembers],
    data: new SlashCommandBuilder()
        .setName('undeafen')
        .setDescription('Remove server-deafen from a member in voice channels')
        .setDefaultMemberPermissions(PermissionFlagsBits.DeafenMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to undeafen').setRequired(true)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target || !target.voice.channel) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not in Voice', description: 'Member must be in a voice channel.', tone: 'warning', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Undeafen', description: check.reason, tone: 'danger', ephemeral: true }));
            return;
        }
        await target.voice.setDeaf(false, `Undeafened by ${interaction.user.tag}`);
        addModlog(interaction.guild.id, 'UNDEAFEN', target.id, interaction.user.id, 'Undeafened');
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Undeafened', description: `Undeafened <@${target.id}>.`, tone: 'success' }));
    },
};
//# sourceMappingURL=undeafen.js.map