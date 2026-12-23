import type { Metadata } from 'next';
import { LegalLayout } from '@/components/LegalLayout';

export const metadata: Metadata = { title: 'Privacy Policy' };

export default function Privacy() {
  return (
    <LegalLayout title="Privacy Policy" updated="December 14, 2026">
      <p>This policy describes what the Veltrix website and the Veltrix Discord bot actually collect today.</p>

      <h2>1. Website and Discord login</h2>
      <p>Logging in uses Discord OAuth2 with the <code>identify</code> and <code>guilds</code> scopes. Veltrix never sees your Discord password. When you log in we receive:</p>
      <ul>
        <li>your Discord user ID, username, display name and avatar;</li>
        <li>the list of servers you are in, with each server&apos;s ID, name, icon and your permissions there (used only to show the servers you can manage);</li>
        <li>an access token that lets the dashboard make those requests on your behalf.</li>
      </ul>
      <p>These details are stored only inside an encrypted, HTTP-only cookie in your browser (<code>vx_session</code>, up to 7 days). The access token is never exposed to browser scripts. Your server list may be cached in server memory for up to one minute to avoid repeated Discord requests. Logging out deletes the cookie.</p>

      <h2>1b. Dashboard data stored in the cloud database</h2>
      <p>When you use the Tickets or Embed Builder pages, the website stores the following in a Turso cloud database that the bot also reads:</p>
      <ul>
        <li>requests you submit (server ID, your Discord user ID, the panel or embed settings you entered, and the result), kept for up to 7 days and then deleted automatically;</li>
        <li>a copy of each server&apos;s ticket panel settings so the dashboard can list them;</li>
        <li>embeds you choose to save, until you delete them;</li>
        <li>a heartbeat timestamp showing whether the bot is online.</li>
      </ul>

      <h2>2. Cookies and browser storage</h2>
      <ul>
        <li><code>vx_session</code>: encrypted login session (up to 7 days).</li>
        <li><code>vx_oauth_state</code>: short-lived security value that protects the login flow (10 minutes).</li>
        <li><code>vx_intro</code> (session storage): remembers that the intro animation already played during this visit.</li>
      </ul>
      <p>The website does not use advertising or analytics trackers.</p>

      <h2>3. Data processed by the Discord bot</h2>
      <p>Depending on the features a server enables, the bot processes and stores on its host:</p>
      <ul>
        <li>server settings: prefix, log channels, security and auto-moderation configuration, trusted whitelist, ticket panel settings;</li>
        <li>moderation records: warnings and cases (member ID, moderator ID, reason, time) and security incident records;</li>
        <li>ticket records and transcripts, which include the messages written in a ticket channel;</li>
        <li>activity counters: number of messages sent and time spent in voice channels, per member and server;</li>
        <li>giveaway entries, reminders, panels and similar feature data.</li>
      </ul>
      <p>Message content is read in memory to apply moderation, security and command features. It is not otherwise stored, except in ticket transcripts and in log channels that server administrators choose to create. If a server administrator enables an AI channel, messages written in that channel are sent to the configured third-party AI provider to produce a reply.</p>

      <h2>4. Why we process data</h2>
      <p>To run the features you enable (moderation, protection, tickets, logging, statistics), to keep the service secure and to prevent abuse.</p>

      <h2>5. Data retention</h2>
      <p>There is currently no automatic expiry of bot data. Records stay until they are deleted on request or removed by the operator. Retention period to be set by the operator: <mark>[RETENTION PERIOD]</mark>.</p>

      <h2>6. Deletion requests</h2>
      <p>Server owners can ask for their server&apos;s data to be deleted, and users can ask about records that concern them, by contacting <mark>[CONTACT EMAIL]</mark>. Include the server or user ID.</p>

      <h2>7. Third-party services</h2>
      <ul>
        <li><strong>Discord</strong> (login, bot platform): <a href="https://discord.com/privacy" target="_blank" rel="noopener noreferrer">discord.com/privacy</a>.</li>
        <li><strong>Turso</strong> hosts the dashboard database: <a href="https://turso.tech/privacy-policy" target="_blank" rel="noopener noreferrer">turso.tech/privacy-policy</a>.</li>
        <li><strong>Vercel</strong> hosts this website and keeps standard request logs (such as IP address and user agent): <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">vercel.com/legal/privacy-policy</a>.</li>
        <li><strong>Bot hosting provider</strong> runs the bot and its database: <mark>[BOT HOSTING PROVIDER]</mark>.</li>
        <li><strong>AI providers</strong> (only if an administrator enables AI features): <mark>[AI PROVIDER, IF USED]</mark>.</li>
      </ul>

      <h2>8. Security</h2>
      <p>Sessions are encrypted and tamper-protected, the login flow validates an anti-forgery state value, configuration changes are checked on the server against your Discord permissions, and secrets are kept in environment variables. No system is perfectly secure, and the bot host database is not encrypted at rest by Veltrix.</p>

      <h2>9. Children</h2>
      <p>Veltrix follows Discord&apos;s minimum age requirements and is not intended for anyone below them.</p>

      <h2>10. Changes and contact</h2>
      <p>This policy may be updated; the date above shows the latest version.<br />Operator: <mark>[OPERATOR NAME / LEGAL ENTITY]</mark><br />Email: <mark>[CONTACT EMAIL]</mark></p>
    </LegalLayout>
  );
}
