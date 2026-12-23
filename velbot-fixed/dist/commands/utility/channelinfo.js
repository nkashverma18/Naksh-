import { ChannelType, SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('channelinfo')
        .setDescription('Display information about a channel')
        .addChannelOption((o) => o.setName('channel').setDescription('Target channel (defaults to current)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const ch = interaction.options.getChannel('channel') || interaction.channel;
        if (!ch)
            return;
        const typeName = ChannelType[ch.type] || String(ch.type);
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: `📺 Channel Info`,
            description: `<#${ch.id}> (\`${ch.id}\`)`,
            tone: 'info',
            fields: [
                { name: 'Type', value: typeName, inline: true },
                { name: 'Created', value: 'createdTimestamp' in ch && ch.createdTimestamp ? `<t:${Math.floor(ch.createdTimestamp / 1000)}:R>` : 'Unknown', inline: true },
            ],
        }));
    },
};
//# sourceMappingURL=channelinfo.js.map