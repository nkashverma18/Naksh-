import { Events } from 'discord.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { AuditLogEvent } from 'discord.js';
import { handleAuditAction } from '../services/securityService.js';
import { dispatchGuildLog } from '../utils/logger.js';
import { createCyberEmbed } from '../utils/responder.js';
export const event = {
    name: Events.GuildMemberRemove,
    async execute(_client, member) {
        const cfg = getGuildConfig(member.guild.id);
        const username = member.user?.username || 'Member';
        if (cfg.goodbyeConfig.enabled && cfg.goodbyeConfig.channelId) {
            const ch = member.guild.channels.cache.get(cfg.goodbyeConfig.channelId);
            if (ch?.isTextBased()) {
                const text = (cfg.goodbyeConfig.message || '**{username}** has left **{server}**.')
                    .replace(/\{user\}/g, `<@${member.id}>`)
                    .replace(/\{username\}/g, username)
                    .replace(/\{server\}/g, member.guild.name)
                    .replace(/\{membercount\}/g, `${member.guild.memberCount}`);
                if (cfg.goodbyeConfig.useEmbed ?? true) {
                    const embed = createCyberEmbed('Goodbye', text, 'warning');
                    if (cfg.goodbyeConfig.imageUrl)
                        embed.setImage(cfg.goodbyeConfig.imageUrl);
                    await ch.send({ embeds: [embed] }).catch(() => null);
                }
                else {
                    await ch.send({ content: text }).catch(() => null);
                }
            }
        }
        await dispatchGuildLog(member.guild, 'members', {
            title: 'Member Left',
            description: `<@${member.id}> (\`${member.user?.tag || member.id}\`) left the server.`,
            tone: 'warning',
        });
        // Mass-kick detection (only counts if the audit log shows this member was kicked, not a normal leave)
        await handleAuditAction(member.guild, AuditLogEvent.MemberKick, 'MemberKick', 2, member.id);
    },
};
