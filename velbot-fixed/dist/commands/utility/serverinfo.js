import { SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder().setName('serverinfo').setDescription('Display information about the current server'),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const g = interaction.guild;
        await interaction.reply(buildGuildResponse(g.id, {
            title: `🌐 ${g.name}`,
            description: `Server ID: \`${g.id}\``,
            tone: 'primary',
            fields: [
                { name: 'Owner', value: `<@${g.ownerId}>`, inline: true },
                { name: 'Members', value: `${g.memberCount}`, inline: true },
                { name: 'Channels', value: `${g.channels.cache.size}`, inline: true },
                { name: 'Roles', value: `${g.roles.cache.size}`, inline: true },
                { name: 'Boosts', value: `${g.premiumSubscriptionCount ?? 0} (Tier ${g.premiumTier})`, inline: true },
                { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:R>`, inline: true },
            ],
        }));
    },
};
//# sourceMappingURL=serverinfo.js.map