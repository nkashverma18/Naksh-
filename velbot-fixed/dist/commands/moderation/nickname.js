import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageNicknames],
    data: new SlashCommandBuilder()
        .setName('nickname')
        .setDescription('Change or reset a member nickname')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
        .addUserOption((o) => o.setName('member').setDescription('Target member').setRequired(true))
        .addStringOption((o) => o.setName('name').setDescription('New nickname (leave blank to reset)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const name = interaction.options.getString('name') || null;
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok || !target.manageable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Edit Nickname', description: check.reason || 'Hierarchy or permission error.', tone: 'danger', ephemeral: true }));
            return;
        }
        await target.setNickname(name, `Nickname changed by ${interaction.user.tag}`);
        addModlog(interaction.guild.id, 'NICKNAME', target.id, interaction.user.id, name ? `Set to ${name}` : 'Reset nickname');
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Nickname Updated', description: name ? `Set <@${target.id}>'s nickname to **${name}**.` : `Reset <@${target.id}>'s nickname.`, tone: 'success' }));
    },
};
//# sourceMappingURL=nickname.js.map