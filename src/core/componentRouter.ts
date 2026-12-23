import type { Interaction } from 'discord.js';
import type { VeltrixClient } from './VeltrixClient.js';

/**
 * Lets feature modules own their buttons / select menus / modals.
 * A module registers a customId prefix once; the central dispatcher routes
 * matching interactions to it, with all the usual acknowledgement safety.
 */
export type ComponentHandler = (interaction: never, client: VeltrixClient) => Promise<void>;

const routes: Array<{ prefix: string; handler: ComponentHandler }> = [];

export function registerRoute(prefix: string, handler: ComponentHandler): void {
  if (routes.some((r) => r.prefix === prefix)) return;
  routes.push({ prefix, handler });
}

export function findRoute(interaction: Interaction): ComponentHandler | null {
  if (!interaction.isMessageComponent() && !interaction.isModalSubmit()) return null;
  const id = interaction.customId;
  return routes.find((r) => id.startsWith(r.prefix))?.handler ?? null;
}
