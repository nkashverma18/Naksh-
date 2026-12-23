import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Guild,
  GuildMember,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextChannel,
} from 'discord.js';
import {
  createTicket,
  getOpenUserTickets,
  getTicketByChannel,
  getTicketPanel,
  nextTicketNumber,
  updateTicket,
  type TicketCategoryConfig,
  type TicketPanelRecord,
} from '../database/repositories/ticketRepo.js';
import { getLogChannel } from '../database/repositories/guildConfigRepo.js';
import { dispatchGuildLog } from '../utils/logger.js';
import { createCyberEmbed } from '../utils/responder.js';
import { fetchAllChannelMessages, generateDiscordHtmlTranscript } from '../utils/transcriptGenerator.js';

function sanitizeSegment(input: string, maxLen = 28): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (cleaned || 'ticket').slice(0, maxLen);
}

export function buildImmutableTicketName(customPrefix: string, member: GuildMember): string {
  const prefix = sanitizeSegment(customPrefix, 28);
  const ownerSlug = sanitizeSegment(member.user.username, 20) || member.id.slice(-6);
  // Always append owner identifier so it cannot be removed by the ticket creator
  const full = `${prefix}-${ownerSlug}`;
  return full.slice(0, 95);
}

export function buildPanelComponents(panel: TicketPanelRecord): ActionRowBuilder<StringSelectMenuBuilder | ButtonBuilder>[] {
  if (panel.style === 'buttons') {
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let i = 0; i < panel.categories.length; i += 5) {
      const slice = panel.categories.slice(i, i + 5);
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (const cat of slice) {
        const btn = new ButtonBuilder()
          .setCustomId(`ticket_open:${panel.id}:${cat.id}`)
          .setLabel(cat.name)
          .setStyle(ButtonStyle.Primary);
        if (cat.emoji) btn.setEmoji(cat.emoji);
        row.addComponents(btn);
      }
      rows.push(row);
    }
    return rows.slice(0, 5);
  }

  const select = new StringSelectMenuBuilder()
    .setCustomId(`ticket_select:${panel.id}`)
    .setPlaceholder('Select a ticket category...')
    .addOptions(
      panel.categories.slice(0, 25).map((cat) => ({
        label: cat.name,
        description: cat.description.slice(0, 100),
        value: cat.id,
        emoji: cat.emoji,
      })),
    );
  return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select)];
}

export function buildTicketControlRow(claimedBy: string | null, status: 'open' | 'closed'): ActionRowBuilder<ButtonBuilder> {
  if (status === 'closed') {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('ticket_reopen').setLabel('Reopen').setStyle(ButtonStyle.Success).setEmoji('🔓'),
      new ButtonBuilder().setCustomId('ticket_transcript').setLabel('Transcript').setStyle(ButtonStyle.Secondary).setEmoji('📄'),
      new ButtonBuilder().setCustomId('ticket_delete').setLabel('Delete').setStyle(ButtonStyle.Danger).setEmoji('🗑️'),
    );
  }

  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    claimedBy
      ? new ButtonBuilder().setCustomId('ticket_unclaim').setLabel('Unclaim').setStyle(ButtonStyle.Secondary).setEmoji('🙋')
      : new ButtonBuilder().setCustomId('ticket_claim').setLabel('Claim').setStyle(ButtonStyle.Primary).setEmoji('🛡️'),
    new ButtonBuilder().setCustomId('ticket_close').setLabel('Close').setStyle(ButtonStyle.Danger).setEmoji('🔒'),
  );
}

