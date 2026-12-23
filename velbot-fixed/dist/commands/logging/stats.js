import { SlashCommandBuilder } from 'discord.js';
import { getModlogStats } from '../../database/repositories/moderationRepo.js';
import { getSecurityIncidentStats } from '../../database/repositories/securityRepo.js';
import { getTicketStats } from '../../database/repositories/ticketRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'logging',
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('View comprehensive server statistics, moderation, security, and ticket analytics'),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        await interaction.deferReply();
        const guild = interaction.guild;
        await guild.members.fetch().catch(() => null);
        const total = guild.memberCount;
        const bots = guild.members.cache.filter((m) => m.user.bot).size;
        const humans = Math.max(0, total - bots);
        const online = guild.members.cache.filter((m) => m.presence && m.presence.status !== 'offline').size;
        const modStats = getModlogStats(guild.id);
        const secStats = getSecurityIncidentStats(guild.id);
        const ticketStats = getTicketStats(guild.id);
        await interaction.editReply(buildGuildResponse(guild.id, {
            title: `📊 ${guild.name} — Server Analytics`,
            description: `Real-time server telemetry & Veltrix operational statistics.`,
            tone: 'primary',
            fields: [
                { name: 'Total Members', value: `${total}`, inline: true },
                { name: 'Humans / Bots', value: `${humans} / ${bots}`, inline: true },
                { name: 'Online (Cached)', value: `${online}`, inline: true },
                { name: 'Channels', value: `${guild.channels.cache.size}`, inline: true },
                { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
                { name: 'Boosts', value: `${guild.premiumSubscriptionCount ?? 0} (Tier ${guild.premiumTier})`, inline: true },
                { name: 'Moderation Actions', value: `${modStats.total} recorded`, inline: true },
                { name: 'Security Incidents', value: `${secStats.total} detected`, inline: true },
                { name: 'Tickets (Open / Total)', value: `${ticketStats.open} / ${ticketStats.total}`, inline: true },
            ],
        }));
    },
};
//# sourceMappingURL=stats.js.map