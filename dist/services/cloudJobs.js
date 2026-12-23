import { PermissionFlagsBits } from 'discord.js';
import { buildEmbed, buildPanelComponents as buildInfoComponents, isEmpty } from '../commands/utility/embedbuilder.js';
import { createInfoPanel, setInfoPanelMessage } from '../database/repositories/panelRepo.js';
import { UserFacingError } from '../utils/interaction.js';
import { applySettings } from './guildSettings.js';
import { makeTicketType, publishTicketPanel, removeTicketPanel } from './ticketPanels.js';
/**
 * Work requested from the website dashboard. Everything arriving here is UNTRUSTED input:
 * it is validated again and the requester's permissions are re-checked against Discord.
 */
const SNOWFLAKE = /^\d{17,20}$/;
const isId = (v) => typeof v === 'string' && SNOWFLAKE.test(v);
const str = (v, min, max, label) => {
    if (typeof v !== 'string')
        throw new UserFacingError(`${label} is required.`, 'Invalid Request');
    const t = v.trim();
    if (t.length < min || t.length > max)
        throw new UserFacingError(`${label} must be ${min === 0 ? 'at most' : `${min}-`}${max} characters.`, 'Invalid Request');
    return t;
};
const optStr = (v, max, label) => {
    if (v === undefined || v === null || v === '')
        return undefined;
    return str(v, 0, max, label) || undefined;
};
const url = (v, label) => {
    const s = optStr(v, 500, label);
    if (s && !/^https?:\/\/\S+$/i.test(s))
        throw new UserFacingError(`${label} must start with http:// or https://`, 'Invalid Request');
    return s;
};
const obj = (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v))
        throw new UserFacingError('Malformed request.', 'Invalid Request');
    return v;
};
export async function verifyRequester(guild, userId) {
    if (!isId(userId))
        throw new UserFacingError('Invalid requester.', 'Forbidden');
    if (guild.ownerId === userId)
        return;
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member)
        throw new UserFacingError('You are not a member of this server.', 'Forbidden');
    if (!member.permissions.has(PermissionFlagsBits.Administrator) && !member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        throw new UserFacingError('You need Administrator or Manage Server in this server to do that.', 'Forbidden');
    }
}
// ---------------------------------------------------------------------------
// ticket_panel_publish
// ---------------------------------------------------------------------------
async function ticketPublish(guild, raw) {
    const p = obj(raw);
    if (!isId(p.channelId))
        throw new UserFacingError('Choose the panel channel.', 'Invalid Request');
    for (const k of ['parentId', 'transcriptId'])
        if (p[k] != null && p[k] !== '' && !isId(p[k]))
            throw new UserFacingError(`Invalid ${k}.`, 'Invalid Request');
    if (!Array.isArray(p.roleIds) || p.roleIds.length > 5 || !p.roleIds.every(isId))
        throw new UserFacingError('Choose up to 5 support roles.', 'Invalid Request');
    for (const r of p.roleIds)
        if (!guild.roles.cache.has(r))
            throw new UserFacingError('One of the support roles does not exist.', 'Invalid Request');
    if (p.style !== 'dropdown' && p.style !== 'buttons')
        throw new UserFacingError('Style must be dropdown or buttons.', 'Invalid Request');
    if (!Array.isArray(p.types) || p.types.length < 1 || p.types.length > 10)
        throw new UserFacingError('Add between 1 and 10 ticket types.', 'Invalid Request');
    const types = p.types.map((t, i) => {
        const o = obj(t);
        return makeTicketType({ emoji: optStr(o.emoji, 64, 'Emoji'), name: str(o.name, 1, 80, 'Ticket type name'), description: optStr(o.description, 100, 'Type description') ?? '' }, i);
    });
    const panelId = p.panelId == null ? undefined : Number(p.panelId);
    if (panelId !== undefined && !Number.isInteger(panelId))
        throw new UserFacingError('Invalid panel.', 'Invalid Request');
    const res = await publishTicketPanel(guild, {
        panelId, channelId: p.channelId, parentId: p.parentId || undefined, transcriptId: p.transcriptId || undefined,
        roleIds: p.roleIds, style: p.style, title: str(p.title, 1, 256, 'Title'), description: str(p.description, 1, 2000, 'Description'), types,
    });
    return { panelId: res.panelId, messageUrl: res.messageUrl, channelId: res.channelId };
}
async function ticketDelete(guild, raw) {
    const panelId = Number(obj(raw).panelId);
    if (!Number.isInteger(panelId))
        throw new UserFacingError('Invalid panel.', 'Invalid Request');
    await removeTicketPanel(guild, panelId);
    return { deleted: panelId };
}
// ---------------------------------------------------------------------------
// embed_send
// ---------------------------------------------------------------------------
function parseEmbed(raw) {
    const e = obj(raw);
    const colorStr = typeof e.color === 'string' ? e.color.replace(/^#/, '') : '';
    if (!/^[0-9a-fA-F]{6}$/.test(colorStr))
        throw new UserFacingError('Colour must be a hex code such as #8b5cf6.', 'Invalid Request');
    const fieldsRaw = Array.isArray(e.fields) ? e.fields : [];
    if (fieldsRaw.length > 25)
        throw new UserFacingError('An embed can have at most 25 fields.', 'Invalid Request');
    const embed = {
        title: optStr(e.title, 256, 'Title'), description: optStr(e.description, 4000, 'Description'), color: parseInt(colorStr, 16),
        authorName: optStr(e.authorName, 256, 'Author name'), authorIcon: url(e.authorIcon, 'Author icon'),
        footerText: optStr(e.footerText, 2048, 'Footer text'), footerIcon: url(e.footerIcon, 'Footer icon'),
        thumbnail: url(e.thumbnail, 'Thumbnail'), image: url(e.image, 'Image'), timestamp: e.timestamp === true,
        fields: fieldsRaw.map((f) => { const o = obj(f); return { name: str(o.name, 1, 256, 'Field name'), value: str(o.value, 1, 1024, 'Field text'), inline: o.inline === true }; }),
    };
    const size = (embed.title?.length ?? 0) + (embed.description?.length ?? 0) + (embed.authorName?.length ?? 0) + (embed.footerText?.length ?? 0) + embed.fields.reduce((a, f) => a + f.name.length + f.value.length, 0);
    if (size > 5800)
        throw new UserFacingError('That embed is longer than Discord allows (6000 characters).', 'Invalid Request');
    if (isEmpty(embed))
        throw new UserFacingError('The embed is empty.', 'Invalid Request');
    return embed;
}
async function embedSend(guild, raw, requestedBy) {
    const p = obj(raw);
    if (!isId(p.channelId))
        throw new UserFacingError('Choose a channel.', 'Invalid Request');
    const embed = parseEmbed(p.embed);
    const mode = p.mode === 'buttons' ? 'buttons' : 'dropdown';
    const itemsRaw = Array.isArray(p.items) ? p.items : [];
    const max = mode === 'dropdown' ? 25 : 10;
    if (itemsRaw.length > max)
        throw new UserFacingError(`At most ${max} ${mode === 'dropdown' ? 'options' : 'buttons'}.`, 'Invalid Request');
    const items = itemsRaw.map((it) => {
        const o = obj(it);
        const item = { label: str(o.label, 1, 80, 'Item label'), emoji: optStr(o.emoji, 64, 'Emoji') };
        const link = mode === 'buttons' ? url(o.url, 'Button link') : undefined;
        if (link)
            item.url = link;
        else {
            const title = optStr(o.responseTitle, 256, 'Response title');
            const description = optStr(o.responseDescription, 2000, 'Response text');
            if (!title && !description)
                throw new UserFacingError(`"${item.label}" needs a response title or text (or a link for a button).`, 'Invalid Request');
            item.response = { title: title ?? item.label, description: description ?? '' };
        }
        return item;
    });
    const channel = guild.channels.cache.get(p.channelId);
    if (!channel?.isTextBased())
        throw new UserFacingError('The target must be a text channel.', 'Invalid Channel');
    const me = guild.members.me;
    if (!me || !channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        throw new UserFacingError(`I cannot send embeds in <#${channel.id}>.`, 'Missing Bot Permissions');
    }
    const requester = guild.ownerId === requestedBy ? null : await guild.members.fetch(requestedBy).catch(() => null);
    if (requester && !channel.permissionsFor(requester)?.has(PermissionFlagsBits.SendMessages)) {
        throw new UserFacingError(`You cannot send messages in <#${channel.id}>.`, 'Forbidden');
    }
    let panel = null;
    let components = [];
    if (items.length > 0) {
        try {
            buildInfoComponents({ id: 0, mode, items });
        }
        catch {
            throw new UserFacingError('One of the emojis is not valid.', 'Invalid Request');
        }
        panel = createInfoPanel(guild.id, requestedBy, mode, items);
        components = buildInfoComponents(panel);
    }
    const msg = await channel.send({ embeds: [buildEmbed(embed)], components });
    if (panel)
        setInfoPanelMessage(panel.id, channel.id, msg.id);
    return { messageUrl: msg.url, channelId: channel.id };
}
let knownCommands = new Set();
export function setKnownCommands(names) { knownCommands = new Set(names); }
async function settingsUpdate(guild, raw) {
    const p = obj(raw);
    if (typeof p.section !== 'string')
        throw new UserFacingError('Unknown settings section.', 'Invalid Request');
    const saved = applySettings(guild, p.section, p.values, knownCommands);
    return { section: p.section, saved };
}
export const JOB_HANDLERS = {
    ticket_panel_publish: (g, p) => ticketPublish(g, p),
    ticket_panel_delete: (g, p) => ticketDelete(g, p),
    embed_send: (g, p, by) => embedSend(g, p, by),
    settings_update: (g, p) => settingsUpdate(g, p),
};
