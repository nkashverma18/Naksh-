import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, SlashCommandBuilder, StringSelectMenuBuilder, } from 'discord.js';
import { createRoleMenu, setRoleMenuMessageId } from '../../database/repositories/engagementRepo.js';
import { botCanManageRole } from '../../utils/permissions.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    permissions: [PermissionFlagsBits.ManageRoles],
    data: new SlashCommandBuilder()
        .setName('rolemenu')
        .setDescription('Create self-role menus (reaction, button, or dropdown)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addStringOption((o) => o
        .setName('type')
        .setDescription('Menu type')
        .setRequired(true)
        .addChoices({ name: 'Button Roles', value: 'button' }, { name: 'Dropdown Roles', value: 'dropdown' }, { name: 'Reaction Roles', value: 'reaction' }))
        .addChannelOption((o) => o.setName('channel').setDescription('Channel to send menu').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addStringOption((o) => o.setName('title').setDescription('Menu title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Menu description').setRequired(true))
        .addRoleOption((o) => o.setName('role1').setDescription('Role 1').setRequired(true))
        .addStringOption((o) => o.setName('emoji1').setDescription('Emoji for Role 1 (required for reaction roles)'))
        .addRoleOption((o) => o.setName('role2').setDescription('Role 2'))
        .addStringOption((o) => o.setName('emoji2').setDescription('Emoji for Role 2'))
        .addRoleOption((o) => o.setName('role3').setDescription('Role 3'))
        .addStringOption((o) => o.setName('emoji3').setDescription('Emoji for Role 3'))
        .addRoleOption((o) => o.setName('role4').setDescription('Role 4'))
        .addStringOption((o) => o.setName('emoji4').setDescription('Emoji for Role 4')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const type = interaction.options.getString('type', true);
        const channel = interaction.options.getChannel('channel', true);
        const title = interaction.options.getString('title', true);
        const description = interaction.options.getString('description', true);
        const items = [];
        const botMember = interaction.guild.members.me;
        for (let i = 1; i <= 4; i++) {
            const role = interaction.options.getRole(`role${i}`);
            const emoji = interaction.options.getString(`emoji${i}`) || undefined;
            if (!role)
                continue;
            const check = botCanManageRole(botMember, role);
            if (!check.ok) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Hierarchy Error', description: check.reason, tone: 'danger', ephemeral: true }));
                return;
            }
            if (type === 'reaction' && !emoji) {
                await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Emoji Required', description: `Reaction roles require an emoji for each role (missing emoji${i}).`, tone: 'warning', ephemeral: true }));
                return;
            }
            items.push({ roleId: role.id, label: role.name, emoji });
        }
        const menu = createRoleMenu({
            guildId: interaction.guild.id,
            channelId: channel.id,
            messageId: null,
            type,
            title,
            description,
            items,
        });
        const embed = createCyberEmbed(title, `${description}\n\n${items.map((it) => `${it.emoji || '•'} <@&${it.roleId}>`).join('\n')}`, 'primary');
        if (type === 'button') {
            const row = new ActionRowBuilder();
            for (const it of items) {
                const btn = new ButtonBuilder()
                    .setCustomId(`selfrole_btn:${it.roleId}`)
                    .setLabel(it.label)
                    .setStyle(ButtonStyle.Secondary);
                if (it.emoji)
                    btn.setEmoji(it.emoji);
                row.addComponents(btn);
            }
            const msg = await channel.send({ embeds: [embed], components: [row] });
            setRoleMenuMessageId(menu.id, msg.id);
        }
        else if (type === 'dropdown') {
            const select = new StringSelectMenuBuilder()
                .setCustomId('selfrole_select')
                .setPlaceholder('Select roles to toggle...')
                .setMinValues(0)
                .setMaxValues(items.length)
                .addOptions(items.map((it) => ({
                label: it.label,
                value: it.roleId,
                emoji: it.emoji,
            })));
            const msg = await channel.send({ embeds: [embed], components: [new ActionRowBuilder().addComponents(select)] });
            setRoleMenuMessageId(menu.id, msg.id);
        }
        else {
            const msg = await channel.send({ embeds: [embed] });
            setRoleMenuMessageId(menu.id, msg.id);
            for (const it of items) {
                if (it.emoji)
                    await msg.react(it.emoji).catch(() => null);
            }
        }
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Role Menu Created', description: `Sent **${type}** role menu to <#${channel.id}>.`, tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=rolemenu.js.map