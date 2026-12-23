import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  EmbedBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  RoleSelectMenuBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type TextChannel,
} from 'discord.js';
import { BRANDING, COLORS } from '../../config/constants.js';
import { emoji } from '../../config/emojis.js';
import { registerRoute } from '../../core/componentRouter.js';
import type { VeltrixCommand } from '../../core/types.js';
import { getLogChannel } from '../../database/repositories/guildConfigRepo.js';
import {
  createTicketPanel, DEFAULT_TICKET_CATEGORIES, deleteTicketPanel, getGuildTicketPanels, getTicketPanel,
  setTicketPanelMessageId, updateTicketPanel, type TicketCategoryConfig,
} from '../../database/repositories/ticketRepo.js';
import { publishTicketPanel, removeTicketPanel } from '../../services/ticketPanels.js';
import { createSession, endSession, getSession, type Session } from '../../services/wizard.js';
import { UserFacingError } from '../../utils/interaction.js';

/**
 * Guided ticket setup. Run /ticket-setup (or ?ticket-setup) to get a control panel with
 * Create / Edit / Delete panel. Nothing needs to be typed as command options:
 * pick the panel channel, ticket category, transcript channel and support role(s) from menus.
 */

interface TState {
  view: 'menu' | 'editor' | 'delete';
  panelId?: number;
  channelId?: string;
  parentId?: string;
  transcriptId?: string;
  roleIds: string[];
  style: 'dropdown' | 'buttons';
  title: string;
  description: string;
  types: TicketCategoryConfig[];
}

const DEFAULT_TITLE = 'Support Tickets';
const DEFAULT_DESC = 'Need help? Choose a category below and a private ticket will be opened for you and our staff.';

const freshDraft = (channelId: string): Omit<TState, 'view'> => ({
  channelId, roleIds: [], style: 'dropdown', title: DEFAULT_TITLE, description: DEFAULT_DESC,
  types: DEFAULT_TICKET_CATEGORIES.map((c) => ({ ...c })),
});

const base = () => new EmbedBuilder().setColor(COLORS.PRIMARY).setFooter({ text: BRANDING.FOOTER });

function renderMenu(s: Session<TState>) {
  const embed = base().setTitle(`${emoji('tickets')} Ticket Setup`).setDescription(
    'Build and manage ticket panels without typing a single option.\n\n' +
    `${emoji('arrow')} **Create Panel** – new panel with dropdown or buttons\n` +
    `${emoji('arrow')} **Edit Panel** – change channel, roles, text or ticket types\n` +
    `${emoji('arrow')} **Delete Panel** – remove a panel and its message\n\n` +
    'When a ticket is closed its transcript is saved automatically to the transcript channel.');
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`tsetup:create:${s.id}`).setLabel('Create Panel').setStyle(ButtonStyle.Success).setEmoji('➕'),
    new ButtonBuilder().setCustomId(`tsetup:edit:${s.id}`).setLabel('Edit Panel').setStyle(ButtonStyle.Primary).setEmoji('✏️'),
    new ButtonBuilder().setCustomId(`tsetup:delete:${s.id}`).setLabel('Delete Panel').setStyle(ButtonStyle.Danger).setEmoji('🗑️'),
    new ButtonBuilder().setCustomId(`tsetup:close:${s.id}`).setLabel('Close').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [embed], components: [row] };
}

