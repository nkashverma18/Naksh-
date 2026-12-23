import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getGuildConfig } from '../../database/repositories/guildConfigRepo.js';
import { isNoPrefixEnabled, setGuildSetting } from '../../database/repositories/settingsRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    permissions: [PermissionFlagsBits.Administrator],
    data: new SlashCommandBuilder()
        .setName('noprefix')
        .setDescription('Let moderators run moderation commands without a prefix (e.g. "warn @user spam")')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand((s) => s.setName('on').setDescription('Enable no-prefix moderation commands'))
        .addSubcommand((s) => s.setName('off').setDescription('Disable no-prefix moderation commands'))
        .addSubcommand((s) => s.setName('status').setDescription('Show whether no-prefix mode is enabled')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const sub = interaction.options.getSubcommand();
        if (sub === 'on')
            setGuildSetting(interaction.guild.id, 'noprefix', '1');
        if (sub === 'off')
            setGuildSetting(interaction.guild.id, 'noprefix', null);
        const enabled = isNoPrefixEnabled(interaction.guild.id);
        const prefix = getGuildConfig(interaction.guild.id).prefix;
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: enabled ? 'No-Prefix Mode: ON' : 'No-Prefix Mode: OFF',
            description: enabled
                ? 'Members with the right permissions can now type commands directly:\n`warn @user reason` • `ban @user reason` • `kick @user` • `mute @user 10m` • `timeout @user` • `purge 20` • `lock` • `unlock` • `hide` • `unhide` • `slowmode 5`\n\nOnly people who already have the required Discord permissions are affected. Everyone else\'s messages are ignored.'
                : `No-prefix mode is off. Commands need the \`${prefix}\` prefix (for example \`${prefix}warn @user reason\`).`,
            tone: enabled ? 'success' : 'info',
        }));
    },
};
