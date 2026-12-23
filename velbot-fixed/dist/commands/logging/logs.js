import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { LOG_CATEGORIES } from '../../config/constants.js';
import { getAllLogChannels, setLogChannel } from '../../database/repositories/guildConfigRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'logging',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('logs')
        .setDescription('Configure server logging channels by category')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand((s) => s
        .setName('set')
        .setDescription('Set a log channel for a category')
        .addStringOption((o) => o
        .setName('category')
        .setDescription('Log category')
        .setRequired(true)
        .addChoices(...LOG_CATEGORIES.map((c) => ({ name: c, value: c }))))
        .addChannelOption((o) => o.setName('channel').setDescription('Target log channel (omit to disable)').addChannelTypes(ChannelType.GuildText)))
        .addSubcommand((s) => s
        .setName('set-all')
        .setDescription('Route all log categories to a single channel')
        .addChannelOption((o) => o.setName('channel').setDescription('Log channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
        .addSubcommand((s) => s.setName('view').setDescription('View configured log channels')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        if (sub === 'view') {
            const current = getAllLogChannels(interaction.guild.id);
            const lines = LOG_CATEGORIES.map((cat) => `• **${cat}:** ${current[cat] ? `<#${current[cat]}>` : 'Not set'}`);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '📋 Server Log Channels', description: lines.join('\n'), tone: 'info' }));
            return;
        }
        if (sub === 'set-all') {
            const ch = interaction.options.getChannel('channel', true);
            for (const cat of LOG_CATEGORIES)
                setLogChannel(interaction.guild.id, cat, ch.id);
            await dispatchGuildLog(interaction.guild, 'config', { title: 'Logging Configured', description: `All log categories routed to <#${ch.id}> by <@${interaction.user.id}>.`, tone: 'info' });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Logs Updated', description: `All log categories are now routed to <#${ch.id}>.`, tone: 'success' }));
            return;
        }
        const cat = interaction.options.getString('category', true);
        const ch = interaction.options.getChannel('channel');
        setLogChannel(interaction.guild.id, cat, ch ? ch.id : null);
        await dispatchGuildLog(interaction.guild, 'config', { title: 'Log Channel Updated', description: `Category **${cat}** set to ${ch ? `<#${ch.id}>` : 'Disabled'} by <@${interaction.user.id}>.`, tone: 'info' });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Log Channel Updated', description: ch ? `Category **${cat}** logs will be sent to <#${ch.id}>.` : `Disabled **${cat}** logging.`, tone: 'success' }));
    },
};
//# sourceMappingURL=logs.js.map