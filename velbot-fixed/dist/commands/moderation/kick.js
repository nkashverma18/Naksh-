import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.KickMembers],
    data: new SlashCommandBuilder()
        .setName('kick')
        .setDescription('Kick a member from the server')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to kick').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for kick')),
    async execute(interaction) {
        if (!interaction.guild || !interaction.member)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const reason = interaction.options.getString('reason') || 'No reason provided';
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member is not in this server.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const botMember = interaction.guild.members.me;
        const check = canModerate(moderator, target, botMember);
        if (!check.ok || !target.kickable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Kick', description: check.reason || 'Veltrix lacks permission to kick this member.', tone: 'danger', ephemeral: true }));
            return;
        }
        await target.kick(`${reason} (by ${interaction.user.tag})`);
        addModlog(interaction.guild.id, 'KICK', target.id, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Member Kicked',
            description: `<@${target.id}> (\`${target.user.tag}\`) was kicked by <@${interaction.user.id}>.\n**Reason:** ${reason}`,
            tone: 'warning',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: 'Member Kicked',
            description: `Successfully kicked <@${target.id}>.\n**Reason:** ${reason}`,
            tone: 'success',
        }));
    },
    async prefixExecute(message, args) {
        if (!message.guild || !message.member?.permissions.has(PermissionFlagsBits.KickMembers))
            return;
        const target = message.mentions.members?.first() || (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
        if (!target) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Usage', description: 'Provide a member to kick.', tone: 'warning' }));
            return;
        }
        const reason = args.slice(1).join(' ') || 'No reason provided';
        const check = canModerate(message.member, target, message.guild.members.me);
        if (!check.ok || !target.kickable) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Cannot Kick', description: check.reason || 'Missing permissions.', tone: 'danger' }));
            return;
        }
        await target.kick(`${reason} (by ${message.author.tag})`);
        addModlog(message.guild.id, 'KICK', target.id, message.author.id, reason);
        await message.reply(buildGuildResponse(message.guild.id, { title: 'Member Kicked', description: `Kicked <@${target.id}>.\n**Reason:** ${reason}`, tone: 'success' }));
    },
};
//# sourceMappingURL=kick.js.map