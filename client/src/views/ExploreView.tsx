import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { MOOD_MAP, MOODS, type Mood } from '@starfall/shared';
import { MinusIcon, MOOD_GLYPHS, PlusIcon, SearchIcon, TargetIcon, CloseIcon } from '../components/icons';
import { useSky } from '../data/store';
import { relativeTime } from '../lib/format';
import { homeView } from '../sky/camera';
import { useEngine } from '../sky/SkyContext';

export function ExploreView({ onSelect, panelOpen }: { onSelect: (id: string) => void; panelOpen: boolean }) {
  const engine = useEngine();
  const moments = useSky((s) => s.moments);
  const [query, setQuery] = useState('');
  const [moods, setMoods] = useState<Set<Mood>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [hint, setHint] = useState(() => !sessionStorage.getItem('starfall:hinted'));

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!q && moods.size === 0) return null;
    return moments.filter(
      (m) =>
        (moods.size === 0 || moods.has(m.mood)) &&
        (!q || m.text.toLowerCase().includes(q) || (!m.anonymous && m.authorName.toLowerCase().includes(q))),
    );
  }, [moments, q, moods]);

  useEffect(() => {
    engine.setHighlight(matches ? new Set(matches.map((m) => m.id)) : null);
  }, [engine, matches]);

  useEffect(() => () => engine.setHighlight(null), [engine]);

  useEffect(() => {
    if (!hint) return;
    const done = () => {
      setHint(false);
      sessionStorage.setItem('starfall:hinted', '1');
    };
    const t = setTimeout(done, 11000);
    const prev = engine.callbacks.onUserMove;
    engine.callbacks.onUserMove = () => {
      prev?.();
      done();
    };
    return () => {
      clearTimeout(t);
      engine.callbacks.onUserMove = prev;
    };
  }, [engine, hint]);

  const toggleMood = (m: Mood) =>
    setMoods((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });

  const showAll = () => matches?.length && engine.fitTo(matches, 140, 1.3);
  const filtering = !!matches;

  return (
    <>
      {/* Search & mood filter */}
      <div className="pointer-events-none fixed inset-x-4 top-[68px] z-20 flex flex-col items-start gap-2 md:inset-x-auto md:bottom-8 md:left-6 md:top-auto md:flex-col-reverse">
        <div className="glass-soft pointer-events-auto flex w-full items-center gap-1 rounded-full p-1 md:w-auto">
          <label className="flex min-w-0 flex-1 items-center gap-2 pl-3 md:flex-none">
            <SearchIcon size={16} className="shrink-0 text-mist" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') showAll();
                if (e.key === 'Escape') {
                  setQuery('');
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="Search the sky"
              aria-label="Search moments"
              className="h-9 w-full min-w-0 bg-transparent text-[13px] text-ink outline-none placeholder:text-mist/70 md:w-44"
            />
          </label>
          {filtering && (
            <button onClick={() => { setQuery(''); setMoods(new Set()); }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-mist hover:text-ink" aria-label="Clear filters">
              <CloseIcon size={14} />
            </button>
          )}
          <span className="mx-1 h-5 w-px shrink-0 bg-white/10" />
          <div className="flex shrink-0 items-center" role="group" aria-label="Filter by mood">
            {MOODS.map((m) => {
              const Glyph = MOOD_GLYPHS[m.id];
              const active = moods.has(m.id);
              return (
                <button
                  key={m.id}
                  onClick={() => toggleMood(m.id)}
                  aria-pressed={active}
                  title={m.label}
                  aria-label={`Show ${m.label} moments`}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full transition"
                  style={{ color: active ? m.color : '#A4A9CC', background: active ? `${m.color}1f` : undefined, boxShadow: active ? `0 0 18px -6px ${m.color}` : undefined }}
                >
                  <Glyph size={17} strokeWidth={1.6} />
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence>
          {filtering && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="glass pointer-events-auto w-full overflow-hidden rounded-3xl md:w-[340px]"
            >
              <div className="flex items-center justify-between px-4 pb-1 pt-3">
                <span className="label">
                  {matches!.length} {matches!.length === 1 ? 'star' : 'stars'} found
                </span>
                {matches!.length > 0 && (
                  <button onClick={showAll} className="text-[12px] font-semibold text-starblue hover:text-ink">
                    Show all in sky
                  </button>
                )}
              </div>
              {(searchOpen || q) && (
                <ul className="scroll-quiet max-h-[34vh] overflow-y-auto px-1.5 pb-2">
                  {matches!.length === 0 ? (
                    <li className="px-3 py-3 text-[13px] text-mist">No stars match yet. Maybe yours will be the first.</li>
                  ) : (
                    matches!
                      .slice(-30)
                      .reverse()
                      .map((m) => (
                        <li key={m.id}>
                          <button onMouseDown={(e) => e.preventDefault()} onClick={() => onSelect(m.id)} className="flex w-full items-start gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-white/[0.05]">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: m.color, boxShadow: `0 0 6px 2px ${m.color}` }} />
                            <span className="min-w-0">
                              <span className="line-clamp-1 block text-[13px] text-ink/90">{m.text}</span>
                              <span className="block text-[11px] text-mist">
                                <span style={{ color: MOOD_MAP[m.mood].color }}>{MOOD_MAP[m.mood].label}</span> · {relativeTime(m.createdAt)}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))
                  )}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Zoom & recentre */}
      <motion.div
        className="fixed bottom-[104px] right-4 z-20 flex flex-col gap-1 md:bottom-8 md:right-6"
        animate={{ opacity: panelOpen ? 0 : 1, pointerEvents: panelOpen ? 'none' : 'auto' }}
      >
        <div className="glass-soft hidden flex-col rounded-full p-1 md:flex">
          <button onClick={() => engine.zoomBy(1.35)} className="flex h-9 w-9 items-center justify-center rounded-full text-mist transition hover:bg-white/5 hover:text-ink" aria-label="Zoom in">
            <PlusIcon size={16} />
          </button>
          <button onClick={() => engine.zoomBy(0.74)} className="flex h-9 w-9 items-center justify-center rounded-full text-mist transition hover:bg-white/5 hover:text-ink" aria-label="Zoom out">
            <MinusIcon size={16} />
          </button>
        </div>
        <button
          onClick={() => {
            const v = homeView(moments, engine.viewport);
            engine.flyTo(v.x, v.y, v.z, 2.6);
          }}
          className="glass-soft flex h-11 w-11 items-center justify-center rounded-full text-mist transition hover:text-ink"
          aria-label="Return to tonight's sky"
          title="Return to tonight's sky"
        >
          <TargetIcon size={18} />
        </button>
      </motion.div>

      <AnimatePresence>
        {hint && !panelOpen && (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 2.4, duration: 0.8 } }}
            exit={{ opacity: 0, transition: { duration: 0.5 } }}
            className="sky-text pointer-events-none fixed inset-x-0 bottom-[118px] z-10 text-center text-[12px] tracking-wide text-ink/70 md:bottom-[124px]"
          >
            <span className="md:hidden">Drag to wander · Pinch to zoom · Tap a star</span>
            <span className="hidden md:inline">Drag to wander · Scroll to zoom · Select a star to read its story · West is yesterday</span>
          </motion.p>
        )}
      </AnimatePresence>
    </>
  );
}
