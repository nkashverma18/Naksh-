import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ManageChannels],
    data: new SlashCommandBuilder()
        .setName('slowmode')
        .setDescription('Set slowmode delay for a channel')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addIntegerOption((o) => o.setName('seconds').setDescription('Slowmode seconds (0 to disable, max 21600)').setRequired(true).setMinValue(0).setMaxValue(21600))
        .addChannelOption((o) => o.setName('channel').setDescription('Target channel (defaults to current)')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const seconds = interaction.options.getInteger('seconds', true);
        const channel = (interaction.options.getChannel('channel') || interaction.channel);
        if (!channel || !('setRateLimitPerUser' in channel)) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Invalid Channel', description: 'Cannot set slowmode on this channel type.', tone: 'danger', ephemeral: true }));
            return;
        }
        await channel.setRateLimitPerUser(seconds, `Slowmode set by ${interaction.user.tag}`);
        addModlog(interaction.guild.id, 'SLOWMODE', channel.id, interaction.user.id, `Set slowmode to ${seconds}s`);
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: 'Slowmode Updated',
            description: seconds === 0 ? `Disabled slowmode in <#${channel.id}>.` : `Set slowmode in <#${channel.id}> to **${seconds}s**.`,
            tone: 'success',
        }));
    },
};
//# sourceMappingURL=slowmode.js.map