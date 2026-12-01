import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Moment } from '@starfall/shared';
import { ConstellationGraph } from '../components/ConstellationGraph';
import { EmptyState } from '../components/EmptyState';
import { ArrowUpRight, EchoIcon } from '../components/icons';
import { skyStore, useSky } from '../data/store';
import { plural, relativeTime } from '../lib/format';
import { useIsDesktop } from '../lib/useMedia';
import { useEngine } from '../sky/SkyContext';

interface Thread {
  root: Moment;
  stars: Moment[];
  latest: Moment;
  echoes: number;
}

type Sort = 'recent' | 'bright' | 'mine';

export function EchoesView({ onOpen, onRelease }: { onOpen: (id: string) => void; onRelease: () => void }) {
  const engine = useEngine();
  const moments = useSky((s) => s.moments);
  const userId = useSky((s) => s.user.id);
  const isDesktop = useIsDesktop();
  const [sort, setSort] = useState<Sort>('recent');
  const [preview, setPreview] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const threads = useMemo(() => {
    const map = new Map<string, Thread>();
    for (const m of moments) {
      if (!m.parentId) continue;
      const root = moments.find((x) => x.id === m.rootId);
      if (!root) continue;
      let t = map.get(root.id);
      if (!t) {
        t = { root, stars: [root], latest: m, echoes: 0 };
        map.set(root.id, t);
      }
      t.stars.push(m);
      t.echoes++;
      if (m.createdAt > t.latest.createdAt) t.latest = m;
    }
    let list = [...map.values()];
    if (sort === 'mine') list = list.filter((t) => t.stars.some(skyStore.isMine));
    list.sort((a, b) => (sort === 'bright' ? b.echoes - a.echoes || b.latest.createdAt - a.latest.createdAt : b.latest.createdAt - a.latest.createdAt));
    return list;
  }, [moments, sort, userId]);

  const totalEchoes = threads.reduce((n, t) => n + t.echoes, 0);

  // Previewing a constellation flies the living sky behind the list to it.
  const current = threads.find((x) => x.root.id === preview) ?? threads[0];
  const currentRef = useRef(current);
  currentRef.current = current;
  const currentKey = current ? `${current.root.id}:${current.stars.length}` : '';

  useEffect(() => {
    const t = currentRef.current;
    if (!t) {
      engine.setHighlight(null);
      return;
    }
    engine.setHighlight(new Set(t.stars.map((s) => s.id)));
    const vp = engine.viewport;
    const listW = isDesktop ? 470 : 0;
    const bottom = isDesktop ? 0 : vp.h * 0.6;
    const pad = 110;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of t.stars) {
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x);
      maxY = Math.max(maxY, s.y);
    }
    const z = Math.min(1.8, (vp.w - listW - pad * 2) / Math.max(220, maxX - minX), (vp.h - bottom - pad * 2) / Math.max(220, maxY - minY));
    engine.flyTo((minX + maxX) / 2 - listW / 2 / z, (minY + maxY) / 2 + bottom / 2 / z, z, 2.6);
  }, [engine, currentKey, isDesktop]);

  useEffect(() => () => engine.setHighlight(null), [engine]);

  const hover = (id: string) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setPreview(id), 160);
  };

  return (
    <motion.section
      aria-label="Echoes"
      initial={isDesktop ? { opacity: 0, x: -30, filter: 'blur(8px)' } : { opacity: 0, y: 60 }}
      animate={isDesktop ? { opacity: 1, x: 0, filter: 'blur(0px)' } : { opacity: 1, y: 0 }}
      exit={isDesktop ? { opacity: 0, x: -20, filter: 'blur(6px)' } : { opacity: 0, y: 60 }}
      transition={{ type: 'spring', stiffness: 240, damping: 30 }}
      className={
        isDesktop
          ? 'glass fixed bottom-6 left-6 top-24 z-20 flex w-[430px] flex-col overflow-hidden rounded-[32px]'
          : 'glass fixed inset-x-0 bottom-0 z-20 flex h-[60vh] flex-col overflow-hidden rounded-t-[30px] pb-[88px]'
      }
    >
      <header className="shrink-0 px-6 pb-4 pt-6">
        <div className="flex items-center gap-2 text-starblue">
          <EchoIcon size={16} />
          <span className="label !text-starblue">Constellations</span>
        </div>
        <h1 className="mt-2 font-display text-[34px] leading-none">Echoes</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-mist">
          When a moment reminds someone of their own, they answer with a star. {threads.length > 0 && `${plural(totalEchoes, 'echo', 'echoes')} across ${plural(threads.length, 'constellation')}.`}
        </p>
        <div className="mt-4 flex gap-1 rounded-full bg-void/40 p-1 shadow-[inset_0_0_0_1px_rgba(185,214,255,0.06)]" role="tablist">
          {(
            [
              ['recent', 'Growing now'],
              ['bright', 'Brightest'],
              ['mine', 'Yours'],
            ] as [Sort, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={sort === id}
              onClick={() => setSort(id)}
              className={`relative flex-1 rounded-full py-1.5 text-[12.5px] font-semibold transition-colors ${sort === id ? 'text-ink' : 'text-mist hover:text-ink'}`}
            >
              {sort === id && <motion.span layoutId="echo-tab" className="absolute inset-0 rounded-full bg-white/10" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="scroll-quiet flex-1 overflow-y-auto px-3 pb-4">
        {threads.length === 0 ? (
          <EmptyState
            title={sort === 'mine' ? 'No constellations of yours yet' : 'The sky is listening'}
            body={
              sort === 'mine'
                ? 'Echo someone’s moment, or release one of your own and wait for the sky to answer.'
                : 'Echoes appear when someone answers a moment with one of their own.'
            }
            action={
              <button onClick={onRelease} className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-semibold text-void transition hover:bg-white">
                Release a star
              </button>
            }
          />
        ) : (
          <ul className="space-y-2">
            {threads.map((t, i) => {
              const active = (preview ?? threads[0].root.id) === t.root.id;
              return (
                <motion.li key={t.root.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
                  <div
                    onMouseEnter={() => hover(t.root.id)}
                    onFocus={() => setPreview(t.root.id)}
                    className={`group rounded-[24px] p-3 transition-colors duration-300 ${active ? 'bg-white/[0.06] shadow-[inset_0_0_0_1px_rgba(185,214,255,0.08)]' : 'hover:bg-white/[0.035]'}`}
                  >
                    <button onClick={() => (isDesktop ? onOpen(t.root.id) : setPreview(t.root.id))} className="block w-full text-left">
                      <div className="flex gap-3">
                        <div className="w-[112px] shrink-0 rounded-2xl bg-void/40 px-1">
                          <ConstellationGraph stars={t.stars} height={96} animate={active} />
                        </div>
                        <div className="min-w-0 flex-1 py-0.5">
                          <p className="line-clamp-2 font-display text-[18px] leading-snug text-ink">{t.root.text}</p>
                          <p className="mt-1.5 text-[11.5px] text-mist">
                            <span className="font-semibold text-starblue">{plural(t.echoes, 'echo', 'echoes')}</span> · {relativeTime(t.latest.createdAt)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex gap-2 rounded-2xl px-1 text-[12.5px] leading-snug text-mist">
                        <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: t.latest.color, boxShadow: `0 0 6px 2px ${t.latest.color}` }} />
                        <span className="line-clamp-2">
                          <span className="text-ink/80">{t.latest.authorName}:</span> {t.latest.text}
                        </span>
                      </div>
                    </button>
                    {(active || !isDesktop) && (
                      <button
                        onClick={() => onOpen(t.root.id)}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-white/[0.06] py-2 text-[12px] font-semibold text-ink transition hover:bg-white/[0.1]"
                      >
                        Open in the sky <ArrowUpRight size={14} />
                      </button>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </motion.section>
  );
}
