import { EmbedBuilder } from 'discord.js';
import { BRANDING, COLORS } from '../config/constants.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';

export type ResponseTone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

const TONE_COLOR: Record<ResponseTone, number> = {
  primary: COLORS.PRIMARY,
  success: COLORS.SUCCESS,
  warning: COLORS.WARNING,
  danger: COLORS.DANGER,
  info: COLORS.INFO,
};

const TONE_PREFIX: Record<ResponseTone, string> = {
  primary: '⚡',
  success: '✅',
  warning: '⚠️',
  danger: '🛑',
  info: 'ℹ️',
};

export function createCyberEmbed(title: string, description?: string, tone: ResponseTone = 'primary'): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(TONE_COLOR[tone])
    .setTitle(title)
    .setFooter({ text: BRANDING.FOOTER })
    .setTimestamp();
  if (description) embed.setDescription(description);
  return embed;
}

export interface GuildResponsePayload {
  content?: string;
  embeds?: EmbedBuilder[];
  ephemeral?: boolean;
}

export function buildGuildResponse(
  guildId: string | null,
  opts: {
    title: string;
    description: string;
    tone?: ResponseTone;
    fields?: Array<{ name: string; value: string; inline?: boolean }>;
    ephemeral?: boolean;
    forceEmbed?: boolean;
  },
): GuildResponsePayload {
  const tone = opts.tone ?? 'primary';
  const mode = guildId && !opts.forceEmbed ? getGuildConfig(guildId).responseMode : 'embed';

  if (mode === 'text') {
    const lines: string[] = [`${TONE_PREFIX[tone]} **${opts.title}**`, opts.description];
    if (opts.fields && opts.fields.length > 0) {
      for (const f of opts.fields) {
        lines.push(`• **${f.name}:** ${f.value}`);
      }
    }
    return {
      content: lines.join('\n').slice(0, 2000),
      ephemeral: opts.ephemeral ?? false,
    };
  }

  const embed = createCyberEmbed(opts.title, opts.description, tone);
  if (opts.fields && opts.fields.length > 0) {
    embed.addFields(opts.fields);
  }
  return {
    embeds: [embed],
    ephemeral: opts.ephemeral ?? false,
  };
}
