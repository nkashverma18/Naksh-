import { DiscordAPIError, type Interaction, type InteractionReplyOptions } from 'discord.js';
import { buildGuildResponse } from './responder.js';
import { logger } from './logger.js';

/**
 * Centralised interaction response toolkit.
 *
 * Discord requires an interaction to be acknowledged within 3 seconds. The
 * functions here make that automatic and conflict-free:
 *
 *  - installAckGuard(): if a handler has not acknowledged the interaction after
 *    ACK_GUARD_MS, it is deferred automatically. From then on, the handler's own
 *    reply()/update()/deferReply()/deferUpdate() calls are translated into the
 *    correct editReply()/followUp() call instead of throwing
 *    "InteractionAlreadyReplied".
 *  - safeRespond(): single entry point for sending any message in the correct
 *    way for the interaction's current state.
 *  - reportInteractionError(): classifies a failure, logs it with context and
 *    tells the user something useful.
 */

export const ACK_GUARD_MS = 1500;
export const COMMAND_TIMEOUT_MS = 30_000;
export const COMPONENT_TIMEOUT_MS = 20_000;

/** Throw this from any handler to show a controlled message to the user. */
export class UserFacingError extends Error {
  constructor(message: string, public readonly title = 'Action Not Possible') {
    super(message);
    this.name = 'UserFacingError';
  }
}

