import { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, } from 'discord.js';
import { addModlog } from '../database/repositories/moderationRepo.js';
import { isPremiumAuthorized, logPremiumExecution } from '../database/repositories/premiumRepo.js';
import { getTicketByChannel } from '../database/repositories/ticketRepo.js';
import { canModerate } from '../utils/permissions.js';
import { buildGuildResponse } from '../utils/responder.js';
import { formatDuration, parseDuration } from '../utils/time.js';
import { applyWarningWithEscalation } from './automodService.js';
import { closeTicketChannel } from './ticketService.js';
// Store pending high-impact confirmations keyed by confirmationId
export const pendingNlConfirmations = new Map();
export function parseNaturalLanguageCommand(content) {
    const text = content.trim();
    if (!text || text.length > 220)
        return null;
    // Must match strict, unambiguous command patterns (never trigger on casual conversation)
    if (/^close\s+(?:this\s+)?ticket$/i.test(text)) {
        return { type: 'close_ticket' };
    }
    if (/^delete\s+(?:this\s+)?ticket$/i.test(text)) {
        return { type: 'delete_ticket' };
    }
    const purgeMatch = /^(?:clear|purge|delete)\s+(\d{1,3})\s+messages?$/i.exec(text);
    if (purgeMatch) {
        const amount = Number(purgeMatch[1]);
        if (amount >= 1 && amount <= 100) {
            return { type: 'purge', amount };
        }
    }
    const warnMatch = /^warn\s+<@!?(\d{17,20})>(?:\s+(?:for\s+)?(.+))?$/i.exec(text);
    if (warnMatch) {
        return { type: 'warn', targetId: warnMatch[1], reason: warnMatch[2]?.trim() || 'Warned via Veltrix Premium' };
    }
    const kickMatch = /^kick\s+<@!?(\d{17,20})>(?:\s+(?:for\s+)?(.+))?$/i.exec(text);
    if (kickMatch) {
        return { type: 'kick', targetId: kickMatch[1], reason: kickMatch[2]?.trim() || 'Kicked via Veltrix Premium' };
    }
    const banMatch = /^ban\s+<@!?(\d{17,20})>(?:\s+(?:for\s+)?(.+))?$/i.exec(text);
    if (banMatch) {
        return { type: 'ban', targetId: banMatch[1], reason: banMatch[2]?.trim() || 'Banned via Veltrix Premium' };
    }
    const timeoutMatch = /^(?:timeout|mute)\s+<@!?(\d{17,20})>\s+(?:for\s+)?(\d+\s*[a-z]+)(?:\s+(?:for\s+)?(.+))?$/i.exec(text);
    if (timeoutMatch) {
        const durationMs = parseDuration(timeoutMatch[2]);
        if (durationMs && durationMs <= 28 * 86_400_000) {
            return {
                type: 'timeout',
                targetId: timeoutMatch[1],
                durationMs,
                reason: timeoutMatch[3]?.trim() || 'Timed out via Veltrix Premium',
            };
        }
    }
    return null;
}
export async function handlePremiumNaturalLanguage(message) {
    if (!message.guild || !message.member || message.author.bot)
        return false;
    if (!isPremiumAuthorized(message.author.id, message.guild.id))
        return false;
    const parsed = parseNaturalLanguageCommand(message.content);
    if (!parsed)
        return false;
    const botMember = message.guild.members.me;
    if (!botMember)
        return false;
    // High-impact actions ALWAYS require explicit button confirmation
    if (parsed.type === 'ban' || parsed.type === 'delete_ticket') {
        if (parsed.type === 'ban') {
            if (!message.member.permissions.has(PermissionFlagsBits.BanMembers))
                return false;
            const target = await message.guild.members.fetch(parsed.targetId).catch(() => null);
            if (target) {
                const check = canModerate(message.member, target, botMember);
                if (!check.ok) {
                    await message.reply(buildGuildResponse(message.guild.id, { title: 'Action Blocked', description: check.reason, tone: 'danger' }));
                    return true;
                }
            }
        }
        else {
            const ticket = getTicketByChannel(message.channel.id);
            if (!ticket)
                return false;
            if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels))
                return false;
        }
        const confirmId = `${message.id}_${Date.now()}`;
        pendingNlConfirmations.set(confirmId, {
            guildId: message.guild.id,
            channelId: message.channel.id,
            actorId: message.author.id,
            action: parsed,
            expiresAt: Date.now() + 60_000,
        });
        setTimeout(() => pendingNlConfirmations.delete(confirmId), 60_000);
        const desc = parsed.type === 'ban'
            ? `Confirm **Ban** on <@${parsed.targetId}>?\n**Reason:** ${parsed.reason}`
            : `Confirm **Delete Ticket** (<#${message.channel.id}>)? A transcript will be generated first.`;
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`nl_confirm:${confirmId}`).setLabel('Confirm').setStyle(ButtonStyle.Danger), new ButtonBuilder().setCustomId(`nl_cancel:${confirmId}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary));
        await message.reply({
            ...buildGuildResponse(message.guild.id, {
                title: '⚡ Premium Action Confirmation',
                description: desc,
                tone: 'warning',
            }),
            components: [row],
        });
        logPremiumExecution(message.guild.id, message.author.id, message.content, parsed.type, 'AWAITING_CONFIRMATION');
        return true;
    }
    // Non-destructive / reversible supported commands
    if (parsed.type === 'close_ticket') {
        const ticket = getTicketByChannel(message.channel.id);
        if (!ticket)
            return false;
        if (ticket.ownerId !== message.author.id && !message.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
            return false;
        }
        const res = await closeTicketChannel(message.channel, message.author.id);
        logPremiumExecution(message.guild.id, message.author.id, message.content, 'close_ticket', res.ok ? 'EXECUTED' : 'FAILED');
        return true;
    }
    if (parsed.type === 'purge') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageMessages))
            return false;
        if (!botMember.permissions.has(PermissionFlagsBits.ManageMessages))
            return false;
        const ch = message.channel;
        const deleted = await ch.bulkDelete(Math.min(100, parsed.amount + 1), true).catch(() => null);
        const count = deleted ? Math.max(0, deleted.size - 1) : 0;
        const reply = await ch.send(buildGuildResponse(message.guild.id, {
            title: 'Messages Purged',
            description: `Deleted **${count}** message(s) by <@${message.author.id}>.`,
            tone: 'success',
        }));
        setTimeout(() => reply.delete().catch(() => null), 4000);
        logPremiumExecution(message.guild.id, message.author.id, message.content, `purge:${parsed.amount}`, 'EXECUTED');
        return true;
    }
    const target = await message.guild.members.fetch(parsed.targetId).catch(() => null);
    if (!target)
        return false;
    if (parsed.type === 'warn') {
        if (!message.member.permissions.has(PermissionFlagsBits.ModerateMembers))
            return false;
        const check = canModerate(message.member, target, botMember);
        if (!check.ok) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Action Blocked', description: check.reason, tone: 'danger' }));
            return true;
        }
        const res = await applyWarningWithEscalation(target, message.author.id, parsed.reason);
        await message.reply(buildGuildResponse(message.guild.id, {
            title: 'Member Warned',
            description: `<@${target.id}> received warning **#${res.warningCount}**.\n**Reason:** ${parsed.reason}\n**Escalation:** ${res.escalationTaken}`,
            tone: 'warning',
        }));
        logPremiumExecution(message.guild.id, message.author.id, message.content, `warn:${target.id}`, 'EXECUTED');
        return true;
    }
    if (parsed.type === 'kick') {
        if (!message.member.permissions.has(PermissionFlagsBits.KickMembers))
            return false;
        const check = canModerate(message.member, target, botMember);
        if (!check.ok || !target.kickable) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Action Blocked', description: check.reason || 'Cannot kick this member.', tone: 'danger' }));
            return true;
        }
        await target.kick(`${parsed.reason} (by ${message.author.tag})`);
        addModlog(message.guild.id, 'KICK', target.id, message.author.id, parsed.reason);
        await message.reply(buildGuildResponse(message.guild.id, {
            title: 'Member Kicked',
            description: `<@${target.id}> was kicked.\n**Reason:** ${parsed.reason}`,
            tone: 'success',
        }));
        logPremiumExecution(message.guild.id, message.author.id, message.content, `kick:${target.id}`, 'EXECUTED');
        return true;
    }
    if (parsed.type === 'timeout') {
        if (!message.member.permissions.has(PermissionFlagsBits.ModerateMembers))
            return false;
        const check = canModerate(message.member, target, botMember);
        if (!check.ok || !target.moderatable) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Action Blocked', description: check.reason || 'Cannot timeout this member.', tone: 'danger' }));
            return true;
        }
        await target.timeout(parsed.durationMs, `${parsed.reason} (by ${message.author.tag})`);
        addModlog(message.guild.id, 'TIMEOUT', target.id, message.author.id, parsed.reason, parsed.durationMs);
        await message.reply(buildGuildResponse(message.guild.id, {
            title: 'Member Timed Out',
            description: `<@${target.id}> was timed out for **${formatDuration(parsed.durationMs)}**.\n**Reason:** ${parsed.reason}`,
            tone: 'success',
        }));
        logPremiumExecution(message.guild.id, message.author.id, message.content, `timeout:${target.id}`, 'EXECUTED');
        return true;
    }
    return false;
}
//# sourceMappingURL=premiumService.js.map