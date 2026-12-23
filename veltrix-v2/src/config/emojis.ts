import type { Client } from 'discord.js';

/**
 * Central emoji configuration for Veltrix.
 *
 * To use your own server emojis later, fill in `custom` for the keys you want:
 *   brand: { unicode: '💜', custom: { id: '123456789012345678', name: 'veltrix', animated: false } }
 * Nothing else in the codebase needs to change. If a custom emoji is not
 * available to the bot (wrong ID, bot not in that server, emoji deleted) the
 * unicode fallback is used automatically.
 */
export interface EmojiDef {
  unicode: string;
  custom?: { id: string; name: string; animated?: boolean };
}

export const EMOJIS = {
  // Brand / interface
  brand: { unicode: '💜' },
  home: { unicode: '🏠' },
  arrow: { unicode: '▸' },
  dot: { unicode: '•' },

  // Status
  success: { unicode: '✅' },
  warning: { unicode: '⚠️' },
  danger: { unicode: '🛑' },
  info: { unicode: 'ℹ️' },
  primary: { unicode: '⚡' },
  locked: { unicode: '🔒' },

  // Help categories
  gettingStarted: { unicode: '🚀' },
  general: { unicode: '🌐' },
  moderation: { unicode: '🔨' },
  automod: { unicode: '🤖' },
  security: { unicode: '🛡️' },
  antinuke: { unicode: '☢️' },
  logging: { unicode: '📜' },
  utility: { unicode: '🧰' },
  serverManagement: { unicode: '🏗️' },
  tickets: { unicode: '🎫' },
  configuration: { unicode: '⚙️' },
  engagement: { unicode: '🎉' },
  giveaway: { unicode: '🎁' },
  ai: { unicode: '🧠' },
  premium: { unicode: '💎' },
  developer: { unicode: '🧪' },
} as const satisfies Record<string, EmojiDef>;

export type EmojiKey = keyof typeof EMOJIS;

const SNOWFLAKE = /^\d{17,20}$/;
let resolverClient: Client | null = null;

/** Called once after login so custom emojis can be verified against the bot's cache. */
export function registerEmojiClient(client: Client): void {
  resolverClient = client;
}

function usableCustom(def: EmojiDef): EmojiDef['custom'] | null {
  const c = def.custom;
  if (!c || !SNOWFLAKE.test(c.id) || !c.name) return null;
  if (!resolverClient) return null;
  return resolverClient.emojis.cache.has(c.id) ? c : null;
}

/** Emoji as inline text for embed descriptions / titles. */
export function emoji(key: EmojiKey): string {
  const def: EmojiDef = EMOJIS[key];
  const c = usableCustom(def);
  return c ? `<${c.animated ? 'a' : ''}:${c.name}:${c.id}>` : def.unicode;
}

/** Emoji in the shape select-menu options / buttons expect. */
export function componentEmoji(key: EmojiKey): string | { id: string; name: string; animated: boolean } {
  const def: EmojiDef = EMOJIS[key];
  const c = usableCustom(def);
  return c ? { id: c.id, name: c.name, animated: Boolean(c.animated) } : def.unicode;
}
