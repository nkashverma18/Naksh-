import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageChannels],
    data: new SlashCommandBuilder()
        .setName('unhide')
        .setDescription('Make a hidden channel visible to @everyone again')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addChannelOption((o) => o.setName('channel').setDescription('Channel to unhide (defaults to current)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const channel = (interaction.options.getChannel('channel') || interaction.channel);
        if (!channel || !('permissionOverwrites' in channel) || !channel.manageable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Unhide', description: 'Missing permissions.', tone: 'danger', ephemeral: true }));
            return;
        }
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: null });
        addModlog(interaction.guild.id, 'UNHIDE', channel.id, interaction.user.id, 'Channel unhidden');
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Channel Visible', description: `<#${channel.id}> is now visible to @everyone.`, tone: 'success' }));
    },
};
//# sourceMappingURL=unhide.js.map