import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { liftEmergencyLockdown, triggerEmergencyLockdown } from '../../services/securityService.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'security',
    permissions: [PermissionFlagsBits.Administrator],
    data: new SlashCommandBuilder()
        .setName('emergency-lockdown')
        .setDescription('Activate or lift emergency server-wide channel lockdown')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand((s) => s
        .setName('activate')
        .setDescription('Lock all public text channels immediately')
        .addStringOption((o) => o.setName('reason').setDescription('Reason for emergency lockdown')))
        .addSubcommand((s) => s.setName('lift').setDescription('Restore channel permissions after lockdown'))
        .addSubcommand((s) => s.setName('status').setDescription('Check current lockdown status')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        if (sub === 'status') {
            const cfg = getGuildConfig(interaction.guild.id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: 'Emergency Lockdown Status',
                description: cfg.lockdownActive
                    ? `🚨 **ACTIVE** — ${Object.keys(cfg.lockdownSnapshot).length} channel(s) currently locked.`
                    : '🟢 **INACTIVE** — Server channels are operating normally.',
                tone: cfg.lockdownActive ? 'danger' : 'success',
            }));
            return;
        }
        if (sub === 'activate') {
            await interaction.deferReply();
            const reason = interaction.options.getString('reason') || 'Manual emergency lockdown';
            const res = await triggerEmergencyLockdown(interaction.guild, interaction.user.id, reason);
            if (res.alreadyLocked) {
                await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Already Locked', description: 'Emergency lockdown is already active.', tone: 'warning' }));
                return;
            }
            await interaction.editReply(buildGuildResponse(interaction.guild.id, {
                title: '🚨 Emergency Lockdown Activated',
                description: `Locked **${res.lockedCount}** public channel(s).\n**Reason:** ${reason}\nUse \`/emergency-lockdown lift\` when ready to recover.`,
                tone: 'danger',
            }));
            return;
        }
        if (sub === 'lift') {
            await interaction.deferReply();
            const cfg = getGuildConfig(interaction.guild.id);
            if (!cfg.lockdownActive) {
                await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Not Locked', description: 'Emergency lockdown is not currently active.', tone: 'info' }));
                return;
            }
            const restored = await liftEmergencyLockdown(interaction.guild, interaction.user.id);
            await interaction.editReply(buildGuildResponse(interaction.guild.id, {
                title: '🔓 Emergency Lockdown Lifted',
                description: `Restored permissions on **${restored}** channel(s).`,
                tone: 'success',
            }));
        }
    },
};
//# sourceMappingURL=emergency-lockdown.js.map