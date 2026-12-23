import { Events, REST, Routes } from 'discord.js';
import { startSchedulers } from '../services/schedulerService.js';
import { logger } from '../utils/logger.js';
export const event = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        logger.info(`Logged in as ${client.user?.tag} (${client.user?.id}) across ${client.guilds.cache.size} guild(s).`);
        startSchedulers(client);
        const token = process.env.DISCORD_TOKEN;
        const clientId = process.env.DISCORD_CLIENT_ID || client.user?.id;
        if (!token || !clientId) {
            logger.warn('Missing DISCORD_TOKEN or DISCORD_CLIENT_ID; skipping slash command deployment.');
            return;
        }
        const rest = new REST({ version: '10' }).setToken(token);
        const payload = [...client.commands.values()].map((c) => c.data.toJSON());
        try {
            const devGuildId = process.env.DEV_GUILD_ID;
            if (devGuildId) {
                await rest.put(Routes.applicationGuildCommands(clientId, devGuildId), { body: payload });
                logger.info(`Synced ${payload.length} slash command(s) to DEV_GUILD_ID ${devGuildId}.`);
            }
            else {
                await rest.put(Routes.applicationCommands(clientId), { body: payload });
                logger.info(`Synced ${payload.length} global slash command(s).`);
            }
        }
        catch (err) {
            logger.error('Failed to deploy slash commands:', err);
        }
    },
};
//# sourceMappingURL=ready.js.map