import { SlashCommandBuilder } from 'discord.js';
import type { VeltrixCommand } from '../../core/types.js';
import { buildGuildResponse } from '../../utils/responder.js';

export const command: VeltrixCommand = {
  category: 'utility',
  data: new SlashCommandBuilder().setName('ping').setDescription('Check Veltrix API latency'),

  async execute(interaction, client) {
    const start = Date.now();
    await interaction.reply(buildGuildResponse(interaction.guildId, { title: '⚡ Pong!', description: `WebSocket Ping: **${client.ws.ping}ms**`, tone: 'primary' }));
    const rtt = Date.now() - start;
    await interaction.editReply(buildGuildResponse(interaction.guildId, { title: '⚡ Pong!', description: `WebSocket: **${client.ws.ping}ms** • Roundtrip: **${rtt}ms**`, tone: 'primary' }));
  },
};
