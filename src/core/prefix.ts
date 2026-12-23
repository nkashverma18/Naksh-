import type {
  APIApplicationCommandOption,
  Attachment,
  Guild,
  GuildBasedChannel,
  GuildMember,
  Message,
  Role,
  User,
} from 'discord.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { isNoPrefixEnabled } from '../database/repositories/settingsRepo.js';
import {
  COMMAND_TIMEOUT_MS,
  UserFacingError,
  ensureAcknowledged,
  reportInteractionError,
  withTimeout,
} from '../utils/interaction.js';
import { isCommandDisabled } from '../services/guildSettings.js';
import { logger } from '../utils/logger.js';
import type { VeltrixCommand } from './types.js';
import type { VeltrixClient } from './VeltrixClient.js';

/**
 * Prefix-command engine.
 *
 * Every slash command automatically works with the server prefix: the message is
 * parsed against the command's real option definitions (users, channels, roles,
 * numbers, text...) and then run through the very same execute() function, via an
 * adapter that behaves like a slash interaction. So `?warn @user spamming`,
 * `?lock` (current channel), `?ticket close` etc. need no extra code per command
 * and always enforce the same permissions.
 */

const ID = /^\d{17,20}$/;

// Words that also work with NO prefix (only when a server admin enabled it, and
// only for members who have the permissions the command needs).
const NO_PREFIX_WORDS = new Set([
  'warn', 'ban', 'kick', 'mute', 'unmute', 'timeout', 'untimeout', 'unban', 'softban',
  'lock', 'unlock', 'hide', 'unhide', 'purge', 'slowmode', 'warnings', 'clearwarns', 'deafen', 'undeafen',
]);
const CHANNEL_ONLY_WORDS = /^(lock|unlock|hide|unhide)(\s+<#\d{17,20}>)?$/i;

const WORD_ALIASES: Record<string, string> = {
  clear: 'purge', whois: 'userinfo', pfp: 'avatar', av: 'avatar', eb: 'embedbuilder',
  userstats: 'stats', profile: 'stats', ustats: 'stats', tsetup: 'ticket-setup', logsetup: 'autosetuplog',
};

export interface Tok { value: string; start: number; end: number }

export function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ value: m[1] ?? m[2], start: m.index, end: m.index + m[0].length });
  return out;
}

// ---------------------------------------------------------------------------
// Option container (mirrors CommandInteractionOptionResolver)
// ---------------------------------------------------------------------------
export class PrefixOptions {
  constructor(
    private values = new Map<string, unknown>(),
    private members = new Map<string, GuildMember | null>(),
    private sub: string | null = null,
    private group: string | null = null,
  ) {}

  private get<T>(name: string, required: boolean): T | null {
    const v = (this.values.get(name) ?? null) as T | null;
    if (v === null && required) throw new UserFacingError(`The \`${name}\` option is required.`, 'Missing Argument');
    return v;
  }
  getSubcommand(required = true): string | null {
    if (!this.sub && required) throw new UserFacingError('Choose a sub-command.', 'Missing Argument');
    return this.sub;
  }
  getSubcommandGroup(required = false): string | null {
    if (!this.group && required) throw new UserFacingError('Choose a sub-command group.', 'Missing Argument');
    return this.group;
  }
  getString(name: string, required = false): string | null { return this.get<string>(name, required); }
  getInteger(name: string, required = false): number | null { return this.get<number>(name, required); }
  getNumber(name: string, required = false): number | null { return this.get<number>(name, required); }
  getBoolean(name: string, required = false): boolean | null { return this.get<boolean>(name, required); }
  getUser(name: string, required = false): User | null { return this.get<User>(name, required); }
  getMember(name: string): GuildMember | null { return this.members.get(name) ?? null; }
  getChannel(name: string, required = false): GuildBasedChannel | null { return this.get<GuildBasedChannel>(name, required); }
  getRole(name: string, required = false): Role | null { return this.get<Role>(name, required); }
  getMentionable(name: string, required = false): User | Role | null { return this.get<User | Role>(name, required); }
  getAttachment(name: string, required = false): Attachment | null { return this.get<Attachment>(name, required); }
}

// ---------------------------------------------------------------------------
// Resolving mentions / ids / names
// ---------------------------------------------------------------------------
async function resolveUser(client: VeltrixClient, token: string): Promise<User | null> {
  const id = token.match(/^<@!?(\d{17,20})>$/)?.[1] ?? (ID.test(token) ? token : null);
  return id ? client.users.fetch(id).catch(() => null) : null;
}

