import { SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('poll')
        .setDescription('Create a reaction poll')
        .addStringOption((o) => o.setName('question').setDescription('Poll question').setRequired(true))
        .addStringOption((o) => o.setName('options').setDescription('Comma-separated options (2-5, e.g. Yes, No, Maybe)').setRequired(true)),
    async execute(interaction) {
        const question = interaction.options.getString('question', true);
        const options = interaction.options
            .getString('options', true)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 5);
        if (options.length < 2) {
            await interaction.reply(buildGuildResponse(interaction.guildId, { title: 'Invalid Poll', description: 'Provide at least 2 comma-separated options.', tone: 'warning', ephemeral: true }));
            return;
        }
        const body = options.map((opt, idx) => `${NUMBER_EMOJIS[idx]} ${opt}`).join('\n');
        const embed = createCyberEmbed(`📊 ${question}`, body, 'primary').setAuthor({
            name: `Poll by ${interaction.user.tag}`,
            iconURL: interaction.user.displayAvatarURL(),
        });
        await interaction.reply({ embeds: [embed] });
        const msg = await interaction.fetchReply();
        for (let i = 0; i < options.length; i++) {
            await msg.react(NUMBER_EMOJIS[i]).catch(() => null);
        }
    },
};
//# sourceMappingURL=poll.js.map