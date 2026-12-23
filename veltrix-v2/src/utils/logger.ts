import { Guild, TextChannel, type EmbedBuilder } from 'discord.js';
import type { LogCategory } from '../config/constants.js';
import { getLogChannel } from '../database/repositories/guildConfigRepo.js';
import { createCyberEmbed, type ResponseTone } from './responder.js';

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
const LEVEL_RANK: Record<LogLevel, number> = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
const TOKEN_PATTERN = /[A-Za-z0-9_-]{23,28}\.[A-Za-z0-9_-]{6,7}\.[A-Za-z0-9_-]{27,}/g;

function minLevel(): number {
  const raw = (process.env.LOG_LEVEL || 'INFO').toUpperCase() as LogLevel;
  return LEVEL_RANK[raw] ?? LEVEL_RANK.INFO;
}

/** Removes bot tokens and configured secrets from anything that gets printed. */
export function redact(text: string): string {
  let out = text.replace(TOKEN_PATTERN, '[REDACTED_TOKEN]');
  for (const key of ['DISCORD_TOKEN', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'AI_API_KEY']) {
    const v = process.env[key];
    if (v && v.length > 8) out = out.split(v).join('[REDACTED]');
  }
  return out;
}

function format(arg: unknown): string {
  if (arg instanceof Error) return redact(arg.stack ?? arg.message);
  if (typeof arg === 'string') return redact(arg);
  try {
    return redact(JSON.stringify(arg));
  } catch {
    return redact(String(arg));
  }
}

function write(level: LogLevel, msg: string, args: unknown[]): void {
  if (LEVEL_RANK[level] < minLevel()) return;
  const line = [msg, ...args].map(format).join(' ');
  const out = `[VELTRIX ${level}] ${new Date().toISOString()} ${line}`;
  if (level === 'ERROR') console.error(out);
  else if (level === 'WARN') console.warn(out);
  else console.log(out);
}

export const logger = {
  debug: (msg: string, ...args: unknown[]) => write('DEBUG', msg, args),
  info: (msg: string, ...args: unknown[]) => write('INFO', msg, args),
  warn: (msg: string, ...args: unknown[]) => write('WARN', msg, args),
  error: (msg: string, ...args: unknown[]) => write('ERROR', msg, args),
};

export async function dispatchGuildLog(
  guild: Guild,
  category: LogCategory,
  opts: {
    title: string;
    description: string;
    tone?: ResponseTone;
    fields?: Array<{ name: string; value: string; inline?: boolean }>;
    embed?: EmbedBuilder;
  },
): Promise<void> {
  try {
    const channelId = getLogChannel(guild.id, category);
    if (!channelId) return;
    const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
    if (!channel || !channel.isTextBased()) return;

    const embed = opts.embed ?? createCyberEmbed(opts.title, opts.description, opts.tone ?? 'info');
    if (!opts.embed && opts.fields && opts.fields.length > 0) {
      embed.addFields(opts.fields);
    }

    await (channel as TextChannel).send({ embeds: [embed] }).catch(() => null);
  } catch {
    // Logging must never crash primary command/event execution
  }
}
