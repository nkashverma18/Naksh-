import type { Metadata } from 'next';
import { LegalLayout } from '@/components/LegalLayout';

export const metadata: Metadata = { title: 'Terms & Conditions' };

export default function Terms() {
  return (
    <LegalLayout title="Terms & Conditions" updated="December 14, 2026">
      <h2>1. Acceptance of Terms</h2>
      <p>By inviting Veltrix to a Discord server, logging in to the Veltrix website or using its commands, you agree to these Terms and to the <a href="/privacy">Privacy Policy</a>. If you do not agree, do not use the service.</p>

      <h2>2. Service Description</h2>
      <p>Veltrix is a Discord bot (moderation, auto moderation, security and anti-nuke tools, tickets, logging, embeds and utilities) together with a web dashboard for configuring it. Some dashboard modules are still being developed; a feature listed on the website may not be available in the dashboard yet.</p>

      <h2>3. Discord Account Requirements</h2>
      <p>You must have a Discord account in good standing and comply with Discord&apos;s Terms of Service and Community Guidelines. You may configure Veltrix only for servers you own or where you hold the <em>Administrator</em> or <em>Manage Server</em> permission. Dashboard access is verified with Discord each time you open a server.</p>

      <h2>4. Bot Permissions</h2>
      <p>Server administrators decide which permissions Veltrix receives. Many features (moderation, logging channels, tickets, anti-nuke recovery) need permissions such as Manage Channels, Manage Roles, Kick/Ban Members or View Audit Log. If a permission is missing the related feature will not work. Administrators are responsible for the role position and permissions they grant.</p>

      <h2>5. User Responsibilities</h2>
      <ul>
        <li>You are responsible for how you configure Veltrix and for the actions your moderators take with it (warnings, timeouts, kicks, bans, lockdowns).</li>
        <li>Automated systems can make mistakes. Review settings and logs, and keep the trusted whitelist accurate.</li>
        <li>Keep your Discord account secure. Never share your login session.</li>
      </ul>

      <h2>6. Prohibited Usage</h2>
      <ul>
        <li>Using Veltrix to harass, spam, scam, or break Discord&apos;s rules or applicable law.</li>
        <li>Attempting to access another server&apos;s configuration, bypass permission checks or abuse API rate limits.</li>
        <li>Reverse engineering, overloading or interfering with the service or its hosting.</li>
      </ul>

      <h2>7. Service Availability</h2>
      <p>Veltrix is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without a guarantee of uptime. The bot and website run on third-party infrastructure and depend on Discord&apos;s services; interruptions, maintenance and data loss can occur.</p>

      <h2>8. Suspension and Termination</h2>
      <p>Access may be suspended or ended for any server or user that breaks these Terms or Discord&apos;s rules. You can stop using Veltrix at any time by removing the bot from your server and logging out.</p>

      <h2>9. Limitation of Liability</h2>
      <p>To the extent permitted by law, the operator is not liable for indirect or consequential damages, including server damage, member removal or lost data, arising from the use of or inability to use Veltrix.</p>

      <h2>10. Changes to These Terms</h2>
      <p>These Terms may change. The &ldquo;Last updated&rdquo; date shows the latest version. Continued use after a change means you accept it.</p>

      <h2>11. Contact Information</h2>
      <p>Operator: <mark>[OPERATOR NAME / LEGAL ENTITY]</mark><br />Email: <mark>[CONTACT EMAIL]</mark><br />Support server: <mark>[SUPPORT SERVER LINK]</mark><br />Governing law / jurisdiction: <mark>[JURISDICTION]</mark></p>
    </LegalLayout>
  );
}