export class OperationTimeoutError extends Error {
  constructor(label: string, ms: number) {
    super(`${label} timed out after ${ms}ms`);
    this.name = 'OperationTimeoutError';
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OperationTimeoutError(label, ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const ackStates = new WeakMap<object, { pending: Promise<unknown> | null }>();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

/**
 * Patches one interaction instance so acknowledgement can never conflict.
 * Returns a dispose function that cancels the pending guard timer.
 */
export function installAckGuard(interaction: Interaction): () => void {
  if (!interaction.isRepliable()) return () => undefined;
  const i = interaction as Loose;
  const isComponent = interaction.isMessageComponent();
  const isModal = interaction.isModalSubmit();
  const state: { pending: Promise<unknown> | null } = { pending: null };
  ackStates.set(interaction, state);

  const original = {
    reply: i.reply.bind(i) as AnyFn,
    update: typeof i.update === 'function' ? (i.update.bind(i) as AnyFn) : null,
    deferReply: i.deferReply.bind(i) as AnyFn,
    deferUpdate: typeof i.deferUpdate === 'function' ? (i.deferUpdate.bind(i) as AnyFn) : null,
  };

  const acked = (): boolean => Boolean(i.replied || i.deferred);

  i.deferReply = async (opts?: unknown) => {
    if (state.pending) await state.pending.catch(() => null);
    if (acked()) return undefined;
    state.pending = original.deferReply(opts);
    return state.pending;
  };

  if (original.deferUpdate) {
    i.deferUpdate = async (opts?: unknown) => {
      if (state.pending) await state.pending.catch(() => null);
      if (acked()) return undefined;
      state.pending = original.deferUpdate!(opts);
      return state.pending;
    };
  }

  i.reply = async (opts: unknown) => {
    if (state.pending) await state.pending.catch(() => null);
    if (!acked()) {
      state.pending = original.reply(opts);
      return state.pending;
    }
    // Already deferred/replied: slash + modal use editReply for the first answer, components use followUp
    if (i.deferred && !i.replied && !isComponent) return i.editReply(stripEphemeral(opts));
    return i.followUp(opts);
  };

  if (original.update) {
    i.update = async (opts: unknown) => {
      if (state.pending) await state.pending.catch(() => null);
      if (!acked()) {
        state.pending = original.update!(opts);
        return state.pending;
      }
      return i.editReply(stripEphemeral(opts));
    };
  }

  const timer = setTimeout(() => {
    if (acked() || state.pending) return;
    const kind = isComponent ? 'component' : isModal ? 'modal' : 'command';
    const label = interaction.isChatInputCommand() ? `/${interaction.commandName}` : interaction.isMessageComponent() ? interaction.customId : kind;
    const defer = isComponent && original.deferUpdate ? original.deferUpdate() : original.deferReply();
    state.pending = defer;
    defer.catch((err: unknown) => {
      logger.warn(`Auto-defer failed for ${label} (interaction may have expired – check event-loop lag):`, describeError(err));
    });
  }, ACK_GUARD_MS);

  return () => clearTimeout(timer);
}

function stripEphemeral(opts: unknown): unknown {
  if (opts && typeof opts === 'object' && 'ephemeral' in (opts as Record<string, unknown>)) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { ephemeral: _e, flags: _f, ...rest } = opts as Record<string, unknown>;
    return rest;
  }
  return opts;
}

/** Send a message in whichever way is valid for the interaction's current state. */
export async function safeRespond(interaction: Interaction, opts: InteractionReplyOptions): Promise<void> {
  if (!interaction.isRepliable()) return;
  const i = interaction as Loose;
  try {
    if (i.replied) {
      await i.followUp(opts);
    } else if (i.deferred) {
      await i.editReply(stripEphemeral(opts));
    } else {
      await i.reply(opts);
    }
  } catch (err) {
    logger.debug('safeRespond could not deliver a message:', describeError(err));
  }
}

export type FailureKind = 'user' | 'permissions' | 'database' | 'timeout' | 'expired' | 'discord_api' | 'code';

export interface ClassifiedError {
  kind: FailureKind;
  title: string;
  userMessage: string;
  /** Whether the user should be told anything at all. */
  respond: boolean;
}

export function classifyError(err: unknown): ClassifiedError {
  if (err instanceof UserFacingError) {
    return { kind: 'user', title: err.title, userMessage: err.message, respond: true };
  }
  if (err instanceof OperationTimeoutError) {
    return { kind: 'timeout', title: 'Took Too Long', userMessage: 'That action took too long and was stopped. Please try again in a moment.', respond: true };
  }
  if (err instanceof DiscordAPIError) {
    const code = Number(err.code);
    if (code === 10062 || code === 10015 || code === 40060) {
      return { kind: 'expired', title: 'Expired', userMessage: '', respond: false };
    }
    if (code === 50013 || code === 50001) {
      return { kind: 'permissions', title: 'Missing Bot Permissions', userMessage: 'I do not have the permissions required to do that. Check my role position and permissions, then try again.', respond: true };
    }
    return { kind: 'discord_api', title: 'Discord Error', userMessage: 'Discord rejected that request. Please try again shortly.', respond: true };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/database|sqlite|sql\.js|no such (table|column)|constraint failed/i.test(msg)) {
    return { kind: 'database', title: 'Database Unavailable', userMessage: 'My database hit a problem while handling that. Nothing was changed. Please try again shortly.', respond: true };
  }
  return { kind: 'code', title: 'Unexpected Error', userMessage: 'Something went wrong while running that. The error was logged for the developers.', respond: true };
}

export function describeError(err: unknown): string {
  if (err instanceof DiscordAPIError) return `DiscordAPIError[${err.code}] ${err.message} (${err.method} ${err.url})`;
  if (err instanceof Error) return err.stack ?? err.message;
  return String(err);
}

export function interactionLabel(interaction: Interaction): string {
  if (interaction.isChatInputCommand()) return `slash:/${interaction.commandName}`;
  if (interaction.isAutocomplete()) return `autocomplete:/${interaction.commandName}`;
  if (interaction.isButton()) return `button:${interaction.customId}`;
  if (interaction.isStringSelectMenu()) return `select:${interaction.customId}`;
  if (interaction.isModalSubmit()) return `modal:${interaction.customId}`;
  return `type:${interaction.type}`;
}

/** Logs the failure with full context and answers the user (never throws). */
export async function reportInteractionError(interaction: Interaction, err: unknown): Promise<void> {
  const info = classifyError(err);
  const where = `${interactionLabel(interaction)} guild=${interaction.guildId ?? 'DM'} user=${interaction.user?.id ?? '?'}`;
  if (info.kind === 'user') {
    logger.debug(`[${where}] user-facing: ${info.userMessage}`);
  } else if (info.kind === 'expired') {
    logger.warn(`[${where}] interaction expired before it could be answered (event-loop lag or slow handler).`);
  } else {
    logger.error(`[${where}] kind=${info.kind}\n${describeError(err)}`);
  }
  if (!info.respond || !interaction.isRepliable()) return;
  await safeRespond(interaction, {
    ...buildGuildResponse(null, { title: info.title, description: info.userMessage, tone: info.kind === 'user' ? 'warning' : 'danger', forceEmbed: true, ephemeral: true }),
  } as InteractionReplyOptions);
}

/**
 * Last line of defence: if a handler finished without acknowledging the
 * interaction at all (e.g. a silent early `return`), tell the user instead of
 * leaving Discord to show "Application did not respond".
 */
export async function ensureAcknowledged(interaction: Interaction, message: string): Promise<void> {
  if (!interaction.isRepliable()) return;
  const st = ackStates.get(interaction);
  if (st?.pending) await st.pending.catch(() => null);
  const i = interaction as Loose;
  if (i.replied || i.deferred) return;
  logger.warn(`${interactionLabel(interaction)} finished without acknowledging the interaction (guild=${interaction.guildId ?? 'DM'}).`);
  await safeRespond(interaction, {
    ...buildGuildResponse(null, { title: 'Not Available', description: message, tone: 'warning', forceEmbed: true, ephemeral: true }),
  } as InteractionReplyOptions);
}