export async function openTicketForMember(
  guild: Guild,
  member: GuildMember,
  panelId: number,
  categoryId: string,
  customNameInput?: string,
): Promise<{ ok: true; channel: TextChannel } | { ok: false; error: string }> {
  const panel = getTicketPanel(panelId);
  if (!panel) return { ok: false, error: 'Ticket panel no longer exists.' };

  const category: TicketCategoryConfig | undefined = panel.categories.find((c) => c.id === categoryId);
  if (!category) return { ok: false, error: 'Selected ticket category was not found.' };

  const openExisting = getOpenUserTickets(guild.id, member.id, category.id);
  if (openExisting.length >= category.maxOpenPerUser) {
    return { ok: false, error: `You already have ${openExisting.length}/${category.maxOpenPerUser} open ticket(s) in **${category.name}**.` };
  }

  const ticketNum = nextTicketNumber(guild.id);
  const baseName = customNameInput?.trim() || category.name;
  const channelName = buildImmutableTicketName(baseName, member);

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: member.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    },
    {
      id: guild.members.me!.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    ...category.staffRoleIds.map((roleId) => ({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    })),
  ];

  const channel = await guild.channels
    .create({
      name: channelName,
      type: ChannelType.GuildText,
      parent: category.parentCategoryId || undefined,
      topic: `Veltrix Ticket #${ticketNum} | Owner: ${member.id} | Category: ${category.name}`,
      permissionOverwrites: overwrites,
      reason: `Ticket opened by ${member.user.tag}`,
    })
    .catch(() => null);

  if (!channel) {
    return { ok: false, error: 'Failed to create ticket channel. Ensure Veltrix has Manage Channels permission.' };
  }

  createTicket({
    guildId: guild.id,
    channelId: channel.id,
    panelId,
    categoryId: category.id,
    ownerId: member.id,
    customName: channelName,
    status: 'open',
    claimedBy: null,
    transcriptChannelId: category.transcriptChannelId || null,
  });

  const staffMentions = category.staffRoleIds.map((id) => `<@&${id}>`).join(' ');
  const embed = createCyberEmbed(
    `🎫 Ticket #${ticketNum} — ${category.name}`,
    `Welcome <@${member.id}>!\nPlease describe your request clearly. Support staff will assist you shortly.`,
    'primary',
  ).addFields(
    { name: 'Ticket Owner', value: `<@${member.id}>`, inline: true },
    { name: 'Category', value: category.name, inline: true },
    { name: 'Claim Required', value: category.requireClaim ? 'Yes' : 'No', inline: true },
  );

  await channel.send({
    content: staffMentions ? `<@${member.id}> ${staffMentions}` : `<@${member.id}>`,
    embeds: [embed],
    components: [buildTicketControlRow(null, 'open')],
  });

  await dispatchGuildLog(guild, 'tickets', {
    title: 'Ticket Opened',
    description: `Ticket <#${channel.id}> opened by <@${member.id}> in **${category.name}**.`,
    tone: 'info',
  });

  return { ok: true, channel };
}

export async function generateAndDeliverTranscript(
  channel: TextChannel,
  deliveredToChannelId?: string | null,
): Promise<AttachmentBuilder | null> {
  const ticket = getTicketByChannel(channel.id);
  if (!ticket) return null;

  const messages = await fetchAllChannelMessages(channel, 1000);
  const html = generateDiscordHtmlTranscript(channel, ticket, messages);
  const buffer = Buffer.from(html, 'utf-8');
  const attachment = new AttachmentBuilder(buffer, { name: `transcript-${channel.name}-${ticket.id}.html` });

  const targetId = deliveredToChannelId || ticket.transcriptChannelId || getLogChannel(channel.guild.id, 'tickets');
  if (targetId) {
    const targetCh = channel.guild.channels.cache.get(targetId) as TextChannel | undefined;
    if (targetCh?.isTextBased()) {
      await targetCh
        .send({
          embeds: [
            createCyberEmbed(
              `📄 Ticket Transcript — #${channel.name}`,
              `Ticket #${ticket.id} • Owner: <@${ticket.ownerId}> • Messages: ${messages.length}`,
              'info',
            ),
          ],
          files: [attachment],
        })
        .catch(() => null);
    }
  }

  return attachment;
}

export async function closeTicketChannel(
  channel: TextChannel,
  actorId: string,
): Promise<{ ok: boolean; error?: string }> {
  const ticket = getTicketByChannel(channel.id);
  if (!ticket) return { ok: false, error: 'This channel is not a registered ticket.' };
  if (ticket.status !== 'open') return { ok: false, error: 'This ticket is already closed.' };

  await channel.permissionOverwrites.edit(ticket.ownerId, { SendMessages: false }).catch(() => null);
  updateTicket(channel.id, { status: 'closed', closedAt: Date.now(), closedBy: actorId });

  const transcript = await generateAndDeliverTranscript(channel);

  const embed = createCyberEmbed(
    '🔒 Ticket Closed',
    `Closed by <@${actorId}>. Staff can reopen, download the transcript, or delete this ticket below.`,
    'warning',
  );

  await channel.send({
    embeds: [embed],
    files: transcript ? [transcript] : [],
    components: [buildTicketControlRow(ticket.claimedBy, 'closed')],
  });

  await dispatchGuildLog(channel.guild, 'tickets', {
    title: 'Ticket Closed',
    description: `Ticket <#${channel.id}> (Owner: <@${ticket.ownerId}>) was closed by <@${actorId}>.`,
    tone: 'warning',
  });

  return { ok: true };
}
