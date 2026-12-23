export const EMOJIS = {
    // Brand / interface
    brand: { unicode: '💜' },
    home: { unicode: '🏠' },
    arrow: { unicode: '▸' },
    dot: { unicode: '•' },
    // Status
    success: { unicode: '✅' },
    warning: { unicode: '⚠️' },
    danger: { unicode: '🛑' },
    info: { unicode: 'ℹ️' },
    primary: { unicode: '⚡' },
    locked: { unicode: '🔒' },
    // Help categories
    gettingStarted: { unicode: '🚀' },
    general: { unicode: '🌐' },
    moderation: { unicode: '🔨' },
    automod: { unicode: '🤖' },
    security: { unicode: '🛡️' },
    antinuke: { unicode: '☢️' },
    logging: { unicode: '📜' },
    utility: { unicode: '🧰' },
    serverManagement: { unicode: '🏗️' },
    tickets: { unicode: '🎫' },
    configuration: { unicode: '⚙️' },
    engagement: { unicode: '🎉' },
    giveaway: { unicode: '🎁' },
    ai: { unicode: '🧠' },
    premium: { unicode: '💎' },
    developer: { unicode: '🧪' },
};
const SNOWFLAKE = /^\d{17,20}$/;
let resolverClient = null;
/** Called once after login so custom emojis can be verified against the bot's cache. */
export function registerEmojiClient(client) {
    resolverClient = client;
}
function usableCustom(def) {
    const c = def.custom;
    if (!c || !SNOWFLAKE.test(c.id) || !c.name)
        return null;
    if (!resolverClient)
        return null;
    return resolverClient.emojis.cache.has(c.id) ? c : null;
}
/** Emoji as inline text for embed descriptions / titles. */
export function emoji(key) {
    const def = EMOJIS[key];
    const c = usableCustom(def);
    return c ? `<${c.animated ? 'a' : ''}:${c.name}:${c.id}>` : def.unicode;
}
/** Emoji in the shape select-menu options / buttons expect. */
export function componentEmoji(key) {
    const def = EMOJIS[key];
    const c = usableCustom(def);
    return c ? { id: c.id, name: c.name, animated: Boolean(c.animated) } : def.unicode;
}
