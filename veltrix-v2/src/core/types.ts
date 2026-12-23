import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  ClientEvents,
  Message,
  PermissionResolvable,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';
import type { VeltrixClient } from './VeltrixClient.js';

export interface VeltrixCommand {
  data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder;
  category:
    | 'moderation'
    | 'security'
    | 'automod'
    | 'tickets'
    | 'engagement'
    | 'logging'
    | 'ai'
    | 'giveaway'
    | 'utility'
    | 'premium';
  description?: string;
  usage?: string;
  aliases?: string[];
  permissions?: PermissionResolvable[];
  ownerOnly?: boolean;
  execute: (interaction: ChatInputCommandInteraction, client: VeltrixClient) => Promise<void>;
  prefixExecute?: (message: Message, args: string[], client: VeltrixClient) => Promise<void>;
  autocomplete?: (interaction: AutocompleteInteraction, client: VeltrixClient) => Promise<void>;
}

export interface VeltrixEvent<K extends keyof ClientEvents = keyof ClientEvents> {
  name: K;
  once?: boolean;
  execute: (client: VeltrixClient, ...args: ClientEvents[K]) => Promise<void> | void;
}