function renderEditor(s: Session<TState>, guildLogTranscript: string | null) {
  const d = s.data;
  const transcript = d.transcriptId ? `<#${d.transcriptId}>` : guildLogTranscript ? `<#${guildLogTranscript}> *(default from logs)*` : '*not set – run `?autosetuplog` or pick one*';
  const embed = base()
    .setTitle(`${emoji('tickets')} ${d.panelId ? `Edit Panel #${d.panelId}` : 'Create Panel'}`)
    .setDescription(
      `**Style:** ${d.style === 'dropdown' ? 'Dropdown menu' : 'Buttons'}\n` +
      `**Panel channel:** ${d.channelId ? `<#${d.channelId}>` : '*pick below*'}\n` +
      `**Tickets created in:** ${d.parentId ? `<#${d.parentId}>` : '*a new “Tickets” category will be created*'}\n` +
      `**Transcripts saved to:** ${transcript}\n` +
      `**Support role(s) pinged:** ${d.roleIds.length ? d.roleIds.map((r) => `<@&${r}>`).join(' ') : '*none selected*'}\n\n` +
      `**Panel title:** ${d.title}\n**Panel text:** ${d.description.slice(0, 300)}\n\n` +
      `**Ticket types (${d.types.length}):** ${d.types.map((t) => `${t.emoji ?? ''} ${t.name}`).join(' • ').slice(0, 700)}`);

  const chan = (id: string, ph: string, types: ChannelType[]) =>
    new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(new ChannelSelectMenuBuilder().setCustomId(`tsetup:${id}:${s.id}`).setPlaceholder(ph).setChannelTypes(...types));
  return {
    embeds: [embed],
    components: [
      chan('ch', '📍 Panel channel (where the panel is posted)', [ChannelType.GuildText, ChannelType.GuildAnnouncement]),
      chan('cat', '📁 Ticket category (new tickets are created here)', [ChannelType.GuildCategory]),
      chan('tr', '📄 Transcript channel (saved when a ticket closes)', [ChannelType.GuildText]),
      new ActionRowBuilder<RoleSelectMenuBuilder>().addComponents(
        new RoleSelectMenuBuilder().setCustomId(`tsetup:role:${s.id}`).setPlaceholder('🛡️ Support role(s) to ping in new tickets').setMinValues(0).setMaxValues(5)),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`tsetup:style:${s.id}`).setLabel(d.style === 'dropdown' ? 'Use Buttons' : 'Use Dropdown').setStyle(ButtonStyle.Secondary).setEmoji('🔁'),
        new ButtonBuilder().setCustomId(`tsetup:text:${s.id}`).setLabel('Title & Text').setStyle(ButtonStyle.Secondary).setEmoji('📝'),
        new ButtonBuilder().setCustomId(`tsetup:types:${s.id}`).setLabel('Ticket Types').setStyle(ButtonStyle.Secondary).setEmoji('🎫'),
        new ButtonBuilder().setCustomId(`tsetup:publish:${s.id}`).setLabel(d.panelId ? 'Update Panel' : 'Publish').setStyle(ButtonStyle.Success).setEmoji('🚀'),
        new ButtonBuilder().setCustomId(`tsetup:back:${s.id}`).setLabel('Back').setStyle(ButtonStyle.Secondary),
      ),
    ],
  };
}

function panelPicker(s: Session<TState>, guildId: string, id: 'pick' | 'delpick', placeholder: string) {
  const panels = getGuildTicketPanels(guildId).slice(0, 25);
  if (panels.length === 0) throw new UserFacingError('There are no ticket panels yet. Create one first.', 'No Panels');
  return {
    embeds: [base().setTitle(`${emoji('tickets')} Choose a Panel`).setDescription(id === 'pick' ? 'Which panel do you want to edit?' : 'Which panel do you want to delete?')],
    components: [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder().setCustomId(`tsetup:${id}:${s.id}`).setPlaceholder(placeholder).addOptions(
          panels.map((p) => ({ label: `#${p.id} — ${p.title}`.slice(0, 100), value: String(p.id), description: `${p.style} • ${p.categories.length} types`.slice(0, 100) })))),
      new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`tsetup:back:${s.id}`).setLabel('Back').setStyle(ButtonStyle.Secondary)),
    ],
  };
}

const slug = (n: string, i: number) => `${n.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'type'}_${i}`;

