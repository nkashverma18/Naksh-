export const PREMIUM_OWNER_ID = '1461387509165457549';

export const COLORS = {
  PRIMARY: 0x00f0ff,     // Cyber Cyan
  SECONDARY: 0x7b2cbf,   // Neon Violet
  SUCCESS: 0x00ff9d,     // Matrix Green
  WARNING: 0xffb703,     // Amber Alert
  DANGER: 0xff0055,      // Crimson Red
  CRITICAL: 0xd90429,    // Emergency Red
  DARK: 0x0d1117,        // Obsidian Dark
  INFO: 0x3a86ff,        // Electric Blue
} as const;

export const BRANDING = {
  NAME: 'VELTRIX',
  TAGLINE: 'Next-Generation Server Security & Management',
  FOOTER: 'VELTRIX // Cyber-Defense Core',
} as const;

export const DEFAULT_PREFIX = '!';

export interface WarningEscalationRule {
  level: number;
  action: 'warn' | 'timeout' | 'kick' | 'softban' | 'ban';
  durationMs?: number;
  label: string;
}

export const DEFAULT_WARNING_ESCALATION: WarningEscalationRule[] = [
  { level: 1, action: 'warn', label: 'Warning' },
  { level: 2, action: 'warn', label: 'Warning' },
  { level: 3, action: 'timeout', durationMs: 5 * 60 * 1000, label: '5-minute timeout' },
  { level: 4, action: 'timeout', durationMs: 2 * 60 * 60 * 1000, label: '2-hour timeout' },
  { level: 5, action: 'timeout', durationMs: 2 * 24 * 60 * 60 * 1000, label: '2-day timeout' },
];

export const DEFAULT_SECURITY_CONFIG = {
  antiRaidEnabled: true,
  raidJoinThreshold: 8,        // joins within window
  raidWindowSeconds: 15,
  raidBotBurstThreshold: 3,    // bot joins within window
  antiNukeEnabled: true,
  nukeActionThreshold: 5,      // destructive actions within window
  nukeWindowSeconds: 20,
  nukeChannelDeleteThreshold: 3,
  nukePunishment: 'kick_bot_and_strip' as 'kick_bot_and_strip' | 'ban_actor' | 'strip_roles',
  antiBotEnabled: true,
  antiBotPolicy: 'flag' as 'flag' | 'quarantine' | 'kick_unapproved',
  antiWebhookEnabled: true,
  webhookCreateThreshold: 3,
  webhookWindowSeconds: 30,
  antiSpamEnabled: true,
  spamMessageThreshold: 6,
  spamWindowSeconds: 8,
  spamDuplicateThreshold: 3,
  massMentionEnabled: true,
  massMentionThreshold: 5,
  suspiciousAccountEnabled: true,
  minAccountAgeDays: 3,
  suspiciousRiskLevel: 'medium' as 'low' | 'medium' | 'high',
};

export const DEFAULT_BAD_WORDS: string[] = [
  // English profanity & slurs
  'fuck', 'fucker', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'asshole',
  'bastard', 'dick', 'cock', 'pussy', 'cunt', 'whore', 'slut', 'dumbass', 'jackass',
  'retard', 'faggot', 'nigger', 'nigga', 'kys',
  // Hindi / Hinglish profanity
  'madarchod', 'mc', 'bhenchod', 'bc', 'behenchod', 'bhosdike', 'bsdk', 'chutiya',
  'chutiye', 'chut', 'lund', 'lauda', 'loda', 'gandu', 'gaandu', 'harami', 'haramzada',
  'kamina', 'kamine', 'randi', 'raand', 'kutte', 'kutti', 'kutta', 'saala', 'saale',
  'tatte', 'jhatu', 'jhaatu', 'muth', 'chodu', 'chod', 'bakchod', 'bakchodi', 'ullu',
  // Internet slang / toxic abbreviations
  'stfu', 'gtfo', 'milf', 'thot', 'simp', 'incel', 'wtf', 'lmfao',
];

export const DANGEROUS_BOT_PERMISSIONS = [
  'Administrator',
  'ManageGuild',
  'ManageRoles',
  'ManageChannels',
  'BanMembers',
  'KickMembers',
  'ManageWebhooks',
  'MentionEveryone',
] as const;

export const LOG_CATEGORIES = [
  'moderation',
  'security',
  'messages',
  'members',
  'roles',
  'channels',
  'tickets',
  'webhooks',
  'voice',
  'config',
] as const;

export type LogCategory = (typeof LOG_CATEGORIES)[number];
