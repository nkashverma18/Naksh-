import 'dotenv/config';
import { Events } from 'discord.js';
import { VeltrixClient } from './core/VeltrixClient.js';
import { registerCommandsAndEvents } from './core/registry.js';
import { closeDb, initDb } from './database/db.js';
import { flushMessageCounts } from './database/repositories/engagementRepo.js';
import { flushVoiceStats } from './database/repositories/statsRepo.js';
import { logger } from './utils/logger.js';
let started = false;
async function bootstrap() {
    if (started)
        return;
    started = true;
    logger.info(`Starting Veltrix on Node ${process.version} (pid ${process.pid}).`);
    const token = process.env.DISCORD_TOKEN;
    if (!token) {
        logger.error('DISCORD_TOKEN is not set (.env or hosting environment variables). Exiting.');
        process.exit(1);
    }
    // Initialize SQLite database & run migrations
    await initDb();
    logger.info('SQLite database initialized.');
    const client = new VeltrixClient();
    registerCommandsAndEvents(client);
    // Library-level errors must be logged, never thrown (an unhandled 'error' event kills the process).
    client.on(Events.Error, (err) => logger.error('Discord client error:', err));
    client.on(Events.Warn, (msg) => logger.warn(`Discord client warning: ${msg}`));
    client.on(Events.ShardDisconnect, (ev, id) => logger.warn(`Shard ${id} disconnected (code ${ev.code}).`));
    client.on(Events.ShardReconnecting, (id) => logger.info(`Shard ${id} reconnecting...`));
    client.on(Events.ShardResume, (id) => logger.info(`Shard ${id} resumed.`));
    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown)
            return;
        shuttingDown = true;
        logger.info(`Received ${signal}. Shutting down Veltrix...`);
        try {
            await client.destroy();
        }
        catch (err) {
            logger.error('Error while closing Discord client:', err);
        }
        try {
            flushMessageCounts();
            flushVoiceStats();
            closeDb();
            logger.info('Database saved. Goodbye.');
        }
        catch (err) {
            logger.error('Error while saving database:', err);
        }
        process.exit(0);
    };
    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => logger.error('Unhandled Rejection:', reason));
    process.on('uncaughtException', (err) => logger.error('Uncaught Exception:', err));
    // Diagnostic: warns in console if the bot gets blocked (cause of "did not respond")
    let lastTick = Date.now();
    setInterval(() => {
        const now = Date.now();
        const lag = now - lastTick - 1000;
        if (lag > 800)
            logger.warn(`Event loop lag detected: ${lag}ms`);
        lastTick = now;
    }, 1000).unref();
    await client.login(token);
}
bootstrap().catch((err) => {
    logger.error('Fatal startup error:', err);
    process.exit(1);
});
