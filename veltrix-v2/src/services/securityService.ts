import {
  AuditLogEvent,
  ChannelType,
  Guild,
  GuildMember,
  Message,
  PermissionFlagsBits,
  TextChannel,
  type GuildAuditLogsEntry,
  type GuildChannel,
  type PartialGuildMember,
  type Role,
  type User,
} from 'discord.js';
import { DANGEROUS_BOT_PERMISSIONS } from '../config/constants.js';
import { getGuildConfig, updateGuildConfig } from '../database/repositories/guildConfigRepo.js';
import {
  getSecurityConfig,
  isBotApproved,
  isWhitelisted,
  recordSecurityIncident,
} from '../database/repositories/securityRepo.js';
import { dispatchGuildLog, logger } from '../utils/logger.js';
import { createCyberEmbed } from '../utils/responder.js';

// In-memory sliding windows (keyed by guildId or guildId:userId)
const joinTimestamps = new Map<string, number[]>();
const botJoinTimestamps = new Map<string, number[]>();
const nukeActions = new Map<string, Array<{ ts: number; weight: number; action: string }>>();
const webhookEvents = new Map<string, number[]>();
const spamBuffer = new Map<string, Array<{ ts: number; hash: string }>>();
const lockdownCooldown = new Set<string>();

function pruneWindow(arr: number[], windowMs: number, now: number): number[] {
  return arr.filter((t) => now - t <= windowMs);
}

async function notifyOwnerAndSecurity(
  guild: Guild,
  title: string,
  description: string,
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  fields: Array<{ name: string; value: string; inline?: boolean }> = [],
): Promise<void> {
  const tone = severity === 'CRITICAL' || severity === 'HIGH' ? 'danger' : 'warning';
  const embed = createCyberEmbed(`🛡️ ${title}`, description, tone);
  embed.addFields([{ name: 'Severity', value: severity, inline: true }, ...fields]);

  await dispatchGuildLog(guild, 'security', { title, description, embed });

  if (severity === 'HIGH' || severity === 'CRITICAL') {
    const owner = await guild.fetchOwner().catch(() => null);
    if (owner) {
      await owner.send({ embeds: [embed] }).catch(() => null);
    }
  }
}

