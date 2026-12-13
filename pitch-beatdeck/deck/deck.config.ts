/**
 * Everything that may need changing five minutes before going on stage lives here.
 * After editing, rebuild (`npm run build` / `npm run present`).
 */
export const config = {
  title: 'RefCheck',
  /** Top right of the title screen, as in the source deck. */
  event: 'Hackathon · 12.12.2026',
  author: 'RefCheck team',
  /** The team on the closing screen. TODO: the source has only placeholders; put real names, roles and photos. */
  team: [
    { name: '[Name]', role: '[Role]' },
    { name: '[Name]', role: '[Role]' },
    { name: '[Name]', role: '[Role]' },
    { name: '[Name]', role: '[Role]' },
  ],
  /** No QR in this deck. "TODO" = none. Never guess it. */
  qrUrl: 'TODO',
  qrLabel: '',
} as const;
