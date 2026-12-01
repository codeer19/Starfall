import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { MOOD_MAP } from '@starfall/shared';
import { useSky } from '../data/store';
import { relativeTime } from '../lib/format';
import { useEngine } from '../sky/SkyContext';

/** A whisper of the story that follows a hovered star without re-rendering React. */
export function HoverCard({ id }: { id: string | null }) {
  const engine = useEngine();
  const moment = useSky((s) => (id ? s.byId.get(id) : undefined));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    engine.callbacks.onHoverPosition = (x, y, r) => {
      const el = ref.current;
      if (!el) return;
      const w = el.offsetWidth;
      const flip = x + w + 40 > window.innerWidth;
      const left = flip ? x - w - r * 3 - 14 : x + r * 3 + 14;
      el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(y - el.offsetHeight / 2)}px, 0)`;
    };
    if (id) {
      const p = engine.getScreenPosition(id);
      if (p) engine.callbacks.onHoverPosition(p.x, p.y, 6);
    }
    return () => {
      engine.callbacks.onHoverPosition = undefined;
    };
  }, [engine, id]);

  return (
    <div ref={ref} className="pointer-events-none fixed left-0 top-0 z-20 hidden md:block" style={{ willChange: 'transform' }}>
      <AnimatePresence>
        {moment && (
          <motion.div
            key={moment.id}
            initial={{ opacity: 0, x: -6, filter: 'blur(4px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22 }}
            className="glass w-[260px] rounded-2xl px-4 py-3"
            style={{ boxShadow: `inset 0 0 0 0.5px ${moment.color}33, 0 18px 40px -18px rgba(0,0,6,0.85), 0 0 30px -14px ${moment.color}55` }}
          >
            <div className="flex items-center gap-2 text-[11px] text-mist">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: moment.color, boxShadow: `0 0 6px 2px ${moment.color}` }} />
              <span style={{ color: MOOD_MAP[moment.mood].color }} className="font-semibold">
                {MOOD_MAP[moment.mood].label}
              </span>
              <span>· {relativeTime(moment.createdAt)}</span>
            </div>
            <p className="mt-1.5 line-clamp-2 font-display text-[17px] leading-snug text-ink">{moment.text}</p>
            <p className="mt-1.5 text-[11px] text-mist">{moment.parentId ? `Echo by ${moment.authorName}` : moment.authorName} · click to open</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
