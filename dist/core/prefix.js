import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { isNoPrefixEnabled } from '../database/repositories/settingsRepo.js';
import { COMMAND_TIMEOUT_MS, UserFacingError, ensureAcknowledged, reportInteractionError, withTimeout, } from '../utils/interaction.js';
import { isCommandDisabled } from '../services/guildSettings.js';
import { logger } from '../utils/logger.js';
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
const WORD_ALIASES = {
    clear: 'purge', whois: 'userinfo', pfp: 'avatar', av: 'avatar', eb: 'embedbuilder',
    userstats: 'stats', profile: 'stats', ustats: 'stats', tsetup: 'ticket-setup', logsetup: 'autosetuplog',
};
export function tokenize(text) {
    const out = [];
    const re = /"([^"]+)"|(\S+)/g;
    let m;
    while ((m = re.exec(text)))
        out.push({ value: m[1] ?? m[2], start: m.index, end: m.index + m[0].length });
    return out;
}
// ---------------------------------------------------------------------------
// Option container (mirrors CommandInteractionOptionResolver)
// ---------------------------------------------------------------------------
export class PrefixOptions {
    values;
    members;
    sub;
    group;
    constructor(values = new Map(), members = new Map(), sub = null, group = null) {
        this.values = values;
        this.members = members;
        this.sub = sub;
        this.group = group;
    }
    get(name, required) {
        const v = (this.values.get(name) ?? null);
        if (v === null && required)
            throw new UserFacingError(`The \`${name}\` option is required.`, 'Missing Argument');
        return v;
    }
    getSubcommand(required = true) {
        if (!this.sub && required)
            throw new UserFacingError('Choose a sub-command.', 'Missing Argument');
        return this.sub;
    }
    getSubcommandGroup(required = false) {
        if (!this.group && required)
            throw new UserFacingError('Choose a sub-command group.', 'Missing Argument');
        return this.group;
    }
    getString(name, required = false) { return this.get(name, required); }
    getInteger(name, required = false) { return this.get(name, required); }
    getNumber(name, required = false) { return this.get(name, required); }
    getBoolean(name, required = false) { return this.get(name, required); }
    getUser(name, required = false) { return this.get(name, required); }
    getMember(name) { return this.members.get(name) ?? null; }
    getChannel(name, required = false) { return this.get(name, required); }
    getRole(name, required = false) { return this.get(name, required); }
    getMentionable(name, required = false) { return this.get(name, required); }
    getAttachment(name, required = false) { return this.get(name, required); }
}
// ---------------------------------------------------------------------------
// Resolving mentions / ids / names
// ---------------------------------------------------------------------------
async function resolveUser(client, token) {
    const id = token.match(/^<@!?(\d{17,20})>$/)?.[1] ?? (ID.test(token) ? token : null);
    return id ? client.users.fetch(id).catch(() => null) : null;
}
async function resolveChannel(guild, token) {
    const id = token.match(/^<#(\d{17,20})>$/)?.[1] ?? (ID.test(token) ? token : null);
    if (id)
        return guild.channels.cache.get(id) ?? (await guild.channels.fetch(id).catch(() => null));
    const name = token.replace(/^#/, '').toLowerCase();
    return guild.channels.cache.find((c) => c.name.toLowerCase() === name) ?? null;
}
function resolveRole(guild, token) {
    const id = token.match(/^<@&(\d{17,20})>$/)?.[1] ?? (ID.test(token) ? token : null);
    if (id)
        return guild.roles.cache.get(id) ?? null;
    const name = token.replace(/^@/, '').toLowerCase();
    return guild.roles.cache.find((r) => r.name.toLowerCase() === name) ?? null;
}
const TRUE = new Set(['true', 'yes', 'on', 'enable', 'enabled', 'y', '1']);
const FALSE = new Set(['false', 'no', 'off', 'disable', 'disabled', 'n', '0']);
export function usageLine(prefix, name, sub, opts) {
    const parts = opts.filter((o) => o.type !== 1 && o.type !== 2).map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`));
    return `${prefix}${[name, ...sub].join(' ')}${parts.length ? ' ' + parts.join(' ') : ''}`;
}
/** Parses the text after the command name into option values, following the command's definition. */
export async function parseArgs(cmd, toks, raw, ctx) {
    const json = cmd.data.toJSON();
    const top = (json.options ?? []);
    const name = json.name;
    let opts = top;
    let sub = null;
    let group = null;
    let cursor = 0;
    const path = [];
    if (top.some((o) => o.type === 1 || o.type === 2)) {
        const w = toks[0]?.value.toLowerCase();
        const g = top.find((o) => o.type === 2 && o.name === w);
        if (g) {
            const w2 = toks[1]?.value.toLowerCase();
            const s = (g.options ?? []).find((o) => o.name === w2);
            if (!s)
                throw new UserFacingError(`Usage: \`${ctx.prefix}${name} ${g.name} <${(g.options ?? []).map((o) => o.name).join('|')}>\``, 'Usage');
            group = g.name;
            sub = s.name;
            opts = (s.options ?? []);
            cursor = 2;
            path.push(g.name, s.name);
        }
        else {
            const s = top.find((o) => o.type === 1 && o.name === w);
            if (!s) {
                const names = top.filter((o) => o.type === 1 || o.type === 2).map((o) => o.name).join(' | ');
                throw new UserFacingError(`Usage: \`${ctx.prefix}${name} <${names}>\``, 'Usage');
            }
            sub = s.name;
            opts = (s.options ?? []);
            cursor = 1;
            path.push(s.name);
        }
    }
    const values = new Map();
    const members = new Map();
    const usage = () => new UserFacingError(`Usage: \`${usageLine(ctx.prefix, name, path, opts)}\``, 'Usage');
    let referenceAuthor;
    for (let i = 0; i < opts.length; i++) {
        const o = opts[i];
        const required = Boolean(o.required);
        const tok = toks[cursor];
        if (o.type === 11) { // attachment
            const att = ctx.message.attachments.first();
            if (att)
                values.set(o.name, att);
            else if (required)
                throw new UserFacingError('Attach an image/file to your message.', 'Missing Attachment');
            continue;
        }
        if (o.type === 6 || o.type === 9) { // user / mentionable
            let user = tok ? await resolveUser(ctx.client, tok.value) : null;
            if (user)
                cursor++;
            else if (o.type === 9 && tok) {
                const role = resolveRole(ctx.guild, tok.value);
                if (role) {
                    values.set(o.name, role);
                    cursor++;
                    continue;
                }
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
            }
            else if (required)
                throw usage();
            continue;
        }
        if (o.type === 7) { // channel (optional ones default to the current channel inside the command)
            const ch = tok ? await resolveChannel(ctx.guild, tok.value) : null;
            if (ch) {
                values.set(o.name, ch);
                cursor++;
            }
            else if (required)
                throw usage();
            continue;
        }
        if (o.type === 8) { // role
            const r = tok ? resolveRole(ctx.guild, tok.value) : null;
            if (r) {
                values.set(o.name, r);
                cursor++;
            }
            else if (required)
                throw usage();
            continue;
        }
        if (o.type === 4 || o.type === 10) { // integer / number
            const n = tok && /^-?\d+(\.\d+)?$/.test(tok.value) ? Number(tok.value) : NaN;
            if (!Number.isNaN(n) && (o.type === 10 || Number.isInteger(n))) {
                values.set(o.name, n);
                cursor++;
            }
            else if (required)
                throw usage();
            continue;
        }
        if (o.type === 5) { // boolean
            const w = tok?.value.toLowerCase();
            if (w && TRUE.has(w)) {
                values.set(o.name, true);
                cursor++;
            }
            else if (w && FALSE.has(w)) {
                values.set(o.name, false);
                cursor++;
            }
            else if (required)
                throw usage();
            continue;
        }
        if (o.type === 3) { // string
            if (o.choices && o.choices.length > 0) {
                const w = tok?.value.toLowerCase();
                const hit = o.choices.find((c) => String(c.value).toLowerCase() === w || c.name.toLowerCase() === w);
                if (hit) {
                    values.set(o.name, String(hit.value));
                    cursor++;
                }
                else if (required)
                    throw new UserFacingError(`\`${o.name}\` must be one of: ${o.choices.map((c) => `\`${c.value}\``).join(', ')}`, 'Usage');
                continue;
            }
            const isTail = opts.slice(i + 1).every((x) => x.type === 11);
            if (tok) {
                if (isTail) {
                    values.set(o.name, raw.slice(tok.start).replace(/^"|"$/g, ''));
                    cursor = toks.length;
                }
                else {
                    values.set(o.name, tok.value);
                    cursor++;
                }
            }
            else if (required)
                throw usage();
        }
    }
    return new PrefixOptions(values, members, sub, group);
}
function cleanPayload(opts) {
    const p = typeof opts === 'string' ? { content: opts } : { ...opts };
    delete p.ephemeral;
    delete p.flags;
    delete p.fetchReply;
    delete p.withResponse;
    p.allowedMentions = { repliedUser: false, ...(p.allowedMentions ?? {}) };
    return p;
}
export class PrefixInteraction {
    message;
    client;
    replied = false;
    deferred = false;
    options = new PrefixOptions();
    id;
    commandName;
    replyMsg = null;
    constructor(message, commandName, client) {
        this.message = message;
        this.client = client;
        this.id = `prefix-${message.id}`;
        this.commandName = commandName;
    }
    get user() { return this.message.author; }
    get member() { return this.message.member; }
    get guild() { return this.message.guild; }
    get guildId() { return this.message.guildId; }
    get channel() { return this.message.channel; }
    get channelId() { return this.message.channelId; }
    get memberPermissions() { return this.message.member?.permissions ?? null; }
    get createdTimestamp() { return this.message.createdTimestamp; }
    inGuild() { return Boolean(this.message.guild); }
    isRepliable() { return true; }
    isChatInputCommand() { return true; }
    isAutocomplete() { return false; }
    isMessageComponent() { return false; }
    isModalSubmit() { return false; }
    isButton() { return false; }
    isStringSelectMenu() { return false; }
    async send(payload) {
        try {
            return await this.message.reply(payload);
        }
        catch {
            return (await this.message.channel.send(payload));
        }
    }
    async reply(opts) {
        const ephemeral = typeof opts === 'object' && opts !== null && opts.ephemeral === true;
        this.replied = true;
        this.replyMsg = await this.send(cleanPayload(opts));
        // Private-style notices tidy themselves away, but setup panels / menus (anything with components) must stay.
        const interactive = typeof opts === 'object' && opts !== null && Array.isArray(opts.components) && opts.components.length > 0;
        if (ephemeral && !interactive)
            setTimeout(() => void this.replyMsg?.delete().catch(() => null), 15_000).unref();
        return this.replyMsg;
    }
    async deferReply() {
        this.deferred = true;
        await this.message.channel.sendTyping?.().catch(() => null);
    }
    async editReply(opts) {
        const payload = cleanPayload(opts);
        this.replied = true;
        if (this.replyMsg) {
            this.replyMsg = await this.replyMsg.edit(payload).catch(async () => this.send(payload));
        }
        else {
            this.replyMsg = await this.send(payload);
        }
        return this.replyMsg;
    }
    async followUp(opts) { return this.send(cleanPayload(opts)); }
    async deleteReply() { await this.replyMsg?.delete().catch(() => null); }
    async fetchReply() { return this.replyMsg; }
    async showModal() {
        throw new UserFacingError(`That action needs a form, so it only works as a slash command: \`/${this.commandName}\`.`, 'Use Slash Command');
    }
}
// ---------------------------------------------------------------------------
// Entry point used by messageCreate
// ---------------------------------------------------------------------------
const cooldowns = new Map();
function memberAllowed(cmd, member) {
    if (cmd.permissions && cmd.permissions.length > 0 && !member.permissions.has(cmd.permissions))
        return false;
    const def = cmd.data.toJSON().default_member_permissions;
    if (def && !member.permissions.has(BigInt(def)))
        return false;
    return true;
}
function resolveCommand(client, word) {
    const direct = client.commands.get(word);
    if (direct)
        return direct;
    const alias = client.aliases.get(word) ?? WORD_ALIASES[word];
    return alias ? client.commands.get(alias) : undefined;
}
/** Returns true when the message was a command (handled or rejected), false to let other features see it. */
export async function handlePrefixMessage(client, message) {
    if (!message.guild || !message.member || message.author.bot || !message.content)
        return false;
    const prefix = getGuildConfig(message.guild.id).prefix;
    const content = message.content;
    let rest = null;
    let viaNoPrefix = false;
    if (content.startsWith(prefix)) {
        rest = content.slice(prefix.length).trim();
    }
    else if (client.user && new RegExp(`^<@!?${client.user.id}>\\s+\\S`).test(content)) {
        rest = content.replace(/^<@!?\d+>\s*/, '').trim();
    }
    else if (isNoPrefixEnabled(message.guild.id)) {
        const trimmed = content.trim();
        const word = trimmed.split(/\s+/)[0]?.toLowerCase();
        if (!word || !NO_PREFIX_WORDS.has(word))
            return false;
        if (['lock', 'unlock', 'hide', 'unhide'].includes(word) && !CHANNEL_ONLY_WORDS.test(trimmed))
            return false;
        rest = trimmed;
        viaNoPrefix = true;
    }
    if (!rest)
        return false;
    const toks = tokenize(rest);
    if (toks.length === 0)
        return false;
    const word = toks[0].value.toLowerCase();
    const cmd = resolveCommand(client, word);
    if (!cmd)
        return false;
    if (viaNoPrefix && !NO_PREFIX_WORDS.has(cmd.data.name))
        return false;
    const adapter = new PrefixInteraction(message, cmd.data.name, client);
    if (!memberAllowed(cmd, message.member)) {
        if (viaNoPrefix)
            return false; // regular chat from a non-moderator: not a command
        await reportInteractionError(adapter, new UserFacingError('You do not have the required Discord permissions to run this command.', 'Missing Permissions'));
        return true;
    }
    if (isCommandDisabled(message.guild.id, cmd.data.name)) {
        if (viaNoPrefix)
            return false;
        await reportInteractionError(adapter, new UserFacingError('This command has been disabled by the server administrators.', 'Command Disabled'));
        return true;
    }
    const last = cooldowns.get(message.author.id) ?? 0;
    if (Date.now() - last < 1000)
        return true; // silently drop rapid-fire commands
    cooldowns.set(message.author.id, Date.now());
    if (cooldowns.size > 500)
        for (const [k, t] of cooldowns)
            if (Date.now() - t > 60_000)
                cooldowns.delete(k);
    try {
        adapter.options = await parseArgs(cmd, toks.slice(1), rest, {
            client, message, guild: message.guild, prefix,
        });
        logger.debug(`Prefix command ${prefix}${cmd.data.name} by ${message.author.id} in ${message.guild.id}${viaNoPrefix ? ' (no-prefix)' : ''}`);
        await withTimeout(cmd.execute(adapter, client), COMMAND_TIMEOUT_MS, `${prefix}${cmd.data.name}`);
        await ensureAcknowledged(adapter, 'That command could not be completed here.');
    }
    catch (err) {
        if (viaNoPrefix && err instanceof UserFacingError)
            return false; // looked like chat, not a command
        await reportInteractionError(adapter, err);
    }
    return true;
}
