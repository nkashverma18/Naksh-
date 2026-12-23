import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Guild, type TextChannel } from 'discord.js';
import { BRANDING, COLORS } from '../config/constants.js';
import { getLogChannel } from '../database/repositories/guildConfigRepo.js';
import {
  createTicketPanel, deleteTicketPanel, getTicketPanel, setTicketPanelMessageId, updateTicketPanel,
  type TicketCategoryConfig,
} from '../database/repositories/ticketRepo.js';
import { UserFacingError } from '../utils/interaction.js';
import { buildPanelComponents } from './ticketService.js';

/** Shared by the in-Discord wizard (/ticket-setup) and the website dashboard. */
export interface TicketPanelInput {
  panelId?: number;
  channelId: string;
  parentId?: string;
  transcriptId?: string;
  roleIds: string[];
  style: 'dropdown' | 'buttons';
  title: string;
  description: string;
  types: TicketCategoryConfig[];
}

export interface PublishResult {
  panelId: number;
  messageUrl: string;
  channelId: string;
  parentId?: string;
  transcriptId?: string;
}

const panelEmbed = (title: string, description: string) =>
  new EmbedBuilder().setColor(COLORS.PRIMARY).setFooter({ text: BRANDING.FOOTER }).setTitle(title).setDescription(description);

/** Builds one ticket type with sensible defaults (used for types coming from the website). */
export function makeTicketType(t: { emoji?: string; name: string; description: string }, index: number, previous: TicketCategoryConfig[] = []): TicketCategoryConfig {
  const id = `${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'type'}_${index}`;
  const old = previous.find((p) => p.id === id);
  return {
    id, name: t.name.slice(0, 80), description: (t.description || `Open a ${t.name} ticket`).slice(0, 100), emoji: t.emoji || undefined,
    staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: old?.maxOpenPerUser ?? 2,
    requireClaim: old?.requireClaim ?? false, transcriptsEnabled: true,
  } as TicketCategoryConfig;
}

export async function publishTicketPanel(guild: Guild, d: TicketPanelInput, beforeSend?: () => Promise<void>): Promise<PublishResult> {
  const me = guild.members.me;
  if (!me) throw new UserFacingError('I am not fully loaded in this server yet. Try again in a moment.', 'Not Ready');
  const channel = guild.channels.cache.get(d.channelId) as TextChannel | undefined;
  if (!channel?.isTextBased()) throw new UserFacingError('The panel channel must be a text channel.', 'Invalid Channel');
  if (!channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    throw new UserFacingError(`I need View Channel, Send Messages and Embed Links in <#${channel.id}>.`, 'Missing Bot Permissions');
  }
  if (d.panelId) {
    const existing = getTicketPanel(d.panelId);
    if (!existing || existing.guildId !== guild.id) throw new UserFacingError('That panel does not exist in this server.', 'Not Found');
  }

  // Ticket category: reuse "Tickets" or create it when none was chosen.
  let parentId = d.parentId;
  if (!parentId) {
    const existing = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase() === 'tickets');
    if (existing) parentId = existing.id;
    else if (me.permissions.has(PermissionFlagsBits.ManageChannels)) {
      const made = await guild.channels.create({ name: 'Tickets', type: ChannelType.GuildCategory, reason: 'Veltrix ticket setup' }).catch(() => null);
      parentId = made?.id;
    }
  }
  const transcriptId = d.transcriptId ?? getLogChannel(guild.id, 'tickets') ?? undefined;

  if (beforeSend) await beforeSend();

  const categories = d.types.map((t) => ({ ...t, staffRoleIds: d.roleIds, parentCategoryId: parentId, transcriptChannelId: transcriptId }));
  const embed = panelEmbed(d.title, d.description);
  let panelId: number;
  let messageUrl = '';

  if (d.panelId) {
    const old = getTicketPanel(d.panelId);
    updateTicketPanel(d.panelId, { channelId: channel.id, title: d.title, description: d.description, style: d.style, categories });
    const updated = getTicketPanel(d.panelId)!;
    panelId = d.panelId;
    let edited = false;
    if (old?.messageId && old.channelId === channel.id) {
      const msg = await channel.messages.fetch(old.messageId).catch(() => null);
      if (msg) { await msg.edit({ embeds: [embed], components: buildPanelComponents(updated) }); messageUrl = msg.url; edited = true; }
    } else if (old?.messageId) {
      const oldCh = guild.channels.cache.get(old.channelId) as TextChannel | undefined;
      await oldCh?.messages.delete(old.messageId).catch(() => null);
    }
    if (!edited) {
      const msg = await channel.send({ embeds: [embed], components: buildPanelComponents(updated) });
      setTicketPanelMessageId(panelId, msg.id);
      messageUrl = msg.url;
    }
  } else {
    const panel = createTicketPanel(guild.id, channel.id, d.title, d.description, d.style, categories);
    panelId = panel.id;
    const msg = await channel.send({ embeds: [embed], components: buildPanelComponents(panel) });
    setTicketPanelMessageId(panel.id, msg.id);
    messageUrl = msg.url;
  }
  return { panelId, messageUrl, channelId: channel.id, parentId, transcriptId };
}

export async function removeTicketPanel(guild: Guild, panelId: number): Promise<void> {
  const panel = getTicketPanel(panelId);
  if (!panel || panel.guildId !== guild.id) throw new UserFacingError('That panel does not exist in this server.', 'Not Found');
  if (panel.messageId) {
    const ch = guild.channels.cache.get(panel.channelId) as TextChannel | undefined;
    await ch?.messages?.delete(panel.messageId).catch(() => null);
  }
  deleteTicketPanel(panelId);
}
