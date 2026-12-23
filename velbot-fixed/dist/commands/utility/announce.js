import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('announce')
        .setDescription('Send a formatted announcement (embed or plain text)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addChannelOption((o) => o.setName('channel').setDescription('Announcement channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addStringOption((o) => o.setName('title').setDescription('Announcement title').setRequired(true))
        .addStringOption((o) => o.setName('message').setDescription('Announcement body').setRequired(true))
        .addBooleanOption((o) => o.setName('plain_text').setDescription('Send as plain text instead of an embed'))
        .addRoleOption((o) => o.setName('ping_role').setDescription('Optional role to mention')),
    async execute(interaction) {
        const channel = interaction.options.getChannel('channel', true);
        const title = interaction.options.getString('title', true);
        const body = interaction.options.getString('message', true);
        const plain = interaction.options.getBoolean('plain_text') ?? false;
        const pingRole = interaction.options.getRole('ping_role');
        const mention = pingRole ? `<@&${pingRole.id}> ` : '';
        if (plain) {
            await channel.send({ content: `${mention}**${title}**\n\n${body}`.slice(0, 2000) });
        }
        else {
            const embed = createCyberEmbed(`📢 ${title}`, body, 'primary');
            await channel.send({ content: mention || undefined, embeds: [embed] });
        }
        await interaction.reply(buildGuildResponse(interaction.guildId, { title: 'Announcement Sent', description: `Posted announcement in <#${channel.id}>.`, tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=announce.js.map