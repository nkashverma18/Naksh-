import { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, SlashCommandBuilder, } from 'discord.js';
import { getGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.Administrator],
    data: new SlashCommandBuilder()
        .setName('on-moderation-in-server')
        .setDescription('Activate Veltrix moderation and automated protection systems in this server')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const cfg = getGuildConfig(interaction.guild.id);
        if (cfg.moderationActivated) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: 'Moderation Already Active',
                description: `Veltrix Moderation was already activated on <t:${Math.floor((cfg.activatedAt || Date.now()) / 1000)}:F> by <@${cfg.activatedBy}>.\nUse \`/automod\`, \`/security\`, and \`/logs\` to configure individual modules.`,
                tone: 'info',
                ephemeral: true,
            }));
            return;
        }
        const embed = createCyberEmbed('Veltrix Moderation Activation', `Welcome to Veltrix Moderation.

Before activating the moderation and automated protection systems, please make sure that the Veltrix bot role is positioned above the roles of the members it needs to moderate.

For the best functionality, we recommend placing the Veltrix role near the top of your server's role hierarchy, while keeping your server owner's role and other protected roles above it.

Please understand that Veltrix is an automated third-party bot. Although we make every effort to provide reliable functionality, unexpected bugs, glitches, API failures or technical issues may occur. Veltrix's developers cannot guarantee that every automated action will work perfectly or that no unintended server impact will occur. Server administrators are responsible for reviewing their configuration and permissions before activation.

By accepting, you confirm that you understand these conditions and authorize Veltrix to activate the selected moderation and automation systems in your server.`, 'primary');
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder()
            .setCustomId(`mod_activate:${interaction.user.id}`)
            .setLabel('Accept & Activate')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'), new ButtonBuilder()
            .setCustomId(`mod_cancel:${interaction.user.id}`)
            .setLabel('Cancel')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('✖️'));
        await interaction.reply({ embeds: [embed], components: [row] });
    },
};
//# sourceMappingURL=on-moderation-in-server.js.map