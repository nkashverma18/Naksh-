import { Events } from 'discord.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { handleMemberJoinSecurity } from '../services/securityService.js';
import { dispatchGuildLog } from '../utils/logger.js';
import { botCanManageRole } from '../utils/permissions.js';
import { createCyberEmbed } from '../utils/responder.js';
export const event = {
    name: Events.GuildMemberAdd,
    async execute(_client, member) {
        // 1. Security checks (Anti-Bot, Anti-Raid, Suspicious Account)
        await handleMemberJoinSecurity(member);
        const cfg = getGuildConfig(member.guild.id);
        // 2. AutoRole
        if (cfg.autoroleEnabled && cfg.autoroleIds.length > 0 && !member.user.bot) {
            const botMember = member.guild.members.me;
            if (botMember) {
                for (const roleId of cfg.autoroleIds) {
                    const role = member.guild.roles.cache.get(roleId);
                    if (role && botCanManageRole(botMember, role).ok) {
                        await member.roles.add(role, 'Veltrix AutoRole').catch(() => null);
                    }
                }
            }
        }
        // 3. Welcome Message
        if (cfg.welcomeConfig.enabled && cfg.welcomeConfig.channelId) {
            const ch = member.guild.channels.cache.get(cfg.welcomeConfig.channelId);
            if (ch?.isTextBased()) {
                const text = (cfg.welcomeConfig.message || 'Welcome {user} to **{server}**!')
                    .replace(/\{user\}/g, `<@${member.id}>`)
                    .replace(/\{username\}/g, member.user.username)
                    .replace(/\{server\}/g, member.guild.name)
                    .replace(/\{membercount\}/g, `${member.guild.memberCount}`);
                if (cfg.welcomeConfig.useEmbed ?? true) {
                    const embed = createCyberEmbed(cfg.welcomeConfig.embedTitle || 'Welcome!', text, 'primary').setThumbnail(member.user.displayAvatarURL({ size: 256 }));
                    if (cfg.welcomeConfig.imageUrl)
                        embed.setImage(cfg.welcomeConfig.imageUrl);
                    await ch.send({ content: `<@${member.id}>`, embeds: [embed] }).catch(() => null);
                }
                else {
                    await ch.send({ content: text }).catch(() => null);
                }
            }
        }
        // 4. Member Join Log
        await dispatchGuildLog(member.guild, 'members', {
            title: 'Member Joined',
            description: `<@${member.id}> (\`${member.user.tag}\`) joined.\nAccount created <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>.`,
            tone: 'success',
        });
    },
};
//# sourceMappingURL=guildMemberAdd.js.map