import { APP_TAGLINE, APP_TITLE_PARTS } from '@/constants/app';

/**
 * The brand mark.
 *
 * BillStack is named for what it holds, so the mark is literally that: three
 * sheets in a pile, tapering as they recede, the front one picked out in the
 * accent. The taper is what stops it reading as a hamburger menu — three
 * equal bars would, three narrowing ones cannot.
 *
 * Drawn rather than imported: an SVG in the bundle needs no network request, is
 * crisp at every size, and survives being shrunk to a 16px browser tab, which is
 * the size that decides whether a mark is any good.
 */

const MARK_ID = 'billstack-mark';

export const LogoMark = ({ size = 28, title }: { size?: number; title?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role={title ? 'img' : 'presentation'}
    aria-label={title}
    aria-hidden={title ? undefined : true}
    style={{ flex: `0 0 ${size}px` }}
  >
    <defs>
      <linearGradient id={MARK_ID} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
        <stop stopColor="#1E6A46" />
        <stop offset="1" stopColor="#0C2A1C" />
      </linearGradient>
    </defs>

    {/* The tile. */}
    <rect width="32" height="32" rx="9" fill={`url(#${MARK_ID})`} />

    {/* The stack: back and middle sheets recede, the front one is the live bill. */}
    <rect x="10" y="6.8" width="12" height="4.2" rx="2.1" fill="#FFFFFF" fillOpacity="0.32" />
    <rect x="8.5" y="13.1" width="15" height="4.4" rx="2.2" fill="#FFFFFF" fillOpacity="0.62" />
    <rect x="7" y="19.6" width="18" height="5.6" rx="2.4" fill="#9CCC3C" />
  </svg>
);

/**
 * Mark plus wordmark.
 *
 * The wordmark is set in two tones so the compound name reads as two words
 * without a space or a capital doing all the work. `tagline` is for the places
 * with room to say what the product is — the sign-in screen — and is left off in
 * the sidebar, where the navigation underneath already answers the question.
 */
export const Logo = ({
  size = 28,
  tagline = false,
  className,
}: {
  size?: number;
  tagline?: boolean;
  className?: string;
}) => {
  const [first, second] = APP_TITLE_PARTS;

  return (
    <span className={`app-logo${className ? ` ${className}` : ''}`}>
      <LogoMark size={size} />
      <span className="app-logo__wordmark">
        {first}
        <span className="app-logo__accent">{second}</span>
        {tagline && <span className="app-logo__tagline">{APP_TAGLINE}</span>}
      </span>
    </span>
  );
};
