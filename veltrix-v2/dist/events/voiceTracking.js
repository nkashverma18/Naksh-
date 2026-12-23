import { Events } from 'discord.js';
import { endVoiceSession, startVoiceSession } from '../database/repositories/statsRepo.js';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const voiceTrackingEvents = [
    {
        name: Events.VoiceStateUpdate,
        execute(_client, oldState, newState) {
            const member = newState.member ?? oldState.member;
            if (!member || member.user.bot)
                return;
            const guildId = newState.guild.id;
            if (!oldState.channelId && newState.channelId)
                startVoiceSession(guildId, member.id);
            else if (oldState.channelId && !newState.channelId)
                endVoiceSession(guildId, member.id);
        },
    },
];
