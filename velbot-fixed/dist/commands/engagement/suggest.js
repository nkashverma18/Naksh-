import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    data: new SlashCommandBuilder()
        .setName('suggest')
        .setDescription('Submit a server suggestion or configure the suggestions channel')
        .addSubcommand((s) => s
        .setName('submit')
        .setDescription('Submit a suggestion')
        .addStringOption((o) => o.setName('idea').setDescription('Your suggestion').setRequired(true)))
        .addSubcommand((s) => s
        .setName('channel')
        .setDescription('Set the suggestions channel (Admin)')
        .addChannelOption((o) => o.setName('channel').setDescription('Suggestions channel').addChannelTypes(ChannelType.GuildText).setRequired(true))),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        if (sub === 'channel') {
            const member = await interaction.guild.members.fetch(interaction.user.id);
            if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Permission Denied', description: 'Manage Server permission required.', tone: 'danger', ephemeral: true }));
                return;
            }
            const ch = interaction.options.getChannel('channel', true);
            updateGuildConfig(interaction.guild.id, { suggestChannelId: ch.id });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Suggestions Channel Set', description: `Suggestions will be posted in <#${ch.id}>.`, tone: 'success' }));
            return;
        }
        const cfg = getGuildConfig(interaction.guild.id);
        if (!cfg.suggestChannelId) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Configured', description: 'An administrator must set a suggestions channel first with `/suggest channel`.', tone: 'warning', ephemeral: true }));
            return;
        }
        const ch = interaction.guild.channels.cache.get(cfg.suggestChannelId);
        if (!ch?.isTextBased()) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Channel Missing', description: 'Configured suggestions channel was not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const idea = interaction.options.getString('idea', true);
        const embed = createCyberEmbed('💡 New Suggestion', idea, 'info').setAuthor({
            name: interaction.user.tag,
            iconURL: interaction.user.displayAvatarURL(),
        });
        const msg = await ch.send({ embeds: [embed] });
        await msg.react('👍').catch(() => null);
        await msg.react('👎').catch(() => null);
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Suggestion Submitted', description: `Your suggestion was posted in <#${ch.id}>.`, tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=suggest.js.map