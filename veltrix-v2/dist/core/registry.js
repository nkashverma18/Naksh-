// Moderation
import { command as onModerationCmd } from '../commands/moderation/on-moderation-in-server.js';
import { command as kickCmd } from '../commands/moderation/kick.js';
import { command as banCmd } from '../commands/moderation/ban.js';
import { command as unbanCmd } from '../commands/moderation/unban.js';
import { command as softbanCmd } from '../commands/moderation/softban.js';
import { command as timeoutCmd } from '../commands/moderation/timeout.js';
import { command as untimeoutCmd } from '../commands/moderation/untimeout.js';
import { command as muteCmd } from '../commands/moderation/mute.js';
import { command as unmuteCmd } from '../commands/moderation/unmute.js';
import { command as warnCmd } from '../commands/moderation/warn.js';
import { command as warningsCmd } from '../commands/moderation/warnings.js';
import { command as clearwarnsCmd } from '../commands/moderation/clearwarns.js';
import { command as warnSettingsCmd } from '../commands/moderation/warn-settings.js';
import { command as purgeCmd } from '../commands/moderation/purge.js';
import { command as slowmodeCmd } from '../commands/moderation/slowmode.js';
import { command as lockCmd } from '../commands/moderation/lock.js';
import { command as unlockCmd } from '../commands/moderation/unlock.js';
import { command as hideCmd } from '../commands/moderation/hide.js';
import { command as unhideCmd } from '../commands/moderation/unhide.js';
import { command as nicknameCmd } from '../commands/moderation/nickname.js';
import { command as modlogsCmd } from '../commands/moderation/modlogs.js';
import { command as roleCmd } from '../commands/moderation/role.js';
import { command as deafenCmd } from '../commands/moderation/deafen.js';
import { command as undeafenCmd } from '../commands/moderation/undeafen.js';
// Security
import { command as antinukeWhitelistCmd } from '../commands/security/antinuke-whitelist.js';
import { command as emergencyLockdownCmd } from '../commands/security/emergency-lockdown.js';
import { command as securityCmd } from '../commands/security/security.js';
// Automod
import { command as automodCmd } from '../commands/automod/automod.js';
import { command as autoroleCmd } from '../commands/automod/autorole.js';
// Tickets
import { command as ticketCmd } from '../commands/tickets/ticket.js';
// Engagement
import { command as welcomeCmd } from '../commands/engagement/welcome.js';
import { command as rolemenuCmd } from '../commands/engagement/rolemenu.js';
import { command as suggestCmd } from '../commands/engagement/suggest.js';
import { command as starboardCmd } from '../commands/engagement/starboard.js';
import { command as stickyCmd } from '../commands/engagement/sticky.js';
import { command as afkCmd } from '../commands/engagement/afk.js';
import { command as birthdayCmd } from '../commands/engagement/birthday.js';
import { command as tempvoiceCmd } from '../commands/engagement/tempvoice.js';
// Logging & Analytics
import { command as logsCmd } from '../commands/logging/logs.js';
import { command as statsCmd } from '../commands/logging/stats.js';
// AI
import { command as aiCmd } from '../commands/ai/ai.js';
// Giveaway
import { command as giveawayCmd } from '../commands/giveaway/giveaway.js';
// Premium
import { command as premiumCmd } from '../commands/premium/premium.js';
// Utility
import { command as helpCmd } from '../commands/utility/help.js';
import { command as userinfoCmd } from '../commands/utility/userinfo.js';
import { command as serverinfoCmd } from '../commands/utility/serverinfo.js';
import { command as avatarCmd } from '../commands/utility/avatar.js';
import { command as bannerCmd } from '../commands/utility/banner.js';
import { command as roleinfoCmd } from '../commands/utility/roleinfo.js';
import { command as channelinfoCmd } from '../commands/utility/channelinfo.js';
import { command as pingCmd } from '../commands/utility/ping.js';
import { command as uptimeCmd } from '../commands/utility/uptime.js';
import { command as botinfoCmd } from '../commands/utility/botinfo.js';
import { command as pollCmd } from '../commands/utility/poll.js';
import { command as remindCmd } from '../commands/utility/remind.js';
import { command as embedCmd } from '../commands/utility/embed.js';
import { command as sayCmd } from '../commands/utility/say.js';
import { command as announceCmd } from '../commands/utility/announce.js';
import { command as configCmd } from '../commands/utility/config.js';
// Events
import { event as readyEvent } from '../events/ready.js';
import { event as interactionEvent } from '../events/interactionCreate.js';
import { event as messageCreateEvent } from '../events/messageCreate.js';
import { event as memberAddEvent } from '../events/guildMemberAdd.js';
import { event as memberRemoveEvent } from '../events/guildMemberRemove.js';
import { securityEvents } from '../events/securityEvents.js';
import { command as autosetuplogCmd } from '../commands/logging/autosetuplog.js';
import { command as syncCommandsCmd } from '../commands/utility/synccommands.js';
import { command as noprefixCmd } from '../commands/utility/noprefix.js';
import { command as botprofileCmd } from '../commands/utility/botprofile.js';
import { command as serverbotCmd } from '../commands/utility/serverbot.js';
import { command as embedbuilderCmd } from '../commands/utility/embedbuilder.js';
import { command as ticketSetupCmd } from '../commands/tickets/ticket-setup.js';
import { voiceTrackingEvents } from '../events/voiceTracking.js';
import { logger } from '../utils/logger.js';
import { messageAndEngagementEvents } from '../events/messageLogsAndReactions.js';
const ALL_COMMANDS = [
    onModerationCmd,
    kickCmd,
    banCmd,
    unbanCmd,
    softbanCmd,
    timeoutCmd,
    untimeoutCmd,
    muteCmd,
    unmuteCmd,
    warnCmd,
    warningsCmd,
    clearwarnsCmd,
    warnSettingsCmd,
    purgeCmd,
    slowmodeCmd,
    lockCmd,
    unlockCmd,
    hideCmd,
    unhideCmd,
    nicknameCmd,
    modlogsCmd,
    roleCmd,
    deafenCmd,
    undeafenCmd,
    antinukeWhitelistCmd,
    emergencyLockdownCmd,
    securityCmd,
    automodCmd,
    autoroleCmd,
    ticketCmd,
    welcomeCmd,
    rolemenuCmd,
    suggestCmd,
    starboardCmd,
    stickyCmd,
    afkCmd,
    birthdayCmd,
    tempvoiceCmd,
    logsCmd,
    statsCmd,
    aiCmd,
    giveawayCmd,
    premiumCmd,
    helpCmd,
    userinfoCmd,
    serverinfoCmd,
    avatarCmd,
    bannerCmd,
    roleinfoCmd,
    channelinfoCmd,
    pingCmd,
    uptimeCmd,
    botinfoCmd,
    pollCmd,
    remindCmd,
    embedCmd,
    sayCmd,
    announceCmd,
    configCmd,
    autosetuplogCmd,
    noprefixCmd,
    botprofileCmd,
    serverbotCmd,
    embedbuilderCmd,
    ticketSetupCmd,
    syncCommandsCmd,
];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ALL_EVENTS = [
    readyEvent,
    interactionEvent,
    messageCreateEvent,
    memberAddEvent,
    memberRemoveEvent,
    ...securityEvents,
    ...messageAndEngagementEvents,
    ...voiceTrackingEvents,
];
const registeredClients = new WeakSet();
export function registerCommandsAndEvents(client) {
    // Guard against registering listeners twice on the same client (duplicate event execution).
    if (registeredClients.has(client)) {
        logger.warn('registerCommandsAndEvents called twice for the same client; ignoring.');
        return;
    }
    registeredClients.add(client);
    for (const cmd of ALL_COMMANDS) {
        const name = cmd.data.name;
        if (client.commands.has(name)) {
            logger.error(`Duplicate command name "${name}" detected; the second definition was skipped.`);
            continue;
        }
        client.commands.set(name, cmd);
        for (const alias of cmd.aliases ?? []) {
            if (client.aliases.has(alias) || client.commands.has(alias)) {
                logger.warn(`Alias "${alias}" for /${name} conflicts with an existing command or alias; skipped.`);
                continue;
            }
            client.aliases.set(alias, name);
        }
    }
    for (const ev of ALL_EVENTS) {
        // Every event handler is isolated: one failing listener can never crash the bot
        // or surface as an unhandled promise rejection.
        const safe = async (...args) => {
            try {
                await ev.execute(client, ...args);
            }
            catch (err) {
                logger.error(`Event handler "${String(ev.name)}" failed:`, err);
            }
        };
        if (ev.once)
            client.once(ev.name, safe);
        else
            client.on(ev.name, safe);
    }
}
