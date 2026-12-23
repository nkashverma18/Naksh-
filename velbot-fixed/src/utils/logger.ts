import { Guild, TextChannel, type EmbedBuilder } from 'discord.js';
import type { LogCategory } from '../config/constants.js';
import { getLogChannel } from '../database/repositories/guildConfigRepo.js';
import { createCyberEmbed, type ResponseTone } from './responder.js';

export const logger = {
  info: (msg: string, ...args: unknown[]) => console.log(`[VELTRIX INFO] ${msg}`, ...args),
  warn: (msg: string, ...args: unknown[]) => console.warn(`[VELTRIX WARN] ${msg}`, ...args),
  error: (msg: string, ...args: unknown[]) => console.error(`[VELTRIX ERROR] ${msg}`, ...args),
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
