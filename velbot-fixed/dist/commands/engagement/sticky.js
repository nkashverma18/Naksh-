import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { removeStickyMessage, setStickyMessage } from '../../database/repositories/engagementRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    permissions: [PermissionFlagsBits.ManageMessages],
    data: new SlashCommandBuilder()
        .setName('sticky')
        .setDescription('Manage sticky messages in the current channel')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addSubcommand((s) => s
        .setName('set')
        .setDescription('Set a sticky message in this channel')
        .addStringOption((o) => o.setName('content').setDescription('Sticky message content').setRequired(true)))
        .addSubcommand((s) => s.setName('remove').setDescription('Remove the sticky message from this channel')),
    async execute(interaction) {
        if (!interaction.guild || !interaction.channel?.isTextBased())
            return;
        const sub = interaction.options.getSubcommand();
        const ch = interaction.channel;
        if (sub === 'remove') {
            const ok = removeStickyMessage(ch.id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Sticky Removed', description: ok ? 'Sticky message removed.' : 'No sticky message was set here.', tone: ok ? 'success' : 'warning', ephemeral: true }));
            return;
        }
        const content = interaction.options.getString('content', true);
        const sent = await ch.send({ content: `📌 **Sticky:** ${content}` });
        setStickyMessage(ch.id, interaction.guild.id, content, sent.id);
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Sticky Set', description: 'Sticky message is now active in this channel.', tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=sticky.js.map