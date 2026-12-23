import { SlashCommandBuilder } from 'discord.js';
import type { VeltrixCommand } from '../../core/types.js';
import { buildGuildResponse } from '../../utils/responder.js';
import { formatDuration } from '../../utils/time.js';

export const command: VeltrixCommand = {
  category: 'utility',
  data: new SlashCommandBuilder().setName('uptime').setDescription('Check how long Veltrix has been online'),

  async execute(interaction, client) {
    const up = Date.now() - client.startTime;
    await interaction.reply(
      buildGuildResponse(interaction.guildId, {
        title: '⏱️ Veltrix Uptime',
        description: `Online for **${formatDuration(up)}** (since <t:${Math.floor(client.startTime / 1000)}:R>).`,
        tone: 'info',
      }),
    );
  },
};
