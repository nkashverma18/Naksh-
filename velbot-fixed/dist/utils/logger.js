import { getLogChannel } from '../database/repositories/guildConfigRepo.js';
import { createCyberEmbed } from './responder.js';
export const logger = {
    info: (msg, ...args) => console.log(`[VELTRIX INFO] ${msg}`, ...args),
    warn: (msg, ...args) => console.warn(`[VELTRIX WARN] ${msg}`, ...args),
    error: (msg, ...args) => console.error(`[VELTRIX ERROR] ${msg}`, ...args),
};
export async function dispatchGuildLog(guild, category, opts) {
    try {
        const channelId = getLogChannel(guild.id, category);
        if (!channelId)
            return;
        const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
        if (!channel || !channel.isTextBased())
            return;
        const embed = opts.embed ?? createCyberEmbed(opts.title, opts.description, opts.tone ?? 'info');
        if (!opts.embed && opts.fields && opts.fields.length > 0) {
            embed.addFields(opts.fields);
        }
        await channel.send({ embeds: [embed] }).catch(() => null);
    }
    catch {
        // Logging must never crash primary command/event execution
    }
}
//# sourceMappingURL=logger.js.map