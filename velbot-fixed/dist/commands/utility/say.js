import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    permissions: [PermissionFlagsBits.ManageMessages],
    data: new SlashCommandBuilder()
        .setName('say')
        .setDescription('Send a plain-text message as Veltrix')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addStringOption((o) => o.setName('message').setDescription('Message content').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Target channel').addChannelTypes(ChannelType.GuildText)),
    async execute(interaction) {
        const content = interaction.options.getString('message', true);
        const ch = (interaction.options.getChannel('channel') || interaction.channel);
        await ch.send({ content: content.slice(0, 2000) });
        await interaction.reply(buildGuildResponse(interaction.guildId, { title: 'Sent', description: `Message sent to <#${ch.id}>.`, tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=say.js.map