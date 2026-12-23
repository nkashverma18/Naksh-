import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageChannels],
    data: new SlashCommandBuilder()
        .setName('hide')
        .setDescription('Hide a channel from @everyone')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addChannelOption((o) => o.setName('channel').setDescription('Channel to hide (defaults to current)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const channel = (interaction.options.getChannel('channel') || interaction.channel);
        if (!channel || !('permissionOverwrites' in channel) || !channel.manageable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Hide', description: 'Missing permissions.', tone: 'danger', ephemeral: true }));
            return;
        }
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: false });
        addModlog(interaction.guild.id, 'HIDE', channel.id, interaction.user.id, 'Channel hidden');
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Channel Hidden', description: `<#${channel.id}> is now hidden from @everyone.`, tone: 'success' }));
    },
};
//# sourceMappingURL=hide.js.map