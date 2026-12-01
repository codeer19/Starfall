import type { Mood, ReactionKind } from '@starfall/shared';
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number, props: IconProps) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

function make(paths: React.ReactNode) {
  return function Icon({ size = 20, ...props }: IconProps) {
    return <svg {...base(size, props)}>{paths}</svg>;
  };
}

// ——— Moods
export const HappyGlyph = make(
  <>
    <circle cx="12" cy="12" r="3.6" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <line key={a} x1="12" y1="4" x2="12" y2="5.8" transform={`rotate(${a} 12 12)`} />
    ))}
  </>,
);
export const GratefulGlyph = make(<path d="M12 19.2s-6.8-4.3-6.8-9a3.7 3.7 0 0 1 6.8-2 3.7 3.7 0 0 1 6.8 2c0 4.7-6.8 9-6.8 9z" />);
export const ExcitedGlyph = make(
  <>
    <path d="M11 3.5l1.6 6.1 6.1 1.6-6.1 1.6L11 18.9l-1.6-6.1-6.1-1.6 6.1-1.6z" />
    <path d="M18.5 15.5l.6 2 2 .6-2 .6-.6 2-.6-2-2-.6 2-.6z" />
  </>,
);
export const HopefulGlyph = make(
  <>
    <path d="M3.5 17.5h17" />
    <path d="M7 17.5a5 5 0 0 1 10 0" />
    <path d="M12 6.5v2.2M6 9.2l1.4 1.4M18 9.2l-1.4 1.4" />
  </>,
);
export const NostalgicGlyph = make(
  <>
    <path d="M15.8 4.6a7.6 7.6 0 1 0 3.9 11.8 6.2 6.2 0 0 1-3.9-11.8z" />
    <circle cx="18.6" cy="6.2" r=".6" fill="currentColor" />
  </>,
);

export const MOOD_GLYPHS: Record<Mood, (p: IconProps) => React.JSX.Element> = {
  happy: HappyGlyph,
  grateful: GratefulGlyph,
  excited: ExcitedGlyph,
  hopeful: HopefulGlyph,
  nostalgic: NostalgicGlyph,
};

// ——— Reactions
export const ShineIcon = make(
  <>
    <path d="M12 4l1.5 5.5L19 11l-5.5 1.5L12 18l-1.5-5.5L5 11l5.5-1.5z" />
    <circle cx="19" cy="18" r=".7" fill="currentColor" />
    <circle cx="5.5" cy="5" r=".7" fill="currentColor" />
  </>,
);
export const WarmthIcon = make(<path d="M12 19s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 7.6a3.8 3.8 0 0 1 7 2.2C19 14.6 12 19 12 19z" />);
export const MeTooIcon = make(
  <>
    <circle cx="9.2" cy="12" r="5" />
    <circle cx="14.8" cy="12" r="5" />
  </>,
);
export const WishIcon = make(
  <>
    <path d="M16.5 4.5l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
    <path d="M12.5 11.5L4 20M10 10.5L5.5 15M13.5 14l-4 4" />
  </>,
);

export const REACTION_ICONS: Record<ReactionKind, (p: IconProps) => React.JSX.Element> = {
  shine: ShineIcon,
  warmth: WarmthIcon,
  metoo: MeTooIcon,
  wish: WishIcon,
};

// ——— Interface
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />);
export const CloseIcon = make(<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />);
export const SearchIcon = make(
  <>
    <circle cx="11" cy="11" r="6.2" />
    <path d="M20 20l-4.4-4.4" />
  </>,
);
export const BellIcon = make(
  <>
    <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </>,
);
export const PlayIcon = make(<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />);
export const PauseIcon = make(
  <>
    <rect x="7" y="5.5" width="3.4" height="13" rx="1" fill="currentColor" stroke="none" />
    <rect x="13.6" y="5.5" width="3.4" height="13" rx="1" fill="currentColor" stroke="none" />
  </>,
);
export const ChevronLeft = make(<path d="M14.5 6l-6 6 6 6" />);
export const ChevronRight = make(<path d="M9.5 6l6 6-6 6" />);
export const MinusIcon = make(<path d="M5 12h14" />);
export const TargetIcon = make(
  <>
    <circle cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
  </>,
);
export const ReplayRestartIcon = make(
  <>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
    <path d="M4.5 4.5v3.5H8" />
  </>,
);
export const EyeOffIcon = make(
  <>
    <path d="M3 3l18 18" />
    <path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4.5 9 6-.3.9-1.4 2.6-3.1 4M6.6 7.6C4.5 9 3.3 11 3 12c.5 1.5 4 6 9 6 1.5 0 2.8-.4 4-1" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </>,
);
export const GlobeIcon = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z" />
  </>,
);
export const EchoIcon = make(
  <>
    <circle cx="6" cy="17" r="2" />
    <circle cx="12.5" cy="7" r="2.4" />
    <circle cx="18.5" cy="14.5" r="1.6" />
    <path d="M7.2 15.3l4-6.2M14.6 8.6l2.9 4.4" />
  </>,
);
export const PencilIcon = make(<path d="M4.5 19.5l1-4L15.8 5.2a2 2 0 0 1 2.9 0l.1.1a2 2 0 0 1 0 2.9L8.5 18.5z" />);
export const ArrowUpRight = make(<path d="M7 17L17 7M9 7h8v8" />);
export const CheckIcon = make(<path d="M5 12.5l4.5 4.5L19 7.5" />);

// ——— Navigation glyphs
export const ExploreNav = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M15.5 8.5l-2 5-5 2 2-5z" />
  </>,
);
export const EchoesNav = EchoIcon;
export const ReplayNav = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>,
);
export const UniverseNav = make(
  <>
    <circle cx="12" cy="12" r="2.6" />
    <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-25 12 12)" />
    <circle cx="19.4" cy="8.4" r=".9" fill="currentColor" />
  </>,
);
