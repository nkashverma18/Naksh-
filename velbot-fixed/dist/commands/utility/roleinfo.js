import { SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('roleinfo')
        .setDescription('Display information about a role')
        .addRoleOption((o) => o.setName('role').setDescription('Target role').setRequired(true)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const role = interaction.options.getRole('role', true);
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: `🎭 Role: ${role.name}`,
            description: `ID: \`${role.id}\``,
            tone: 'info',
            fields: [
                { name: 'Color', value: role.hexColor, inline: true },
                { name: 'Position', value: `${role.position}`, inline: true },
                { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
                { name: 'Hoisted', value: role.hoist ? 'Yes' : 'No', inline: true },
                { name: 'Members', value: `${role.members.size}`, inline: true },
                { name: 'Created', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:R>`, inline: true },
            ],
        }));
    },
};
//# sourceMappingURL=roleinfo.js.map