import { EmbedBuilder } from 'discord.js';
import { BRANDING, COLORS } from '../config/constants.js';
import { emoji } from '../config/emojis.js';
import { getGuildConfig } from '../database/repositories/guildConfigRepo.js';
const TONE_COLOR = {
    primary: COLORS.PRIMARY,
    success: COLORS.SUCCESS,
    warning: COLORS.WARNING,
    danger: COLORS.DANGER,
    info: COLORS.INFO,
};
function tonePrefix(tone) {
    switch (tone) {
        case 'success': return emoji('success');
        case 'warning': return emoji('warning');
        case 'danger': return emoji('danger');
        case 'info': return emoji('info');
        default: return emoji('brand');
    }
}
export function createCyberEmbed(title, description, tone = 'primary') {
    const embed = new EmbedBuilder()
        .setColor(TONE_COLOR[tone])
        .setTitle(title)
        .setFooter({ text: BRANDING.FOOTER })
        .setTimestamp();
    if (description)
        embed.setDescription(description);
    return embed;
}
export function buildGuildResponse(guildId, opts) {
    const tone = opts.tone ?? 'primary';
    const mode = guildId && !opts.forceEmbed ? getGuildConfig(guildId).responseMode : 'embed';
    if (mode === 'text') {
        const lines = [`${tonePrefix(tone)} **${opts.title}**`, opts.description];
        if (opts.fields && opts.fields.length > 0) {
            for (const f of opts.fields) {
                lines.push(`• **${f.name}:** ${f.value}`);
            }
        }
        return {
            content: lines.join('\n').slice(0, 2000),
            ephemeral: opts.ephemeral ?? false,
        };
    }
    const embed = createCyberEmbed(opts.title, opts.description, tone);
    if (opts.fields && opts.fields.length > 0) {
        embed.addFields(opts.fields);
    }
    return {
        embeds: [embed],
        ephemeral: opts.ephemeral ?? false,
    };
}
