import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  EmbedBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Interaction,
} from 'discord.js';
import { BRANDING, COLORS } from '../../config/constants.js';
import { emoji } from '../../config/emojis.js';
import { registerRoute } from '../../core/componentRouter.js';
import type { VeltrixCommand } from '../../core/types.js';
import { createInfoPanel, getInfoPanel, setInfoPanelMessage, type InfoPanel, type PanelItem } from '../../database/repositories/panelRepo.js';
import { createSession, endSession, getSession, type Session } from '../../services/wizard.js';
import { UserFacingError } from '../../utils/interaction.js';

/**
 * Interactive embed builder.
 *  - Live preview while you edit (title, description, colour, author, footer, images, fields).
 *  - Optional dropdown OR buttons under the embed. Each option/button shows its own embed
 *    (privately to whoever clicked it) or opens a link. Saved in the database, so the panel keeps
 *    working after restarts.
 */

export interface BuilderEmbed {
  title?: string; description?: string; color: number;
  authorName?: string; authorIcon?: string; footerText?: string; footerIcon?: string;
  thumbnail?: string; image?: string; timestamp: boolean;
  fields: Array<{ name: string; value: string; inline: boolean }>;
}
interface BuilderState {
  channelId: string;
  embed: BuilderEmbed;
  mode: 'dropdown' | 'buttons';
  items: PanelItem[];
}

const MAX_ITEMS = { dropdown: 25, buttons: 10 } as const;
const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s);

function parseColor(input: string): number {
  const m = input.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(m)) throw new UserFacingError('Colour must be a hex code like `#8b5cf6`.', 'Invalid Colour');
  return parseInt(m, 16);
}

function requireUrl(label: string, value: string): string {
  if (value && !isUrl(value)) throw new UserFacingError(`${label} must be a direct link starting with http:// or https://`, 'Invalid Link');
  return value;
}

export function buildEmbed(e: BuilderEmbed): EmbedBuilder {
  const embed = new EmbedBuilder().setColor(e.color);
  if (e.title) embed.setTitle(e.title);
  if (e.description) embed.setDescription(e.description);
  if (e.authorName) embed.setAuthor(e.authorIcon ? { name: e.authorName, iconURL: e.authorIcon } : { name: e.authorName });
  if (e.footerText) embed.setFooter(e.footerIcon ? { text: e.footerText, iconURL: e.footerIcon } : { text: e.footerText });
  if (e.thumbnail) embed.setThumbnail(e.thumbnail);
  if (e.image) embed.setImage(e.image);
  if (e.timestamp) embed.setTimestamp();
  if (e.fields.length) embed.addFields(e.fields);
  return embed;
}

function embedSize(e: BuilderEmbed): number {
  return (e.title?.length ?? 0) + (e.description?.length ?? 0) + (e.authorName?.length ?? 0) + (e.footerText?.length ?? 0) +
    e.fields.reduce((a, f) => a + f.name.length + f.value.length, 0);
}

export const isEmpty = (e: BuilderEmbed) => !e.title && !e.description && !e.image && !e.thumbnail && e.fields.length === 0 && !e.authorName;

