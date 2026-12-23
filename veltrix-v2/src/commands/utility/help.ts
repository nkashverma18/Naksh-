import {
  ActionRowBuilder,
  EmbedBuilder,
  PermissionsBitField,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  type APIApplicationCommandOption,
  type StringSelectMenuInteraction,
} from 'discord.js';
import { BRANDING, COLORS } from '../../config/constants.js';
import { componentEmoji, emoji, type EmojiKey } from '../../config/emojis.js';
import type { VeltrixClient } from '../../core/VeltrixClient.js';
import type { VeltrixCommand } from '../../core/types.js';
import { getGuildConfig } from '../../database/repositories/guildConfigRepo.js';

/**
 * Interactive help.
 *
 * The menu is stateless: the customId carries the owner and an expiry time, and
 * every page is rebuilt from the live command registry. That means it keeps
 * working after a restart, never mixes up two users, and expired menus can be
 * detected without any in-memory session store.
 */
export const HELP_CUSTOM_ID_PREFIX = 'help:';
const MENU_LIFETIME_MS = 5 * 60 * 1000;
const MAX_FIELD = 1000;

interface HelpCategory {
  key: string;
  label: string;
  emoji: EmojiKey;
  blurb: string;
  /** Commands that belong to this page, by command name. */
  commands: string[];
}

/**
 * Category layout. Only names that exist in the live registry are shown and a
 * category with no live commands is hidden automatically. Commands that are not
 * listed here fall back to a page chosen from their `category` field.
 */
const CATEGORY_LAYOUT: HelpCategory[] = [
  {
    key: 'start', label: 'Getting Started', emoji: 'gettingStarted',
    blurb: 'Set Veltrix up in a few minutes.',
    commands: ['on-moderation-in-server', 'autosetuplog', 'ticket-setup', 'security', 'noprefix', 'help'],
  },
  {
    key: 'moderation', label: 'Moderation', emoji: 'moderation',
    blurb: 'Warn, mute, timeout, kick and ban with a full case history.',
    commands: ['warn', 'warnings', 'clearwarns', 'warn-settings', 'timeout', 'untimeout', 'mute', 'unmute', 'kick', 'ban', 'softban', 'unban', 'deafen', 'undeafen', 'nickname', 'role', 'purge', 'modlogs'],
  },
  {
    key: 'automod', label: 'Automod', emoji: 'automod',
    blurb: 'Automatic filters for invites and blocked words, plus auto-roles.',
    commands: ['automod', 'autorole'],
  },
  {
    key: 'security', label: 'Security', emoji: 'security',
    blurb: 'Anti-raid, anti-spam, anti-bot, anti-webhook and suspicious-account detection.',
    commands: ['security', 'emergency-lockdown'],
  },
  {
    key: 'antinuke', label: 'Anti-Nuke', emoji: 'antinuke',
    blurb: 'Stops destructive staff or bots acting on your server. Owner-controlled whitelist.',
    commands: ['antinuke-whitelist'],
  },
  {
    key: 'logging', label: 'Logging', emoji: 'logging',
    blurb: 'Choose where moderation, security, member and message logs go.',
    commands: ['autosetuplog', 'logs', 'stats'],
  },
  {
    key: 'server', label: 'Server Management', emoji: 'serverManagement',
    blurb: 'Channel control and community structure.',
    commands: ['lock', 'unlock', 'hide', 'unhide', 'slowmode', 'embedbuilder', 'sticky', 'rolemenu', 'tempvoice', 'starboard', 'welcome', 'suggest'],
  },
  {
    key: 'tickets', label: 'Tickets', emoji: 'tickets',
    blurb: 'Support tickets with panels, claiming and transcripts.',
    commands: ['ticket-setup', 'ticket'],
  },
  {
    key: 'engagement', label: 'Community', emoji: 'engagement',
    blurb: 'Giveaways, polls, reminders and member features.',
    commands: ['giveaway', 'poll', 'remind', 'afk', 'birthday'],
  },
  {
    key: 'utility', label: 'Utility', emoji: 'utility',
    blurb: 'Information and messaging tools.',
    commands: ['ping', 'uptime', 'botinfo', 'serverinfo', 'userinfo', 'roleinfo', 'channelinfo', 'avatar', 'banner', 'say', 'embed', 'announce'],
  },
  {
    key: 'ai', label: 'AI', emoji: 'ai',
    blurb: 'AI assistant channels.',
    commands: ['ai'],
  },
  {
    key: 'config', label: 'Configuration', emoji: 'configuration',
    blurb: 'Bot-wide settings for this server.',
    commands: ['config', 'noprefix', 'serverbot'],
  },
  {
    key: 'developer', label: 'Developer', emoji: 'developer',
    blurb: 'Owner-level tools.',
    commands: ['botprofile', 'synccommands', 'premium'],
  },
];

