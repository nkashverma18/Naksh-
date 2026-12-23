import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('config')
        .setDescription('Configure Veltrix custom prefix and response mode (embed or plain-text)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand((s) => s
        .setName('prefix')
        .setDescription('Set a custom command prefix for this server')
        .addStringOption((o) => o.setName('prefix').setDescription('New prefix (1-5 chars, e.g. ! or ?)').setRequired(true).setMinLength(1).setMaxLength(5)))
        .addSubcommand((s) => s
        .setName('response-mode')
        .setDescription('Choose whether Veltrix replies with embeds or plain-text messages')
        .addStringOption((o) => o
        .setName('mode')
        .setDescription('Response format')
        .setRequired(true)
        .addChoices({ name: 'Cyberpunk Embeds', value: 'embed' }, { name: 'Plain Text (No Embeds)', value: 'text' })))
        .addSubcommand((s) => s.setName('view').setDescription('View current server configuration')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        const cfg = getGuildConfig(interaction.guild.id);
        if (sub === 'view') {
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: '⚙️ Server Configuration',
                description: `• **Prefix:** \`${cfg.prefix}\`\n• **Response Mode:** \`${cfg.responseMode}\`\n• **Moderation Activated:** ${cfg.moderationActivated ? 'Yes' : 'No'}`,
                tone: 'info',
            }));
            return;
        }
        if (sub === 'prefix') {
            const prefix = interaction.options.getString('prefix', true).trim();
            updateGuildConfig(interaction.guild.id, { prefix });
            await dispatchGuildLog(interaction.guild, 'config', { title: 'Prefix Changed', description: `Server prefix updated to \`${prefix}\` by <@${interaction.user.id}>.`, tone: 'info' });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Prefix Updated', description: `Server command prefix set to \`${prefix}\`.`, tone: 'success' }));
            return;
        }
        if (sub === 'response-mode') {
            const mode = interaction.options.getString('mode', true);
            updateGuildConfig(interaction.guild.id, { responseMode: mode });
            await dispatchGuildLog(interaction.guild, 'config', { title: 'Response Mode Changed', description: `Response mode set to \`${mode}\` by <@${interaction.user.id}>.`, tone: 'info' });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Response Mode Updated', description: `Veltrix will now reply using **${mode === 'text' ? 'Plain Text' : 'Cyberpunk Embeds'}**.`, tone: 'success' }));
        }
    },
};
//# sourceMappingURL=config.js.map