// ---------------------------------------------------------------------------
// Rendering the builder page
// ---------------------------------------------------------------------------
function render(s: Session<BuilderState>) {
  const st = s.data;
  const preview = isEmpty(st.embed)
    ? new EmbedBuilder().setColor(COLORS.SECONDARY).setDescription('*Your embed is empty. Use **Edit embed** below to add a title, description, colour and more.*')
    : buildEmbed(st.embed);

  const itemLines = st.items.length
    ? st.items.map((it, i) => `\`${i + 1}\` ${it.emoji ?? ''} **${it.label}** ${it.url ? '→ link' : `→ shows “${it.response?.title ?? 'embed'}”`}`).join('\n')
    : 'None yet. Add a dropdown option or button that shows its own embed when clicked.';

  const info = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`${emoji('brand')} Embed Builder`)
    .setDescription(`${emoji('arrow')} Posting to <#${st.channelId}>\n${emoji('arrow')} Interactive style: **${st.mode === 'dropdown' ? 'Dropdown menu' : 'Buttons'}** (${st.items.length}/${MAX_ITEMS[st.mode]})\n\n${itemLines}`)
    .setFooter({ text: `${BRANDING.FOOTER} • session expires after 20 min idle` });

  const edit = new StringSelectMenuBuilder().setCustomId(`eb:edit:${s.id}`).setPlaceholder('✏️ Edit embed…').addOptions([
    { label: 'Title & Description', value: 'text', emoji: '📝' },
    { label: 'Colour', value: 'color', emoji: '🎨' },
    { label: 'Author', value: 'author', emoji: '👤' },
    { label: 'Footer', value: 'footer', emoji: '🔻' },
    { label: 'Thumbnail & Image', value: 'images', emoji: '🖼️' },
    { label: 'Add field', value: 'field', emoji: '➕' },
    { label: 'Remove last field', value: 'rmfield', emoji: '➖' },
    { label: 'Toggle timestamp', value: 'timestamp', emoji: '🕒' },
    { label: 'Reset embed', value: 'reset', emoji: '♻️' },
  ]);
  const items = new StringSelectMenuBuilder().setCustomId(`eb:items:${s.id}`).setPlaceholder('🧩 Dropdown / buttons…').addOptions([
    { label: st.mode === 'dropdown' ? 'Add dropdown option' : 'Add button', value: 'add', emoji: '➕', description: 'Shows its own embed when clicked' },
    { label: `Switch to ${st.mode === 'dropdown' ? 'buttons' : 'dropdown menu'}`, value: 'mode', emoji: '🔁' },
    { label: 'Remove last item', value: 'remove', emoji: '➖' },
    { label: 'Remove all items', value: 'clear', emoji: '🗑️' },
  ]);
  const channel = new ChannelSelectMenuBuilder()
    .setCustomId(`eb:chan:${s.id}`)
    .setPlaceholder('📤 Choose the channel to send to…')
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);
  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`eb:send:${s.id}`).setLabel('Send').setStyle(ButtonStyle.Success).setEmoji('🚀'),
    new ButtonBuilder().setCustomId(`eb:cancel:${s.id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
  );

  return {
    embeds: [preview, info],
    components: [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(edit),
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(items),
      new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(channel),
      buttons,
    ],
  };
}

// ---------------------------------------------------------------------------
// Published panel components (shared by Send and by the "reset selection" refresh)
// ---------------------------------------------------------------------------
export function buildPanelComponents(panel: Pick<InfoPanel, 'id' | 'mode' | 'items'>) {
  if (panel.mode === 'dropdown') {
    const menu = new StringSelectMenuBuilder().setCustomId(`ip:${panel.id}:menu`).setPlaceholder('Select an option…').addOptions(
      panel.items.slice(0, 25).map((it, i) => ({
        label: it.label.slice(0, 100),
        value: String(i),
        description: it.response?.title?.slice(0, 100),
        emoji: it.emoji || undefined,
      })),
    );
    return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];
  }
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < Math.min(panel.items.length, 25); i += 5) {
    const row = new ActionRowBuilder<ButtonBuilder>();
    panel.items.slice(i, i + 5).forEach((it, j) => {
      const b = new ButtonBuilder().setLabel(it.label.slice(0, 80));
      if (it.url) b.setStyle(ButtonStyle.Link).setURL(it.url);
      else b.setStyle(ButtonStyle.Primary).setCustomId(`ip:${panel.id}:${i + j}`);
      if (it.emoji) b.setEmoji(it.emoji);
      row.addComponents(b);
    });
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Modals
// ---------------------------------------------------------------------------
function input(id: string, label: string, style: 'short' | 'long', opts: { value?: string; max?: number; placeholder?: string; required?: boolean } = {}) {
  const t = new TextInputBuilder()
    .setCustomId(id).setLabel(label)
    .setStyle(style === 'short' ? TextInputStyle.Short : TextInputStyle.Paragraph)
    .setRequired(opts.required ?? false)
    .setMaxLength(opts.max ?? (style === 'short' ? 256 : 4000));
  if (opts.value) t.setValue(opts.value);
  if (opts.placeholder) t.setPlaceholder(opts.placeholder);
  return new ActionRowBuilder<TextInputBuilder>().addComponents(t);
}

function modalFor(kind: string, sid: string, st: BuilderState): ModalBuilder {
  const e = st.embed;
  const m = new ModalBuilder().setCustomId(`eb:m:${kind}:${sid}`);
  switch (kind) {
    case 'text': return m.setTitle('Title & Description').addComponents(
      input('title', 'Title', 'short', { value: e.title, max: 256 }), input('description', 'Description', 'long', { value: e.description, max: 4000 }));
    case 'color': return m.setTitle('Embed Colour').addComponents(
      input('color', 'Hex colour', 'short', { value: `#${e.color.toString(16).padStart(6, '0')}`, max: 7, placeholder: '#8b5cf6', required: true }));
    case 'author': return m.setTitle('Author').addComponents(
      input('name', 'Author name', 'short', { value: e.authorName, max: 256 }), input('icon', 'Author icon link', 'short', { value: e.authorIcon, max: 500 }));
    case 'footer': return m.setTitle('Footer').addComponents(
      input('text', 'Footer text', 'short', { value: e.footerText, max: 2048 }), input('icon', 'Footer icon link', 'short', { value: e.footerIcon, max: 500 }));
    case 'images': return m.setTitle('Images').addComponents(
      input('thumbnail', 'Thumbnail link (small, top right)', 'short', { value: e.thumbnail, max: 500 }), input('image', 'Large image link', 'short', { value: e.image, max: 500 }));
    case 'field': return m.setTitle('Add Field').addComponents(
      input('name', 'Field name', 'short', { max: 256, required: true }), input('value', 'Field text', 'long', { max: 1024, required: true }),
      input('inline', 'Show inline? (yes / no)', 'short', { max: 3, placeholder: 'no' }));
    default: return m.setTitle(st.mode === 'dropdown' ? 'Add Dropdown Option' : 'Add Button').addComponents(
      input('label', st.mode === 'dropdown' ? 'Option label' : 'Button label', 'short', { max: 80, required: true }),
      input('emoji', 'Emoji (optional)', 'short', { max: 64, placeholder: '✨' }),
      input('rtitle', 'Embed title shown when clicked', 'short', { max: 256, required: st.mode === 'dropdown' }),
      input('rdesc', 'Embed text shown when clicked', 'long', { max: 2000, required: st.mode === 'dropdown' }),
      ...(st.mode === 'buttons' ? [input('url', 'OR a link (makes it a link button)', 'short', { max: 500 })] : []));
  }
}

