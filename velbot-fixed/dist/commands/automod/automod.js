import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getAutomodConfig, updateAutomodConfig } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'automod',
    permissions: [PermissionFlagsBits.Administrator],
    data: new SlashCommandBuilder()
        .setName('automod')
        .setDescription('Configure Veltrix Automod (multilingual word filter, invite filter, exemptions)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand((s) => s.setName('enable').setDescription('Enable Automod'))
        .addSubcommand((s) => s.setName('disable').setDescription('Disable Automod'))
        .addSubcommand((s) => s
        .setName('settings')
        .setDescription('View or update Automod settings')
        .addBooleanOption((o) => o.setName('word_filter').setDescription('Enable/disable bad word filter'))
        .addBooleanOption((o) => o.setName('invite_filter').setDescription('Enable/disable Discord invite filter'))
        .addBooleanOption((o) => o.setName('default_words').setDescription('Use built-in English/Hindi/Hinglish word list'))
        .addStringOption((o) => o
        .setName('punishment')
        .setDescription('Punishment for blocked words')
        .addChoices({ name: 'Delete Only', value: 'delete' }, { name: 'Delete + Warn (with escalation)', value: 'warn' }, { name: 'Delete + 5m Timeout', value: 'timeout' })))
        .addSubcommandGroup((g) => g
        .setName('word')
        .setDescription('Manage custom blocked words')
        .addSubcommand((s) => s
        .setName('add')
        .setDescription('Add a word to the custom blocklist')
        .addStringOption((o) => o.setName('word').setDescription('Word to block').setRequired(true)))
        .addSubcommand((s) => s
        .setName('remove')
        .setDescription('Remove a word from the custom blocklist')
        .addStringOption((o) => o.setName('word').setDescription('Word to remove').setRequired(true)))
        .addSubcommand((s) => s.setName('list').setDescription('List custom blocked words')))
        .addSubcommand((s) => s
        .setName('exempt-channel')
        .setDescription('Toggle automod exemption for a channel')
        .addChannelOption((o) => o.setName('channel').setDescription('Channel').setRequired(true)))
        .addSubcommand((s) => s
        .setName('exempt-role')
        .setDescription('Toggle automod exemption for a role')
        .addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)))
        .addSubcommand((s) => s
        .setName('approve-invite')
        .setDescription('Approve or unapprove a Discord invite code (e.g. myserver)')
        .addStringOption((o) => o.setName('code').setDescription('Invite code').setRequired(true))),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const group = interaction.options.getSubcommandGroup(false);
        const sub = interaction.options.getSubcommand();
        const cfg = getAutomodConfig(interaction.guild.id);
        if (group === 'word') {
            if (sub === 'add') {
                const word = interaction.options.getString('word', true).trim().toLowerCase();
                if (!cfg.customWords.includes(word)) {
                    cfg.customWords.push(word);
                    updateAutomodConfig(interaction.guild.id, { customWords: cfg.customWords });
                }
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Word Added', description: `Added \`${word}\` to custom automod blocklist.`, tone: 'success' }));
                return;
            }
            if (sub === 'remove') {
                const word = interaction.options.getString('word', true).trim().toLowerCase();
                const next = cfg.customWords.filter((w) => w !== word);
                updateAutomodConfig(interaction.guild.id, { customWords: next });
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Word Removed', description: `Removed \`${word}\` from custom automod blocklist.`, tone: 'success' }));
                return;
            }
            if (sub === 'list') {
                await interaction.reply(buildGuildResponse(interaction.guild.id, {
                    title: 'Custom Blocked Words',
                    description: cfg.customWords.length > 0 ? cfg.customWords.map((w) => `\`${w}\``).join(', ') : 'No custom words added yet.',
                    tone: 'info',
                    ephemeral: true,
                }));
                return;
            }
        }
        if (sub === 'enable') {
            updateAutomodConfig(interaction.guild.id, { enabled: true });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Automod Enabled', description: 'Veltrix Automod is now active.', tone: 'success' }));
            return;
        }
        if (sub === 'disable') {
            updateAutomodConfig(interaction.guild.id, { enabled: false });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Automod Disabled', description: 'Veltrix Automod has been disabled.', tone: 'warning' }));
            return;
        }
        if (sub === 'exempt-channel') {
            const ch = interaction.options.getChannel('channel', true);
            const exists = cfg.exemptChannels.includes(ch.id);
            const next = exists ? cfg.exemptChannels.filter((id) => id !== ch.id) : [...cfg.exemptChannels, ch.id];
            updateAutomodConfig(interaction.guild.id, { exemptChannels: next });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Exemption Updated', description: exists ? `Removed <#${ch.id}> from exempt channels.` : `Added <#${ch.id}> to exempt channels.`, tone: 'success' }));
            return;
        }
        if (sub === 'exempt-role') {
            const role = interaction.options.getRole('role', true);
            const exists = cfg.exemptRoles.includes(role.id);
            const next = exists ? cfg.exemptRoles.filter((id) => id !== role.id) : [...cfg.exemptRoles, role.id];
            updateAutomodConfig(interaction.guild.id, { exemptRoles: next });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Exemption Updated', description: exists ? `Removed <@&${role.id}> from exempt roles.` : `Added <@&${role.id}> to exempt roles.`, tone: 'success' }));
            return;
        }
        if (sub === 'approve-invite') {
            const code = interaction.options.getString('code', true).trim();
            const exists = cfg.approvedInvites.includes(code);
            const next = exists ? cfg.approvedInvites.filter((c) => c !== code) : [...cfg.approvedInvites, code];
            updateAutomodConfig(interaction.guild.id, { approvedInvites: next });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Approved Invites Updated', description: exists ? `Removed \`${code}\` from approved invites.` : `Approved invite code \`${code}\`.`, tone: 'success' }));
            return;
        }
        if (sub === 'settings') {
            const wf = interaction.options.getBoolean('word_filter');
            const inf = interaction.options.getBoolean('invite_filter');
            const dw = interaction.options.getBoolean('default_words');
            const pun = interaction.options.getString('punishment');
            const patch = {};
            if (wf !== null)
                patch.wordFilterEnabled = wf;
            if (inf !== null)
                patch.inviteFilterEnabled = inf;
            if (dw !== null)
                patch.useDefaultWords = dw;
            if (pun !== null)
                patch.punishment = pun;
            const updated = Object.keys(patch).length > 0 ? updateAutomodConfig(interaction.guild.id, patch) : cfg;
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: '⚙️ Automod Settings',
                description: 'Current configuration for Veltrix Automod:',
                tone: 'info',
                fields: [
                    { name: 'Status', value: updated.enabled ? '🟢 Enabled' : '🔴 Disabled', inline: true },
                    { name: 'Word Filter', value: updated.wordFilterEnabled ? '🟢 ON' : '🔴 OFF', inline: true },
                    { name: 'Invite Filter', value: updated.inviteFilterEnabled ? '🟢 ON' : '🔴 OFF', inline: true },
                    { name: 'Default Multilingual List', value: updated.useDefaultWords ? '🟢 ON' : '🔴 OFF', inline: true },
                    { name: 'Punishment', value: `\`${updated.punishment}\``, inline: true },
                    { name: 'Custom Words', value: `${updated.customWords.length}`, inline: true },
                    { name: 'Exempt Channels', value: updated.exemptChannels.map((id) => `<#${id}>`).join(', ') || 'None', inline: true },
                    { name: 'Exempt Roles', value: updated.exemptRoles.map((id) => `<@&${id}>`).join(', ') || 'None', inline: true },
                ],
            }));
        }
    },
};
//# sourceMappingURL=automod.js.map