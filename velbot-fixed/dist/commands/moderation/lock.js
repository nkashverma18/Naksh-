import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageChannels],
    data: new SlashCommandBuilder()
        .setName('lock')
        .setDescription('Lock a channel to prevent @everyone from sending messages')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addChannelOption((o) => o.setName('channel').setDescription('Channel to lock (defaults to current)'))
        .addStringOption((o) => o.setName('reason').setDescription('Reason')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const channel = (interaction.options.getChannel('channel') || interaction.channel);
        const reason = interaction.options.getString('reason') || 'Channel locked';
        if (!channel || !('permissionOverwrites' in channel) || !channel.manageable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Lock', description: 'Veltrix lacks permission to manage this channel.', tone: 'danger', ephemeral: true }));
            return;
        }
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false }, { reason });
        addModlog(interaction.guild.id, 'LOCK', channel.id, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', { title: 'Channel Locked', description: `<#${channel.id}> locked by <@${interaction.user.id}>.\n**Reason:** ${reason}`, tone: 'warning' });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '🔒 Channel Locked', description: `Locked <#${channel.id}>.\n**Reason:** ${reason}`, tone: 'warning' }));
    },
};
//# sourceMappingURL=lock.js.map