async function resolveChannel(guild: Guild, token: string): Promise<GuildBasedChannel | null> {
  const id = token.match(/^<#(\d{17,20})>$/)?.[1] ?? (ID.test(token) ? token : null);
  if (id) return guild.channels.cache.get(id) ?? (await guild.channels.fetch(id).catch(() => null));
  const name = token.replace(/^#/, '').toLowerCase();
  return guild.channels.cache.find((c) => c.name.toLowerCase() === name) ?? null;
}

function resolveRole(guild: Guild, token: string): Role | null {
  const id = token.match(/^<@&(\d{17,20})>$/)?.[1] ?? (ID.test(token) ? token : null);
  if (id) return guild.roles.cache.get(id) ?? null;
  const name = token.replace(/^@/, '').toLowerCase();
  return guild.roles.cache.find((r) => r.name.toLowerCase() === name) ?? null;
}

const TRUE = new Set(['true', 'yes', 'on', 'enable', 'enabled', 'y', '1']);
const FALSE = new Set(['false', 'no', 'off', 'disable', 'disabled', 'n', '0']);

type OptionLike = APIApplicationCommandOption & {
  required?: boolean;
  choices?: Array<{ name: string; value: string | number }>;
  options?: APIApplicationCommandOption[];
};

export function usageLine(prefix: string, name: string, sub: string[], opts: OptionLike[]): string {
  const parts = opts.filter((o) => o.type !== 1 && o.type !== 2).map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`));
  return `${prefix}${[name, ...sub].join(' ')}${parts.length ? ' ' + parts.join(' ') : ''}`;
}

export interface ParseContext {
  client: VeltrixClient;
  message: Message;
  guild: Guild;
  prefix: string;
}

/** Parses the text after the command name into option values, following the command's definition. */
export async function parseArgs(
  cmd: VeltrixCommand,
  toks: Tok[],
  raw: string,
  ctx: ParseContext, // raw = full text after the prefix (token offsets refer to it)
): Promise<PrefixOptions> {
  const json = cmd.data.toJSON();
  const top = (json.options ?? []) as OptionLike[];
  const name = json.name;

  let opts = top;
  let sub: string | null = null;
  let group: string | null = null;
  let cursor = 0;
  const path: string[] = [];

  if (top.some((o) => o.type === 1 || o.type === 2)) {
    const w = toks[0]?.value.toLowerCase();
    const g = top.find((o) => o.type === 2 && o.name === w) as OptionLike | undefined;
    if (g) {
      const w2 = toks[1]?.value.toLowerCase();
      const s = (g.options ?? []).find((o) => o.name === w2) as OptionLike | undefined;
      if (!s) throw new UserFacingError(`Usage: \`${ctx.prefix}${name} ${g.name} <${(g.options ?? []).map((o) => o.name).join('|')}>\``, 'Usage');
      group = g.name; sub = s.name; opts = (s.options ?? []) as OptionLike[]; cursor = 2; path.push(g.name, s.name);
    } else {
      const s = top.find((o) => o.type === 1 && o.name === w) as OptionLike | undefined;
      if (!s) {
        const names = top.filter((o) => o.type === 1 || o.type === 2).map((o) => o.name).join(' | ');
        throw new UserFacingError(`Usage: \`${ctx.prefix}${name} <${names}>\``, 'Usage');
      }
      sub = s.name; opts = (s.options ?? []) as OptionLike[]; cursor = 1; path.push(s.name);
    }
  }

  const values = new Map<string, unknown>();
  const members = new Map<string, GuildMember | null>();
  const usage = () => new UserFacingError(`Usage: \`${usageLine(ctx.prefix, name, path, opts)}\``, 'Usage');
  let referenceAuthor: User | null | undefined;

  for (let i = 0; i < opts.length; i++) {
    const o = opts[i];
    const required = Boolean(o.required);
    const tok = toks[cursor];

    if (o.type === 11) { // attachment
      const att = ctx.message.attachments.first();
      if (att) values.set(o.name, att);
      else if (required) throw new UserFacingError('Attach an image/file to your message.', 'Missing Attachment');
      continue;
    }

    if (o.type === 6 || o.type === 9) { // user / mentionable
      let user = tok ? await resolveUser(ctx.client, tok.value) : null;
      if (user) cursor++;
      else if (o.type === 9 && tok) {
        const role = resolveRole(ctx.guild, tok.value);
        if (role) { values.set(o.name, role); cursor++; continue; }
      }
      if (!user && required && ctx.message.reference?.messageId) {
        if (referenceAuthor === undefined) {
          const ref = await ctx.message.channel.messages.fetch(ctx.message.reference.messageId).catch(() => null);
          referenceAuthor = ref?.author ?? null;
        }
        user = referenceAuthor;
      }
      if (user) {
        values.set(o.name, user);
        members.set(o.name, await ctx.guild.members.fetch(user.id).catch(() => null));
      } else if (required) throw usage();
      continue;
    }

    if (o.type === 7) { // channel (optional ones default to the current channel inside the command)
      const ch = tok ? await resolveChannel(ctx.guild, tok.value) : null;
      if (ch) { values.set(o.name, ch); cursor++; }
      else if (required) throw usage();
      continue;
    }

    if (o.type === 8) { // role
      const r = tok ? resolveRole(ctx.guild, tok.value) : null;
      if (r) { values.set(o.name, r); cursor++; }
      else if (required) throw usage();
      continue;
    }

    if (o.type === 4 || o.type === 10) { // integer / number
      const n = tok && /^-?\d+(\.\d+)?$/.test(tok.value) ? Number(tok.value) : NaN;
      if (!Number.isNaN(n) && (o.type === 10 || Number.isInteger(n))) { values.set(o.name, n); cursor++; }
      else if (required) throw usage();
      continue;
    }

    if (o.type === 5) { // boolean
      const w = tok?.value.toLowerCase();
      if (w && TRUE.has(w)) { values.set(o.name, true); cursor++; }
      else if (w && FALSE.has(w)) { values.set(o.name, false); cursor++; }
      else if (required) throw usage();
      continue;
    }

    if (o.type === 3) { // string
      if (o.choices && o.choices.length > 0) {
        const w = tok?.value.toLowerCase();
        const hit = o.choices.find((c) => String(c.value).toLowerCase() === w || c.name.toLowerCase() === w);
        if (hit) { values.set(o.name, String(hit.value)); cursor++; }
        else if (required) throw new UserFacingError(`\`${o.name}\` must be one of: ${o.choices.map((c) => `\`${c.value}\``).join(', ')}`, 'Usage');
        continue;
      }
      const isTail = opts.slice(i + 1).every((x) => x.type === 11);
      if (tok) {
        if (isTail) { values.set(o.name, raw.slice(tok.start).replace(/^"|"$/g, '')); cursor = toks.length; }
        else { values.set(o.name, tok.value); cursor++; }
      } else if (required) throw usage();
    }
  }

  return new PrefixOptions(values, members, sub, group);
}

// ---------------------------------------------------------------------------
// Slash-interaction look-alike
// ---------------------------------------------------------------------------
type Payload = Record<string, unknown>;

function cleanPayload(opts: unknown): Payload {
  const p: Payload = typeof opts === 'string' ? { content: opts } : { ...(opts as Payload) };
  delete p.ephemeral; delete p.flags; delete p.fetchReply; delete p.withResponse;
  p.allowedMentions = { repliedUser: false, ...((p.allowedMentions as object) ?? {}) };
  return p;
}

export class PrefixInteraction {
  public replied = false;
  public deferred = false;
  public options: PrefixOptions = new PrefixOptions();
  public readonly id: string;
  public readonly commandName: string;
  private replyMsg: Message | null = null;

  constructor(public readonly message: Message, commandName: string, public readonly client: VeltrixClient) {
    this.id = `prefix-${message.id}`;
    this.commandName = commandName;
  }

  get user(): User { return this.message.author; }
  get member(): GuildMember | null { return this.message.member; }
  get guild(): Guild | null { return this.message.guild; }
  get guildId(): string | null { return this.message.guildId; }
  get channel() { return this.message.channel; }
  get channelId(): string { return this.message.channelId; }
  get memberPermissions() { return this.message.member?.permissions ?? null; }
  get createdTimestamp(): number { return this.message.createdTimestamp; }

  inGuild(): boolean { return Boolean(this.message.guild); }
  isRepliable(): boolean { return true; }
  isChatInputCommand(): boolean { return true; }
  isAutocomplete(): boolean { return false; }
  isMessageComponent(): boolean { return false; }
  isModalSubmit(): boolean { return false; }
  isButton(): boolean { return false; }
  isStringSelectMenu(): boolean { return false; }

  private async send(payload: Payload): Promise<Message> {
    try {
      return await this.message.reply(payload as never);
    } catch {
      return (await (this.message.channel as unknown as { send: (p: unknown) => Promise<Message> }).send(payload)) as Message;
    }
  }

  async reply(opts: unknown): Promise<Message> {
    const ephemeral = typeof opts === 'object' && opts !== null && (opts as Payload).ephemeral === true;
    this.replied = true;
    this.replyMsg = await this.send(cleanPayload(opts));
    // Private-style notices tidy themselves away, but setup panels / menus (anything with components) must stay.
    const interactive = typeof opts === 'object' && opts !== null && Array.isArray((opts as Payload).components) && ((opts as Payload).components as unknown[]).length > 0;
    if (ephemeral && !interactive) setTimeout(() => void this.replyMsg?.delete().catch(() => null), 15_000).unref();
    return this.replyMsg;
  }

  async deferReply(): Promise<void> {
    this.deferred = true;
    await (this.message.channel as unknown as { sendTyping?: () => Promise<void> }).sendTyping?.().catch(() => null);
  }

  async editReply(opts: unknown): Promise<Message> {
    const payload = cleanPayload(opts);
    this.replied = true;
    if (this.replyMsg) {
      this.replyMsg = await this.replyMsg.edit(payload as never).catch(async () => this.send(payload));
    } else {
      this.replyMsg = await this.send(payload);
    }
    return this.replyMsg;
  }

  async followUp(opts: unknown): Promise<Message> { return this.send(cleanPayload(opts)); }
  async deleteReply(): Promise<void> { await this.replyMsg?.delete().catch(() => null); }
  async fetchReply(): Promise<Message | null> { return this.replyMsg; }
  async showModal(): Promise<void> {
    throw new UserFacingError(`That action needs a form, so it only works as a slash command: \`/${this.commandName}\`.`, 'Use Slash Command');
  }
}