function applyModal(kind: string, get: (id: string) => string, st: BuilderState): void {
  const e = st.embed;
  const v = (id: string) => get(id).trim();
  switch (kind) {
    case 'text': e.title = v('title') || undefined; e.description = v('description') || undefined; break;
    case 'color': e.color = parseColor(v('color')); break;
    case 'author': e.authorName = v('name') || undefined; e.authorIcon = requireUrl('Author icon', v('icon')) || undefined; break;
    case 'footer': e.footerText = v('text') || undefined; e.footerIcon = requireUrl('Footer icon', v('icon')) || undefined; break;
    case 'images': e.thumbnail = requireUrl('Thumbnail', v('thumbnail')) || undefined; e.image = requireUrl('Image', v('image')) || undefined; break;
    case 'field': {
      if (e.fields.length >= 25) throw new UserFacingError('An embed can have at most 25 fields.', 'Too Many Fields');
      e.fields.push({ name: v('name'), value: v('value'), inline: /^(y|yes|true|on|1)$/i.test(v('inline')) });
      break;
    }
    default: {
      if (st.items.length >= MAX_ITEMS[st.mode]) throw new UserFacingError(`You can add at most ${MAX_ITEMS[st.mode]} ${st.mode === 'dropdown' ? 'options' : 'buttons'}.`, 'Limit Reached');
      const url = st.mode === 'buttons' ? requireUrl('Button link', v('url')) : '';
      const item: PanelItem = { label: v('label'), emoji: v('emoji') || undefined };
      if (url) item.url = url;
      else {
        if (!v('rtitle') && !v('rdesc')) throw new UserFacingError('Give the item an embed title or text (or a link for a button).', 'Nothing To Show');
        item.response = { title: v('rtitle') || item.label, description: v('rdesc') };
      }
      st.items.push(item);
    }
  }
  if (embedSize(e) > 5800) throw new UserFacingError('That makes the embed longer than Discord allows (6000 characters).', 'Embed Too Long');
}

