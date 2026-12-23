import { DEFAULT_BAD_WORDS } from '../config/constants.js';
const LEET_MAP = {
    '@': 'a',
    '4': 'a',
    '3': 'e',
    '1': 'i',
    '!': 'i',
    '|': 'i',
    '0': 'o',
    '$': 's',
    '5': 's',
    '7': 't',
    '+': 't',
};
function normalizeToken(token) {
    const lower = token.toLowerCase();
    let mapped = '';
    for (const ch of lower) {
        if (LEET_MAP[ch]) {
            mapped += LEET_MAP[ch];
        }
        else if (/[a-z]/.test(ch)) {
            mapped += ch;
        }
        // Strip symbols like *, &, _, -, . inside a token (e.g. f*ck, f&uck)
    }
    return mapped;
}
function collapseRepeats(str) {
    return str.replace(/(.)\1{2,}/g, '$1$1');
}
export function findBlockedWord(content, customWords, useDefaultWords) {
    const pool = new Set();
    if (useDefaultWords) {
        for (const w of DEFAULT_BAD_WORDS)
            pool.add(w.toLowerCase());
    }
    for (const w of customWords) {
        const clean = w.trim().toLowerCase();
        if (clean)
            pool.add(clean);
    }
    if (pool.size === 0)
        return null;
    // Split by whitespace and common separators, keeping obfuscated tokens intact
    const rawTokens = content.split(/\s+/);
    for (const raw of rawTokens) {
        // Direct word-boundary check on lowercase raw token (stripped of leading/trailing punctuation)
        const trimmed = raw.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
        if (trimmed && pool.has(trimmed))
            return trimmed;
        // Normalized check (handles F*ck, FucK, f&uck, f4ck, etc.)
        const norm = collapseRepeats(normalizeToken(raw));
        if (norm && pool.has(norm))
            return norm;
        // Also check with single-character repeats collapsed (e.g., fuuuuck -> fuck)
        const singleCollapsed = norm.replace(/(.)\1+/g, '$1');
        if (singleCollapsed && pool.has(singleCollapsed))
            return singleCollapsed;
        // Handle wildcard/censored single-letter omissions like f*ck -> fck
        for (const word of pool) {
            if (word.length >= 4 && raw.length >= word.length - 1 && raw.length <= word.length + 3) {
                const hasMaskSymbol = /[*&#@!$%]/.test(raw);
                if (hasMaskSymbol) {
                    const strippedWord = word.replace(/[aeiou]/g, '');
                    if (norm === strippedWord || norm === word) {
                        return word;
                    }
                }
            }
        }
    }
    // Check spaced-out single letters like "f u c k"
    const compactLetters = content
        .toLowerCase()
        .replace(/\b([a-z])\s+(?=[a-z]\b)/g, '$1');
    if (compactLetters !== content.toLowerCase()) {
        for (const token of compactLetters.split(/\s+/)) {
            const norm = normalizeToken(token);
            if (norm && pool.has(norm))
                return norm;
        }
    }
    return null;
}
//# sourceMappingURL=badWords.js.map