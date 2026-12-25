const P = {
  home: <><path d="M4 11l8-7 8 7v9H4z" /><path d="M10 20v-6h4v6" /></>,
  check: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8 12l3 3 5-6" /></>,
  layout: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 10h16M11 10v10" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20c.6-4 3-6 6-6s5.4 2 6 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c1.7.9 2.7 2.8 3 5.5" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  room: <><path d="M4 20V6l8-3 8 3v14M3 20h18" /><path d="M9 20v-5h6v5M9 10h.01M15 10h.01" /></>,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  rotate: <path d="M19 5v5h-5M19 10a7.5 7.5 0 1 0 .5 4" />,
}
export const Icon = ({ name, size = 24 }: { name: keyof typeof P; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>
)
