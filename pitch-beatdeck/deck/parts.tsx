import { EASE, IN_DELAY, OUT_MS } from 'beatdeck';

/** The RefCheck mark (public/logo.svg of the app: an ink tile, three faint lines, a tick). */
export const Mark = ({ size = 44 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    <rect width="32" height="32" rx="8" fill="#1D1D1F" />
    <g stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <g strokeWidth="2.2" strokeOpacity=".55"><path d="M6.5 11.5h6" /><path d="M6.5 16.5h4" /><path d="M6.5 21.5h5" /></g>
      <path d="M14 16.8l4 4L26 11" strokeWidth="3" />
    </g>
  </svg>
);

/** The MCP mark, as drawn in the source deck. */
export const Mcp = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 195 195" aria-hidden>
    <g fill="none" stroke="#1D1D1F" strokeWidth="13" strokeLinecap="round">
      <path d="M25 97.8528L92.8823 29.9706C102.255 20.598 117.451 20.598 126.823 29.9706V29.9706C136.196 39.3431 136.196 54.5391 126.823 63.9117L75.5581 115.177" />
      <path d="M76.2653 114.47L126.823 63.9117C136.196 54.5391 151.392 54.5391 160.765 63.9117L161.118 64.2652C170.491 73.6378 170.491 88.8338 161.118 98.2063L99.7248 159.6C96.6006 162.724 96.6006 167.789 99.7248 170.913L112.331 183.52" />
      <path d="M109.853 46.9411L59.6482 97.1457C50.2757 106.518 50.2757 121.714 59.6482 131.087V131.087C69.0208 140.459 84.2168 140.459 93.5894 131.087L143.794 80.8822" />
    </g>
  </svg>
);

/** The logo top left on every screen, as in the app's top bar; an optional note top right. */
export const Top = ({ right }: { right?: string }) => (
  <header className="top"><span className="brand"><Mark />RefCheck</span>{right && <span>{right}</span>}</header>
);

/**
 * A piece of a screen that arrives on a beat and stays. It keeps its place in the layout while hidden, so nothing
 * around it moves when it appears. `as` picks the element; `delay` staggers pieces of the same beat.
 */
export function Step({ on, delay = 0, as: Tag = 'div', className, style, children }: {
  on: boolean; delay?: number; as?: 'div' | 'span' | 'p' | 'li'; className?: string; style?: React.CSSProperties; children: React.ReactNode;
}) {
  const t = on
    ? `opacity 700ms ${EASE} ${IN_DELAY + delay}ms, transform 700ms ${EASE} ${IN_DELAY + delay}ms`
    : `opacity ${OUT_MS}ms ease-in 0ms, transform ${OUT_MS}ms ease-in 0ms`;
  return (
    <Tag className={className} style={{ opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(24px)', transition: t, ...style }}>
      {children}
    </Tag>
  );
}