// A command is shown on the first page that lists it, except where the same
// command is intentionally cross-listed (security, logs, config).
const CROSS_LISTED = new Set(['security', 'logs', 'config', 'autosetuplog', 'ticket-setup', 'noprefix']);

function sendableDescription(text: string): string {
  return text.length > 90 ? `${text.slice(0, 87)}...` : text;
}

function optionUsage(opt: APIApplicationCommandOption): string {
  const required = 'required' in opt && opt.required;
  return required ? `<${opt.name}>` : `[${opt.name}]`;
}

/** Builds a usage example from the real slash-command definition. */
function usageFor(cmd: VeltrixCommand): string {
  const json = cmd.data.toJSON();
  const opts = (json.options ?? []) as APIApplicationCommandOption[];
  const sub = opts.find((o) => o.type === 1 || o.type === 2);
  if (sub) {
    if (sub.type === 2 && 'options' in sub && sub.options?.[0]) {
      return `/${json.name} ${sub.name} ${sub.options[0].name}`;
    }
    const subOpts = ('options' in sub ? (sub.options ?? []) : []) as APIApplicationCommandOption[];
    return `/${json.name} ${sub.name}${subOpts.length ? ' ' + subOpts.map(optionUsage).join(' ') : ''}`.trim();
  }
  return `/${json.name}${opts.length ? ' ' + opts.map(optionUsage).join(' ') : ''}`;
}

function permissionsFor(cmd: VeltrixCommand): string | null {
  if (cmd.permissions && cmd.permissions.length > 0) {
    const names = new PermissionsBitField(cmd.permissions).toArray().map((p) => p.replace(/([a-z])([A-Z])/g, '$1 $2'));
    return names.join(', ');
  }
  return null;
}

function subcommandNames(cmd: VeltrixCommand): string[] {
  const opts = (cmd.data.toJSON().options ?? []) as APIApplicationCommandOption[];
  return opts.filter((o) => o.type === 1 || o.type === 2).map((o) => o.name);
}

interface ResolvedCategory extends HelpCategory {
  live: VeltrixCommand[];
}

/** Resolves the layout against the live registry; hides empty categories. */
export function resolveCategories(client: VeltrixClient): ResolvedCategory[] {
  const claimed = new Set<string>();
  const resolved: ResolvedCategory[] = [];

  for (const cat of CATEGORY_LAYOUT) {
    const live: VeltrixCommand[] = [];
    for (const name of cat.commands) {
      const cmd = client.commands.get(name);
      if (!cmd) continue;
      if (claimed.has(name) && !CROSS_LISTED.has(name)) continue;
      live.push(cmd);
      claimed.add(name);
    }
    if (live.length > 0) resolved.push({ ...cat, live });
  }

  // Anything registered but not placed above (e.g. future commands) still shows up.
  const leftovers = [...client.commands.values()].filter((c) => !claimed.has(c.data.name));
  if (leftovers.length > 0) {
    const other = resolved.find((r) => r.key === 'utility');
    if (other) other.live.push(...leftovers);
    else resolved.push({ key: 'other', label: 'More', emoji: 'general', blurb: 'Additional commands.', commands: [], live: leftovers });
  }
  return resolved;
}

function baseEmbed(): EmbedBuilder {
  return new EmbedBuilder().setColor(COLORS.PRIMARY).setFooter({ text: BRANDING.FOOTER });
}

export function buildHomeEmbed(client: VeltrixClient, prefix: string): EmbedBuilder {
  const cats = resolveCategories(client);
  const list = cats.map((c) => `${emoji(c.emoji)} **${c.label}** ${emoji('dot')} ${c.live.length}`).join('\n');
  return baseEmbed()
    .setTitle(`${emoji('brand')} ${BRANDING.NAME}`)
    .setDescription(
      [
        `**${BRANDING.TAGLINE}**`,
        "Your server's complete management, moderation and security toolkit.",
        '',
        `${emoji('arrow')} **${client.commands.size}** commands across **${cats.length}** categories`,
        `${emoji('arrow')} Every command also works with the prefix \`${prefix}\` (e.g. \`${prefix}warn @user reason\`, \`${prefix}lock\`)`,
        '',
        list,
        '',
        `${emoji('info')} Pick a category from the menu below to see its commands.`,
      ].join('\n'),
    )
    .setThumbnail(client.user?.displayAvatarURL({ size: 256 }) ?? null);
}

