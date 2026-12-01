import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { skyStore, useSky } from '../data/store';
import { relativeTime } from '../lib/format';
import type { Route } from '../lib/route';
import { Brand } from './Brand';
import { BellIcon } from './icons';
import { DesktopNav } from './Nav';

export function TopBar({ route, visibleCount, onOpenMoment }: { route: Route; visibleCount: number; onOpenMoment: (id: string) => void }) {
  const notifications = useSky((s) => s.notifications);
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-4 px-4 pt-[max(14px,env(safe-area-inset-top))] md:px-6 md:pt-5">
      <div className="pointer-events-auto flex h-10 items-center">
        <button onClick={() => (location.hash = '/explore')} aria-label="STARFALL home">
          <Brand />
        </button>
      </div>
      <div className="absolute left-1/2 top-5 hidden -translate-x-1/2 md:block">
        <DesktopNav route={route} echoBadge={unread} />
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        <LiveIndicator visibleCount={visibleCount} />
        <NotificationBell unread={unread} onOpenMoment={onOpenMoment} />
      </div>
    </header>
  );
}

function LiveIndicator({ visibleCount }: { visibleCount: number }) {
  const mode = useSky((s) => s.mode);
  const online = useSky((s) => s.online);
  return (
    <div
      className="glass-soft flex h-10 items-center gap-2.5 rounded-full px-3.5 text-[12px]"
      title={mode === 'live' ? `Connected to the shared sky · ${online} stargazers online` : 'Demo sky running in your browser · saved on this device'}
    >
      <span className="live-dot h-[7px] w-[7px] rounded-full bg-[#A6F0DA]" />
      <span className="font-semibold tracking-wide text-ink">Live</span>
      <span className="hidden h-3 w-px bg-white/10 sm:block" />
      <span className="hidden tabular-nums text-mist sm:block">
        <AnimatedNumber value={visibleCount} /> in view
      </span>
    </div>
  );
}

function AnimatedNumber({ value }: { value: number }) {
  return (
    <span className="relative inline-flex overflow-hidden align-bottom">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.28 }}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function NotificationBell({ unread, onOpenMoment }: { unread: number; onOpenMoment: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const notifications = useSky((s) => s.notifications);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o);
          if (!open) setTimeout(() => skyStore.markNotificationsRead(), 1800);
        }}
        aria-label={unread ? `${unread} new echoes` : 'Echo notifications'}
        aria-expanded={open}
        className="glass-soft relative flex h-10 w-10 items-center justify-center rounded-full text-mist transition hover:text-ink"
      >
        <BellIcon size={18} />
        {unread > 0 && (
          <span className="absolute right-2 top-2 flex h-2 w-2">
            <span className="absolute inset-0 animate-ping rounded-full bg-starblue/70" />
            <span className="relative h-2 w-2 rounded-full bg-starblue" />
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute right-0 top-12 w-[min(340px,calc(100vw-32px))] origin-top-right overflow-hidden rounded-3xl"
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <span className="label">New echoes</span>
              {unread > 0 && <span className="text-[11px] text-starblue">{unread} new</span>}
            </div>
            {notifications.length === 0 ? (
              <p className="px-5 pb-5 pt-1 text-[13px] leading-relaxed text-mist">
                When someone echoes one of your stars, you will hear about it here.
              </p>
            ) : (
              <ul className="scroll-quiet max-h-[360px] overflow-y-auto px-2 pb-2">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => {
                        setOpen(false);
                        onOpenMoment(n.momentId);
                      }}
                      className="flex w-full gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-white/[0.05]"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: n.color, boxShadow: `0 0 8px 2px ${n.color}`, opacity: n.read ? 0.5 : 1 }} />
                      <span className="min-w-0">
                        <span className="block text-[12px] text-mist">
                          <span className="font-semibold text-ink">{n.authorName}</span> echoed your star · {relativeTime(n.createdAt)}
                        </span>
                        <span className="mt-1 line-clamp-2 block font-display text-[16px] leading-snug text-ink/90">“{n.text}”</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
