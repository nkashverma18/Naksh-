import { ChannelType, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { COLORS } from '../../config/constants.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    permissions: [PermissionFlagsBits.ManageMessages],
    data: new SlashCommandBuilder()
        .setName('embed')
        .setDescription('Build and send a custom Cyberpunk embed')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addStringOption((o) => o.setName('title').setDescription('Embed title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Embed description').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Target channel (defaults to current)').addChannelTypes(ChannelType.GuildText))
        .addStringOption((o) => o.setName('color').setDescription('Hex color (e.g. #00f0ff)'))
        .addStringOption((o) => o.setName('footer').setDescription('Custom footer text'))
        .addAttachmentOption((o) => o.setName('image').setDescription('Optional image attachment')),
    async execute(interaction) {
        const title = interaction.options.getString('title', true);
        const description = interaction.options.getString('description', true);
        const channel = (interaction.options.getChannel('channel') || interaction.channel);
        const colorStr = interaction.options.getString('color');
        const footer = interaction.options.getString('footer');
        const image = interaction.options.getAttachment('image');
        let color = COLORS.PRIMARY;
        if (colorStr && /^#?[0-9a-fA-F]{6}$/.test(colorStr)) {
            color = parseInt(colorStr.replace('#', ''), 16);
        }
        const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor(color).setTimestamp();
        if (footer)
            embed.setFooter({ text: footer });
        if (image)
            embed.setImage(image.url);
        await channel.send({ embeds: [embed] });
        await interaction.reply(buildGuildResponse(interaction.guildId, { title: 'Embed Sent', description: `Custom embed posted in <#${channel.id}>.`, tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=embed.js.map