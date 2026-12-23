import { AuditLogEvent, Events } from 'discord.js';
import { handleAuditAction, handleDangerousRoleGrant, handleRolePermissionEscalation, handleWebhookSecurity, snapshotChannel, snapshotRole, } from '../services/securityService.js';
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
            await handleAuditAction(channel.guild, AuditLogEvent.ChannelCreate, 'ChannelCreate', 1, channel.id, {
                created: { kind: 'channel', id: channel.id },
            });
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
            await handleAuditAction(gCh.guild, AuditLogEvent.ChannelDelete, 'ChannelDelete', 2, gCh.id, {
                snapshot: snapshotChannel(gCh),
            });
        },
    },
    {
        name: Events.ChannelUpdate,
        async execute(_c, oldCh, newCh) {
            if (!('guild' in newCh) || !('guild' in oldCh))
                return;
            const gCh = newCh;
            const before = oldCh;
            // Reordering channels fires an update for every channel: only react to real changes.
            const overwriteKey = (c) => [...c.permissionOverwrites.cache.values()].map((o) => `${o.id}:${o.allow.bitfield}:${o.deny.bitfield}`).sort().join('|');
            if (overwriteKey(before) !== overwriteKey(gCh)) {
                await handleAuditAction(gCh.guild, AuditLogEvent.ChannelOverwriteUpdate, 'ChannelUpdate', 1, gCh.id);
            }
            else if (before.name !== gCh.name) {
                await handleAuditAction(gCh.guild, AuditLogEvent.ChannelUpdate, 'ChannelUpdate', 1, gCh.id);
            }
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
            await handleAuditAction(role.guild, AuditLogEvent.RoleCreate, 'RoleCreate', 1, role.id, {
                created: { kind: 'role', id: role.id },
            });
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
            await handleAuditAction(role.guild, AuditLogEvent.RoleDelete, 'RoleDelete', 2, role.id, {
                snapshot: snapshotRole(role),
            });
        },
    },
    {
        name: Events.GuildRoleUpdate,
        async execute(_c, oldRole, newRole) {
            await handleRolePermissionEscalation(oldRole, newRole);
            // Position-only changes (drag & drop reordering) are not destructive.
            if (oldRole.permissions.bitfield !== newRole.permissions.bitfield || oldRole.name !== newRole.name) {
                await handleAuditAction(newRole.guild, AuditLogEvent.RoleUpdate, 'RoleUpdate', 1, newRole.id);
            }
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
    {
        name: Events.GuildMemberUpdate,
        async execute(_c, oldMember, newMember) {
            await handleDangerousRoleGrant(oldMember, newMember);
        },
    },
];
