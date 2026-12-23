import { DiscordAPIError, REST, Routes } from 'discord.js';
import { logger } from '../utils/logger.js';
import type { VeltrixClient } from '../core/VeltrixClient.js';

/** Registers every slash command with Discord. Returns a human-readable result; throws on failure. */
export async function syncSlashCommands(client: VeltrixClient): Promise<string> {
  const token = process.env.DISCORD_TOKEN;
  // The logged-in bot is the source of truth; a wrong DISCORD_CLIENT_ID in the host variables caused 404s before.
  const clientId = client.user?.id ?? process.env.DISCORD_CLIENT_ID?.trim();
  if (!token || !clientId) throw new Error('DISCORD_TOKEN or DISCORD_CLIENT_ID is missing.');

  const rest = new REST({ version: '10' }).setToken(token);
  const payload = [...client.commands.values()].map((c) => c.data.toJSON());
  const devGuildId = process.env.DEV_GUILD_ID;

  if (devGuildId?.trim()) {
    try {
      await rest.put(Routes.applicationGuildCommands(clientId, devGuildId.trim()), { body: payload });
      return `Synced ${payload.length} slash command(s) to DEV_GUILD_ID ${devGuildId} only (remove DEV_GUILD_ID to register globally).`;
    } catch (err) {
      // Wrong guild ID or bot not in that server: fall back to global instead of failing completely.
      if (!(err instanceof DiscordAPIError) || ![404, 403].includes(err.status)) throw err;
    }
  }
  await rest.put(Routes.applicationCommands(clientId), { body: payload });
  return `Synced ${payload.length} global slash command(s). Restart/refresh Discord (Ctrl+R) if they do not appear.`;
}

export function describeSyncError(err: unknown): string {
  if (err instanceof DiscordAPIError) {
    let raw = '';
    try { raw = JSON.stringify(err.rawError).slice(0, 1500); } catch { /* ignore */ }
    return `Discord rejected the command list (code ${err.code}): ${err.message}\n${raw}`;
  }
  return err instanceof Error ? err.message : String(err);
}