function parseTypes(text: string, previous: TicketCategoryConfig[]): TicketCategoryConfig[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 10);
  if (lines.length === 0) throw new UserFacingError('Add at least one ticket type.', 'No Types');
  return lines.map((line, i) => {
    const parts = line.split('|').map((x) => x.trim());
    const [emojiPart, name, desc] = parts.length >= 3 ? parts : parts.length === 2 ? ['', parts[0], parts[1]] : ['', parts[0], ''];
    if (!name) throw new UserFacingError(`Line ${i + 1} has no name. Use: emoji | name | description`, 'Invalid Line');
    const id = slug(name, i);
    const old = previous.find((p) => p.id === id);
    return {
      id, name: name.slice(0, 80), description: (desc || `Open a ${name} ticket`).slice(0, 100), emoji: emojiPart || undefined,
      staffRoleIds: [], namingFormat: '{custom}-{user}', maxOpenPerUser: old?.maxOpenPerUser ?? 2,
      requireClaim: old?.requireClaim ?? false, transcriptsEnabled: true,
    } as TicketCategoryConfig;
  });
}

async function publish(ix: any, s: Session<TState>): Promise<void> {
  const d = s.data;
  const guild = ix.guild;
  if (!d.channelId) throw new UserFacingError('Pick the channel where the panel should be posted.', 'Missing Channel');
  const res = await publishTicketPanel(
    guild,
    { panelId: d.panelId, channelId: d.channelId, parentId: d.parentId, transcriptId: d.transcriptId, roleIds: d.roleIds, style: d.style, title: d.title, description: d.description, types: d.types },
    () => ix.deferUpdate(),
  );
  endSession(s.id);
  await ix.editReply({
    embeds: [base().setColor(COLORS.SUCCESS).setTitle(`${emoji('success')} Panel ${d.panelId ? 'Updated' : 'Published'}`).setDescription(
      `Panel **#${res.panelId}** is live in <#${res.channelId}>. [Jump to panel](${res.messageUrl})\n\n` +
      `${emoji('arrow')} Tickets are created in ${res.parentId ? `<#${res.parentId}>` : 'no category (I could not create one)'}\n` +
      `${emoji('arrow')} Transcripts: ${res.transcriptId ? `<#${res.transcriptId}>` : 'not configured – run `?autosetuplog`'}\n` +
      `${emoji('arrow')} Pinged in new tickets: ${d.roleIds.length ? d.roleIds.map((r) => `<@&${r}>`).join(' ') : 'nobody (no support role selected)'}`)],
    components: [],
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function handleSetup(interaction: never): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const i = interaction as any;
  const parts = String(i.customId).split(':'); // tsetup:<action>:<sid> | tsetup:m:<kind>:<sid>
  const action = parts[1];
  const sid = action === 'm' ? parts[3] : parts[2];
  const lookup = getSession<TState>(sid, i.user.id);
  if (!lookup.ok) {
    await i.reply({ embeds: [base().setColor(COLORS.WARNING).setTitle(lookup.reason === 'expired' ? 'Setup Expired' : 'Not Your Setup')
      .setDescription(lookup.reason === 'expired' ? 'This setup session timed out. Run `/ticket-setup` again.' : 'This setup belongs to someone else. Run `/ticket-setup` to open your own.')], ephemeral: true });
    return;
  }
  const s = lookup.session;
  const d = s.data;
  const guildId: string = i.guild.id;
  const editor = () => renderEditor(s, getLogChannel(guildId, 'tickets'));

  if (i.isModalSubmit()) {
    if (parts[2] === 'text') {
      d.title = i.fields.getTextInputValue('title').trim() || DEFAULT_TITLE;
      d.description = i.fields.getTextInputValue('description').trim() || DEFAULT_DESC;
    } else d.types = parseTypes(i.fields.getTextInputValue('types'), d.types);
    await i.update(editor());
    return;
  }

  if (i.isButton()) {
    switch (action) {
      case 'create': Object.assign(d, freshDraft(i.channelId), { view: 'editor', panelId: undefined, parentId: undefined, transcriptId: undefined }); await i.update(editor()); return;
      case 'edit': d.view = 'menu'; await i.update(panelPicker(s, guildId, 'pick', 'Choose a panel to edit')); return;
      case 'delete': await i.update(panelPicker(s, guildId, 'delpick', 'Choose a panel to delete')); return;
      case 'back': d.view = 'menu'; await i.update(renderMenu(s)); return;
      case 'close': endSession(sid); await i.update({ embeds: [base().setColor(COLORS.SECONDARY).setDescription('Ticket setup closed.')], components: [] }); return;
      case 'style': d.style = d.style === 'dropdown' ? 'buttons' : 'dropdown'; await i.update(editor()); return;
      case 'text': {
        const m = new ModalBuilder().setCustomId(`tsetup:m:text:${sid}`).setTitle('Panel Title & Text').addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('title').setLabel('Title').setStyle(TextInputStyle.Short).setMaxLength(256).setValue(d.title).setRequired(true)),
          new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('description').setLabel('Description shown on the panel').setStyle(TextInputStyle.Paragraph).setMaxLength(2000).setValue(d.description).setRequired(true)));
        await i.showModal(m); return;
      }
      case 'types': {
        const current = d.types.map((t) => `${t.emoji ?? ''} | ${t.name} | ${t.description}`).join('\n');
        const m = new ModalBuilder().setCustomId(`tsetup:m:types:${sid}`).setTitle('Ticket Types').addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('types').setLabel('One per line: emoji | name | description').setStyle(TextInputStyle.Paragraph).setMaxLength(1800).setValue(current.slice(0, 1800)).setRequired(true)));
        await i.showModal(m); return;
      }
      case 'publish': await publish(i, s); return;
      case 'delok': {
        if (d.panelId) await removeTicketPanel(i.guild, d.panelId);
        d.panelId = undefined; d.view = 'menu';
        await i.update(renderMenu(s)); return;
      }
    }
  }

  if (i.isChannelSelectMenu?.()) {
    const id = i.values[0] as string;
    if (action === 'ch') d.channelId = id;
    if (action === 'cat') d.parentId = id;
    if (action === 'tr') d.transcriptId = id;
    await i.update(editor());
    return;
  }

  if (i.isRoleSelectMenu?.() && action === 'role') {
    d.roleIds = [...i.values] as string[];
    await i.update(editor());
    return;
  }

  if (i.isStringSelectMenu()) {
    const panel = getTicketPanel(Number(i.values[0]));
    if (!panel || panel.guildId !== guildId) throw new UserFacingError('That panel no longer exists.', 'Not Found');
    if (action === 'pick') {
      const first = panel.categories[0];
      Object.assign(d, {
        view: 'editor', panelId: panel.id, channelId: panel.channelId, style: panel.style, title: panel.title, description: panel.description,
        types: panel.categories.map((c) => ({ ...c })), roleIds: first?.staffRoleIds ?? [], parentId: first?.parentCategoryId, transcriptId: first?.transcriptChannelId,
      });
      await i.update(editor());
    } else if (action === 'delpick') {
      d.panelId = panel.id; d.view = 'delete';
      await i.update({
        embeds: [base().setColor(COLORS.WARNING).setTitle('Delete this panel?').setDescription(`**#${panel.id} — ${panel.title}** will be removed from <#${panel.channelId}>. Existing tickets stay open.`)],
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`tsetup:delok:${sid}`).setLabel('Yes, delete').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`tsetup:back:${sid}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary))],
      });
    }
  }
}

registerRoute('tsetup:', handleSetup as never);

export const command: VeltrixCommand = {
  category: 'tickets',
  permissions: [PermissionFlagsBits.ManageGuild],
  description: 'Guided ticket panel setup',
  data: new SlashCommandBuilder()
    .setName('ticket-setup')
    .setDescription('Create, edit or delete ticket panels with a guided setup')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    if (!interaction.guild) return;
    const session = createSession<TState>(interaction.user.id, interaction.guild.id, { view: 'menu', ...freshDraft(interaction.channelId) });
    await interaction.reply({ ...renderMenu(session), ephemeral: true });
  },
};
