import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { botCanManageRole, memberCanManageRole } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageRoles],
    data: new SlashCommandBuilder()
        .setName('role')
        .setDescription('Add or remove a role from a member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addSubcommand((s) => s
        .setName('add')
        .setDescription('Add a role to a member')
        .addUserOption((o) => o.setName('member').setDescription('Target member').setRequired(true))
        .addRoleOption((o) => o.setName('role').setDescription('Role to add').setRequired(true)))
        .addSubcommand((s) => s
        .setName('remove')
        .setDescription('Remove a role from a member')
        .addUserOption((o) => o.setName('member').setDescription('Target member').setRequired(true))
        .addRoleOption((o) => o.setName('role').setDescription('Role to remove').setRequired(true))),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        const targetUser = interaction.options.getUser('member', true);
        const role = interaction.options.getRole('role', true);
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const botCheck = botCanManageRole(interaction.guild.members.me, role);
        if (!botCheck.ok) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Hierarchy Error', description: botCheck.reason, tone: 'danger', ephemeral: true }));
            return;
        }
        const modCheck = memberCanManageRole(moderator, role);
        if (!modCheck.ok) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Permission Denied', description: modCheck.reason, tone: 'danger', ephemeral: true }));
            return;
        }
        if (sub === 'add') {
            await target.roles.add(role, `Added by ${interaction.user.tag}`);
            addModlog(interaction.guild.id, 'ROLE_ADD', target.id, interaction.user.id, `Added role @${role.name}`);
            await dispatchGuildLog(interaction.guild, 'roles', { title: 'Role Added', description: `Added <@&${role.id}> to <@${target.id}> by <@${interaction.user.id}>.`, tone: 'info' });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Role Added', description: `Added <@&${role.id}> to <@${target.id}>.`, tone: 'success' }));
        }
        else {
            await target.roles.remove(role, `Removed by ${interaction.user.tag}`);
            addModlog(interaction.guild.id, 'ROLE_REMOVE', target.id, interaction.user.id, `Removed role @${role.name}`);
            await dispatchGuildLog(interaction.guild, 'roles', { title: 'Role Removed', description: `Removed <@&${role.id}> from <@${target.id}> by <@${interaction.user.id}>.`, tone: 'info' });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Role Removed', description: `Removed <@&${role.id}> from <@${target.id}>.`, tone: 'success' }));
        }
    },
};
//# sourceMappingURL=role.js.map