/** What each dashboard setup panel shows. Ranges mirror the bot's own validation (the bot re-checks everything). */
export type Field =
  | { key: string; label: string; help: string; type: 'bool' }
  | { key: string; label: string; help: string; type: 'int'; min: number; max: number; unit?: string }
  | { key: string; label: string; help: string; type: 'enum'; options: Array<{ value: string; label: string }> }
  | { key: string; label: string; help: string; type: 'channel' }
  | { key: string; label: string; help: string; type: 'channels' | 'roles'; max: number }
  | { key: string; label: string; help: string; type: 'words'; max: number; len: number }
  | { key: string; label: string; help: string; type: 'text'; max: number };

export interface Group { title: string; fields: Field[] }
export interface SectionDef { id: string; title: string; intro: string; groups: Group[] }

export const LOG_LABELS: Record<string, [string, string]> = {
  moderation: ['Moderation logs', 'Warnings, timeouts, kicks, bans and other staff actions'],
  security: ['Security logs', 'Anti-nuke, anti-raid and anti-spam alerts'],
  messages: ['Message logs', 'Edited and deleted messages'],
  members: ['Member logs', 'Joins, leaves and member updates'],
  roles: ['Role logs', 'Role created, changed or deleted'],
  channels: ['Channel logs', 'Channel created, changed or deleted'],
  tickets: ['Ticket transcripts', 'Where closed ticket transcripts are saved'],
  webhooks: ['Webhook logs', 'Webhook activity'],
  voice: ['Voice logs', 'Voice joins, leaves and moves'],
  config: ['Config logs', 'Settings changes'],
};

const opt = (...v: Array<[string, string]>) => v.map(([value, label]) => ({ value, label }));

