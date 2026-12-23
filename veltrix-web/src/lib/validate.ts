import type { GuildChannel, GuildRole } from './discord';
import { SECTIONS_DEF } from './settingsSchema';

/** Server-side validation of dashboard requests. The bot validates again before acting. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ID = /^\d{17,20}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v);

function text(v: unknown, label: string, min: number, max: number): Result<string> {
  if (typeof v !== 'string') return fail(`${label} is required.`);
  const t = v.trim();
  if (t.length < min) return fail(`${label} is required.`);
  if (t.length > max) return fail(`${label} must be at most ${max} characters.`);
  return { ok: true, value: t };
}
function optText(v: unknown, label: string, max: number): Result<string> {
  if (v == null || v === '') return { ok: true, value: '' };
  return text(v, label, 0, max);
}
function optUrl(v: unknown, label: string): Result<string> {
  const t = optText(v, label, 500);
  if (!t.ok) return t;
  if (t.value && !isUrl(t.value)) return fail(`${label} must start with http:// or https://`);
  return t;
}

export interface Meta { channels: GuildChannel[]; roles: GuildRole[] }
const channelOk = (m: Meta, id: unknown, types: number[]) => typeof id === 'string' && m.channels.some((c) => c.id === id && types.includes(c.type));

export function validateTicketPublish(p: unknown, meta: Meta): Result<Record<string, unknown>> {
  if (!p || typeof p !== 'object') return fail('Malformed request.');
  const o = p as Record<string, unknown>;
  if (!channelOk(meta, o.channelId, [0, 5])) return fail('Choose a valid panel channel.');
  if (o.parentId && !channelOk(meta, o.parentId, [4])) return fail('The ticket category must be a category channel.');
  if (o.transcriptId && !channelOk(meta, o.transcriptId, [0, 5])) return fail('The transcript channel must be a text channel.');
  if (!Array.isArray(o.roleIds) || o.roleIds.length > 5 || !o.roleIds.every((r) => isId(r) && meta.roles.some((x) => x.id === r))) return fail('Choose up to 5 valid support roles.');
  if (o.style !== 'dropdown' && o.style !== 'buttons') return fail('Style must be dropdown or buttons.');
  const title = text(o.title, 'Title', 1, 256); if (!title.ok) return title;
  const description = text(o.description, 'Description', 1, 2000); if (!description.ok) return description;
  if (!Array.isArray(o.types) || o.types.length < 1 || o.types.length > 10) return fail('Add between 1 and 10 ticket types.');
  const types = [];
  for (const t of o.types as Array<Record<string, unknown>>) {
    const name = text(t?.name, 'Ticket type name', 1, 80); if (!name.ok) return name;
    const desc = optText(t?.description, 'Type description', 100); if (!desc.ok) return desc;
    const emoji = optText(t?.emoji, 'Emoji', 64); if (!emoji.ok) return emoji;
    types.push({ name: name.value, description: desc.value, emoji: emoji.value });
  }
  const panelId = o.panelId == null ? undefined : Number(o.panelId);
  if (panelId !== undefined && !Number.isInteger(panelId)) return fail('Invalid panel.');
  return { ok: true, value: { panelId, channelId: o.channelId, parentId: o.parentId || undefined, transcriptId: o.transcriptId || undefined, roleIds: o.roleIds, style: o.style, title: title.value, description: description.value, types } };
}

export function validateTicketDelete(p: unknown): Result<Record<string, unknown>> {
  const id = Number((p as { panelId?: unknown } | null)?.panelId);
  return Number.isInteger(id) ? { ok: true, value: { panelId: id } } : fail('Invalid panel.');
}

export function validateEmbedSend(p: unknown, meta: Meta): Result<Record<string, unknown>> {
  if (!p || typeof p !== 'object') return fail('Malformed request.');
  const o = p as Record<string, unknown>;
  if (!channelOk(meta, o.channelId, [0, 5])) return fail('Choose a valid text channel.');
  const e = o.embed as Record<string, unknown> | undefined;
  if (!e || typeof e !== 'object') return fail('Embed is missing.');
  if (typeof e.color !== 'string' || !/^#?[0-9a-fA-F]{6}$/.test(e.color)) return fail('Colour must be a hex code such as #8b5cf6.');
  const embed: Record<string, unknown> = { color: e.color, timestamp: e.timestamp === true };
  for (const [k, label, max] of [['title', 'Title', 256], ['description', 'Description', 4000], ['authorName', 'Author name', 256], ['footerText', 'Footer text', 2048]] as const) {
    const r = optText(e[k], label, max); if (!r.ok) return r; embed[k] = r.value;
  }
  for (const [k, label] of [['authorIcon', 'Author icon'], ['footerIcon', 'Footer icon'], ['thumbnail', 'Thumbnail'], ['image', 'Image']] as const) {
    const r = optUrl(e[k], label); if (!r.ok) return r; embed[k] = r.value;
  }
  const fields = Array.isArray(e.fields) ? (e.fields as Array<Record<string, unknown>>) : [];
  if (fields.length > 25) return fail('An embed can have at most 25 fields.');
  embed.fields = [];
  for (const f of fields) {
    const n = text(f?.name, 'Field name', 1, 256); if (!n.ok) return n;
    const v = text(f?.value, 'Field text', 1, 1024); if (!v.ok) return v;
    (embed.fields as unknown[]).push({ name: n.value, value: v.value, inline: f?.inline === true });
  }
  const mode = o.mode === 'buttons' ? 'buttons' : 'dropdown';
  const items = Array.isArray(o.items) ? (o.items as Array<Record<string, unknown>>) : [];
  if (items.length > (mode === 'dropdown' ? 25 : 10)) return fail(`Too many ${mode === 'dropdown' ? 'options' : 'buttons'}.`);
  const outItems = [];
  for (const it of items) {
    const label = text(it?.label, 'Item label', 1, 80); if (!label.ok) return label;
    const emoji = optText(it?.emoji, 'Emoji', 64); if (!emoji.ok) return emoji;
    const link = mode === 'buttons' ? optUrl(it?.url, 'Button link') : { ok: true as const, value: '' }; if (!link.ok) return link;
    const rt = optText(it?.responseTitle, 'Response title', 256); if (!rt.ok) return rt;
    const rd = optText(it?.responseDescription, 'Response text', 2000); if (!rd.ok) return rd;
    if (!link.value && !rt.value && !rd.value) return fail(`"${label.value}" needs a response title or text (or a link for a button).`);
    outItems.push({ label: label.value, emoji: emoji.value, url: link.value, responseTitle: rt.value, responseDescription: rd.value });
  }
  return { ok: true, value: { channelId: o.channelId, embed, mode, items: outItems } };
}

/** Validates a settings change against the same schema the form is built from. */
export function validateSettings(p: unknown, meta: Meta, knownCommands: string[]): Result<Record<string, unknown>> {
  if (!p || typeof p !== 'object') return fail('Malformed request.');
  const o = p as { section?: unknown; values?: unknown };
  if (typeof o.section !== 'string') return fail('Unknown settings section.');
  if (!o.values || typeof o.values !== 'object' || Array.isArray(o.values)) return fail('Malformed settings.');
  const values = o.values as Record<string, unknown>;

  if (o.section === 'commands') {
    const d = values.disabled;
    if (!Array.isArray(d) || d.length > 100 || !d.every((x) => typeof x === 'string' && knownCommands.includes(x) && x !== 'help')) return fail('Choose existing commands (help cannot be disabled).');
    return { ok: true, value: { section: 'commands', values: { disabled: d } } };
  }
  const def = SECTIONS_DEF[o.section];
  if (!def) return fail('Unknown settings section.');
  const fields = new Map(def.groups.flatMap((g) => g.fields).map((f) => [f.key, f]));
  const textIds = (id: unknown) => channelOk(meta, id, [0, 5]);
  const clean: Record<string, unknown> = {};
  const src = o.section === 'logging' ? ((values.channels ?? {}) as Record<string, unknown>) : values;
  if (typeof src !== 'object' || Array.isArray(src)) return fail('Malformed settings.');

  for (const [k, v] of Object.entries(src)) {
    const f = fields.get(k);
    if (!f) return fail(`Unknown setting "${k}".`);
    switch (f.type) {
      case 'bool': if (typeof v !== 'boolean') return fail(`${f.label}: must be on or off.`); break;
      case 'int': if (typeof v !== 'number' || !Number.isInteger(v) || v < f.min || v > f.max) return fail(`${f.label}: must be a whole number from ${f.min} to ${f.max}.`); break;
      case 'enum': if (typeof v !== 'string' || !f.options.some((x) => x.value === v)) return fail(`${f.label}: choose one of the options.`); break;
      case 'channel': if (v !== null && !textIds(v)) return fail(`${f.label}: choose a text channel from this server.`); break;
      case 'channels': if (!Array.isArray(v) || v.length > f.max || !v.every(textIds)) return fail(`${f.label}: choose up to ${f.max} text channels from this server.`); break;
      case 'roles': if (!Array.isArray(v) || v.length > f.max || !v.every((r) => isId(r) && meta.roles.some((x) => x.id === r))) return fail(`${f.label}: choose up to ${f.max} roles from this server.`); break;
      case 'words': if (!Array.isArray(v) || v.length > f.max || !v.every((w) => typeof w === 'string' && w.trim().length <= f.len)) return fail(`${f.label}: at most ${f.max} entries of ${f.len} characters.`); break;
      case 'text': if (typeof v !== 'string' || v.length < 1 || v.length > f.max || /[\s`]/.test(v)) return fail(`${f.label}: 1 to ${f.max} characters, no spaces.`); break;
    }
    clean[k] = v;
  }
  if (Object.keys(clean).length === 0) return fail('Nothing to change.');
  return { ok: true, value: { section: o.section, values: o.section === 'logging' ? { channels: clean } : clean } };
}
