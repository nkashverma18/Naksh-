import { Events } from 'discord.js';
import { registerEmojiClient } from '../config/emojis.js';
import { startVoiceSession } from '../database/repositories/statsRepo.js';
import { startCloudSync } from '../services/cloudSync.js';
import { describeSyncError, syncSlashCommands } from '../services/commandSync.js';
import { applyPresence } from '../services/botIdentity.js';
import { startSchedulers } from '../services/schedulerService.js';
import { logger } from '../utils/logger.js';
export const event = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        logger.info(`Logged in as ${client.user?.tag} (${client.user?.id}) across ${client.guilds.cache.size} guild(s).`);
        registerEmojiClient(client);
        try {
            applyPresence(client);
            // Members already sitting in voice when the bot (re)starts keep counting.
            for (const guild of client.guilds.cache.values()) {
                for (const vs of guild.voiceStates.cache.values()) {
                    if (vs.channelId && vs.member && !vs.member.user.bot)
                        startVoiceSession(guild.id, vs.id);
                }
            }
        }
        catch (err) {
            logger.error('Presence / voice initialisation failed (continuing):', err);
        }
        logger.info(`Loaded ${client.commands.size} command(s) and ${client.guilds.cache.size} guild(s).`);
        void startCloudSync(client);
        try {
            startSchedulers(client);
        }
        catch (err) {
            logger.error('Scheduler startup failed (continuing):', err);
        }
        try {
            logger.info(await syncSlashCommands(client));
        }
        catch (err) {
            logger.error(`Failed to deploy slash commands: ${describeSyncError(err)}`);
        }
    },
};
