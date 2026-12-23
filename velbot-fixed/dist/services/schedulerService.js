import { completeReminder, getBirthdaysForDate, getPendingReminders, markBirthdayAnnounced, } from '../database/repositories/engagementRepo.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { createCyberEmbed } from '../utils/responder.js';
import { recoverGiveawayTimers } from './giveawayService.js';
export function startSchedulers(client) {
    // 1. Recover persistent giveaways
    recoverGiveawayTimers(client);
    // 2. Poll pending reminders every 15 seconds
    setInterval(async () => {
        const now = Date.now();
        const pending = getPendingReminders();
        for (const r of pending) {
            if (r.remindAt > now)
                continue;
            completeReminder(r.id);
            const ch = (await client.channels.fetch(r.channelId).catch(() => null));
            if (ch?.isTextBased()) {
                await ch
                    .send({
                    content: `<@${r.userId}>`,
                    embeds: [createCyberEmbed('⏰ Reminder', r.message, 'info')],
                })
                    .catch(() => null);
            }
        }
    }, 15_000);
    // 3. Check daily birthdays every hour
    setInterval(async () => {
        const now = new Date();
        const month = now.getMonth() + 1;
        const day = now.getDate();
        const year = now.getFullYear();
        const due = getBirthdaysForDate(month, day, year);
        for (const b of due) {
            markBirthdayAnnounced(b.guildId, b.userId, year);
            const gCfg = getGuildConfig(b.guildId);
            const chId = gCfg.welcomeConfig.channelId;
            if (!chId)
                continue;
            const ch = (await client.channels.fetch(chId).catch(() => null));
            if (ch?.isTextBased()) {
                await ch
                    .send({
                    content: `🎂 Happy Birthday <@${b.userId}>! 🎉`,
                    embeds: [createCyberEmbed('🎂 Birthday Celebration', `Wishing <@${b.userId}> an amazing birthday!`, 'success')],
                })
                    .catch(() => null);
            }
        }
    }, 3_600_000);
}
//# sourceMappingURL=schedulerService.js.map