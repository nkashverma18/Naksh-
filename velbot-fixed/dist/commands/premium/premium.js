import { SlashCommandBuilder } from 'discord.js';
import { PREMIUM_OWNER_ID } from '../../config/constants.js';
import { getPremiumLogs, grantPremium, isPremiumAuthorized, listPremiumAccess, revokePremium, } from '../../database/repositories/premiumRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'premium',
    data: new SlashCommandBuilder()
        .setName('premium')
        .setDescription('Veltrix Premium status & exclusive authorization management')
        .addSubcommand((s) => s.setName('status').setDescription('Check your or this server’s Veltrix Premium status'))
        .addSubcommand((s) => s.setName('logs').setDescription('View recent natural-language premium command executions'))
        .addSubcommand((s) => s
        .setName('grant')
        .setDescription('Grant Veltrix Premium (Exclusive Premium Authority ONLY)')
        .addStringOption((o) => o
        .setName('type')
        .setDescription('Target type')
        .setRequired(true)
        .addChoices({ name: 'User', value: 'user' }, { name: 'Server (Guild)', value: 'guild' }))
        .addStringOption((o) => o.setName('target_id').setDescription('Discord User ID or Guild ID').setRequired(true)))
        .addSubcommand((s) => s
        .setName('revoke')
        .setDescription('Revoke Veltrix Premium (Exclusive Premium Authority ONLY)')
        .addStringOption((o) => o.setName('target_id').setDescription('Discord User ID or Guild ID').setRequired(true)))
        .addSubcommand((s) => s.setName('list').setDescription('List active Premium grants (Exclusive Premium Authority ONLY)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        if (sub === 'status') {
            const userAuth = isPremiumAuthorized(interaction.user.id);
            const guildAuth = isPremiumAuthorized(interaction.user.id, interaction.guild.id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: '⚡ Veltrix Premium Status',
                description: `• **Your User Access:** ${userAuth ? '🟢 Active' : '🔴 Inactive'}\n• **Server Access:** ${guildAuth ? '🟢 Active' : '🔴 Inactive'}`,
                tone: guildAuth ? 'success' : 'info',
                ephemeral: true,
            }));
            return;
        }
        if (sub === 'logs') {
            const logs = getPremiumLogs(interaction.guild.id, 15);
            const desc = logs.length
                ? logs.map((l) => `• <@${l.userId}>: \`${l.rawCommand}\` → **${l.status}** (<t:${Math.floor(l.executedAt / 1000)}:R>)`).join('\n')
                : 'No premium executions logged in this server.';
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '⚡ Premium Execution Logs', description: desc, tone: 'info', ephemeral: true }));
            return;
        }
        // Exclusive Authority Check: ONLY 1461387509165457549
        if (interaction.user.id !== PREMIUM_OWNER_ID) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: 'Unauthorized',
                description: 'Only the exclusive Veltrix Premium Authority can grant, revoke, or view global premium access.',
                tone: 'danger',
                ephemeral: true,
            }));
            return;
        }
        if (sub === 'grant') {
            const type = interaction.options.getString('type', true);
            const targetId = interaction.options.getString('target_id', true).trim();
            grantPremium(targetId, type, interaction.user.id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Premium Granted', description: `Granted **${type}** premium access to \`${targetId}\`.`, tone: 'success', ephemeral: true }));
            return;
        }
        if (sub === 'revoke') {
            const targetId = interaction.options.getString('target_id', true).trim();
            const ok = revokePremium(targetId, interaction.user.id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Premium Revoked', description: ok ? `Revoked premium access from \`${targetId}\`.` : `No active premium record found for \`${targetId}\`.`, tone: ok ? 'success' : 'warning', ephemeral: true }));
            return;
        }
        if (sub === 'list') {
            const list = listPremiumAccess();
            const desc = list.length
                ? list.map((p) => `• **${p.targetType.toUpperCase()}** \`${p.targetId}\` — Granted <t:${Math.floor(p.grantedAt / 1000)}:R>`).join('\n')
                : 'No active premium grants.';
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Active Premium Grants', description: desc, tone: 'info', ephemeral: true }));
        }
    },
};
//# sourceMappingURL=premium.js.map