import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    permissions: [PermissionFlagsBits.ManageChannels],
    data: new SlashCommandBuilder()
        .setName('tempvoice')
        .setDescription('Configure Join-to-Create temporary voice channels')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addBooleanOption((o) => o.setName('enabled').setDescription('Enable or disable temp voice').setRequired(true))
        .addChannelOption((o) => o.setName('lobby').setDescription('Join-to-create voice channel').addChannelTypes(ChannelType.GuildVoice))
        .addChannelOption((o) => o.setName('category').setDescription('Category for created channels').addChannelTypes(ChannelType.GuildCategory))
        .addStringOption((o) => o.setName('template').setDescription('Name template ({user})')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const cfg = getGuildConfig(interaction.guild.id);
        const enabled = interaction.options.getBoolean('enabled', true);
        const lobby = interaction.options.getChannel('lobby');
        const category = interaction.options.getChannel('category');
        const template = interaction.options.getString('template');
        updateGuildConfig(interaction.guild.id, {
            tempvoiceConfig: {
                enabled,
                lobbyChannelId: lobby?.id ?? cfg.tempvoiceConfig.lobbyChannelId,
                categoryId: category?.id ?? cfg.tempvoiceConfig.categoryId,
                nameTemplate: template ?? cfg.tempvoiceConfig.nameTemplate ?? "{user}'s VC",
            },
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Temp Voice Updated', description: `Temporary voice channels are now **${enabled ? 'Enabled' : 'Disabled'}**.`, tone: 'success' }));
    },
};
//# sourceMappingURL=tempvoice.js.map