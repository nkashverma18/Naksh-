import { SlashCommandBuilder } from 'discord.js';
import { BOT_OWNER_ID } from '../../config/constants.js';
import type { VeltrixCommand } from '../../core/types.js';
import {
  applyPresence, resetPresence, setActivity, setGlobalAvatar, setGlobalBanner, setGlobalBio, setGlobalName,
  setPresenceState, type ActivityKey, type PresenceState,
} from '../../services/botIdentity.js';
import { UserFacingError } from '../../utils/interaction.js';
import { buildGuildResponse } from '../../utils/responder.js';

const imageUrl = (interaction: Parameters<VeltrixCommand['execute']>[0]): string => {
  const att = interaction.options.getAttachment('image');
  const url = att?.url ?? interaction.options.getString('url');
  if (!url) throw new UserFacingError('Attach an image or give a direct image link.', 'Missing Image');
  return url;
};

export const command: VeltrixCommand = {
  category: 'utility',
  description: 'Change the bot\'s status, avatar, banner and bio (bot owner only)',
  data: new SlashCommandBuilder()
    .setName('botprofile')
    .setDescription('Bot owner only: change Veltrix\'s global status, avatar, banner and bio')
    .addSubcommand((s) =>
      s.setName('status').setDescription('Set the activity text (e.g. Playing ?help)')
        .addStringOption((o) => o.setName('type').setDescription('Activity type').setRequired(true).addChoices(
          { name: 'Playing', value: 'playing' }, { name: 'Watching', value: 'watching' },
          { name: 'Listening', value: 'listening' }, { name: 'Competing', value: 'competing' }))
        .addStringOption((o) => o.setName('text').setDescription('Activity text').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('presence').setDescription('Set online / idle / dnd / invisible')
        .addStringOption((o) => o.setName('state').setDescription('Presence state').setRequired(true).addChoices(
          { name: 'Online', value: 'online' }, { name: 'Idle', value: 'idle' },
          { name: 'Do Not Disturb', value: 'dnd' }, { name: 'Invisible', value: 'invisible' })),
    )
    .addSubcommand((s) => s.setName('resetstatus').setDescription('Back to the default "Playing ?help"'))
    .addSubcommand((s) =>
      s.setName('avatar').setDescription('Change the global avatar')
        .addAttachmentOption((o) => o.setName('image').setDescription('Avatar image'))
        .addStringOption((o) => o.setName('url').setDescription('...or a direct image link')),
    )
    .addSubcommand((s) =>
      s.setName('banner').setDescription('Change the global banner')
        .addAttachmentOption((o) => o.setName('image').setDescription('Banner image'))
        .addStringOption((o) => o.setName('url').setDescription('...or a direct image link')),
    )
    .addSubcommand((s) =>
      s.setName('bio').setDescription('Change the bot\'s global bio / about-me')
        .addStringOption((o) => o.setName('text').setDescription('New bio (max 400 characters)').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('name').setDescription('Change the bot username (Discord limits this to 2 changes per hour)')
        .addStringOption((o) => o.setName('text').setDescription('New username').setRequired(true)),
    ),

  async execute(interaction, client) {
    if (interaction.user.id !== BOT_OWNER_ID) {
      throw new UserFacingError('Only the Veltrix owner can change the bot\'s global profile. Server owners can customise how I look in their own server with `/serverbot`.', 'Owner Only');
    }
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();
    let done = '';

    if (sub === 'status') {
      setActivity(client, interaction.options.getString('type', true) as ActivityKey, interaction.options.getString('text', true));
      done = 'Status updated.';
    } else if (sub === 'presence') {
      setPresenceState(client, interaction.options.getString('state', true) as PresenceState);
      done = 'Presence updated.';
    } else if (sub === 'resetstatus') {
      resetPresence(client);
      applyPresence(client);
      done = 'Status reset to **Playing ?help**.';
    } else if (sub === 'avatar') {
      await setGlobalAvatar(client, imageUrl(interaction));
      done = 'Global avatar updated.';
    } else if (sub === 'banner') {
      await setGlobalBanner(client, imageUrl(interaction));
      done = 'Global banner updated.';
    } else if (sub === 'bio') {
      await setGlobalBio(client, interaction.options.getString('text', true));
      done = 'Global bio updated.';
    } else if (sub === 'name') {
      await setGlobalName(client, interaction.options.getString('text', true));
      done = 'Username updated.';
    }

    await interaction.editReply(buildGuildResponse(interaction.guildId, { title: 'Bot Profile', description: done, tone: 'success', forceEmbed: true }));
  },
};
