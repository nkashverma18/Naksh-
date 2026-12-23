import type { Guild } from 'discord.js';
import { LOG_CATEGORIES, type LogCategory } from '../config/constants.js';
import { getAllLogChannels, getGuildConfig, setLogChannel, updateGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { getAutomodConfig, getModlogStats, updateAutomodConfig } from '../database/repositories/moderationRepo.js';
import { getSecurityConfig, getSecurityIncidentStats, updateSecurityConfig } from '../database/repositories/securityRepo.js';
import { getGuildSetting, isNoPrefixEnabled, setGuildSetting } from '../database/repositories/settingsRepo.js';
import { getTopMessages, getTopVoice } from '../database/repositories/statsRepo.js';
import { getTicketStats } from '../database/repositories/ticketRepo.js';
import { UserFacingError } from '../utils/interaction.js';

/**
 * Dashboard-editable settings. Every value coming from the website is untrusted: it is checked
 * against this schema (type, range, allowed options, existing channels/roles) before it is stored.
 */
type Spec =
  | { type: 'bool' }
  | { type: 'int'; min: number; max: number }
  | { type: 'enum'; options: string[] }
  | { type: 'ids'; kind: 'channel' | 'role'; max: number }
  | { type: 'words'; max: number; len: number };

const SECURITY_FIELDS: Record<string, Spec> = {
  antiRaidEnabled: { type: 'bool' }, raidJoinThreshold: { type: 'int', min: 2, max: 50 }, raidWindowSeconds: { type: 'int', min: 5, max: 120 },
  antiBotEnabled: { type: 'bool' }, antiBotPolicy: { type: 'enum', options: ['flag', 'quarantine', 'kick_unapproved'] },
  antiWebhookEnabled: { type: 'bool' }, webhookCreateThreshold: { type: 'int', min: 1, max: 20 },
  antiSpamEnabled: { type: 'bool' }, spamMessageThreshold: { type: 'int', min: 3, max: 30 }, spamWindowSeconds: { type: 'int', min: 3, max: 60 }, spamDuplicateThreshold: { type: 'int', min: 2, max: 10 },
  massMentionEnabled: { type: 'bool' }, massMentionThreshold: { type: 'int', min: 3, max: 30 },
  suspiciousAccountEnabled: { type: 'bool' }, minAccountAgeDays: { type: 'int', min: 0, max: 90 }, suspiciousRiskLevel: { type: 'enum', options: ['low', 'medium', 'high'] },
};
const ANTINUKE_FIELDS: Record<string, Spec> = {
  antiNukeEnabled: { type: 'bool' }, nukeActionThreshold: { type: 'int', min: 2, max: 30 }, nukeWindowSeconds: { type: 'int', min: 5, max: 120 },
  nukeChannelDeleteThreshold: { type: 'int', min: 1, max: 10 }, antiNukeRestore: { type: 'bool' }, antiNukeRoleGuard: { type: 'bool' },
  nukePunishment: { type: 'enum', options: ['kick_bot_and_strip', 'ban_actor', 'strip_roles'] },
};
const AUTOMOD_FIELDS: Record<string, Spec> = {
  enabled: { type: 'bool' }, wordFilterEnabled: { type: 'bool' }, inviteFilterEnabled: { type: 'bool' },
  punishment: { type: 'enum', options: ['delete', 'warn', 'timeout'] }, useDefaultWords: { type: 'bool' },
  customWords: { type: 'words', max: 50, len: 40 }, exemptChannels: { type: 'ids', kind: 'channel', max: 25 }, exemptRoles: { type: 'ids', kind: 'role', max: 25 },
};

const SNOWFLAKE = /^\d{17,20}$/;

function check(spec: Spec, v: unknown, key: string, guild: Guild): unknown {
  const bad = (m: string) => new UserFacingError(`${key}: ${m}`, 'Invalid Setting');
  switch (spec.type) {
    case 'bool': if (typeof v !== 'boolean') throw bad('must be on or off.'); return v;
    case 'int': if (typeof v !== 'number' || !Number.isInteger(v) || v < spec.min || v > spec.max) throw bad(`must be a whole number from ${spec.min} to ${spec.max}.`); return v;
    case 'enum': if (typeof v !== 'string' || !spec.options.includes(v)) throw bad('is not an allowed option.'); return v;
    case 'ids': {
      if (!Array.isArray(v) || v.length > spec.max || !v.every((x) => typeof x === 'string' && SNOWFLAKE.test(x))) throw bad(`must be a list of up to ${spec.max} valid ids.`);
      const ok = (id: string) => (spec.kind === 'role' ? guild.roles.cache.has(id) : guild.channels.cache.has(id));
      if (!v.every(ok)) throw bad(`contains a ${spec.kind} that does not exist in this server.`);
      return v;
    }
    case 'words': {
      if (!Array.isArray(v) || v.length > spec.max) throw bad(`at most ${spec.max} entries.`);
      const out = v.map((w) => (typeof w === 'string' ? w.trim().toLowerCase() : '')).filter(Boolean);
      if (out.some((w) => w.length > spec.len)) throw bad(`each entry must be at most ${spec.len} characters.`);
      return [...new Set(out)];
    }
  }
}

function pick(fields: Record<string, Spec>, values: Record<string, unknown>, guild: Guild): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (!(k in fields)) throw new UserFacingError(`Unknown setting "${k}".`, 'Invalid Setting');
    out[k] = check(fields[k], v, k, guild);
  }
  if (Object.keys(out).length === 0) throw new UserFacingError('Nothing to change.', 'Invalid Setting');
  return out;
}

