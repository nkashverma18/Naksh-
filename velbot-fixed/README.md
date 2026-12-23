# VELTRIX — Next-Generation All-in-One Discord Bot

Veltrix is a modular, production-ready multipurpose Discord bot built with **TypeScript**, **discord.js v14**, and **SQLite (`node:sqlite`)**.

## Core Modules

1. **Moderation System** (`/on-moderation-in-server`, `/kick`, `/ban`, `/unban`, `/softban`, `/timeout`, `/untimeout`, `/mute`, `/unmute`, `/warn`, `/warnings`, `/clearwarns`, `/warn-settings`, `/purge`, `/slowmode`, `/lock`, `/unlock`, `/hide`, `/unhide`, `/nickname`, `/modlogs`, `/role`, `/deafen`, `/undeafen`)
2. **Extra Security System** (`/security`, `/antinuke-whitelist` — Server Owner ONLY, `/emergency-lockdown`)
   - Anti-Raid (join bursts, coordinated bot joins, auto-lockdown)
   - Anti-Nuke (audit-log monitoring, risk scoring, whitelist exemption, bot removal/role strip)
   - Anti-Bot (permission inspection, flag/quarantine/kick policies, bot approval)
   - Anti-Webhook, Anti-Spam, Mass Mention Protection, Suspicious Account Detection
3. **Automod & Automation** (`/automod`, `/autorole`)
   - Multilingual profanity filter (English, Hindi, Hinglish, internet slang + obfuscation normalization)
   - Invite link filter with exemptions & approved invites
   - Persistent 5-stage warning escalation policy
4. **Advanced Ticket System** (`/ticket`)
   - Customizable dropdown & button panels, per-category settings
   - Immutable owner identity in ticket channel names
   - Native Discord-style HTML transcript generator
5. **Welcome, Roles & Engagement** (`/welcome`, `/rolemenu`, `/suggest`, `/starboard`, `/sticky`, `/afk`, `/birthday`, `/tempvoice`)
6. **Logging & Analytics** (`/logs`, `/stats`)
7. **AI Infrastructure** (`/ai`) — Provider-agnostic, channel-restricted
8. **Giveaway System** (`/giveaway`) — Native Discord attachment prize image upload & persistent timers
9. **Utility & Customization** (`/help`, `/userinfo`, `/serverinfo`, `/avatar`, `/banner`, `/roleinfo`, `/channelinfo`, `/ping`, `/uptime`, `/botinfo`, `/poll`, `/remind`, `/embed`, `/say`, `/announce`, `/config`)
10. **Premium System** (`/premium`) — Exclusive authority ID `1461387509165457549`, guarded natural-language command execution

## Setup

1. Copy `.env.example` to `.env` and fill in `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`.
2. In the Discord Developer Portal, enable **Presence Intent**, **Server Members Intent**, and **Message Content Intent**.
3. Build and start:
   ```bash
   pnpm run build
   pnpm start
   ```
