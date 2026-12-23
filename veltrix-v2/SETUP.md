# Veltrix – Setup (Bot-Hosting.net)

1. Developer Portal -> Bot: enable **Presence**, **Server Members** and **Message Content** intents.
2. Upload this project (keep your old `.env` and `data/` folder if you have them), copy `.env.example` to `.env`, fill DISCORD_TOKEN and DISCORD_CLIENT_ID.
3. Console: `pnpm install` (or `npm install`), then start with `node index.js` (the "start" script).
4. Invite the bot with the **Administrator** permission (needed for logs, tickets, anti-nuke). Keep the Veltrix role at the TOP of the role list.
5. In your server run: `?autosetuplog`, `/ticket-setup`, `/security`, `/on-moderation-in-server`.
6. Upload assets/logo.png (avatar) and assets/banner.png (banner) in the Developer Portal, or use `/botprofile avatar` / `/botprofile banner`.

Default prefix is `?`. Every slash command also works as `?command`. `/noprefix on` lets moderators type `warn @user reason`.

## Website link (Turso)
Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in the host's variables (same values as on Vercel) and restart.
The console should show `Cloud sync started`. Without these two variables the bot works as before and the sync stays off.
