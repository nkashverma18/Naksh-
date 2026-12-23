import { SlashCommandBuilder } from 'discord.js';
import type { VeltrixCommand } from '../../core/types.js';
import { getGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';

export const command: VeltrixCommand = {
  category: 'utility',
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('View all Veltrix commands and modules')
    .addStringOption((o) =>
      o
        .setName('category')
        .setDescription('Filter by category')
        .addChoices(
          { name: 'Moderation', value: 'moderation' },
          { name: 'Security', value: 'security' },
          { name: 'Automod', value: 'automod' },
          { name: 'Tickets', value: 'tickets' },
          { name: 'Engagement', value: 'engagement' },
          { name: 'Logging', value: 'logging' },
          { name: 'Giveaway', value: 'giveaway' },
          { name: 'AI', value: 'ai' },
          { name: 'Utility', value: 'utility' },
          { name: 'Premium', value: 'premium' },
        ),
    ),

  async execute(interaction, client) {
    const filter = interaction.options.getString('category');
    const prefix = interaction.guild ? getGuildConfig(interaction.guild.id).prefix : '!';

    const grouped = new Map<string, string[]>();
    for (const cmd of client.commands.values()) {
      if (filter && cmd.category !== filter) continue;
      const arr = grouped.get(cmd.category) ?? [];
      arr.push(`\`/${cmd.data.name}\``);
      grouped.set(cmd.category, arr);
    }

    const fields = [...grouped.entries()].map(([cat, names]) => ({
      name: cat.toUpperCase(),
      value: names.join(' '),
      inline: false,
    }));

    await interaction.reply(
      buildGuildResponse(interaction.guildId, {
        title: '⚡ Veltrix Command Matrix',
        description: `Prefix: \`${prefix}\` • Use \`/on-moderation-in-server\` to activate moderation.\nTotal loaded commands: **${client.commands.size}**`,
        tone: 'primary',
        fields,
      }),
    );
  },
};