export const PROTECTED_COMMANDS = new Set(['help']);

export function getDisabledCommands(guildId: string): string[] {
  try { const v = JSON.parse(getGuildSetting(guildId, 'disabled_commands') ?? '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}
export const isCommandDisabled = (guildId: string, name: string): boolean => getDisabledCommands(guildId).includes(name);

/** Current values, mirrored to the website so it can show what is really configured. */
export function readSettings(guildId: string): Record<string, unknown> {
  const sec = getSecurityConfig(guildId) as unknown as Record<string, unknown>;
  const am = getAutomodConfig(guildId) as unknown as Record<string, unknown>;
  const pick2 = (src: Record<string, unknown>, fields: Record<string, Spec>) => Object.fromEntries(Object.keys(fields).map((k) => [k, src[k]]));
  return {
    logging: { channels: Object.fromEntries(LOG_CATEGORIES.map((c) => [c, getAllLogChannels(guildId)[c] ?? null])) },
    automod: pick2(am, AUTOMOD_FIELDS),
    security: pick2(sec, SECURITY_FIELDS),
    antinuke: pick2(sec, ANTINUKE_FIELDS),
    server: { prefix: getGuildConfig(guildId).prefix, noprefix: isNoPrefixEnabled(guildId) },
    commands: { disabled: getDisabledCommands(guildId) },
  };
}

export function readStats(guild: Guild): Record<string, unknown> {
  const topMsg = getTopMessages(guild.id, 10);
  return {
    members: guild.memberCount,
    moderation: getModlogStats(guild.id),
    security: getSecurityIncidentStats(guild.id),
    tickets: getTicketStats(guild.id),
    topMessages: topMsg,
    topVoice: getTopVoice(guild.id, 10),
    updatedAt: Date.now(),
  };
}

export function applySettings(guild: Guild, section: string, rawValues: unknown, knownCommands: Set<string>): string[] {
  if (!rawValues || typeof rawValues !== 'object' || Array.isArray(rawValues)) throw new UserFacingError('Malformed settings.', 'Invalid Setting');
  const values = rawValues as Record<string, unknown>;
  switch (section) {
    case 'security': { const p = pick(SECURITY_FIELDS, values, guild); updateSecurityConfig(guild.id, p as never); return Object.keys(p); }
    case 'antinuke': { const p = pick(ANTINUKE_FIELDS, values, guild); updateSecurityConfig(guild.id, p as never); return Object.keys(p); }
    case 'automod': { const p = pick(AUTOMOD_FIELDS, values, guild); updateAutomodConfig(guild.id, p as never); return Object.keys(p); }
    case 'logging': {
      const ch = values.channels;
      if (!ch || typeof ch !== 'object' || Array.isArray(ch)) throw new UserFacingError('Malformed log channels.', 'Invalid Setting');
      const entries = Object.entries(ch as Record<string, unknown>);
      if (entries.length === 0) throw new UserFacingError('Nothing to change.', 'Invalid Setting');
      for (const [cat, id] of entries) {
        if (!(LOG_CATEGORIES as readonly string[]).includes(cat)) throw new UserFacingError(`Unknown log category "${cat}".`, 'Invalid Setting');
        if (id !== null && (typeof id !== 'string' || !SNOWFLAKE.test(id) || !guild.channels.cache.has(id))) throw new UserFacingError(`${cat}: that channel does not exist in this server.`, 'Invalid Setting');
      }
      for (const [cat, id] of entries) setLogChannel(guild.id, cat as LogCategory, id as string | null);
      return entries.map(([c]) => c);
    }
    case 'server': {
      const changed: string[] = [];
      if ('prefix' in values) {
        const p = values.prefix;
        if (typeof p !== 'string' || p.length < 1 || p.length > 5 || /[\s`]/.test(p)) throw new UserFacingError('prefix: 1 to 5 characters, no spaces or backticks.', 'Invalid Setting');
        updateGuildConfig(guild.id, { prefix: p }); changed.push('prefix');
      }
      if ('noprefix' in values) {
        if (typeof values.noprefix !== 'boolean') throw new UserFacingError('noprefix: must be on or off.', 'Invalid Setting');
        setGuildSetting(guild.id, 'noprefix', values.noprefix ? '1' : null); changed.push('noprefix');
      }
      if (changed.length === 0) throw new UserFacingError('Nothing to change.', 'Invalid Setting');
      return changed;
    }
    case 'commands': {
      const d = values.disabled;
      if (!Array.isArray(d) || d.length > 100 || !d.every((x) => typeof x === 'string' && knownCommands.has(x) && !PROTECTED_COMMANDS.has(x))) throw new UserFacingError('disabled: must be a list of existing commands (help cannot be disabled).', 'Invalid Setting');
      setGuildSetting(guild.id, 'disabled_commands', d.length ? JSON.stringify([...new Set(d)]) : null);
      return ['disabled'];
    }
    default: throw new UserFacingError('Unknown settings section.', 'Invalid Request');
  }
}
