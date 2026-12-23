import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageMessages],
    data: new SlashCommandBuilder()
        .setName('purge')
        .setDescription('Bulk delete messages in the current channel (1-100)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addIntegerOption((o) => o.setName('amount').setDescription('Number of messages to delete').setRequired(true).setMinValue(1).setMaxValue(100))
        .addUserOption((o) => o.setName('user').setDescription('Only delete messages from this user')),
    async execute(interaction) {
        if (!interaction.guild || !interaction.channel?.isTextBased())
            return;
        const amount = interaction.options.getInteger('amount', true);
        const filterUser = interaction.options.getUser('user');
        const channel = interaction.channel;
        await interaction.deferReply({ ephemeral: true });
        let messages = await channel.messages.fetch({ limit: amount });
        if (filterUser) {
            messages = messages.filter((m) => m.author.id === filterUser.id);
        }
        const deleted = await channel.bulkDelete(messages, true).catch(() => null);
        const count = deleted?.size ?? 0;
        addModlog(interaction.guild.id, 'PURGE', channel.id, interaction.user.id, `Purged ${count} messages`);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Messages Purged',
            description: `<@${interaction.user.id}> purged **${count}** message(s) in <#${channel.id}>.`,
            tone: 'info',
        });
        await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Messages Purged', description: `Deleted **${count}** message(s). (Messages older than 14 days cannot be bulk-deleted by Discord.)`, tone: 'success' }));
    },
};
//# sourceMappingURL=purge.js.map