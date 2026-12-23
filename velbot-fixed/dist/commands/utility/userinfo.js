import { SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('userinfo')
        .setDescription('Display information about a user')
        .addUserOption((o) => o.setName('user').setDescription('Target user')),
    async execute(interaction) {
        const user = interaction.options.getUser('user') || interaction.user;
        const member = interaction.guild ? await interaction.guild.members.fetch(user.id).catch(() => null) : null;
        const fields = [
            { name: 'User ID', value: `\`${user.id}\``, inline: true },
            { name: 'Bot', value: user.bot ? 'Yes' : 'No', inline: true },
            { name: 'Account Created', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
        ];
        if (member) {
            fields.push({ name: 'Joined Server', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true }, { name: 'Highest Role', value: `<@&${member.roles.highest.id}>`, inline: true }, { name: 'Roles', value: `${Math.max(0, member.roles.cache.size - 1)}`, inline: true });
        }
        await interaction.reply(buildGuildResponse(interaction.guildId, {
            title: `👤 ${user.tag}`,
            description: `User profile & server metadata`,
            tone: 'info',
            fields,
        }));
    },
};
//# sourceMappingURL=userinfo.js.map