export async function handleMemberJoinSecurity(member: GuildMember): Promise<void> {
  const { guild } = member;
  const cfg = getSecurityConfig(guild.id);
  const now = Date.now();

  // 1. Anti-Bot Inspection
  if (member.user.bot && cfg.antiBotEnabled) {
    const approved = isBotApproved(guild.id, member.id);
    if (!approved) {
      const dangerous = DANGEROUS_BOT_PERMISSIONS.filter((p) =>
        member.permissions.has(PermissionFlagsBits[p]),
      );
      const botJoins = pruneWindow(botJoinTimestamps.get(guild.id) ?? [], cfg.raidWindowSeconds * 1000, now);
      botJoins.push(now);
      botJoinTimestamps.set(guild.id, botJoins);

      let actionTaken = 'Flagged for admin review';
      if (cfg.antiBotPolicy === 'kick_unapproved' && member.kickable) {
        await member.kick('Veltrix Anti-Bot: Unapproved bot joined').catch(() => null);
        actionTaken = 'Kicked unapproved bot';
      } else if (cfg.antiBotPolicy === 'quarantine' && member.manageable) {
        await member.roles.set([], 'Veltrix Anti-Bot: Quarantined unapproved bot').catch(() => null);
        actionTaken = 'Stripped roles (quarantined)';
      }

      recordSecurityIncident(guild.id, 'ANTI_BOT', dangerous.length > 0 ? 'HIGH' : 'MEDIUM', actionTaken, member.id, member.id, {
        dangerousPermissions: dangerous,
        policy: cfg.antiBotPolicy,
      });

      await notifyOwnerAndSecurity(
        guild,
        'Unapproved Bot Detected',
        `Bot **${member.user.tag}** (\`${member.id}\`) joined the server.`,
        dangerous.length > 0 ? 'HIGH' : 'MEDIUM',
        [
          { name: 'Dangerous Perms', value: dangerous.length > 0 ? dangerous.join(', ') : 'None detected', inline: true },
          { name: 'Action Taken', value: actionTaken, inline: true },
        ],
      );

      if (cfg.antiRaidEnabled && botJoins.length >= cfg.raidBotBurstThreshold) {
        await triggerEmergencyLockdown(guild, 'SYSTEM_ANTI_RAID', `Coordinated bot join burst (${botJoins.length} bots in ${cfg.raidWindowSeconds}s)`);
      }
      return;
    }
  }

  // 2. Anti-Raid Join Burst
  if (cfg.antiRaidEnabled) {
    const joins = pruneWindow(joinTimestamps.get(guild.id) ?? [], cfg.raidWindowSeconds * 1000, now);
    joins.push(now);
    joinTimestamps.set(guild.id, joins);

    if (joins.length >= cfg.raidJoinThreshold && !lockdownCooldown.has(guild.id)) {
      lockdownCooldown.add(guild.id);
      setTimeout(() => lockdownCooldown.delete(guild.id), 60_000);

      recordSecurityIncident(guild.id, 'ANTI_RAID', 'CRITICAL', 'Triggered Emergency Lockdown', null, member.id, {
        joinCount: joins.length,
        windowSeconds: cfg.raidWindowSeconds,
      });
      await triggerEmergencyLockdown(
        guild,
        'SYSTEM_ANTI_RAID',
        `Join burst detected: ${joins.length} members joined within ${cfg.raidWindowSeconds}s.`,
      );
    }
  }

  // 3. Suspicious Account Detection
  if (cfg.suspiciousAccountEnabled && !member.user.bot) {
    const accountAgeDays = (now - member.user.createdTimestamp) / 86_400_000;
    const isNew = accountAgeDays < cfg.minAccountAgeDays;
    const recentJoins = (joinTimestamps.get(guild.id) ?? []).length;
    const highRisk = isNew && (recentJoins >= Math.ceil(cfg.raidJoinThreshold / 2) || accountAgeDays < 1);

    if (isNew) {
      const severity = highRisk ? 'HIGH' : 'LOW';
      recordSecurityIncident(guild.id, 'SUSPICIOUS_ACCOUNT', severity, 'Flagged new account', member.id, member.id, {
        accountAgeDays: Number(accountAgeDays.toFixed(2)),
        riskLevel: cfg.suspiciousRiskLevel,
      });
      await notifyOwnerAndSecurity(
        guild,
        'Suspicious Account Joined',
        `Member <@${member.id}> (\`${member.user.tag}\`) has a newly created account.`,
        severity,
        [
          { name: 'Account Age', value: `${accountAgeDays.toFixed(1)} days`, inline: true },
          { name: 'Configured Threshold', value: `${cfg.minAccountAgeDays} days`, inline: true },
        ],
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Anti-Nuke core
// ---------------------------------------------------------------------------

// Permissions that let someone take over a server. Handing these out or adding
// them to an existing role is treated as an attack unless the actor is trusted.
const TAKEOVER_PERMS = [PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageRoles];

type DamageSnapshot =
  | {
      kind: 'channel';
      id: string;
      name: string;
      type: number;
      parentId: string | null;
      position: number;
      topic: string | null;
      nsfw: boolean;
      rateLimitPerUser: number;
      bitrate: number | null;
      userLimit: number | null;
      overwrites: Array<{ id: string; type: number; allow: bigint; deny: bigint }>;
    }
  | { kind: 'role'; id: string; name: string; color: number; hoist: boolean; mentionable: boolean; permissions: bigint; position: number };

interface ActorDamage {
  ts: number;
  deleted: DamageSnapshot[];
  created: Array<{ kind: 'channel' | 'role'; id: string }>;
}

const actorDamage = new Map<string, ActorDamage>();
const punishedActors = new Map<string, number>();
const auditCache = new Map<string, { at: number; promise: Promise<GuildAuditLogsEntry[]> }>();
const consumedEntries = new Map<string, number>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function snapshotChannel(channel: GuildChannel): DamageSnapshot {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = channel as any;
  return {
    kind: 'channel',
    id: channel.id,
    name: channel.name,
    type: channel.type,
    parentId: c.parentId ?? null,
    position: c.rawPosition ?? 0,
    topic: c.topic ?? null,
    nsfw: Boolean(c.nsfw),
    rateLimitPerUser: Number(c.rateLimitPerUser ?? 0),
    bitrate: c.bitrate ?? null,
    userLimit: c.userLimit ?? null,
    overwrites: [...(c.permissionOverwrites?.cache?.values() ?? [])].map((o: { id: string; type: number; allow: { bitfield: bigint }; deny: { bitfield: bigint } }) => ({
      id: o.id,
      type: o.type,
      allow: o.allow.bitfield,
      deny: o.deny.bitfield,
    })),
  };
}

export function snapshotRole(role: Role): DamageSnapshot {
  return {
    kind: 'role',
    id: role.id,
    name: role.name,
    color: role.color,
    hoist: role.hoist,
    mentionable: role.mentionable,
    permissions: role.permissions.bitfield,
    position: role.position,
  };
}

/**
 * Finds who performed an action. Audit-log requests are shared between events
 * that arrive close together (a real nuke produces dozens per second) and every
 * audit entry can only be attributed once.
 */
async function findAuditEntry(
  guild: Guild,
  type: AuditLogEvent,
  targetId: string | null,
  matchTarget: boolean,
): Promise<GuildAuditLogsEntry | null> {
  const key = `${guild.id}:${type}`;
  const now = Date.now();
  let hit = auditCache.get(key);
  if (!hit || now - hit.at > 500) {
    const promise = (async () => {
      await sleep(700); // let Discord write the entry
      const logs = await guild.fetchAuditLogs({ type, limit: 25 }).catch((err) => {
        logger.debug(`Audit log fetch failed for ${guild.id}/${AuditLogEvent[type]}:`, err);
        return null;
      });
      return logs ? [...logs.entries.values()] : [];
    })();
    hit = { at: now, promise };
    auditCache.set(key, hit);
    if (auditCache.size > 200) {
      for (const [k, v] of auditCache) if (now - v.at > 10_000) auditCache.delete(k);
    }
  }

  const entries = await hit.promise;
  const t = Date.now();
  for (const [id, ts] of consumedEntries) if (t - ts > 60_000) consumedEntries.delete(id);

  const entry = entries.find(
    (e) =>
      t - e.createdTimestamp < 15_000 &&
      !consumedEntries.has(e.id) &&
      (!matchTarget || !targetId || e.targetId === targetId),
  );
  if (entry) consumedEntries.set(entry.id, t);
  return entry ?? null;
}

/** Applies the guild's configured punishment to a dangerous actor. Returns a description of what happened. */
async function respondToThreat(guild: Guild, actor: User, label: string): Promise<string> {
  const cfg = getSecurityConfig(guild.id);
  const botMember = guild.members.me;
  const actorMember = await guild.members.fetch(actor.id).catch(() => null);
  let actionTaken = 'Alerted owner & security staff (insufficient hierarchy/permissions to punish)';
  if (!actorMember || !botMember) return actionTaken;

  if (actor.bot && cfg.nukePunishment === 'kick_bot_and_strip' && actorMember.kickable) {
    await actorMember.kick(`Veltrix Anti-Nuke: ${label}`).catch(() => null);
    actionTaken = 'Kicked suspicious bot';
  } else if (cfg.nukePunishment === 'ban_actor' && actorMember.bannable) {
    await actorMember.ban({ reason: `Veltrix Anti-Nuke: ${label}` }).catch(() => null);
    actionTaken = 'Banned destructive actor';
  } else if (actorMember.manageable) {
    const removable = actorMember.roles.cache.filter(
      (r) => !r.managed && r.id !== guild.id && r.position < botMember.roles.highest.position,
    );
    if (removable.size > 0) {
      await actorMember.roles.remove(removable, `Veltrix Anti-Nuke: ${label}`).catch(() => null);
      actionTaken = `Stripped ${removable.size} role(s)`;
    }
  }
  punishedActors.set(`${guild.id}:${actor.id}`, Date.now());
  return actionTaken;
}

/** Rolls back damage by an attacker: deletes what they created and rebuilds what they deleted. */
async function revertDamage(guild: Guild, damage: ActorDamage): Promise<string> {
  const created = damage.created.splice(0);
  const deleted = damage.deleted.splice(0);
  let removed = 0;
  let restored = 0;
  const idMap = new Map<string, string>();

  try {
    for (const c of created.slice(0, 50)) {
      const obj = c.kind === 'channel' ? guild.channels.cache.get(c.id) : guild.roles.cache.get(c.id);
      if (obj && 'deletable' in obj && obj.deletable) {
        const ok = await obj.delete('Veltrix Anti-Nuke: removing object created by attacker').then(() => true).catch(() => false);
        if (ok) removed++;
      }
    }

    for (const d of deleted.filter((x) => x.kind === 'role').slice(0, 50)) {
      if (d.kind !== 'role') continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const opts: any = { name: d.name, color: d.color, hoist: d.hoist, mentionable: d.mentionable, permissions: d.permissions, reason: 'Veltrix Anti-Nuke: restoring deleted role' };
      const role = await guild.roles.create(opts).catch(() => null);
      if (role) {
        idMap.set(d.id, role.id);
        restored++;
      }
    }

    const channels = deleted
      .filter((x): x is Extract<DamageSnapshot, { kind: 'channel' }> => x.kind === 'channel')
      .sort((a, b) => Number(b.type === ChannelType.GuildCategory) - Number(a.type === ChannelType.GuildCategory) || a.position - b.position)
      .slice(0, 50);
    for (const d of channels) {
      const parent = d.parentId ? idMap.get(d.parentId) ?? (guild.channels.cache.has(d.parentId) ? d.parentId : undefined) : undefined;
      const overwrites = d.overwrites
        .map((o) => ({ ...o, id: idMap.get(o.id) ?? o.id }))
        .filter((o) => guild.roles.cache.has(o.id) || guild.members.cache.has(o.id));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const opts: any = {
        name: d.name,
        type: d.type,
        parent,
        topic: d.topic ?? undefined,
        nsfw: d.nsfw,
        rateLimitPerUser: d.rateLimitPerUser,
        bitrate: d.bitrate ?? undefined,
        userLimit: d.userLimit ?? undefined,
        permissionOverwrites: overwrites,
        reason: 'Veltrix Anti-Nuke: restoring deleted channel',
      };
      const ch = await guild.channels.create(opts).catch(() => null);
      if (ch) {
        idMap.set(d.id, ch.id);
        restored++;
      }
    }
  } catch (err) {
    logger.error('Anti-nuke revert failed:', err);
  }

  const parts: string[] = [];
  if (removed) parts.push(`removed ${removed} attacker-created object(s)`);
  if (restored) parts.push(`restored ${restored} deleted channel/role(s)`);
  return parts.length > 0 ? parts.join(', ') : 'nothing to restore';
}

function getDamage(key: string): ActorDamage {
  const now = Date.now();
  let d = actorDamage.get(key);
  if (!d || now - d.ts > 5 * 60_000) {
    d = { ts: now, deleted: [], created: [] };
    actorDamage.set(key, d);
  }
  d.ts = now;
  if (actorDamage.size > 200) {
    for (const [k, v] of actorDamage) if (now - v.ts > 5 * 60_000) actorDamage.delete(k);
  }
  return d;
}

/** Resolves the actor behind an action and applies the standard exemptions. */
async function resolveActor(
  guild: Guild,
  type: AuditLogEvent,
  targetId: string | null,
  matchTarget: boolean,
  label: string,
): Promise<User | null> {
  const botMember = guild.members.me;
  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) return null;
  const entry = await findAuditEntry(guild, type, targetId, matchTarget);
  const actor = entry?.executor;
  if (!actor) return null;
  // Never punish Veltrix itself or the actual server owner
  if (actor.id === botMember.id || actor.id === guild.ownerId) return null;
  if (isWhitelisted(guild.id, actor.id)) {
    await dispatchGuildLog(guild, 'security', {
      title: 'Whitelisted Admin Action',
      description: `Whitelisted user <@${actor.id}> performed **${label}**.`,
      tone: 'info',
    });
    return null;
  }
  return actor;
}

export interface AuditActionOptions {
  /** Match the audit entry's target to targetId (default true). Webhook events cannot be matched by channel. */
  matchTarget?: boolean;
  snapshot?: DamageSnapshot;
  created?: { kind: 'channel' | 'role'; id: string };
}

export async function handleAuditAction(
  guild: Guild,
  auditType: AuditLogEvent,
  actionLabel: string,
  weight = 1,
  targetId: string | null = null,
  options: AuditActionOptions = {},
): Promise<void> {
  const cfg = getSecurityConfig(guild.id);
  if (!cfg.antiNukeEnabled) return;

  const actor = await resolveActor(guild, auditType, targetId, options.matchTarget ?? true, actionLabel);
  if (!actor) return;

  const key = `${guild.id}:${actor.id}`;
  const damage = getDamage(key);
  if (options.snapshot) damage.deleted.push(options.snapshot);
  if (options.created) damage.created.push(options.created);

  // Already punished moments ago: events from the same attack are still arriving. Just undo them.
  const punishedAt = punishedActors.get(key);
  if (punishedAt && Date.now() - punishedAt < 120_000) {
    if (cfg.antiNukeRestore) await revertDamage(guild, damage);
    return;
  }

  const now = Date.now();
  const windowMs = cfg.nukeWindowSeconds * 1000;
  const recent = (nukeActions.get(key) ?? []).filter((a) => now - a.ts <= windowMs);
  recent.push({ ts: now, weight, action: actionLabel });
  nukeActions.set(key, recent);

  const totalScore = recent.reduce((acc, item) => acc + item.weight, 0);
  const channelDeletes = recent.filter((a) => a.action === 'ChannelDelete').length;
  const triggered = totalScore >= cfg.nukeActionThreshold || channelDeletes >= cfg.nukeChannelDeleteThreshold;
  if (!triggered) return;

  nukeActions.delete(key);
  const actionTaken = await respondToThreat(guild, actor, `Rapid destructive activity (${actionLabel})`);
  const restoreSummary = cfg.antiNukeRestore ? await revertDamage(guild, damage) : 'restore disabled';

  recordSecurityIncident(guild.id, 'ANTI_NUKE', 'CRITICAL', actionTaken, actor.id, targetId, {
    triggerAction: actionLabel,
    riskScore: totalScore,
    actionsInWindow: recent.map((r) => r.action),
    restore: restoreSummary,
  });

  await notifyOwnerAndSecurity(
    guild,
    'ANTI-NUKE TRIGGERED',
    `Actor <@${actor.id}> (\`${actor.tag}\`) exceeded destructive action thresholds.`,
    'CRITICAL',
    [
      { name: 'Trigger', value: actionLabel, inline: true },
      { name: 'Risk Score', value: `${totalScore} in ${cfg.nukeWindowSeconds}s`, inline: true },
      { name: 'Response', value: actionTaken, inline: false },
      { name: 'Recovery', value: restoreSummary, inline: false },
    ],
  );
}

/** Someone widened a role's permissions to include takeover-level powers. Revert immediately. */
export async function handleRolePermissionEscalation(oldRole: Role, newRole: Role): Promise<void> {
  const guild = newRole.guild;
  const cfg = getSecurityConfig(guild.id);
  if (!cfg.antiNukeEnabled || !cfg.antiNukeRoleGuard) return;
  const gained = TAKEOVER_PERMS.filter((p) => !oldRole.permissions.has(p) && newRole.permissions.has(p));
  if (gained.length === 0) return;

  const actor = await resolveActor(guild, AuditLogEvent.RoleUpdate, newRole.id, true, 'RolePermissionEscalation');
  if (!actor) return;

  const reverted = await newRole.setPermissions(oldRole.permissions, 'Veltrix Anti-Nuke: unauthorised permission escalation').then(() => true).catch(() => false);
  const actionTaken = await respondToThreat(guild, actor, 'Unauthorised role permission escalation');
  recordSecurityIncident(guild.id, 'ANTI_NUKE', 'CRITICAL', actionTaken, actor.id, newRole.id, { trigger: 'RolePermissionEscalation', reverted });
  await notifyOwnerAndSecurity(
    guild,
    'ROLE ESCALATION BLOCKED',
    `<@${actor.id}> tried to give role <@&${newRole.id}> takeover-level permissions.`,
    'CRITICAL',
    [
      { name: 'Permission Change', value: reverted ? 'Reverted' : 'Could not revert (check my role position)', inline: true },
      { name: 'Response', value: actionTaken, inline: true },
    ],
  );
}

/** Someone gave a member a role carrying takeover-level permissions. Take it back. */
export async function handleDangerousRoleGrant(oldMember: GuildMember | PartialGuildMember, newMember: GuildMember): Promise<void> {
  if (oldMember.partial) return;
  const guild = newMember.guild;
  const cfg = getSecurityConfig(guild.id);
  if (!cfg.antiNukeEnabled || !cfg.antiNukeRoleGuard) return;

  const dangerousAdded = newMember.roles.cache.filter(
    (r) => !oldMember.roles.cache.has(r.id) && !r.managed && TAKEOVER_PERMS.some((p) => r.permissions.has(p)),
  );
  if (dangerousAdded.size === 0) return;

  const actor = await resolveActor(guild, AuditLogEvent.MemberRoleUpdate, newMember.id, true, 'DangerousRoleGrant');
  if (!actor) return;

  const removed = await newMember.roles.remove(dangerousAdded, 'Veltrix Anti-Nuke: unauthorised dangerous role grant').then(() => true).catch(() => false);
  const actionTaken = await respondToThreat(guild, actor, 'Unauthorised dangerous role grant');
  recordSecurityIncident(guild.id, 'ANTI_NUKE', 'CRITICAL', actionTaken, actor.id, newMember.id, {
    trigger: 'DangerousRoleGrant',
    roles: dangerousAdded.map((r) => r.name),
    removed,
  });
  await notifyOwnerAndSecurity(
    guild,
    'DANGEROUS ROLE GRANT BLOCKED',
    `<@${actor.id}> gave <@${newMember.id}> a role with takeover-level permissions.`,
    'CRITICAL',
    [
      { name: 'Roles', value: dangerousAdded.map((r) => `<@&${r.id}>`).join(' ').slice(0, 1000), inline: false },
      { name: 'Role Removed', value: removed ? 'Yes' : 'No (check my role position)', inline: true },
      { name: 'Response', value: actionTaken, inline: true },
    ],
  );
}

export async function handleWebhookSecurity(guild: Guild, channelId: string): Promise<void> {
  const cfg = getSecurityConfig(guild.id);
  if (!cfg.antiWebhookEnabled) return;

  const now = Date.now();
  const events = pruneWindow(webhookEvents.get(guild.id) ?? [], cfg.webhookWindowSeconds * 1000, now);
  events.push(now);
  webhookEvents.set(guild.id, events);

  await handleAuditAction(guild, AuditLogEvent.WebhookCreate, 'WebhookUpdate', 1, channelId, { matchTarget: false });

  if (events.length >= cfg.webhookCreateThreshold) {
    recordSecurityIncident(guild.id, 'ANTI_WEBHOOK', 'HIGH', 'Excessive webhook activity alert', null, channelId, {
      count: events.length,
      windowSeconds: cfg.webhookWindowSeconds,
    });
    await notifyOwnerAndSecurity(
      guild,
      'Webhook Abuse Alert',
      `Detected **${events.length}** webhook changes within ${cfg.webhookWindowSeconds}s (channel <#${channelId}>).`,
      'HIGH',
    );
  }
}

export async function handleMessageSecurity(message: Message): Promise<boolean> {
  if (!message.guild || !message.member || message.author.bot) return false;
  if (message.member.id === message.guild.ownerId) return false;
  if (message.member.permissions.has(PermissionFlagsBits.Administrator)) return false;

  const cfg = getSecurityConfig(message.guild.id);

  // 1. Mass Mention Protection
  if (cfg.massMentionEnabled) {
    const mentionCount = message.mentions.users.size + message.mentions.roles.size;
    const hasEveryone = message.mentions.everyone && !message.member.permissions.has(PermissionFlagsBits.MentionEveryone);

    if (hasEveryone || mentionCount >= cfg.massMentionThreshold) {
      await message.delete().catch(() => null);
      if (message.member.moderatable) {
        await message.member.timeout(5 * 60 * 1000, 'Veltrix Mass Mention Protection').catch(() => null);
      }
      recordSecurityIncident(
        message.guild.id,
        'MASS_MENTION',
        'MEDIUM',
        'Deleted message & applied 5m timeout',
        message.author.id,
        message.channel.id,
        { mentionCount, hasEveryone },
      );
      await dispatchGuildLog(message.guild, 'security', {
        title: 'Mass Mention Blocked',
        description: `<@${message.author.id}> triggered Mass Mention Protection in <#${message.channel.id}>.`,
        tone: 'warning',
      });
      return true;
    }
  }

  // 2. Anti-Spam Protection
  if (cfg.antiSpamEnabled) {
    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const windowMs = cfg.spamWindowSeconds * 1000;
    const hash = message.content.trim().toLowerCase().slice(0, 120);
    const items = (spamBuffer.get(key) ?? []).filter((i) => now - i.ts <= windowMs);
    items.push({ ts: now, hash });
    spamBuffer.set(key, items);

    const dupes = hash ? items.filter((i) => i.hash === hash).length : 0;
    if (items.length >= cfg.spamMessageThreshold || dupes >= cfg.spamDuplicateThreshold) {
      spamBuffer.delete(key);
      await message.delete().catch(() => null);
      if (message.member.moderatable) {
        await message.member.timeout(5 * 60 * 1000, 'Veltrix Anti-Spam Protection').catch(() => null);
      }
      recordSecurityIncident(
        message.guild.id,
        'ANTI_SPAM',
        'MEDIUM',
        'Deleted message & applied 5m timeout',
        message.author.id,
        message.channel.id,
        { messageCount: items.length, duplicates: dupes },
      );
      await dispatchGuildLog(message.guild, 'security', {
        title: 'Spam Blocked',
        description: `<@${message.author.id}> was timed out for 5m for flooding/duplicate spam in <#${message.channel.id}>.`,
        tone: 'warning',
      });
      return true;
    }
  }

  return false;
}

export async function triggerEmergencyLockdown(
  guild: Guild,
  actorId: string,
  reason: string,
): Promise<{ lockedCount: number; alreadyLocked: boolean }> {
  const gCfg = getGuildConfig(guild.id);
  if (gCfg.lockdownActive) {
    return { lockedCount: 0, alreadyLocked: true };
  }

  const snapshot: Record<string, { sendMessages: boolean | null }> = {};
  let lockedCount = 0;

  for (const [, ch] of guild.channels.cache) {
    if (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement) continue;
    const textCh = ch as TextChannel;
    if (!textCh.manageable) continue;

    const everyoneOverwrite = textCh.permissionOverwrites.cache.get(guild.roles.everyone.id);
    const prevSend = everyoneOverwrite?.allow.has(PermissionFlagsBits.SendMessages)
      ? true
      : everyoneOverwrite?.deny.has(PermissionFlagsBits.SendMessages)
      ? false
      : null;

    if (prevSend === false) continue; // Already locked

    snapshot[textCh.id] = { sendMessages: prevSend };
    await textCh.permissionOverwrites
      .edit(guild.roles.everyone, { SendMessages: false }, { reason: `Veltrix Emergency Lockdown: ${reason}` })
      .then(() => {
        lockedCount++;
      })
      .catch(() => null);
  }

  updateGuildConfig(guild.id, { lockdownActive: true, lockdownSnapshot: snapshot });
  recordSecurityIncident(guild.id, 'EMERGENCY_LOCKDOWN', 'CRITICAL', `Locked ${lockedCount} channels`, actorId, null, { reason });
  await notifyOwnerAndSecurity(
    guild,
    'EMERGENCY LOCKDOWN ACTIVATED',
    `Locked **${lockedCount}** public channels.\n**Reason:** ${reason}\n**Triggered by:** ${actorId.startsWith('SYSTEM') ? actorId : `<@${actorId}>`}`,
    'CRITICAL',
  );
  logger.warn(`Emergency lockdown activated in ${guild.name} (${guild.id}): ${lockedCount} channels`);
  return { lockedCount, alreadyLocked: false };
}

export async function liftEmergencyLockdown(guild: Guild, actorId: string): Promise<number> {
  const gCfg = getGuildConfig(guild.id);
  const snapshot = gCfg.lockdownSnapshot || {};
  let unlockedCount = 0;

  for (const [channelId, prev] of Object.entries(snapshot)) {
    const ch = guild.channels.cache.get(channelId) as TextChannel | undefined;
    if (!ch || !ch.manageable) continue;
    await ch.permissionOverwrites
      .edit(guild.roles.everyone, { SendMessages: prev.sendMessages }, { reason: `Veltrix Lockdown Lifted by ${actorId}` })
      .then(() => {
        unlockedCount++;
      })
      .catch(() => null);
  }

  updateGuildConfig(guild.id, { lockdownActive: false, lockdownSnapshot: {} });
  await dispatchGuildLog(guild, 'security', {
    title: 'Emergency Lockdown Lifted',
    description: `Restored permissions on **${unlockedCount}** channels by <@${actorId}>.`,
    tone: 'success',
  });
  return unlockedCount;
}
