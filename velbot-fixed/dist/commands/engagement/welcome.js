import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('welcome')
        .setDescription('Configure Welcome and Goodbye messages, embeds, and images')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand((s) => s
        .setName('setup')
        .setDescription('Configure welcome messages')
        .addBooleanOption((o) => o.setName('enabled').setDescription('Enable or disable').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Welcome channel').addChannelTypes(ChannelType.GuildText))
        .addStringOption((o) => o.setName('message').setDescription('Message ({user}, {username}, {server}, {membercount})'))
        .addBooleanOption((o) => o.setName('use_embed').setDescription('Send as embed'))
        .addStringOption((o) => o.setName('embed_title').setDescription('Embed title'))
        .addAttachmentOption((o) => o.setName('image').setDescription('Upload a welcome banner image')))
        .addSubcommand((s) => s
        .setName('goodbye')
        .setDescription('Configure goodbye messages')
        .addBooleanOption((o) => o.setName('enabled').setDescription('Enable or disable').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Goodbye channel').addChannelTypes(ChannelType.GuildText))
        .addStringOption((o) => o.setName('message').setDescription('Message ({user}, {username}, {server}, {membercount})'))
        .addBooleanOption((o) => o.setName('use_embed').setDescription('Send as embed'))
        .addAttachmentOption((o) => o.setName('image').setDescription('Upload a goodbye banner image'))),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        const cfg = getGuildConfig(interaction.guild.id);
        const enabled = interaction.options.getBoolean('enabled', true);
        const channel = interaction.options.getChannel('channel');
        const message = interaction.options.getString('message');
        const useEmbed = interaction.options.getBoolean('use_embed');
        const embedTitle = interaction.options.getString('embed_title');
        const image = interaction.options.getAttachment('image');
        if (sub === 'setup') {
            updateGuildConfig(interaction.guild.id, {
                welcomeConfig: {
                    ...cfg.welcomeConfig,
                    enabled,
                    channelId: channel?.id ?? cfg.welcomeConfig.channelId,
                    message: message ?? cfg.welcomeConfig.message ?? 'Welcome {user} to **{server}**! You are member #{membercount}.',
                    useEmbed: useEmbed ?? cfg.welcomeConfig.useEmbed ?? true,
                    embedTitle: embedTitle ?? cfg.welcomeConfig.embedTitle ?? 'Welcome to the Server!',
                    imageUrl: image?.url ?? cfg.welcomeConfig.imageUrl,
                },
            });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Welcome Updated', description: `Welcome system is now **${enabled ? 'Enabled' : 'Disabled'}**.`, tone: 'success' }));
            return;
        }
        updateGuildConfig(interaction.guild.id, {
            goodbyeConfig: {
                ...cfg.goodbyeConfig,
                enabled,
                channelId: channel?.id ?? cfg.goodbyeConfig.channelId,
                message: message ?? cfg.goodbyeConfig.message ?? '**{username}** has left **{server}**.',
                useEmbed: useEmbed ?? cfg.goodbyeConfig.useEmbed ?? true,
                imageUrl: image?.url ?? cfg.goodbyeConfig.imageUrl,
            },
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Goodbye Updated', description: `Goodbye system is now **${enabled ? 'Enabled' : 'Disabled'}**.`, tone: 'success' }));
    },
};
//# sourceMappingURL=welcome.js.map