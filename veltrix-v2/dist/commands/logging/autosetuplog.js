import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getLogChannel, setLogChannel } from '../../database/repositories/guildConfigRepo.js';
import { LOG_CATEGORIES } from '../../config/constants.js';
import { emoji } from '../../config/emojis.js';
import { UserFacingError } from '../../utils/interaction.js';
import { createCyberEmbed } from '../../utils/responder.js';
const CHANNEL_NAMES = {
    moderation: 'mod-logs',
    security: 'security-logs',
    messages: 'message-logs',
    members: 'member-logs',
    roles: 'role-logs',
    channels: 'channel-logs',
    tickets: 'ticket-transcripts',
    webhooks: 'webhook-logs',
    voice: 'voice-logs',
    config: 'config-logs',
};
const CATEGORY_NAME = 'Server Logs';
export const command = {
    category: 'logging',
    permissions: [PermissionFlagsBits.Administrator],
    data: new SlashCommandBuilder()
        .setName('autosetuplog')
        .setDescription('Auto-create the "Server Logs" category with every log and ticket-transcript channel')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addBooleanOption((o) => o.setName('reset').setDescription('Re-point log channels even if some are already configured')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const guild = interaction.guild;
        const me = guild.members.me;
        if (!me || !me.permissions.has(PermissionFlagsBits.ManageChannels)) {
            throw new UserFacingError('I need the **Manage Channels** permission to build the log channels.', 'Missing Bot Permissions');
        }
        await interaction.deferReply();
        const reset = interaction.options.getBoolean('reset') ?? false;
        // Private by default: only staff roles and Veltrix can see the logs.
        const staffRoles = guild.roles.cache.filter((r) => !r.managed && r.id !== guild.id &&
            r.permissions.any([PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers]));
        const overwrites = [
            { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
            { id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] },
            ...staffRoles.map((r) => ({ id: r.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory] })),
        ];
        // New categories are appended at the very bottom of the channel list.
        let category = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase() === CATEGORY_NAME.toLowerCase());
        let createdCategory = false;
        if (!category) {
            category = await guild.channels.create({ name: CATEGORY_NAME, type: ChannelType.GuildCategory, permissionOverwrites: overwrites, reason: 'Veltrix autosetuplog' });
            createdCategory = true;
        }
        const lines = [];
        for (const key of LOG_CATEGORIES) {
            const name = CHANNEL_NAMES[key];
            let ch = guild.channels.cache.find((c) => c.parentId === category.id && c.name === name);
            let made = false;
            if (!ch) {
                ch = await guild.channels.create({ name, type: ChannelType.GuildText, parent: category.id, reason: 'Veltrix autosetuplog' }).catch(() => undefined);
                made = Boolean(ch);
            }
            if (!ch) {
                lines.push(`${emoji('warning')} \`${key}\` — could not create #${name}`);
                continue;
            }
            const existing = getLogChannel(guild.id, key);
            if (!existing || reset)
                setLogChannel(guild.id, key, ch.id);
            lines.push(`${emoji('success')} \`${key}\` → <#${ch.id}>${made ? '' : ' (already existed)'}${existing && !reset && existing !== ch.id ? ' — kept your existing log channel' : ''}`);
        }
        const embed = createCyberEmbed(`${emoji('logging')} Server Logs Ready`, `${createdCategory ? 'Created' : 'Reused'} the **${CATEGORY_NAME}** category (visible to staff only).\n\n${lines.join('\n')}\n\n${emoji('tickets')} Ticket transcripts are saved automatically to <#${getLogChannel(guild.id, 'tickets') ?? category.id}> when a ticket is closed.`, 'success');
        await interaction.editReply({ embeds: [embed] });
    },
};
