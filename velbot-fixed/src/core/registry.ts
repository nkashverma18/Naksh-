import type { VeltrixClient } from './VeltrixClient.js';
import type { VeltrixCommand, VeltrixEvent } from './types.js';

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
import { messageAndEngagementEvents } from '../events/messageLogsAndReactions.js';

const ALL_COMMANDS: VeltrixCommand[] = [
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
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ALL_EVENTS: VeltrixEvent<any>[] = [
  readyEvent as VeltrixEvent,
  interactionEvent as VeltrixEvent,
  messageCreateEvent as VeltrixEvent,
  memberAddEvent as VeltrixEvent,
  memberRemoveEvent as VeltrixEvent,
  ...securityEvents,
  ...messageAndEngagementEvents,
];

export function registerCommandsAndEvents(client: VeltrixClient): void {
  for (const cmd of ALL_COMMANDS) {
    client.commands.set(cmd.data.name, cmd);
    if (cmd.aliases) {
      for (const alias of cmd.aliases) {
        client.aliases.set(alias, cmd.data.name);
      }
    }
  }

  for (const ev of ALL_EVENTS) {
    if (ev.once) {
      client.once(ev.name, (...args) => ev.execute(client, ...args));
    } else {
      client.on(ev.name, (...args) => ev.execute(client, ...args));
    }
  }
}
