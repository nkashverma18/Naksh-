import { AuditLogEvent, Events, GuildBan, GuildChannel, GuildMember, NonThreadGuildBasedChannel, PartialGuildMember, Role } from 'discord.js';
import type { VeltrixEvent } from '../core/types.js';
import {
  handleAuditAction,
  handleDangerousRoleGrant,
  handleRolePermissionEscalation,
  handleWebhookSecurity,
  snapshotChannel,
  snapshotRole,
} from '../services/securityService.js';
import { dispatchGuildLog } from '../utils/logger.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const securityEvents: VeltrixEvent<any>[] = [
  {
    name: Events.ChannelCreate,
    async execute(_c, channel: NonThreadGuildBasedChannel) {
      await dispatchGuildLog(channel.guild, 'channels', {
        title: 'Channel Created',
        description: `Created <#${channel.id}> (**${channel.name}**).`,
        tone: 'info',
      });
      await handleAuditAction(channel.guild, AuditLogEvent.ChannelCreate, 'ChannelCreate', 1, channel.id, {
        created: { kind: 'channel', id: channel.id },
      });
    },
  } as VeltrixEvent<Events.ChannelCreate>,

  {
    name: Events.ChannelDelete,
    async execute(_c, channel) {
      if (!('guild' in channel)) return;
      const gCh = channel as GuildChannel;
      await dispatchGuildLog(gCh.guild, 'channels', {
        title: 'Channel Deleted',
        description: `Deleted **#${gCh.name}** (\`${gCh.id}\`).`,
        tone: 'danger',
      });
      await handleAuditAction(gCh.guild, AuditLogEvent.ChannelDelete, 'ChannelDelete', 2, gCh.id, {
        snapshot: snapshotChannel(gCh),
      });
    },
  } as VeltrixEvent<Events.ChannelDelete>,

  {
    name: Events.ChannelUpdate,
    async execute(_c, oldCh, newCh) {
      if (!('guild' in newCh) || !('guild' in oldCh)) return;
      const gCh = newCh as GuildChannel;
      const before = oldCh as GuildChannel;
      // Reordering channels fires an update for every channel: only react to real changes.
      const overwriteKey = (c: GuildChannel) =>
        [...c.permissionOverwrites.cache.values()].map((o) => `${o.id}:${o.allow.bitfield}:${o.deny.bitfield}`).sort().join('|');
      if (overwriteKey(before) !== overwriteKey(gCh)) {
        await handleAuditAction(gCh.guild, AuditLogEvent.ChannelOverwriteUpdate, 'ChannelUpdate', 1, gCh.id);
      } else if (before.name !== gCh.name) {
        await handleAuditAction(gCh.guild, AuditLogEvent.ChannelUpdate, 'ChannelUpdate', 1, gCh.id);
      }
    },
  } as VeltrixEvent<Events.ChannelUpdate>,

  {
    name: Events.GuildRoleCreate,
    async execute(_c, role: Role) {
      await dispatchGuildLog(role.guild, 'roles', {
        title: 'Role Created',
        description: `Created role <@&${role.id}> (**${role.name}**).`,
        tone: 'info',
      });
      await handleAuditAction(role.guild, AuditLogEvent.RoleCreate, 'RoleCreate', 1, role.id, {
        created: { kind: 'role', id: role.id },
      });
    },
  } as VeltrixEvent<Events.GuildRoleCreate>,

  {
    name: Events.GuildRoleDelete,
    async execute(_c, role: Role) {
      await dispatchGuildLog(role.guild, 'roles', {
        title: 'Role Deleted',
        description: `Deleted role **${role.name}** (\`${role.id}\`).`,
        tone: 'danger',
      });
      await handleAuditAction(role.guild, AuditLogEvent.RoleDelete, 'RoleDelete', 2, role.id, {
        snapshot: snapshotRole(role),
      });
    },
  } as VeltrixEvent<Events.GuildRoleDelete>,

  {
    name: Events.GuildRoleUpdate,
    async execute(_c, oldRole: Role, newRole: Role) {
      await handleRolePermissionEscalation(oldRole, newRole);
      // Position-only changes (drag & drop reordering) are not destructive.
      if (oldRole.permissions.bitfield !== newRole.permissions.bitfield || oldRole.name !== newRole.name) {
        await handleAuditAction(newRole.guild, AuditLogEvent.RoleUpdate, 'RoleUpdate', 1, newRole.id);
      }
    },
  } as VeltrixEvent<Events.GuildRoleUpdate>,

  {
    name: Events.GuildBanAdd,
    async execute(_c, ban: GuildBan) {
      await dispatchGuildLog(ban.guild, 'moderation', {
        title: 'Member Banned',
        description: `<@${ban.user.id}> (\`${ban.user.tag}\`) was banned.`,
        tone: 'danger',
      });
      await handleAuditAction(ban.guild, AuditLogEvent.MemberBanAdd, 'MemberBanAdd', 2, ban.user.id);
    },
  } as VeltrixEvent<Events.GuildBanAdd>,

  {
    name: Events.GuildBanRemove,
    async execute(_c, ban: GuildBan) {
      await dispatchGuildLog(ban.guild, 'moderation', {
        title: 'Member Unbanned',
        description: `<@${ban.user.id}> (\`${ban.user.tag}\`) was unbanned.`,
        tone: 'success',
      });
    },
  } as VeltrixEvent<Events.GuildBanRemove>,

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
  } as VeltrixEvent<Events.WebhooksUpdate>,

  {
    name: Events.GuildEmojiDelete,
    async execute(_c, emoji) {
      await handleAuditAction(emoji.guild, AuditLogEvent.EmojiDelete, 'EmojiDelete', 1, emoji.id);
    },
  } as VeltrixEvent<Events.GuildEmojiDelete>,

  {
    name: Events.GuildStickerDelete,
    async execute(_c, sticker) {
      if (sticker.guild) {
        await handleAuditAction(sticker.guild, AuditLogEvent.StickerDelete, 'StickerDelete', 1, sticker.id);
      }
    },
  } as VeltrixEvent<Events.GuildStickerDelete>,

  {
    name: Events.GuildMemberUpdate,
    async execute(_c, oldMember: GuildMember | PartialGuildMember, newMember: GuildMember) {
      await handleDangerousRoleGrant(oldMember, newMember);
    },
  } as VeltrixEvent<Events.GuildMemberUpdate>,
];
