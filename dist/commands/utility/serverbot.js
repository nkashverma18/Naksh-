import { SlashCommandBuilder } from 'discord.js';
import { BOT_OWNER_ID } from '../../config/constants.js';
import { imageToDataUri, patchGuildProfile } from '../../services/botIdentity.js';
import { UserFacingError } from '../../utils/interaction.js';
import { isActualOwner } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    description: 'Customise how Veltrix looks in THIS server only (server owner)',
    data: new SlashCommandBuilder()
        .setName('serverbot')
        .setDescription('Server owner: change Veltrix\'s nickname, avatar, banner and bio in this server only')
        .addSubcommand((s) => s.setName('nickname').setDescription('Bot nickname in this server')
        .addStringOption((o) => o.setName('text').setDescription('New nickname').setRequired(true)))
        .addSubcommand((s) => s.setName('avatar').setDescription('Bot avatar in this server only')
        .addAttachmentOption((o) => o.setName('image').setDescription('Avatar image'))
        .addStringOption((o) => o.setName('url').setDescription('...or a direct image link')))
        .addSubcommand((s) => s.setName('banner').setDescription('Bot banner in this server only')
        .addAttachmentOption((o) => o.setName('image').setDescription('Banner image'))
        .addStringOption((o) => o.setName('url').setDescription('...or a direct image link')))
        .addSubcommand((s) => s.setName('bio').setDescription('Bot bio in this server only')
        .addStringOption((o) => o.setName('text').setDescription('New bio').setRequired(true)))
        .addSubcommand((s) => s.setName('reset').setDescription('Remove all server-specific changes (back to the global look)')),
    async execute(interaction, client) {
        if (!interaction.guild)
            return;
        if (!isActualOwner(interaction.guild, interaction.user.id) && interaction.user.id !== BOT_OWNER_ID) {
            throw new UserFacingError('Only the server owner can change how Veltrix looks in this server.', 'Owner Only');
        }
        const sub = interaction.options.getSubcommand();
        await interaction.deferReply();
        const source = () => {
            const url = interaction.options.getAttachment('image')?.url ?? interaction.options.getString('url');
            if (!url)
                throw new UserFacingError('Attach an image or give a direct image link.', 'Missing Image');
            return url;
        };
        let patch;
        let done;
        if (sub === 'nickname') {
            patch = { nick: interaction.options.getString('text', true).slice(0, 32) };
            done = 'Nickname updated for this server.';
        }
        else if (sub === 'avatar') {
            patch = { avatar: await imageToDataUri(source()) };
            done = 'Avatar updated for this server only.';
        }
        else if (sub === 'banner') {
            patch = { banner: await imageToDataUri(source()) };
            done = 'Banner updated for this server only.';
        }
        else if (sub === 'bio') {
            patch = { bio: interaction.options.getString('text', true).slice(0, 190) };
            done = 'Bio updated for this server only.';
        }
        else {
            patch = { nick: null, avatar: null, banner: null, bio: null };
            done = 'Server-specific profile removed. Veltrix looks the same as everywhere else again.';
        }
        await patchGuildProfile(client, interaction.guild.id, patch);
        await interaction.editReply(buildGuildResponse(interaction.guild.id, { title: 'Server Bot Profile', description: done, tone: 'success', forceEmbed: true }));
    },
};
