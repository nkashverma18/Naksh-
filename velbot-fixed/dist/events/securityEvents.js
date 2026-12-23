import { AuditLogEvent, Events } from 'discord.js';
import { handleAuditAction, handleWebhookSecurity } from '../services/securityService.js';
import { dispatchGuildLog } from '../utils/logger.js';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const securityEvents = [
    {
        name: Events.ChannelCreate,
        async execute(_c, channel) {
            await dispatchGuildLog(channel.guild, 'channels', {
                title: 'Channel Created',
                description: `Created <#${channel.id}> (**${channel.name}**).`,
                tone: 'info',
            });
            await handleAuditAction(channel.guild, AuditLogEvent.ChannelCreate, 'ChannelCreate', 1, channel.id);
        },
    },
    {
        name: Events.ChannelDelete,
        async execute(_c, channel) {
            if (!('guild' in channel))
                return;
            const gCh = channel;
            await dispatchGuildLog(gCh.guild, 'channels', {
                title: 'Channel Deleted',
                description: `Deleted **#${gCh.name}** (\`${gCh.id}\`).`,
                tone: 'danger',
            });
            await handleAuditAction(gCh.guild, AuditLogEvent.ChannelDelete, 'ChannelDelete', 2, gCh.id);
        },
    },
    {
        name: Events.ChannelUpdate,
        async execute(_c, _oldCh, newCh) {
            if (!('guild' in newCh))
                return;
            const gCh = newCh;
            await handleAuditAction(gCh.guild, AuditLogEvent.ChannelOverwriteUpdate, 'ChannelUpdate', 1, gCh.id);
        },
    },
    {
        name: Events.GuildRoleCreate,
        async execute(_c, role) {
            await dispatchGuildLog(role.guild, 'roles', {
                title: 'Role Created',
                description: `Created role <@&${role.id}> (**${role.name}**).`,
                tone: 'info',
            });
            await handleAuditAction(role.guild, AuditLogEvent.RoleCreate, 'RoleCreate', 1, role.id);
        },
    },
    {
        name: Events.GuildRoleDelete,
        async execute(_c, role) {
            await dispatchGuildLog(role.guild, 'roles', {
                title: 'Role Deleted',
                description: `Deleted role **${role.name}** (\`${role.id}\`).`,
                tone: 'danger',
            });
            await handleAuditAction(role.guild, AuditLogEvent.RoleDelete, 'RoleDelete', 2, role.id);
        },
    },
    {
        name: Events.GuildRoleUpdate,
        async execute(_c, _oldRole, newRole) {
            await handleAuditAction(newRole.guild, AuditLogEvent.RoleUpdate, 'RoleUpdate', 1, newRole.id);
        },
    },
    {
        name: Events.GuildBanAdd,
        async execute(_c, ban) {
            await dispatchGuildLog(ban.guild, 'moderation', {
                title: 'Member Banned',
                description: `<@${ban.user.id}> (\`${ban.user.tag}\`) was banned.`,
                tone: 'danger',
            });
            await handleAuditAction(ban.guild, AuditLogEvent.MemberBanAdd, 'MemberBanAdd', 2, ban.user.id);
        },
    },
    {
        name: Events.GuildBanRemove,
        async execute(_c, ban) {
            await dispatchGuildLog(ban.guild, 'moderation', {
                title: 'Member Unbanned',
                description: `<@${ban.user.id}> (\`${ban.user.tag}\`) was unbanned.`,
                tone: 'success',
            });
        },
    },
    {
        name: Events.WebhooksUpdate,
        async execute(_c, channel) {
            await dispatchGuildLog(channel.guild, 'webhooks', {
                title: 'Webhook Updated',
                description: `Webhook configuration changed in <#${channel.id}>.`,
                tone: 'warning',
            });
            await handleWebhookSecurity(channel.guild, channel.id);
        },
    },
    {
        name: Events.GuildEmojiDelete,
        async execute(_c, emoji) {
            await handleAuditAction(emoji.guild, AuditLogEvent.EmojiDelete, 'EmojiDelete', 1, emoji.id);
        },
    },
    {
        name: Events.GuildStickerDelete,
        async execute(_c, sticker) {
            if (sticker.guild) {
                await handleAuditAction(sticker.guild, AuditLogEvent.StickerDelete, 'StickerDelete', 1, sticker.id);
            }
        },
    },
];
//# sourceMappingURL=securityEvents.js.map