export function buildCategoryEmbed(cat: ResolvedCategory): EmbedBuilder {
  const embed = baseEmbed().setTitle(`${emoji(cat.emoji)} ${cat.label}`).setDescription(`${cat.blurb}\n\u200b`);
  const fields: Array<{ name: string; value: string }> = [];

  for (const cmd of cat.live) {
    const subs = subcommandNames(cmd);
    const perm = permissionsFor(cmd);
    const lines = [sendableDescription(cmd.data.toJSON().description), `${emoji('arrow')} \`${usageFor(cmd)}\``];
    if (subs.length > 0) lines.push(`${emoji('dot')} Options: ${subs.map((s) => `\`${s}\``).join(' ')}`);
    if (perm) lines.push(`${emoji('locked')} Requires: ${perm}`);
    fields.push({ name: `/${cmd.data.name}`, value: lines.join('\n').slice(0, MAX_FIELD) });
  }

  // Discord allows 25 fields and 6000 characters per embed; stay below both.
  let total = embed.data.description?.length ?? 0;
  let shown = 0;
  for (const f of fields) {
    const size = f.name.length + f.value.length;
    if (shown >= 25 || total + size > 5600) break;
    embed.addFields({ name: f.name, value: f.value, inline: false });
    total += size;
    shown++;
  }
  if (shown < fields.length) {
    embed.addFields({ name: '\u200b', value: `…and ${fields.length - shown} more. Use \`/${'help'}\` again or run the command directly.` });
  }
  return embed;
}

export function buildMenu(client: VeltrixClient, ownerId: string, selected: string): ActionRowBuilder<StringSelectMenuBuilder> {
  const expires = Date.now() + MENU_LIFETIME_MS;
  const options = [
    { label: 'Home', value: 'home', description: 'Overview of everything Veltrix can do', emoji: componentEmoji('home'), default: selected === 'home' },
    ...resolveCategories(client).map((c) => ({
      label: c.label,
      value: c.key,
      description: `${c.live.length} command${c.live.length === 1 ? '' : 's'}`,
      emoji: componentEmoji(c.emoji),
      default: selected === c.key,
    })),
  ].slice(0, 25);

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`${HELP_CUSTOM_ID_PREFIX}${ownerId}:${expires}`)
    .setPlaceholder('Browse command categories')
    .addOptions(options);
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
}

export const command: VeltrixCommand = {
  category: 'utility',
  description: 'Interactive command browser',
  data: new SlashCommandBuilder().setName('help').setDescription('Browse every Veltrix command by category'),

  async execute(interaction, client) {
    const prefix = interaction.guild ? getGuildConfig(interaction.guild.id).prefix : '!';
    await interaction.reply({
      embeds: [buildHomeEmbed(client, prefix)],
      components: [buildMenu(client, interaction.user.id, 'home')],
    });
  },
};

/** Select-menu handler, called from the central interaction dispatcher. */
export async function handleHelpSelect(interaction: StringSelectMenuInteraction, client: VeltrixClient): Promise<void> {
  const [ownerId, expiresRaw] = interaction.customId.slice(HELP_CUSTOM_ID_PREFIX.length).split(':');

  if (interaction.user.id !== ownerId) {
    await interaction.reply({
      embeds: [baseEmbed().setTitle(`${emoji('locked')} Not Your Menu`).setDescription(`This help menu belongs to <@${ownerId}>. Run \`/help\` to open your own.`)],
      ephemeral: true,
    });
    return;
  }

  if (Date.now() > Number(expiresRaw)) {
    await interaction.reply({
      embeds: [baseEmbed().setTitle(`${emoji('warning')} Menu Expired`).setDescription('This help menu timed out. Run `/help` again.')],
      ephemeral: true,
    });
    await interaction.message.edit({ components: [] }).catch(() => null);
    return;
  }

  const choice = interaction.values[0];
  const prefix = interaction.guild ? getGuildConfig(interaction.guild.id).prefix : '!';
  const cat = resolveCategories(client).find((c) => c.key === choice);
  const embed = choice === 'home' || !cat ? buildHomeEmbed(client, prefix) : buildCategoryEmbed(cat);

  await interaction.update({
    embeds: [embed],
    components: [buildMenu(client, ownerId, cat ? cat.key : 'home')],
  });
}
