import { SlashCommandBuilder } from 'discord.js';
import { BOT_OWNER_ID } from '../../config/constants.js';
import { describeSyncError, syncSlashCommands } from '../../services/commandSync.js';
import { UserFacingError } from '../../utils/interaction.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    description: 'Re-register slash commands with Discord (bot owner only)',
    data: new SlashCommandBuilder().setName('synccommands').setDescription('Bot owner only: re-register all slash commands and show any Discord error'),
    async execute(interaction, client) {
        if (interaction.user.id !== BOT_OWNER_ID)
            throw new UserFacingError('Only the Veltrix owner can do this.', 'Owner Only');
        await interaction.deferReply();
        let result;
        let tone = 'success';
        try {
            result = await syncSlashCommands(client);
        }
        catch (err) {
            result = describeSyncError(err).slice(0, 1800);
            tone = 'danger';
        }
        await interaction.editReply(buildGuildResponse(interaction.guildId, { title: tone === 'success' ? 'Commands Synced' : 'Sync Failed', description: result, tone, forceEmbed: true }));
    },
};
