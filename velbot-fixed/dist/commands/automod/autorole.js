import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { botCanManageRole } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'automod',
    permissions: [PermissionFlagsBits.ManageRoles],
    data: new SlashCommandBuilder()
        .setName('autorole')
        .setDescription('Configure automatic roles assigned to new members upon joining')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addSubcommand((s) => s
        .setName('add')
        .setDescription('Add a role to AutoRole')
        .addRoleOption((o) => o.setName('role').setDescription('Role to assign automatically').setRequired(true)))
        .addSubcommand((s) => s
        .setName('remove')
        .setDescription('Remove a role from AutoRole')
        .addRoleOption((o) => o.setName('role').setDescription('Role to remove').setRequired(true)))
        .addSubcommand((s) => s.setName('enable').setDescription('Enable AutoRole'))
        .addSubcommand((s) => s.setName('disable').setDescription('Disable AutoRole'))
        .addSubcommand((s) => s.setName('view').setDescription('View configured AutoRoles')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        const cfg = getGuildConfig(interaction.guild.id);
        if (sub === 'enable') {
            updateGuildConfig(interaction.guild.id, { autoroleEnabled: true });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AutoRole Enabled', description: 'New members will receive configured roles automatically.', tone: 'success' }));
            return;
        }
        if (sub === 'disable') {
            updateGuildConfig(interaction.guild.id, { autoroleEnabled: false });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AutoRole Disabled', description: 'AutoRole has been disabled.', tone: 'warning' }));
            return;
        }
        if (sub === 'view') {
            const roles = cfg.autoroleIds.map((id) => `<@&${id}>`).join(', ') || 'None configured';
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: 'AutoRole Configuration',
                description: `**Status:** ${cfg.autoroleEnabled ? '🟢 Enabled' : '🔴 Disabled'}\n**Roles:** ${roles}`,
                tone: 'info',
            }));
            return;
        }
        const role = interaction.options.getRole('role', true);
        if (sub === 'add') {
            const check = botCanManageRole(interaction.guild.members.me, role);
            if (!check.ok) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Hierarchy Error', description: check.reason, tone: 'danger', ephemeral: true }));
                return;
            }
            if (!cfg.autoroleIds.includes(role.id)) {
                updateGuildConfig(interaction.guild.id, { autoroleIds: [...cfg.autoroleIds, role.id], autoroleEnabled: true });
            }
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AutoRole Added', description: `Added <@&${role.id}> to AutoRole.`, tone: 'success' }));
            return;
        }
        if (sub === 'remove') {
            updateGuildConfig(interaction.guild.id, { autoroleIds: cfg.autoroleIds.filter((id) => id !== role.id) });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AutoRole Removed', description: `Removed <@&${role.id}> from AutoRole.`, tone: 'success' }));
        }
    },
};
//# sourceMappingURL=autorole.js.map