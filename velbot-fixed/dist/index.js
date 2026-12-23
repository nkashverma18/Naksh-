import 'dotenv/config';
import { VeltrixClient } from './core/VeltrixClient.js';
import { registerCommandsAndEvents } from './core/registry.js';
import { closeDb, initDb } from './database/db.js';
import { logger } from './utils/logger.js';
async function bootstrap() {
    // Initialize SQLite database & run migrations
    await initDb();
    logger.info('SQLite database initialized.');
    const client = new VeltrixClient();
    registerCommandsAndEvents(client);
    logger.info(`Registered ${client.commands.size} commands.`);
    const token = process.env.DISCORD_TOKEN;
    if (!token) {
        logger.error('DISCORD_TOKEN is not set in environment (.env). Exiting.');
        process.exit(1);
    }
    const shutdown = async (signal) => {
        logger.info(`Received ${signal}. Shutting down Veltrix...`);
        await client.destroy();
        closeDb();
        process.exit(0);
    };
    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => logger.error('Unhandled Rejection:', reason));
    process.on('uncaughtException', (err) => logger.error('Uncaught Exception:', err));
    await client.login(token);
}
bootstrap().catch((err) => {
    logger.error('Fatal startup error:', err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map