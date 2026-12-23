import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('starboard')
        .setDescription('Configure the server Starboard')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addBooleanOption((o) => o.setName('enabled').setDescription('Enable or disable starboard').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Starboard channel').addChannelTypes(ChannelType.GuildText))
        .addIntegerOption((o) => o.setName('threshold').setDescription('Minimum stars required').setMinValue(1).setMaxValue(50))
        .addStringOption((o) => o.setName('emoji').setDescription('Reaction emoji (default ⭐)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const cfg = getGuildConfig(interaction.guild.id);
        const enabled = interaction.options.getBoolean('enabled', true);
        const ch = interaction.options.getChannel('channel');
        const threshold = interaction.options.getInteger('threshold');
        const emoji = interaction.options.getString('emoji');
        updateGuildConfig(interaction.guild.id, {
            starboardConfig: {
                enabled,
                channelId: ch?.id ?? cfg.starboardConfig.channelId,
                threshold: threshold ?? cfg.starboardConfig.threshold ?? 3,
                emoji: emoji ?? cfg.starboardConfig.emoji ?? '⭐',
            },
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Starboard Updated', description: `Starboard is now **${enabled ? 'Enabled' : 'Disabled'}**.`, tone: 'success' }));
    },
};
//# sourceMappingURL=starboard.js.map