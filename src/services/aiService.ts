import { Message } from 'discord.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
import { buildGuildResponse } from '../utils/responder.js';

export interface AiProviderAdapter {
  name: string;
  generateReply(prompt: string, systemPrompt?: string, maxTokens?: number): Promise<string>;
}

// Pluggable provider registry — project owner can connect OpenAI/Gemini/Anthropic/Ollama via env or adapter
class EnvOpenAICompatibleAdapter implements AiProviderAdapter {
  public name = 'openai-compatible';

  async generateReply(prompt: string, systemPrompt?: string, maxTokens = 500): Promise<string> {
    const apiKey = process.env.AI_API_KEY;
    const baseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = process.env.AI_MODEL || 'gpt-4o-mini';

    if (!apiKey) {
      throw new Error('AI_NOT_CONFIGURED');
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        messages: [
          {
            role: 'system',
            content: systemPrompt || 'You are Veltrix AI, a helpful, concise Discord assistant.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (res.status === 429) {
      throw new Error('AI_RATE_LIMITED');
    }
    if (!res.ok) {
      throw new Error(`AI_HTTP_${res.status}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('AI_EMPTY_RESPONSE');
    return reply;
  }
}

let activeProvider: AiProviderAdapter = new EnvOpenAICompatibleAdapter();
const userCooldowns = new Map<string, number>();

export function setAiProvider(adapter: AiProviderAdapter): void {
  activeProvider = adapter;
}

export async function handleAiChannelMessage(message: Message): Promise<boolean> {
  if (!message.guild || message.author.bot) return false;
  const gCfg = getGuildConfig(message.guild.id);
  const ai = gCfg.aiConfig;

  // Strictly restrict AI responses to the configured channel when enabled
  if (!ai.enabled || !ai.channelId || message.channel.id !== ai.channelId) {
    return false;
  }

  const content = message.content.trim();
  if (!content) return false;

  const cooldownKey = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const cooldownMs = (ai.cooldownSeconds || 5) * 1000;
  const last = userCooldowns.get(cooldownKey) ?? 0;
  if (now - last < cooldownMs) {
    return true;
  }
  userCooldowns.set(cooldownKey, now);

  if (!process.env.AI_API_KEY && (process.env.AI_PROVIDER || 'none') === 'none') {
    await message.reply(
      buildGuildResponse(message.guild.id, {
        title: 'AI Provider Not Configured',
        description: 'Veltrix AI channel is active, but the bot owner has not connected an AI provider/API key yet.',
        tone: 'info',
      }),
    );
    return true;
  }

  try {
    if ('sendTyping' in message.channel) {
      await message.channel.sendTyping().catch(() => null);
    }
    const reply = await activeProvider.generateReply(content, ai.systemPrompt, ai.maxTokens || 500);
    await message.reply({ content: reply.slice(0, 1950) });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNKNOWN';
    const msg =
      code === 'AI_RATE_LIMITED'
        ? 'AI provider rate limit reached. Please wait a moment and try again.'
        : code === 'AI_NOT_CONFIGURED'
        ? 'AI provider API key is not configured.'
        : 'AI service encountered a temporary error. Please try again later.';
    await message.reply(
      buildGuildResponse(message.guild.id, {
        title: 'AI Request Failed',
        description: msg,
        tone: 'warning',
      }),
    );
  }

  return true;
}
