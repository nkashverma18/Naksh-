import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { VeltrixCommand } from '../../core/types.js';
import {
  approveBot,
  getSecurityConfig,
  updateSecurityConfig,
} from '../../database/repositories/securityRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';

export const command: VeltrixCommand = {
  category: 'security',
  permissions: [PermissionFlagsBits.Administrator],
  data: new SlashCommandBuilder()
    .setName('security')
    .setDescription('Configure Veltrix Anti-Raid, Anti-Nuke, Anti-Bot, Anti-Spam & Protection systems')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('status').setDescription('View all security module statuses and thresholds'))
    .addSubcommand((s) =>
      s
        .setName('toggle')
        .setDescription('Enable or disable a security module')
        .addStringOption((o) =>
          o
            .setName('module')
            .setDescription('Security module')
            .setRequired(true)
            .addChoices(
              { name: 'Anti-Raid', value: 'antiRaidEnabled' },
              { name: 'Anti-Nuke', value: 'antiNukeEnabled' },
              { name: 'Anti-Bot', value: 'antiBotEnabled' },
              { name: 'Anti-Webhook', value: 'antiWebhookEnabled' },
              { name: 'Anti-Spam', value: 'antiSpamEnabled' },
              { name: 'Mass Mention Protection', value: 'massMentionEnabled' },
              { name: 'Suspicious Account Detection', value: 'suspiciousAccountEnabled' },
            ),
        )
        .addBooleanOption((o) => o.setName('enabled').setDescription('Enable or disable').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('antibot-policy')
        .setDescription('Set how Veltrix handles unapproved bots joining')
        .addStringOption((o) =>
          o
            .setName('policy')
            .setDescription('Policy')
            .setRequired(true)
            .addChoices(
              { name: 'Flag & Alert Only', value: 'flag' },
              { name: 'Quarantine (Strip Roles)', value: 'quarantine' },
              { name: 'Kick Unapproved Bot', value: 'kick_unapproved' },
            ),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('approve-bot')
        .setDescription('Approve a trusted bot ID so Anti-Bot will not flag or remove it')
        .addUserOption((o) => o.setName('bot').setDescription('Bot user to approve').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('thresholds')
        .setDescription('Adjust detection thresholds')
        .addIntegerOption((o) => o.setName('nuke_actions').setDescription('Anti-Nuke action threshold (default 5)').setMinValue(2).setMaxValue(30))
        .addIntegerOption((o) => o.setName('raid_joins').setDescription('Anti-Raid join burst threshold (default 8)').setMinValue(3).setMaxValue(50))
        .addIntegerOption((o) => o.setName('spam_messages').setDescription('Anti-Spam message threshold (default 6)').setMinValue(3).setMaxValue(30))
        .addIntegerOption((o) => o.setName('mass_mentions').setDescription('Mass mention threshold (default 5)').setMinValue(2).setMaxValue(30)),
    ),

  async execute(interaction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();
    const cfg = getSecurityConfig(interaction.guild.id);

    if (sub === 'status') {
      const b = (v: boolean) => (v ? '🟢 ON' : '🔴 OFF');
      await interaction.reply(
        buildGuildResponse(interaction.guild.id, {
          title: '🛡️ Veltrix Security Core',
          description: 'Real-time audit log, rate detection, and behavioural protection.',
          tone: 'primary',
          fields: [
            { name: 'Anti-Raid', value: `${b(cfg.antiRaidEnabled)} (${cfg.raidJoinThreshold} joins / ${cfg.raidWindowSeconds}s)`, inline: true },
            { name: 'Anti-Nuke', value: `${b(cfg.antiNukeEnabled)} (${cfg.nukeActionThreshold} actions / ${cfg.nukeWindowSeconds}s)`, inline: true },
            { name: 'Anti-Bot', value: `${b(cfg.antiBotEnabled)} (Policy: \`${cfg.antiBotPolicy}\`)`, inline: true },
            { name: 'Anti-Webhook', value: `${b(cfg.antiWebhookEnabled)} (${cfg.webhookCreateThreshold} / ${cfg.webhookWindowSeconds}s)`, inline: true },
            { name: 'Anti-Spam', value: `${b(cfg.antiSpamEnabled)} (${cfg.spamMessageThreshold} msgs / ${cfg.spamWindowSeconds}s)`, inline: true },
            { name: 'Mass Mention', value: `${b(cfg.massMentionEnabled)} (${cfg.massMentionThreshold}+ mentions)`, inline: true },
            { name: 'Suspicious Accounts', value: `${b(cfg.suspiciousAccountEnabled)} (< ${cfg.minAccountAgeDays}d old)`, inline: true },
          ],
        }),
      );
      return;
    }

    if (sub === 'toggle') {
      const mod = interaction.options.getString('module', true) as keyof typeof cfg;
      const enabled = interaction.options.getBoolean('enabled', true);
      updateSecurityConfig(interaction.guild.id, { [mod]: enabled });
      await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Security Updated', description: `Set **${mod}** to **${enabled ? 'Enabled' : 'Disabled'}**.`, tone: 'success' }));
      return;
    }

    if (sub === 'antibot-policy') {
      const policy = interaction.options.getString('policy', true) as 'flag' | 'quarantine' | 'kick_unapproved';
      updateSecurityConfig(interaction.guild.id, { antiBotPolicy: policy });
      await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Anti-Bot Policy Updated', description: `Anti-Bot policy set to \`${policy}\`.`, tone: 'success' }));
      return;
    }

    if (sub === 'approve-bot') {
      const botUser = interaction.options.getUser('bot', true);
      if (!botUser.bot) {
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not a Bot', description: 'Please select a bot account.', tone: 'warning', ephemeral: true }));
        return;
      }
      approveBot(interaction.guild.id, botUser.id, interaction.user.id);
      await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Bot Approved', description: `Approved bot **${botUser.tag}** (\`${botUser.id}\`).`, tone: 'success' }));
      return;
    }

    if (sub === 'thresholds') {
      const patch: Partial<typeof cfg> = {};
      const nuke = interaction.options.getInteger('nuke_actions');
      const raid = interaction.options.getInteger('raid_joins');
      const spam = interaction.options.getInteger('spam_messages');
      const mention = interaction.options.getInteger('mass_mentions');
      if (nuke) patch.nukeActionThreshold = nuke;
      if (raid) patch.raidJoinThreshold = raid;
      if (spam) patch.spamMessageThreshold = spam;
      if (mention) patch.massMentionThreshold = mention;
      updateSecurityConfig(interaction.guild.id, patch);
      await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Thresholds Updated', description: 'Security detection thresholds have been updated.', tone: 'success' }));
    }
  },
};