// ---------------------------------------------------------------------------
// Entry point used by messageCreate
// ---------------------------------------------------------------------------
const cooldowns = new Map<string, number>();

function memberAllowed(cmd: VeltrixCommand, member: GuildMember): boolean {
  if (cmd.permissions && cmd.permissions.length > 0 && !member.permissions.has(cmd.permissions)) return false;
  const def = (cmd.data.toJSON() as { default_member_permissions?: string | null }).default_member_permissions;
  if (def && !member.permissions.has(BigInt(def))) return false;
  return true;
}

function resolveCommand(client: VeltrixClient, word: string): VeltrixCommand | undefined {
  const direct = client.commands.get(word);
  if (direct) return direct;
  const alias = client.aliases.get(word) ?? WORD_ALIASES[word];
  return alias ? client.commands.get(alias) : undefined;
}

/** Returns true when the message was a command (handled or rejected), false to let other features see it. */
export async function handlePrefixMessage(client: VeltrixClient, message: Message): Promise<boolean> {
  if (!message.guild || !message.member || message.author.bot || !message.content) return false;
  const prefix = getGuildConfig(message.guild.id).prefix;
  const content = message.content;

  let rest: string | null = null;
  let viaNoPrefix = false;
  if (content.startsWith(prefix)) {
    rest = content.slice(prefix.length).trim();
  } else if (client.user && new RegExp(`^<@!?${client.user.id}>\\s+\\S`).test(content)) {
    rest = content.replace(/^<@!?\d+>\s*/, '').trim();
  } else if (isNoPrefixEnabled(message.guild.id)) {
    const trimmed = content.trim();
    const word = trimmed.split(/\s+/)[0]?.toLowerCase();
    if (!word || !NO_PREFIX_WORDS.has(word)) return false;
    if (['lock', 'unlock', 'hide', 'unhide'].includes(word) && !CHANNEL_ONLY_WORDS.test(trimmed)) return false;
    rest = trimmed;
    viaNoPrefix = true;
  }
  if (!rest) return false;

  const toks = tokenize(rest);
  if (toks.length === 0) return false;
  const word = toks[0].value.toLowerCase();
  const cmd = resolveCommand(client, word);
  if (!cmd) return false;
  if (viaNoPrefix && !NO_PREFIX_WORDS.has(cmd.data.name)) return false;

  const adapter = new PrefixInteraction(message, cmd.data.name, client);

  if (!memberAllowed(cmd, message.member)) {
    if (viaNoPrefix) return false; // regular chat from a non-moderator: not a command
    await reportInteractionError(adapter as never, new UserFacingError('You do not have the required Discord permissions to run this command.', 'Missing Permissions'));
    return true;
  }

  if (isCommandDisabled(message.guild.id, cmd.data.name)) {
    if (viaNoPrefix) return false;
    await reportInteractionError(adapter as never, new UserFacingError('This command has been disabled by the server administrators.', 'Command Disabled'));
    return true;
  }

  const last = cooldowns.get(message.author.id) ?? 0;
  if (Date.now() - last < 1000) return true; // silently drop rapid-fire commands
  cooldowns.set(message.author.id, Date.now());
  if (cooldowns.size > 500) for (const [k, t] of cooldowns) if (Date.now() - t > 60_000) cooldowns.delete(k);

  try {
    adapter.options = await parseArgs(cmd, toks.slice(1), rest, {
      client, message, guild: message.guild, prefix,
    });
    logger.debug(`Prefix command ${prefix}${cmd.data.name} by ${message.author.id} in ${message.guild.id}${viaNoPrefix ? ' (no-prefix)' : ''}`);
    await withTimeout(cmd.execute(adapter as never, client), COMMAND_TIMEOUT_MS, `${prefix}${cmd.data.name}`);
    await ensureAcknowledged(adapter as never, 'That command could not be completed here.');
  } catch (err) {
    if (viaNoPrefix && err instanceof UserFacingError) return false; // looked like chat, not a command
    await reportInteractionError(adapter as never, err);
  }
  return true;
}
