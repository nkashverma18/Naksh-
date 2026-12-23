import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { VeltrixCommand } from '../../core/types.js';
import { getAutomodConfig, updateAutomodConfig } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';

export const command: VeltrixCommand = {
  category: 'moderation',
  permissions: [PermissionFlagsBits.Administrator],
  data: new SlashCommandBuilder()
    .setName('warn-settings')
    .setDescription('Configure warning escalation and 5th-stage removal policy')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('view').setDescription('View current warning escalation policy'))
    .addSubcommand((s) =>
      s
        .setName('fifth-stage')
        .setDescription('Set the 5th-warning removal action (softban only when explicitly enabled)')
        .addStringOption((o) =>
          o
            .setName('action')
            .setDescription('Removal action at 5th warning')
            .setRequired(true)
            .addChoices(
              { name: 'None (2-day timeout only)', value: 'none' },
              { name: 'Softban', value: 'softban' },
              { name: 'Kick', value: 'kick' },
              { name: 'Ban', value: 'ban' },
            ),
        ),
    ),

  async execute(interaction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();
    const cfg = getAutomodConfig(interaction.guild.id);

    if (sub === 'view') {
      const rules = cfg.escalationRules.map((r) => `• **Warning ${r.level}:** ${r.label}`).join('\n');
      await interaction.reply(
        buildGuildResponse(interaction.guild.id, {
          title: 'Warning Escalation Policy',
          description: `${rules}\n\n**5th-Stage Removal Action:** \`${cfg.fifthStageRemoval}\``,
          tone: 'info',
        }),
      );
      return;
    }

    const action = interaction.options.getString('action', true) as 'none' | 'softban' | 'kick' | 'ban';
    updateAutomodConfig(interaction.guild.id, { fifthStageRemoval: action });
    await interaction.reply(
      buildGuildResponse(interaction.guild.id, {
        title: 'Warning Policy Updated',
        description: `5th-warning removal action set to **${action}**.`,
        tone: 'success',
      }),
    );
  },
};
