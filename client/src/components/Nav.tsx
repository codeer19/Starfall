import { motion } from 'framer-motion';
import { navigate, type Route } from '../lib/route';
import { EchoesNav, ExploreNav, PlusIcon, ReplayNav, UniverseNav } from './icons';

const ITEMS: { id: Route; label: string; Icon: typeof ExploreNav }[] = [
  { id: 'explore', label: 'Explore', Icon: ExploreNav },
  { id: 'echoes', label: 'Echoes', Icon: EchoesNav },
  { id: 'replay', label: 'Daily Replay', Icon: ReplayNav },
  { id: 'universe', label: 'My Universe', Icon: UniverseNav },
];

export function DesktopNav({ route, echoBadge }: { route: Route; echoBadge: number }) {
  return (
    <nav aria-label="Primary" className="glass-soft pointer-events-auto hidden items-center gap-1 rounded-full p-1 md:flex">
      {ITEMS.map(({ id, label, Icon }) => {
        const active = id === route;
        return (
          <button
            key={id}
            onClick={() => navigate(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors duration-300 ${active ? 'text-ink' : 'text-mist hover:text-ink'}`}
          >
            {active && (
              <motion.span
                layoutId="nav-active"
                className="absolute inset-0 rounded-full bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(185,214,255,0.12),0_0_24px_-6px_rgba(185,214,255,0.35)]"
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              />
            )}
            <Icon size={16} className="relative" />
            <span className="relative">{label}</span>
            {id === 'echoes' && echoBadge > 0 && (
              <span className="relative -mr-1 h-1.5 w-1.5 rounded-full bg-starblue shadow-[0_0_8px_2px_rgba(185,214,255,0.7)]" />
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function MobileNav({ route, onRelease, echoBadge }: { route: Route; onRelease: () => void; echoBadge: number }) {
  const left = ITEMS.slice(0, 2);
  const right = ITEMS.slice(2);
  const item = ({ id, label, Icon }: (typeof ITEMS)[number]) => {
    const active = id === route;
    return (
      <button
        key={id}
        onClick={() => navigate(id)}
        aria-current={active ? 'page' : undefined}
        className={`relative flex flex-1 flex-col items-center gap-1 py-2 text-[10.5px] font-medium transition-colors ${active ? 'text-ink' : 'text-mist'}`}
      >
        <span className="relative">
          <Icon size={20} />
          {id === 'echoes' && echoBadge > 0 && <span className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-starblue shadow-[0_0_8px_2px_rgba(185,214,255,0.7)]" />}
        </span>
        {label.replace('Daily ', '').replace('My ', '')}
        {active && <motion.span layoutId="mnav-active" className="absolute -top-px h-px w-8 bg-gradient-to-r from-transparent via-starblue to-transparent" />}
      </button>
    );
  };
  return (
    <nav aria-label="Primary" className="glass pointer-events-auto fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex items-center rounded-[26px] px-1 md:hidden">
      {left.map(item)}
      <div className="flex flex-1 justify-center">
        <ReleaseButton onClick={onRelease} compact />
      </div>
      {right.map(item)}
    </nav>
  );
}

export function ReleaseButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  const size = compact ? 'h-12 w-12 -mt-7' : 'h-16 w-16';
  return (
    <motion.button
      onClick={onClick}
      aria-label="Release a star"
      title="Release a star"
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.94 }}
      className={`group relative flex ${size} items-center justify-center rounded-full`}
    >
      <span className="absolute -inset-3 rounded-full bg-[radial-gradient(circle,rgba(255,223,160,0.35),transparent_65%)] opacity-70 blur-md transition-opacity duration-500 group-hover:opacity-100" />
      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffffff,#FFE9C4_35%,#FFC9A8_70%,#E79BCB)] shadow-[0_8px_30px_-6px_rgba(255,180,150,0.65),inset_0_-4px_10px_rgba(160,90,160,0.35)]" />
      <svg className="spin-slow absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] opacity-60" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="48" fill="none" stroke="#FFDFA0" strokeOpacity=".35" strokeDasharray="0.5 6" strokeLinecap="round" />
      </svg>
      <PlusIcon size={compact ? 22 : 26} strokeWidth={2} className="relative text-void" />
    </motion.button>
  );
}
