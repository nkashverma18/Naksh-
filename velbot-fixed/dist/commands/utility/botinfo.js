import { SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse } from '../../utils/responder.js';
import { formatDuration } from '../../utils/time.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder().setName('botinfo').setDescription('View Veltrix system diagnostics and stats'),
    async execute(interaction, client) {
        const memMb = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1);
        await interaction.reply(buildGuildResponse(interaction.guildId, {
            title: '⚡ VELTRIX // System Diagnostics',
            description: 'Next-Generation All-in-One Discord Security, Moderation & Management Bot',
            tone: 'primary',
            fields: [
                { name: 'Servers', value: `${client.guilds.cache.size}`, inline: true },
                { name: 'Commands', value: `${client.commands.size}`, inline: true },
                { name: 'Uptime', value: formatDuration(Date.now() - client.startTime), inline: true },
                { name: 'Memory', value: `${memMb} MB`, inline: true },
                { name: 'Node.js', value: process.version, inline: true },
                { name: 'Ping', value: `${client.ws.ping}ms`, inline: true },
            ],
        }));
    },
};
//# sourceMappingURL=botinfo.js.map