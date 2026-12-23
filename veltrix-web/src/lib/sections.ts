export interface DashSection { id: string; label: string; icon: string; blurb: string; needs: string }

/** Dashboard areas. `needs` states honestly what each one still depends on. */
export const SECTIONS: DashSection[] = [
  { id: 'overview', label: 'Overview', icon: 'home', blurb: 'Server status at a glance.', needs: '' },
  { id: 'analytics', label: 'Server Analytics', icon: 'chart', blurb: 'Member growth, joins/leaves, moderation, ticket and security activity.', needs: '' },
  { id: 'commands', label: 'Commands', icon: 'terminal', blurb: 'Search commands, enable or disable them and restrict them to channels.', needs: '' },
  { id: 'moderation', label: 'Moderation', icon: 'gavel', blurb: 'Moderation permissions, log channel and case history.', needs: '' },
  { id: 'automod', label: 'Auto Moderation', icon: 'bot', blurb: 'Invite and word filters, thresholds and exemptions.', needs: '' },
  { id: 'antinuke', label: 'Anti-Nuke', icon: 'target', blurb: 'Thresholds, punishment, recovery and the trusted whitelist.', needs: '' },
  { id: 'security', label: 'Security', icon: 'shield', blurb: 'Anti-raid, anti-spam, suspicious activity and emergency lockdown.', needs: '' },
  { id: 'tickets', label: 'Tickets', icon: 'ticket', blurb: 'Ticket panels, categories, support roles and transcripts.', needs: '' },
  { id: 'embeds', label: 'Embed Builder', icon: 'embed', blurb: 'Design an embed with a live preview and send it to a channel.', needs: '' },
  { id: 'logging', label: 'Logging', icon: 'logs', blurb: 'Choose a channel for every log category.', needs: '' },
  { id: 'settings', label: 'Server Settings', icon: 'settings', blurb: 'Prefix, no-prefix mode and general options.', needs: '' },
];