// ---------------------------------------------------------------------------
// Interaction handling
// ---------------------------------------------------------------------------
const gone = (i: Interaction & { reply: (o: unknown) => Promise<unknown> }, reason: 'expired' | 'not_owner') =>
  i.reply({
    embeds: [new EmbedBuilder().setColor(COLORS.WARNING).setTitle(reason === 'expired' ? 'Builder Expired' : 'Not Your Builder')
      .setDescription(reason === 'expired' ? 'This builder session timed out. Run `/embedbuilder` again.' : 'This builder belongs to someone else. Run `/embedbuilder` to open your own.')],
    ephemeral: true,
  });

async function handleBuilder(interaction: never): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const i = interaction as any;
  const parts = String(i.customId).split(':'); // eb:<action>:<sid> or eb:m:<kind>:<sid>
  const action = parts[1];
  const sid = action === 'm' ? parts[3] : parts[2];
  const lookup = getSession<BuilderState>(sid, i.user.id);
  if (!lookup.ok) { await gone(i, lookup.reason); return; }
  const s = lookup.session;
  const st = s.data;

  // ----- modal submissions -----
  if (i.isModalSubmit()) {
    applyModal(parts[2], (id) => i.fields.getTextInputValue(id), st);
    await i.update(render(s));
    return;
  }

  // ----- buttons -----
  if (i.isButton()) {
    if (action === 'cancel') {
      endSession(sid);
      await i.update({ embeds: [new EmbedBuilder().setColor(COLORS.SECONDARY).setDescription('Embed builder closed. Nothing was sent.')], components: [] });
      return;
    }
    if (action === 'send') {
      await sendEmbed(i, s);
      return;
    }
  }

  // ----- channel select -----
  if (i.isChannelSelectMenu?.() && action === 'chan') {
    st.channelId = i.values[0];
    await i.update(render(s));
    return;
  }

  // ----- string selects -----
  if (i.isStringSelectMenu()) {
    const v = i.values[0] as string;
    if (action === 'edit') {
      if (['text', 'color', 'author', 'footer', 'images', 'field'].includes(v)) { await i.showModal(modalFor(v, sid, st)); return; }
      if (v === 'rmfield') st.embed.fields.pop();
      if (v === 'timestamp') st.embed.timestamp = !st.embed.timestamp;
      if (v === 'reset') st.embed = { color: COLORS.PRIMARY, timestamp: false, fields: [] };
    } else if (action === 'items') {
      if (v === 'add') { await i.showModal(modalFor('item', sid, st)); return; }
      if (v === 'mode') {
        const next = st.mode === 'dropdown' ? 'buttons' : 'dropdown';
        if (st.items.length > MAX_ITEMS[next]) throw new UserFacingError(`Remove some items first: ${next} supports at most ${MAX_ITEMS[next]}.`, 'Too Many Items');
        if (next === 'dropdown' && st.items.some((it) => it.url)) throw new UserFacingError('Dropdown options cannot be links. Remove the link buttons first.', 'Links Not Allowed');
        st.mode = next;
      }
      if (v === 'remove') st.items.pop();
      if (v === 'clear') st.items = [];
    }
    await i.update(render(s));
  }
}

