import { PermissionFlagsBits } from 'discord.js';
import { addModlog, addWarning, getAutomodConfig, getWarnings, } from '../database/repositories/moderationRepo.js';
import { findBlockedWord } from '../utils/badWords.js';
import { dispatchGuildLog } from '../utils/logger.js';
import { createCyberEmbed } from '../utils/responder.js';
const processedMessages = new Set();
const INVITE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:discord\.(?:gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite)\/([a-zA-Z0-9-]+)/gi;
export async function applyWarningWithEscalation(member, moderatorId, reason) {
    const guild = member.guild;
    addWarning(guild.id, member.id, moderatorId, reason);
    addModlog(guild.id, 'WARN', member.id, moderatorId, reason);
    const warnings = getWarnings(guild.id, member.id);
    const count = warnings.length;
    const cfg = getAutomodConfig(guild.id);
    let escalationTaken = 'Warning recorded';
    const rule = cfg.escalationRules.find((r) => r.level === count);
    if (rule) {
        if (rule.action === 'timeout' && rule.durationMs && member.moderatable) {
            await member.timeout(rule.durationMs, `Warning Escalation (#${count}): ${reason}`).catch(() => null);
            addModlog(guild.id, 'ESCALATION_TIMEOUT', member.id, moderatorId, `Warning #${count} escalation`, rule.durationMs);
            escalationTaken = rule.label;
        }
        else if (rule.action === 'kick' && member.kickable) {
            await member.kick(`Warning Escalation (#${count}): ${reason}`).catch(() => null);
            addModlog(guild.id, 'ESCALATION_KICK', member.id, moderatorId, `Warning #${count} escalation`);
            escalationTaken = 'Kicked';
        }
        else if (rule.action === 'ban' && member.bannable) {
            await member.ban({ reason: `Warning Escalation (#${count}): ${reason}` }).catch(() => null);
            addModlog(guild.id, 'ESCALATION_BAN', member.id, moderatorId, `Warning #${count} escalation`);
            escalationTaken = 'Banned';
        }
    }
    // 5th-stage configurable removal action (softban only if explicitly enabled by admin)
    if (count >= 5 && cfg.fifthStageRemoval !== 'none') {
        if (cfg.fifthStageRemoval === 'softban' && member.bannable) {
            await member.ban({ deleteMessageSeconds: 86400, reason: `5th Warning Softban: ${reason}` }).catch(() => null);
            await guild.members.unban(member.id, 'Softban automatic unban').catch(() => null);
            addModlog(guild.id, 'ESCALATION_SOFTBAN', member.id, moderatorId, '5th warning softban');
            escalationTaken += ' + Softban';
        }
        else if (cfg.fifthStageRemoval === 'kick' && member.kickable) {
            await member.kick(`5th Warning Kick: ${reason}`).catch(() => null);
            addModlog(guild.id, 'ESCALATION_KICK', member.id, moderatorId, '5th warning kick');
            escalationTaken += ' + Kick';
        }
        else if (cfg.fifthStageRemoval === 'ban' && member.bannable) {
            await member.ban({ reason: `5th Warning Ban: ${reason}` }).catch(() => null);
            addModlog(guild.id, 'ESCALATION_BAN', member.id, moderatorId, '5th warning ban');
            escalationTaken += ' + Ban';
        }
    }
    await dispatchGuildLog(guild, 'moderation', {
        title: 'Warning Issued',
        description: `<@${member.id}> received warning **#${count}**.\n**Reason:** ${reason}\n**Escalation:** ${escalationTaken}`,
        tone: 'warning',
    });
    return { warningCount: count, escalationTaken };
}
function isExempt(message, cfg) {
    if (!message.member)
        return true;
    if (message.member.id === message.guild?.ownerId)
        return true;
    if (message.member.permissions.has(PermissionFlagsBits.ManageMessages))
        return true;
    if (cfg.exemptChannels.includes(message.channel.id))
        return true;
    if (message.member.roles.cache.some((r) => cfg.exemptRoles.includes(r.id)))
        return true;
    return false;
}
export async function handleAutomodMessage(message) {
    if (!message.guild || !message.member || message.author.bot)
        return false;
    // Deduplication guard against duplicate gateway events
    if (processedMessages.has(message.id))
        return false;
    processedMessages.add(message.id);
    setTimeout(() => processedMessages.delete(message.id), 30_000);
    const cfg = getAutomodConfig(message.guild.id);
    if (!cfg.enabled)
        return false;
    if (isExempt(message, cfg))
        return false;
    // 1. Invite Link Filter
    if (cfg.inviteFilterEnabled) {
        const matches = [...message.content.matchAll(INVITE_REGEX)];
        const unauthorized = matches.filter((m) => !cfg.approvedInvites.includes(m[1]));
        if (unauthorized.length > 0) {
            await message.delete().catch(() => null);
            if (message.member.moderatable) {
                await message.member.timeout(5 * 60 * 1000, 'Veltrix Automod: Unauthorized Discord invite link').catch(() => null);
            }
            addModlog(message.guild.id, 'AUTOMOD_INVITE', message.author.id, message.client.user.id, 'Unauthorized invite link', 5 * 60 * 1000);
            await message.author
                .send({
                embeds: [
                    createCyberEmbed('Unauthorized Invite Removed', `Your message in **${message.guild.name}** contained an unauthorized Discord invite and was removed. You have been timed out for 5 minutes.`, 'warning'),
                ],
            })
                .catch(() => null);
            await dispatchGuildLog(message.guild, 'moderation', {
                title: 'Automod: Invite Link Blocked',
                description: `<@${message.author.id}> posted an unauthorized invite in <#${message.channel.id}>. Message deleted & 5m timeout applied.`,
                tone: 'warning',
            });
            return true;
        }
    }
    // 2. Multilingual Bad Word Filter
    if (cfg.wordFilterEnabled && message.content) {
        const blocked = findBlockedWord(message.content, cfg.customWords, cfg.useDefaultWords);
        if (blocked) {
            await message.delete().catch(() => null);
            let actionDesc = 'Message deleted';
            if (cfg.punishment === 'warn') {
                const res = await applyWarningWithEscalation(message.member, message.client.user.id, `Automod: Blocked word detected`);
                actionDesc = `Message deleted • Warning #${res.warningCount} (${res.escalationTaken})`;
            }
            else if (cfg.punishment === 'timeout' && message.member.moderatable) {
                await message.member.timeout(5 * 60 * 1000, 'Veltrix Automod: Profanity').catch(() => null);
                addModlog(message.guild.id, 'AUTOMOD_TIMEOUT', message.author.id, message.client.user.id, 'Blocked word detected', 5 * 60 * 1000);
                actionDesc = 'Message deleted • 5m timeout';
            }
            if (message.channel.isTextBased()) {
                const notice = await message.channel
                    .send({
                    content: `<@${message.author.id}>, watch your language. (${actionDesc})`,
                })
                    .catch(() => null);
                if (notice)
                    setTimeout(() => notice.delete().catch(() => null), 5000);
            }
            await dispatchGuildLog(message.guild, 'moderation', {
                title: 'Automod: Word Filter Triggered',
                description: `<@${message.author.id}> in <#${message.channel.id}>\n**Action:** ${actionDesc}`,
                tone: 'warning',
            });
            return true;
        }
    }
    return false;
}
//# sourceMappingURL=automodService.js.map