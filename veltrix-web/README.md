# Veltrix Web (Home, Discord login, Dashboard shell, Terms, Privacy)

Next.js 14 (App Router) + TypeScript, plain CSS, **no animation libraries**. Hosted on Vercel; the Discord bot runs elsewhere.

## What works today (Stages 1–3 + 7)
- `/` Home: curtain intro, magnetic-field background, cursor trail, split-text headings, features, security, dashboard promo.
- Discord OAuth2 login (code flow, `identify guilds`, validated `state`, encrypted httpOnly session cookie), logout, `/api/me`.
- `/dashboard`: lists the servers you own / administrate / have Manage Server in, and checks whether Veltrix is installed (needs `DISCORD_BOT_TOKEN`).
- `/dashboard/[server]`: sidebar with all 11 sections, server-side permission check on every page, Overview with real member counts.
- `/terms`, `/privacy` (placeholders in [BRACKETS] must be filled in).

## Tickets + Embed Builder (Stage 5/6, needs Turso)
- **Tickets** page: list, create, edit and delete ticket panels (style, title/text, channel, category, transcript channel, support roles, ticket types).
- **Embed Builder** page: live preview, fields, dropdown or buttons that show their own embed, save/load drafts, send to a channel.
- How it works: the website validates your request, checks your Discord permission on the server, and queues a *job* in Turso. The bot picks it up (about every 15 s), re-checks your permission, does the work and writes the result. The page shows success only after the bot confirms.
- Needs on Vercel: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `DISCORD_BOT_TOKEN`; on the bot: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.

## Setup panels (all work through the same bot-confirmed job flow)
Logging, Auto Moderation, Anti-Nuke, Security, Server Settings (prefix, no-prefix), Commands (enable/disable), Moderation (log channel + activity), Server Analytics (real numbers: members, top chatters, voice time, moderation, security, tickets). The bot mirrors current settings and statistics to Turso (settings every minute, statistics every 5 minutes), so these pages show real values; before the bot's first report they say "Waiting for the bot" instead of showing made-up defaults.

## Mobile and gestures
Touch trail, tap ripple, swipe streak and circle vortex (also kicks the magnetic field), idle ghost pointer so the field moves without hover, capped needle counts and frame rate on phones, no backdrop blur on phones. See `DESIGN.md` for the full motion spec.

## What is NOT built yet (shown honestly as "Not available yet")
History charts (member growth, joins/leaves over time), per-command channel restrictions, anti-nuke whitelist editing (owner-only, stays in Discord) and emergency lockdown (owner-only, stays in Discord). They need the **bot data sync** (Stage 6): the bot's database lives on Bot-Hosting.net, which Vercel cannot reach, so both sides will share a cloud database (recommended: Turso or Supabase free tier).

## Setup
1. Discord Developer Portal → your application → **OAuth2**:
   - Copy the **Client Secret**.
   - Add Redirects: `https://YOUR-PROJECT.vercel.app/api/auth/callback` and (for local testing) `http://localhost:3000/api/auth/callback`.
2. Copy `.env.example` to `.env.local` and fill every value (see below).
3. `npm install` then `npm run dev` → http://localhost:3000.

### Environment variables
| Name | Needed | Notes |
|---|---|---|
| `DISCORD_CLIENT_ID` | yes | Application ID (`1580129370612441210`) |
| `DISCORD_CLIENT_SECRET` | yes | Never commit it |
| `DISCORD_REDIRECT_URI` | optional on Vercel | Must match a Portal redirect exactly. If empty, `https://<production domain>/api/auth/callback` is used. Open `/api/auth/debug` to see the exact value. |
| `SESSION_SECRET` | yes | 32+ random chars: `openssl rand -base64 48` |
| `DISCORD_BOT_TOKEN` | recommended | Server-side only; used for read-only "is the bot installed" + member counts |
| `TURSO_DATABASE_URL` | for Tickets/Embeds | `libsql://...` from Turso |
| `TURSO_AUTH_TOKEN` | for Tickets/Embeds | Read & Write token for that database |
| `NEXT_PUBLIC_INVITE_URL` | optional | See the note below |
| `NEXT_PUBLIC_SUPPORT_URL` | optional | Shows a Discord Server link in the footer |

> **Invite link:** the link from the brief uses `permissions=0`, so the bot would join with **no permissions** (logs, tickets, moderation and anti-nuke would fail). Change `permissions=0` to `permissions=8` (Administrator) or the exact set you want, in `NEXT_PUBLIC_INVITE_URL`.

> **Never use the per-deployment address** (like `veltrix-abc123-team.vercel.app`): it changes on every deploy, so the Discord redirect stops matching. Use the project's production domain (Vercel → Settings → Domains).

## Deploy to Vercel (free)
1. Push this folder to a GitHub repository (`.env*` files are git-ignored).
2. Vercel → **Add New → Project** → import the repo (framework: Next.js, defaults are fine).
3. **Settings → Environment Variables**: add every variable above for *Production* (and *Preview* if you use it).
4. Deploy. Then add the final `https://<project>.vercel.app/api/auth/callback` to the Discord Portal redirects and set `DISCORD_REDIRECT_URI` to the same value. Redeploy.
5. Open `/dashboard` and log in.

## Security checklist
- [x] Client secret, bot token and session secret only in server environment variables
- [x] OAuth `state` validated with a constant-time compare; state cookie is httpOnly + short-lived
- [x] Session cookie is AES-256-GCM encrypted, httpOnly, SameSite=Lax, Secure in production, max 7 days
- [x] Access token never sent to the browser; `/api/me` returns profile fields only
- [x] Logout is POST-only with Origin check (CSRF)
- [x] Every guild page re-checks the user's permission server-side against Discord (not trusting the browser)
- [x] Login/callback rate limited (best effort per serverless instance)
- [x] Security headers (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy)
- [ ] When settings can be saved (Stage 5/6): validate every payload server-side and keep an audit log
- [ ] Consider a Content-Security-Policy once the final script/font sources are fixed

## Testing status
Verified here with stubs (no network): session crypto, OAuth login/callback/logout route logic, CSRF/state checks, permission filtering, per-server access gate, bot-install lookup, animation maths, and server-side rendering of Home/Terms/Privacy. **Not verified here:** `next build`, real Discord login, and how the animations look in a browser. Run `npm run build` and test the login once on your machine or Vercel.
