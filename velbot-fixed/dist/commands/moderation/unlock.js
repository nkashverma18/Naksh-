import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageChannels],
    data: new SlashCommandBuilder()
        .setName('unlock')
        .setDescription('Unlock a channel so @everyone can send messages again')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addChannelOption((o) => o.setName('channel').setDescription('Channel to unlock (defaults to current)'))
        .addStringOption((o) => o.setName('reason').setDescription('Reason')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const channel = (interaction.options.getChannel('channel') || interaction.channel);
        const reason = interaction.options.getString('reason') || 'Channel unlocked';
        if (!channel || !('permissionOverwrites' in channel) || !channel.manageable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Unlock', description: 'Veltrix lacks permission to manage this channel.', tone: 'danger', ephemeral: true }));
            return;
        }
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null }, { reason });
        addModlog(interaction.guild.id, 'UNLOCK', channel.id, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', { title: 'Channel Unlocked', description: `<#${channel.id}> unlocked by <@${interaction.user.id}>.`, tone: 'success' });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '🔓 Channel Unlocked', description: `Unlocked <#${channel.id}>.`, tone: 'success' }));
    },
};
//# sourceMappingURL=unlock.js.map