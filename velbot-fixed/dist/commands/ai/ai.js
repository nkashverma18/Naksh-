import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'ai',
    permissions: [PermissionFlagsBits.ManageGuild],
    data: new SlashCommandBuilder()
        .setName('ai')
        .setDescription('Configure Veltrix AI chat channel and behavior')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand((s) => s
        .setName('channel')
        .setDescription('Set the dedicated AI chat channel')
        .addChannelOption((o) => o.setName('channel').setDescription('AI chat channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
        .addSubcommand((s) => s.setName('enable').setDescription('Enable AI chat in the configured channel'))
        .addSubcommand((s) => s.setName('disable').setDescription('Disable AI chat'))
        .addSubcommand((s) => s
        .setName('config')
        .setDescription('Configure AI response behavior')
        .addStringOption((o) => o.setName('system_prompt').setDescription('Custom system instructions'))
        .addIntegerOption((o) => o.setName('cooldown').setDescription('Cooldown in seconds (1-60)').setMinValue(1).setMaxValue(60))
        .addIntegerOption((o) => o.setName('max_tokens').setDescription('Max response tokens (100-2000)').setMinValue(100).setMaxValue(2000))),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        const gCfg = getGuildConfig(interaction.guild.id);
        const ai = gCfg.aiConfig;
        if (sub === 'channel') {
            const ch = interaction.options.getChannel('channel', true);
            updateGuildConfig(interaction.guild.id, { aiConfig: { ...ai, channelId: ch.id, enabled: true } });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AI Channel Configured', description: `Veltrix AI is now enabled and restricted to <#${ch.id}>.`, tone: 'success' }));
            return;
        }
        if (sub === 'enable') {
            if (!ai.channelId) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'No Channel Set', description: 'Set an AI channel first using `/ai channel`.', tone: 'warning', ephemeral: true }));
                return;
            }
            updateGuildConfig(interaction.guild.id, { aiConfig: { ...ai, enabled: true } });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AI Enabled', description: `Veltrix AI is active in <#${ai.channelId}>.`, tone: 'success' }));
            return;
        }
        if (sub === 'disable') {
            updateGuildConfig(interaction.guild.id, { aiConfig: { ...ai, enabled: false } });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AI Disabled', description: 'Veltrix AI has been disabled.', tone: 'warning' }));
            return;
        }
        if (sub === 'config') {
            const prompt = interaction.options.getString('system_prompt');
            const cooldown = interaction.options.getInteger('cooldown');
            const maxTokens = interaction.options.getInteger('max_tokens');
            updateGuildConfig(interaction.guild.id, {
                aiConfig: {
                    ...ai,
                    systemPrompt: prompt ?? ai.systemPrompt,
                    cooldownSeconds: cooldown ?? ai.cooldownSeconds,
                    maxTokens: maxTokens ?? ai.maxTokens,
                },
            });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AI Behavior Updated', description: 'AI configuration saved.', tone: 'success' }));
        }
    },
};
//# sourceMappingURL=ai.js.map