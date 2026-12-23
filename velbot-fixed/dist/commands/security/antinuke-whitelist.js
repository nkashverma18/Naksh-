import { SlashCommandBuilder } from 'discord.js';
import { addWhitelist, getWhitelist, isWhitelisted, removeWhitelist, } from '../../database/repositories/securityRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { isActualOwner } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'security',
    data: new SlashCommandBuilder()
        .setName('antinuke-whitelist')
        .setDescription('Manage the Anti-Nuke trusted user whitelist (Server Owner ONLY)')
        .addSubcommand((s) => s
        .setName('add')
        .setDescription('Add a trusted human user to the anti-nuke whitelist')
        .addUserOption((o) => o.setName('user').setDescription('Trusted user').setRequired(true)))
        .addSubcommand((s) => s
        .setName('remove')
        .setDescription('Remove a user from the anti-nuke whitelist')
        .addUserOption((o) => o.setName('user').setDescription('User to remove').setRequired(true)))
        .addSubcommand((s) => s.setName('view').setDescription('View all whitelisted users'))
        .addSubcommand((s) => s
        .setName('check')
        .setDescription('Check if a user is whitelisted')
        .addUserOption((o) => o.setName('user').setDescription('User to check').setRequired(true))),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        // Strictly enforce actual Discord server owner ONLY
        if (!isActualOwner(interaction.guild, interaction.user.id)) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: 'Owner Only Command',
                description: 'Only the actual Discord server owner can manage the Anti-Nuke whitelist. Ordinary administrators are not permitted.',
                tone: 'danger',
                ephemeral: true,
            }));
            return;
        }
        const sub = interaction.options.getSubcommand();
        if (sub === 'view') {
            const list = getWhitelist(interaction.guild.id);
            const desc = list.length > 0
                ? list.map((w) => `• <@${w.userId}> (\`${w.userId}\`) — Added <t:${Math.floor(w.addedAt / 1000)}:R>`).join('\n')
                : 'No users are currently whitelisted.';
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Anti-Nuke Whitelist', description: desc, tone: 'info', ephemeral: true }));
            return;
        }
        const target = interaction.options.getUser('user', true);
        if (sub === 'check') {
            const status = isWhitelisted(interaction.guild.id, target.id);
            await interaction.reply(buildGuildResponse(interaction.guild.id, {
                title: 'Whitelist Status',
                description: status
                    ? `<@${target.id}> is **whitelisted** for Anti-Nuke.`
                    : `<@${target.id}> is **not** whitelisted.`,
                tone: status ? 'success' : 'info',
                ephemeral: true,
            }));
            return;
        }
        if (sub === 'add') {
            if (target.bot) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, {
                    title: 'Bots Not Allowed',
                    description: 'Bot accounts cannot be added to the trusted human Anti-Nuke whitelist. Use `/security approve-bot` for bots.',
                    tone: 'danger',
                    ephemeral: true,
                }));
                return;
            }
            const added = addWhitelist(interaction.guild.id, target.id, interaction.user.id);
            if (!added) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Already Whitelisted', description: `<@${target.id}> is already on the whitelist.`, tone: 'warning', ephemeral: true }));
                return;
            }
            await dispatchGuildLog(interaction.guild, 'security', {
                title: 'Anti-Nuke Whitelist Updated',
                description: `Server Owner <@${interaction.user.id}> **added** <@${target.id}> to the Anti-Nuke whitelist.`,
                tone: 'info',
            });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Whitelist Updated', description: `Added <@${target.id}> to the Anti-Nuke whitelist.`, tone: 'success', ephemeral: true }));
            return;
        }
        if (sub === 'remove') {
            const removed = removeWhitelist(interaction.guild.id, target.id, interaction.user.id);
            if (!removed) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: `<@${target.id}> was not on the whitelist.`, tone: 'warning', ephemeral: true }));
                return;
            }
            await dispatchGuildLog(interaction.guild, 'security', {
                title: 'Anti-Nuke Whitelist Updated',
                description: `Server Owner <@${interaction.user.id}> **removed** <@${target.id}> from the Anti-Nuke whitelist.`,
                tone: 'warning',
            });
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Whitelist Updated', description: `Removed <@${target.id}> from the Anti-Nuke whitelist.`, tone: 'success', ephemeral: true }));
        }
    },
};
//# sourceMappingURL=antinuke-whitelist.js.map