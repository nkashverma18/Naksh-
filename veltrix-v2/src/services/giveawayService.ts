import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  TextChannel,
  type Client,
} from 'discord.js';
import { getMessageCount } from '../database/repositories/engagementRepo.js';
import {
  addGiveawayEntry,
  getActiveGiveaways,
  getGiveaway,
  getGiveawayEntries,
  markGiveawayEnded,
  removeGiveawayEntry,
  type GiveawayRecord,
} from '../database/repositories/giveawayRepo.js';
import { createCyberEmbed } from '../utils/responder.js';

const activeTimers = new Map<number, NodeJS.Timeout>();

export function pickWeightedWinners(entries: Array<{ userId: string; entriesCount: number }>, count: number): string[] {
  const pool: string[] = [];
  for (const e of entries) {
    for (let i = 0; i < Math.max(1, e.entriesCount); i++) {
      pool.push(e.userId);
    }
  }
  const winners = new Set<string>();
  while (winners.size < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    const chosen = pool[idx];
    winners.add(chosen);
    // Remove all tickets of chosen user so they cannot win twice
    for (let i = pool.length - 1; i >= 0; i--) {
      if (pool[i] === chosen) pool.splice(i, 1);
    }
  }
  return [...winners];
}

export function buildGiveawayEmbed(gw: GiveawayRecord, entryCount: number) {
  const embed = createCyberEmbed(
    `🎉 ${gw.prize}`,
    gw.description || 'Click **Enter Giveaway** below to participate!',
    gw.ended ? 'success' : 'primary',
  );
  embed.addFields(
    { name: 'Winners', value: `${gw.winnersCount}`, inline: true },
    { name: 'Entries', value: `${entryCount}`, inline: true },
    { name: gw.ended ? 'Ended' : 'Ends', value: `<t:${Math.floor(gw.endsAt / 1000)}:R>`, inline: true },
    { name: 'Hosted By', value: `<@${gw.hostId}>`, inline: true },
  );

  const reqs: string[] = [];
  if (gw.requiredRoleId) reqs.push(`Role: <@&${gw.requiredRoleId}>`);
  if (gw.requiredMessages > 0) reqs.push(`Messages: ${gw.requiredMessages}+`);
  if (gw.requiredServerId) reqs.push(`Server ID: \`${gw.requiredServerId}\``);
  if (reqs.length > 0) embed.addFields({ name: 'Requirements', value: reqs.join(' • '), inline: false });

  if (gw.ended) {
    embed.addFields({
      name: '🏆 Winners',
      value: gw.winners.length > 0 ? gw.winners.map((id) => `<@${id}>`).join(', ') : 'No valid entries.',
      inline: false,
    });
  }

  if (gw.imageUrl) embed.setImage(gw.imageUrl);
  return embed;
}

export function buildGiveawayRow(giveawayId: number, ended = false): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`giveaway_enter:${giveawayId}`)
      .setLabel(ended ? 'Giveaway Ended' : 'Enter Giveaway')
      .setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setEmoji('🎉')
      .setDisabled(ended),
  );
}

export async function endGiveawayById(client: Client, giveawayId: number): Promise<string[]> {
  const gw = getGiveaway(giveawayId);
  if (!gw || gw.ended) return gw?.winners ?? [];

  const timer = activeTimers.get(giveawayId);
  if (timer) {
    clearTimeout(timer);
    activeTimers.delete(giveawayId);
  }

  const entries = getGiveawayEntries(giveawayId);
  const winners = pickWeightedWinners(entries, gw.winnersCount);
  markGiveawayEnded(giveawayId, winners);

  const updatedGw = getGiveaway(giveawayId)!;
  const channel = (await client.channels.fetch(gw.channelId).catch(() => null)) as TextChannel | null;
  if (channel?.isTextBased() && gw.messageId) {
    const msg = await channel.messages.fetch(gw.messageId).catch(() => null);
    if (msg) {
      await msg
        .edit({
          embeds: [buildGiveawayEmbed(updatedGw, entries.length)],
          components: [buildGiveawayRow(giveawayId, true)],
        })
        .catch(() => null);
    }

    const winnerMentions = winners.map((w) => `<@${w}>`).join(', ');
    const announcement = winners.length > 0
      ? `🎉 Congratulations ${winnerMentions}! You won **${gw.prize}**!${gw.endMessage ? `\n${gw.endMessage}` : ''}`
      : `Giveaway for **${gw.prize}** ended with no valid entries.`;
    await channel.send({ content: announcement }).catch(() => null);
  }

  return winners;
}

export function scheduleGiveaway(client: Client, gw: GiveawayRecord): void {
  if (gw.ended) return;
  const delay = Math.max(0, gw.endsAt - Date.now());
  // Cap setTimeout at ~24 days to avoid 32-bit int overflow
  const safeDelay = Math.min(delay, 2_000_000_000);

  const timer = setTimeout(() => {
    if (Date.now() >= gw.endsAt) {
      void endGiveawayById(client, gw.id);
    } else {
      scheduleGiveaway(client, gw);
    }
  }, safeDelay);
  activeTimers.set(gw.id, timer);
}

export function recoverGiveawayTimers(client: Client): number {
  const active = getActiveGiveaways();
  for (const gw of active) {
    scheduleGiveaway(client, gw);
  }
  return active.length;
}

export async function handleGiveawayEntryButton(
  client: Client,
  giveawayId: number,
  guildId: string,
  userId: string,
): Promise<{ ok: boolean; message: string; entriesCount?: number }> {
  const gw = getGiveaway(giveawayId);
  if (!gw || gw.ended) return { ok: false, message: 'This giveaway has already ended.' };

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return { ok: false, message: 'Guild not found.' };
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return { ok: false, message: 'Could not verify your server membership.' };

  if (gw.requiredRoleId && !member.roles.cache.has(gw.requiredRoleId)) {
    return { ok: false, message: `You need the <@&${gw.requiredRoleId}> role to enter.` };
  }

  if (gw.requiredMessages > 0) {
    const count = getMessageCount(guildId, userId);
    if (count < gw.requiredMessages) {
      return { ok: false, message: `You need at least **${gw.requiredMessages}** messages in this server (you have **${count}**).` };
    }
  }

  if (gw.requiredServerId) {
    const reqGuild = client.guilds.cache.get(gw.requiredServerId);
    if (reqGuild) {
      const inReq = await reqGuild.members.fetch(userId).catch(() => null);
      if (!inReq) {
        return { ok: false, message: `You must be a member of **${reqGuild.name}** to enter.` };
      }
    }
  }

  let totalEntries = 1;
  for (const [roleId, bonus] of Object.entries(gw.extraEntryRoles)) {
    if (member.roles.cache.has(roleId)) {
      totalEntries += Number(bonus) || 0;
    }
  }

  const added = addGiveawayEntry(giveawayId, userId, totalEntries);
  if (!added) {
    removeGiveawayEntry(giveawayId, userId);
    const totalNow = getGiveawayEntries(giveawayId).length;
    return { ok: true, message: 'You have left the giveaway.', entriesCount: totalNow };
  }

  const totalNow = getGiveawayEntries(giveawayId).length;
  return { ok: true, message: `You entered the giveaway with **${totalEntries}** entry/entries!`, entriesCount: totalNow };
}
