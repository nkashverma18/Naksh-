const PATHS: Record<string, string> = {
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z',
  gavel: 'M14 4l6 6-3 3-6-6 3-3z M11 7l-7 7 3 3 7-7 M3 21h8',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 12h.01',
  raid: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z M12 8l-2 4h4l-2 4',
  bot: 'M5 8h14v10H5z M12 4v4 M9 13h.01 M15 13h.01 M3 12v2 M21 12v2',
  chart: 'M4 20V10 M10 20V4 M16 20v-8 M22 20H2',
  ticket: 'M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8z M13 6v12',
  embed: 'M4 5h16v14H4z M4 9h16 M8 13h8',
  logs: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h7',
  terminal: 'M4 17l5-5-5-5 M12 19h8',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7l1-8z',
  home: 'M3 11l9-8 9 8 M5 10v10h14V10',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9L7 7 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  close: 'M6 6l12 12 M18 6L6 18',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  users: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 20v-2a4 4 0 0 0-3-3.9 M16 2.1a4 4 0 0 1 0 7.8',
  alert: 'M12 3l10 18H2L12 3z M12 10v5 M12 18h.01',
};

export function Icon({ name, size = 22, className }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(PATHS[name] ?? PATHS.shield).split(' M').map((d, i) => (
        <path key={i} d={i === 0 ? d : `M${d}`} />
      ))}
    </svg>
  );
}
