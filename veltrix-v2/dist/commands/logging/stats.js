import { SlashCommandBuilder } from 'discord.js';
import { getModlogStats, getWarnings } from '../../database/repositories/moderationRepo.js';
import { getSecurityIncidentStats } from '../../database/repositories/securityRepo.js';
import { formatDuration, getMessageRank, getVoiceRank, getVoiceSeconds } from '../../database/repositories/statsRepo.js';
import { getMessageCount } from '../../database/repositories/engagementRepo.js';
import { getTicketStats } from '../../database/repositories/ticketRepo.js';
import { emoji } from '../../config/emojis.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'logging',
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('Server analytics, or a member\'s message and voice activity')
        .addUserOption((o) => o.setName('user').setDescription('Show this member\'s activity instead of the server stats')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const guild = interaction.guild;
        const target = interaction.options.getUser('user');
        // ---- member activity card ----
        if (target) {
            const member = await guild.members.fetch(target.id).catch(() => null);
            const messages = getMessageCount(guild.id, target.id);
            const voice = getVoiceSeconds(guild.id, target.id);
            const warnings = getWarnings(guild.id, target.id).length;
            const topRole = member?.roles.highest && member.roles.highest.id !== guild.id ? `<@&${member.roles.highest.id}>` : 'None';
            const embed = createCyberEmbed(`${emoji('brand')} ${target.username} — Activity`, undefined, 'primary')
                .setThumbnail(target.displayAvatarURL({ size: 256 }))
                .addFields({ name: '💬 Messages', value: `**${messages.toLocaleString()}**\nRank #${getMessageRank(guild.id, target.id)}`, inline: true }, { name: '🎙️ Voice Time', value: `**${formatDuration(voice)}**\nRank #${getVoiceRank(guild.id, target.id)}`, inline: true }, { name: '⚠️ Warnings', value: `${warnings}`, inline: true }, { name: 'Joined Server', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true }, { name: 'Account Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`, inline: true }, { name: 'Top Role', value: topRole, inline: true });
            await interaction.reply({ embeds: [embed] });
            return;
        }
        // ---- server analytics ----
        await interaction.deferReply();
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
            description: 'Real-time server telemetry & Veltrix operational statistics.\nTip: `/stats user:@member` shows a member\'s message & voice activity.',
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
