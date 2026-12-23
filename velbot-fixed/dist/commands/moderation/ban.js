import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.BanMembers],
    data: new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Ban a member from the server')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .addUserOption((o) => o.setName('member').setDescription('User to ban').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for ban'))
        .addIntegerOption((o) => o.setName('delete_days').setDescription('Days of messages to delete (0-7)').setMinValue(0).setMaxValue(7)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const reason = interaction.options.getString('reason') || 'No reason provided';
        const deleteDays = interaction.options.getInteger('delete_days') ?? 0;
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const botMember = interaction.guild.members.me;
        if (target) {
            const check = canModerate(moderator, target, botMember);
            if (!check.ok || !target.bannable) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Ban', description: check.reason || 'Veltrix cannot ban this member.', tone: 'danger', ephemeral: true }));
                return;
            }
        }
        else if (!botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Missing Permission', description: 'Veltrix lacks Ban Members permission.', tone: 'danger', ephemeral: true }));
            return;
        }
        await interaction.guild.members.ban(targetUser.id, {
            deleteMessageSeconds: deleteDays * 86400,
            reason: `${reason} (by ${interaction.user.tag})`,
        });
        addModlog(interaction.guild.id, 'BAN', targetUser.id, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Member Banned',
            description: `<@${targetUser.id}> (\`${targetUser.tag}\`) was banned by <@${interaction.user.id}>.\n**Reason:** ${reason}`,
            tone: 'danger',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: 'Member Banned',
            description: `Successfully banned **${targetUser.tag}**.\n**Reason:** ${reason}`,
            tone: 'success',
        }));
    },
    async prefixExecute(message, args) {
        if (!message.guild || !message.member?.permissions.has(PermissionFlagsBits.BanMembers))
            return;
        const target = message.mentions.members?.first() || (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);
        if (!target) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Usage', description: 'Provide a member to ban.', tone: 'warning' }));
            return;
        }
        const reason = args.slice(1).join(' ') || 'No reason provided';
        const check = canModerate(message.member, target, message.guild.members.me);
        if (!check.ok || !target.bannable) {
            await message.reply(buildGuildResponse(message.guild.id, { title: 'Cannot Ban', description: check.reason || 'Missing permissions.', tone: 'danger' }));
            return;
        }
        await target.ban({ reason: `${reason} (by ${message.author.tag})` });
        addModlog(message.guild.id, 'BAN', target.id, message.author.id, reason);
        await message.reply(buildGuildResponse(message.guild.id, { title: 'Member Banned', description: `Banned <@${target.id}>.\n**Reason:** ${reason}`, tone: 'success' }));
    },
};
//# sourceMappingURL=ban.js.map