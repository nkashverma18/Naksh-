import {
  AuditLogEvent,
  ChannelType,
  Guild,
  GuildMember,
  Message,
  PermissionFlagsBits,
  TextChannel,
  type PermissionsBitField,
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

export async function handleAuditAction(
  guild: Guild,
  auditType: AuditLogEvent,
  actionLabel: string,
  weight = 1,
  targetId: string | null = null,
): Promise<void> {
  const cfg = getSecurityConfig(guild.id);
  if (!cfg.antiNukeEnabled) return;

  const botMember = guild.members.me;
  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) return;

  // Brief delay so Discord populates the audit log entry
  await new Promise((r) => setTimeout(r, 700));
  const logs = await guild.fetchAuditLogs({ type: auditType, limit: 3 }).catch(() => null);
  const entry = logs?.entries.find((e) => Date.now() - e.createdTimestamp < 10_000);
  const actor = entry?.executor;
  if (!actor) return;

  // Never punish Veltrix itself or the actual server owner
  if (actor.id === botMember.id || actor.id === guild.ownerId) return;

  // Exempt whitelisted users from automatic punishment, but still log visibility
  if (isWhitelisted(guild.id, actor.id)) {
    await dispatchGuildLog(guild, 'security', {
      title: 'Whitelisted Admin Action',
      description: `Whitelisted user <@${actor.id}> performed **${actionLabel}**.`,
      tone: 'info',
    });
    return;
  }

  const key = `${guild.id}:${actor.id}`;
  const now = Date.now();
  const windowMs = cfg.nukeWindowSeconds * 1000;
  const recent = (nukeActions.get(key) ?? []).filter((a) => now - a.ts <= windowMs);
  recent.push({ ts: now, weight, action: actionLabel });
  nukeActions.set(key, recent);

  const totalScore = recent.reduce((acc, item) => acc + item.weight, 0);
  const channelDeletes = recent.filter((a) => a.action === 'ChannelDelete').length;

  const triggered =
    totalScore >= cfg.nukeActionThreshold ||
    channelDeletes >= cfg.nukeChannelDeleteThreshold;

  if (!triggered) return;

  // Execute protective response within Veltrix's actual permissions
  nukeActions.delete(key);
  const actorMember = await guild.members.fetch(actor.id).catch(() => null);
  let actionTaken = 'Alerted owner & security staff (insufficient hierarchy/permissions to punish)';

  if (actorMember) {
    if (actor.bot && cfg.nukePunishment === 'kick_bot_and_strip' && actorMember.kickable) {
      await actorMember.kick(`Veltrix Anti-Nuke: Rapid destructive activity (${actionLabel})`).catch(() => null);
      actionTaken = 'Kicked suspicious bot';
    } else if (cfg.nukePunishment === 'ban_actor' && actorMember.bannable) {
      await actorMember.ban({ reason: `Veltrix Anti-Nuke: Rapid destructive activity (${actionLabel})` }).catch(() => null);
      actionTaken = 'Banned destructive actor';
    } else if (actorMember.manageable) {
      const removable = actorMember.roles.cache.filter(
        (r) => !r.managed && r.id !== guild.id && r.position < botMember.roles.highest.position,
      );
      if (removable.size > 0) {
        await actorMember.roles.remove(removable, 'Veltrix Anti-Nuke: Stripped dangerous roles').catch(() => null);
        actionTaken = `Stripped ${removable.size} role(s)`;
      }
    }
  }

  recordSecurityIncident(guild.id, 'ANTI_NUKE', 'CRITICAL', actionTaken, actor.id, targetId, {
    triggerAction: actionLabel,
    riskScore: totalScore,
    actionsInWindow: recent.map((r) => r.action),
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

  await handleAuditAction(guild, AuditLogEvent.WebhookCreate, 'WebhookUpdate', 1, channelId);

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