async function sendEmbed(i: never, s: Session<BuilderState>): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ix = i as any;
  const st = s.data;
  if (isEmpty(st.embed)) throw new UserFacingError('The embed is empty. Add a title, description or image first.', 'Nothing To Send');
  const guild = ix.guild;
  const channel = guild?.channels.cache.get(st.channelId);
  if (!channel || !channel.isTextBased?.()) throw new UserFacingError('Pick a text channel to send to.', 'Invalid Channel');
  const me = guild.members.me;
  const botPerms = channel.permissionsFor(me);
  if (!botPerms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    throw new UserFacingError(`I cannot send embeds in <#${channel.id}>. Give me View Channel, Send Messages and Embed Links there.`, 'Missing Bot Permissions');
  }
  if (!channel.permissionsFor(ix.member)?.has(PermissionFlagsBits.SendMessages)) {
    throw new UserFacingError(`You cannot send messages in <#${channel.id}>.`, 'Missing Permissions');
  }

  // Validate emojis BEFORE acknowledging so an error never wipes the builder page.
  if (st.items.length > 0) {
    try { buildPanelComponents({ id: 0, mode: st.mode, items: st.items }); }
    catch { throw new UserFacingError('One of the emojis you used is not valid. Remove or fix it and try again.', 'Invalid Emoji'); }
  }

  await ix.deferUpdate();
  let panel: InfoPanel | null = null;
  let components: ReturnType<typeof buildPanelComponents> = [];
  if (st.items.length > 0) {
    panel = createInfoPanel(guild.id, ix.user.id, st.mode, st.items);
    components = buildPanelComponents(panel);
  }
  let msg;
  try {
    msg = await channel.send({ embeds: [buildEmbed(st.embed)], components });
  } catch {
    await ix.followUp({ content: `I could not post in <#${channel.id}>. Check my permissions there. Your builder is still open.`, ephemeral: true });
    return;
  }
  if (panel) setInfoPanelMessage(panel.id, channel.id, msg.id);
  endSession(s.id);
  await ix.editReply({
    embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle(`${emoji('success')} Embed Sent`)
      .setDescription(`Posted in <#${channel.id}>${panel ? ` with ${st.items.length} interactive item(s)` : ''}.\n[Jump to message](${msg.url})`)],
    components: [],
  });
}

/** Clicking a published dropdown option / button shows its embed privately. */
async function handlePanelClick(interaction: never): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const i = interaction as any;
  const [, panelIdRaw, key] = String(i.customId).split(':');
  const panel = getInfoPanel(Number(panelIdRaw));
  const idx = i.isStringSelectMenu() ? Number(i.values[0]) : Number(key);
  const item = panel?.items[idx];
  if (!panel || !item?.response) {
    await i.reply({ content: 'This panel is no longer available.', ephemeral: true });
    return;
  }
  const embed = new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(item.response.title).setFooter({ text: BRANDING.FOOTER });
  if (item.response.description) embed.setDescription(item.response.description);
  await i.reply({ embeds: [embed], ephemeral: true });
  // A dropdown keeps showing the last choice; re-render it so the same option can be picked again.
  if (i.isStringSelectMenu()) await i.message.edit({ components: buildPanelComponents(panel) }).catch(() => null);
}

registerRoute('eb:', handleBuilder as never);
registerRoute('ip:', handlePanelClick as never);

export const command: VeltrixCommand = {
  category: 'utility',
  permissions: [PermissionFlagsBits.ManageMessages],
  description: 'Interactive embed builder with live preview',
  data: new SlashCommandBuilder()
    .setName('embedbuilder')
    .setDescription('Open the interactive embed builder (live preview, dropdowns and buttons)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    if (!interaction.guild) return;
    const session = createSession<BuilderState>(interaction.user.id, interaction.guild.id, {
      channelId: interaction.channelId,
      embed: { color: COLORS.PRIMARY, timestamp: false, fields: [] },
      mode: 'dropdown',
      items: [],
    });
    await interaction.reply({ ...render(session), ephemeral: true });
  },
};