export const SECTIONS_DEF: Record<string, SectionDef> = {
  logging: {
    id: 'logging', title: 'Logging', intro: 'Choose which channel receives each kind of log. Leave a category empty to turn it off.',
    groups: [{ title: 'Log channels', fields: Object.entries(LOG_LABELS).map(([key, [label, help]]) => ({ key, label, help, type: 'channel' as const })) }],
  },
  automod: {
    id: 'automod', title: 'Auto Moderation', intro: 'Automatic filters for blocked words and invite links.',
    groups: [
      { title: 'Filters', fields: [
        { key: 'enabled', label: 'Auto moderation', help: 'Master switch for all filters below.', type: 'bool' },
        { key: 'wordFilterEnabled', label: 'Bad-word filter', help: 'Remove messages containing blocked words.', type: 'bool' },
        { key: 'inviteFilterEnabled', label: 'Invite filter', help: 'Remove Discord invite links that are not approved.', type: 'bool' },
        { key: 'useDefaultWords', label: 'Use the built-in word list', help: 'Adds Veltrix\'s default blocked words to yours.', type: 'bool' },
        { key: 'punishment', label: 'Punishment', help: 'What happens when a filter triggers.', type: 'enum', options: opt(['delete', 'Delete message'], ['warn', 'Delete and warn'], ['timeout', 'Delete and timeout']) },
      ] },
      { title: 'Custom words and exemptions', fields: [
        { key: 'customWords', label: 'Blocked words', help: 'One per line (max 50).', type: 'words', max: 50, len: 40 },
        { key: 'exemptChannels', label: 'Exempt channels', help: 'Filters ignore these channels.', type: 'channels', max: 25 },
        { key: 'exemptRoles', label: 'Exempt roles', help: 'Members with these roles are never filtered.', type: 'roles', max: 25 },
      ] },
    ],
  },
  security: {
    id: 'security', title: 'Security', intro: 'Raid, spam, bot, webhook and suspicious-account protection. Safe defaults are already on.',
    groups: [
      { title: 'Anti-Raid', fields: [
        { key: 'antiRaidEnabled', label: 'Anti-raid', help: 'Detect many people joining at once.', type: 'bool' },
        { key: 'raidJoinThreshold', label: 'Joins to trigger', help: 'Number of joins inside the window that counts as a raid.', type: 'int', min: 2, max: 50 },
        { key: 'raidWindowSeconds', label: 'Window', help: 'How many seconds the joins are counted over.', type: 'int', min: 5, max: 120, unit: 's' },
      ] },
      { title: 'Anti-Spam', fields: [
        { key: 'antiSpamEnabled', label: 'Anti-spam', help: 'Detect message floods and repeated messages.', type: 'bool' },
        { key: 'spamMessageThreshold', label: 'Messages to trigger', help: 'Messages inside the window that count as spam.', type: 'int', min: 3, max: 30 },
        { key: 'spamWindowSeconds', label: 'Window', help: 'Seconds the messages are counted over.', type: 'int', min: 3, max: 60, unit: 's' },
        { key: 'spamDuplicateThreshold', label: 'Repeated messages', help: 'Identical messages in a row that count as spam.', type: 'int', min: 2, max: 10 },
        { key: 'massMentionEnabled', label: 'Mass-mention protection', help: 'Detect messages that mention many people.', type: 'bool' },
        { key: 'massMentionThreshold', label: 'Mentions to trigger', help: 'Mentions in one message that count as a mass mention.', type: 'int', min: 3, max: 30 },
      ] },
      { title: 'Bots, webhooks and new accounts', fields: [
        { key: 'antiBotEnabled', label: 'Anti-bot', help: 'Watch bots being added to the server.', type: 'bool' },
        { key: 'antiBotPolicy', label: 'Unapproved bots', help: 'What to do with a bot nobody approved.', type: 'enum', options: opt(['flag', 'Alert only'], ['quarantine', 'Quarantine'], ['kick_unapproved', 'Kick']) },
        { key: 'antiWebhookEnabled', label: 'Anti-webhook', help: 'Detect webhook creation floods.', type: 'bool' },
        { key: 'webhookCreateThreshold', label: 'Webhooks to trigger', help: 'Webhook creations inside 30 seconds.', type: 'int', min: 1, max: 20 },
        { key: 'suspiciousAccountEnabled', label: 'Suspicious new accounts', help: 'Flag very new accounts when they join.', type: 'bool' },
        { key: 'minAccountAgeDays', label: 'Minimum account age', help: 'Accounts younger than this are flagged.', type: 'int', min: 0, max: 90, unit: 'days' },
        { key: 'suspiciousRiskLevel', label: 'Sensitivity', help: 'How easily an account is flagged.', type: 'enum', options: opt(['low', 'Low'], ['medium', 'Medium'], ['high', 'High']) },
      ] },
    ],
  },
  antinuke: {
    id: 'antinuke', title: 'Anti-Nuke', intro: 'Stops someone from destroying your server. The trusted whitelist is managed by the server owner in Discord with /antinuke-whitelist.',
    groups: [
      { title: 'Protection', fields: [
        { key: 'antiNukeEnabled', label: 'Anti-nuke', help: 'Watch mass deletions, bans and kicks.', type: 'bool' },
        { key: 'nukeActionThreshold', label: 'Danger score to trigger', help: 'Weighted destructive actions inside the window (a deletion counts more than a creation).', type: 'int', min: 2, max: 30 },
        { key: 'nukeChannelDeleteThreshold', label: 'Channel deletes to trigger', help: 'Deleting this many channels quickly triggers immediately.', type: 'int', min: 1, max: 10 },
        { key: 'nukeWindowSeconds', label: 'Window', help: 'Seconds the actions are counted over.', type: 'int', min: 5, max: 120, unit: 's' },
        { key: 'nukePunishment', label: 'Punishment', help: 'What happens to the person who triggers it.', type: 'enum', options: opt(['kick_bot_and_strip', 'Kick bots, strip humans\' roles'], ['ban_actor', 'Ban them'], ['strip_roles', 'Strip their roles']) },
      ] },
      { title: 'Recovery and role guard', fields: [
        { key: 'antiNukeRestore', label: 'Automatic recovery', help: 'Rebuild deleted channels and roles, and remove what the attacker created.', type: 'bool' },
        { key: 'antiNukeRoleGuard', label: 'Role guard', help: 'Block untrusted people from giving Administrator, Manage Server or Manage Roles.', type: 'bool' },
      ] },
    ],
  },
  server: {
    id: 'server', title: 'Server Settings', intro: 'General options for this server.',
    groups: [{ title: 'Commands', fields: [
      { key: 'prefix', label: 'Prefix', help: 'Every command also works with this prefix (1-5 characters, no spaces).', type: 'text', max: 5 },
      { key: 'noprefix', label: 'No-prefix mode', help: 'Moderators can type "warn @user reason" without a prefix.', type: 'bool' },
    ] }],
  },
};
