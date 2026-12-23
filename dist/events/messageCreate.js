import { Events } from 'discord.js';
import { clearAfk, getAfk, getStickyMessage, incrementMessageCount, updateStickyLastId, } from '../database/repositories/engagementRepo.js';
import { handleAiChannelMessage } from '../services/aiService.js';
import { handleAutomodMessage } from '../services/automodService.js';
import { handlePremiumNaturalLanguage } from '../services/premiumService.js';
import { handleMessageSecurity } from '../services/securityService.js';
import { handlePrefixMessage } from '../core/prefix.js';
export const event = {
    name: Events.MessageCreate,
    async execute(client, message) {
        if (!message.guild || message.author.bot)
            return;
        // 1. Track member message counts for giveaway requirements
        incrementMessageCount(message.guild.id, message.author.id);
        // 2. Security (Mass Mention & Anti-Spam)
        if (await handleMessageSecurity(message))
            return;
        // 3. Automod (Invite Filter & Multilingual Bad Word Filter)
        if (await handleAutomodMessage(message))
            return;
        // 4. AFK System
        const authorAfk = getAfk(message.guild.id, message.author.id);
        if (authorAfk) {
            clearAfk(message.guild.id, message.author.id);
            const notice = await message.reply(`Welcome back <@${message.author.id}>! I removed your AFK status.`).catch(() => null);
            if (notice)
                setTimeout(() => notice.delete().catch(() => null), 5000);
        }
        for (const [, user] of message.mentions.users) {
            if (user.id === message.author.id || user.bot)
                continue;
            const targetAfk = getAfk(message.guild.id, user.id);
            if (targetAfk) {
                await message.reply(`💤 **${user.username}** is currently AFK: ${targetAfk.reason} (<t:${Math.floor(targetAfk.since / 1000)}:R>)`).catch(() => null);
                break;
            }
        }
        // 5. Sticky Messages
        const sticky = getStickyMessage(message.channel.id);
        if (sticky && message.channel.isTextBased()) {
            const ch = message.channel;
            if (sticky.lastMessageId) {
                await ch.messages.delete(sticky.lastMessageId).catch(() => null);
            }
            const newSticky = await ch.send({ content: `📌 **Sticky:** ${sticky.content}` }).catch(() => null);
            if (newSticky)
                updateStickyLastId(ch.id, newSticky.id);
        }
        // 6. Prefix commands (every slash command works with the server prefix; optional no-prefix mode)
        if (await handlePrefixMessage(client, message))
            return;
        // 7. Dedicated AI Channel
        if (await handleAiChannelMessage(message))
            return;
        // 8. Premium Natural-Language Command Execution
        await handlePremiumNaturalLanguage(message);
    },
};
