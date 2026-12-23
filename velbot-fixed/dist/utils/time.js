const UNIT_MS = {
    s: 1000,
    sec: 1000,
    secs: 1000,
    second: 1000,
    seconds: 1000,
    m: 60_000,
    min: 60_000,
    mins: 60_000,
    minute: 60_000,
    minutes: 60_000,
    h: 3_600_000,
    hr: 3_600_000,
    hrs: 3_600_000,
    hour: 3_600_000,
    hours: 3_600_000,
    d: 86_400_000,
    day: 86_400_000,
    days: 86_400_000,
    w: 604_800_000,
    week: 604_800_000,
    weeks: 604_800_000,
};
export function parseDuration(input) {
    const trimmed = input.trim().toLowerCase();
    const match = /^(\d+)\s*([a-z]+)$/.exec(trimmed);
    if (!match)
        return null;
    const amount = Number(match[1]);
    const unit = UNIT_MS[match[2]];
    if (!unit || !Number.isFinite(amount) || amount <= 0)
        return null;
    return amount * unit;
}
export function formatDuration(ms) {
    if (ms < 1000)
        return `${ms}ms`;
    const totalSeconds = Math.floor(ms / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts = [];
    if (days)
        parts.push(`${days}d`);
    if (hours)
        parts.push(`${hours}h`);
    if (minutes)
        parts.push(`${minutes}m`);
    if (seconds && parts.length < 2)
        parts.push(`${seconds}s`);
    return parts.join(' ') || '0s';
}
//# sourceMappingURL=time.js.map