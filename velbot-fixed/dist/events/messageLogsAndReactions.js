import { ChannelType, Events, } from 'discord.js';
import { getRoleMenuByMessage, isTempVoice, registerTempVoice, unregisterTempVoice, } from '../database/repositories/engagementRepo.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { dispatchGuildLog } from '../utils/logger.js';
import { botCanManageRole } from '../utils/permissions.js';
import { createCyberEmbed } from '../utils/responder.js';
const starboardPosted = new Set();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const messageAndEngagementEvents = [
    {
        name: Events.MessageDelete,
        async execute(_c, message) {
            if (!message.guild || message.author?.bot)
                return;
            await dispatchGuildLog(message.guild, 'messages', {
                title: 'Message Deleted',
                description: `Message by ${message.author ? `<@${message.author.id}>` : 'Unknown'} deleted in <#${message.channelId}>.\n**Content:** ${message.content ? message.content.slice(0, 1000) : '[Unavailable / Attachment]'}`,
                tone: 'warning',
            });
        },
    },
    {
        name: Events.MessageUpdate,
        async execute(_c, oldMsg, newMsg) {
            if (!newMsg.guild || newMsg.author?.bot)
                return;
            if (oldMsg.content === newMsg.content)
                return;
            await dispatchGuildLog(newMsg.guild, 'messages', {
                title: 'Message Edited',
                description: `<@${newMsg.author?.id}> edited a message in <#${newMsg.channelId}>.\n**Before:** ${(oldMsg.content || '[Unknown]').slice(0, 400)}\n**After:** ${(newMsg.content || '[Empty]').slice(0, 400)}`,
                tone: 'info',
            });
        },
    },
    {
        name: Events.MessageReactionAdd,
        async execute(_c, reaction, user) {
            if (user.bot)
                return;
            if (reaction.partial)
                await reaction.fetch().catch(() => null);
            const msg = reaction.message;
            if (!msg.guild)
                return;
            // 1. Reaction Roles
            const menu = getRoleMenuByMessage(msg.id);
            if (menu && menu.type === 'reaction') {
                const emojiStr = reaction.emoji.id ? `<:${reaction.emoji.name}:${reaction.emoji.id}>` : reaction.emoji.name;
                const item = menu.items.find((i) => i.emoji === emojiStr || i.emoji === reaction.emoji.name);
                if (item) {
                    const member = await msg.guild.members.fetch(user.id).catch(() => null);
                    const role = msg.guild.roles.cache.get(item.roleId);
                    if (member && role && botCanManageRole(msg.guild.members.me, role).ok) {
                        await member.roles.add(role).catch(() => null);
                    }
                }
            }
            // 2. Starboard
            const cfg = getGuildConfig(msg.guild.id).starboardConfig;
            if (cfg.enabled && cfg.channelId && reaction.emoji.name === cfg.emoji) {
                if ((reaction.count ?? 0) >= cfg.threshold && !starboardPosted.has(msg.id)) {
                    starboardPosted.add(msg.id);
                    const starCh = msg.guild.channels.cache.get(cfg.channelId);
                    if (starCh?.isTextBased()) {
                        const fullMsg = msg.partial ? await msg.fetch().catch(() => null) : msg;
                        if (fullMsg) {
                            const embed = createCyberEmbed(`${cfg.emoji} ${reaction.count} — #${fullMsg.channel.name}`, fullMsg.content || '[Attachment]', 'warning')
                                .setAuthor({ name: fullMsg.author.tag, iconURL: fullMsg.author.displayAvatarURL() })
                                .addFields({ name: 'Jump', value: `[Go to Message](${fullMsg.url})` });
                            const img = fullMsg.attachments.first()?.url;
                            if (img)
                                embed.setImage(img);
                            await starCh.send({ embeds: [embed] }).catch(() => null);
                        }
                    }
                }
            }
        },
    },
    {
        name: Events.MessageReactionRemove,
        async execute(_c, reaction, user) {
            if (user.bot)
                return;
            if (reaction.partial)
                await reaction.fetch().catch(() => null);
            const msg = reaction.message;
            if (!msg.guild)
                return;
            const menu = getRoleMenuByMessage(msg.id);
            if (menu && menu.type === 'reaction') {
                const emojiStr = reaction.emoji.id ? `<:${reaction.emoji.name}:${reaction.emoji.id}>` : reaction.emoji.name;
                const item = menu.items.find((i) => i.emoji === emojiStr || i.emoji === reaction.emoji.name);
                if (item) {
                    const member = await msg.guild.members.fetch(user.id).catch(() => null);
                    const role = msg.guild.roles.cache.get(item.roleId);
                    if (member && role && botCanManageRole(msg.guild.members.me, role).ok) {
                        await member.roles.remove(role).catch(() => null);
                    }
                }
            }
        },
    },
    {
        name: Events.VoiceStateUpdate,
        async execute(_c, oldState, newState) {
            const guild = newState.guild || oldState.guild;
            const cfg = getGuildConfig(guild.id).tempvoiceConfig;
            // Join-to-Create Temp Voice
            if (cfg.enabled && cfg.lobbyChannelId && newState.channelId === cfg.lobbyChannelId && newState.member) {
                const name = (cfg.nameTemplate || "{user}'s VC").replace(/\{user\}/g, newState.member.displayName);
                const vc = await guild.channels
                    .create({
                    name: name.slice(0, 90),
                    type: ChannelType.GuildVoice,
                    parent: cfg.categoryId || newState.channel?.parentId || undefined,
                    reason: 'Veltrix Temp Voice',
                })
                    .catch(() => null);
                if (vc) {
                    registerTempVoice(vc.id, guild.id, newState.member.id);
                    await newState.member.voice.setChannel(vc).catch(() => null);
                }
            }
            // Delete empty Temp Voice
            if (oldState.channelId && oldState.channel && isTempVoice(oldState.channelId)) {
                if (oldState.channel.members.size === 0) {
                    unregisterTempVoice(oldState.channelId);
                    await oldState.channel.delete('Veltrix Temp Voice empty').catch(() => null);
                }
            }
            // Voice Activity Log
            if (oldState.channelId !== newState.channelId && newState.member) {
                const desc = !oldState.channelId
                    ? `<@${newState.member.id}> joined <#${newState.channelId}>.`
                    : !newState.channelId
                        ? `<@${newState.member.id}> left <#${oldState.channelId}>.`
                        : `<@${newState.member.id}> moved from <#${oldState.channelId}> to <#${newState.channelId}>.`;
                await dispatchGuildLog(guild, 'voice', { title: 'Voice State Changed', description: desc, tone: 'info' });
            }
        },
    },
];
//# sourceMappingURL=messageLogsAndReactions.js.map