import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { MOOD_MAP, MOODS } from '@starfall/shared';
import { ConstellationGraph } from '../components/ConstellationGraph';
import { EmptyState } from '../components/EmptyState';
import { CheckIcon, EchoIcon, PencilIcon, UniverseNav } from '../components/icons';
import { skyStore, totalReactions, useSky } from '../data/store';
import { relativeTime } from '../lib/format';
import { useIsDesktop } from '../lib/useMedia';
import { useEngine } from '../sky/SkyContext';

export function UniverseView({ onOpen, onRelease }: { onOpen: (id: string) => void; onRelease: () => void }) {
  const engine = useEngine();
  const isDesktop = useIsDesktop();
  const moments = useSky((s) => s.moments);
  const user = useSky((s) => s.user);
  const children = useSky((s) => s.children);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);

  const mineIds = useSky((s) => s.mineIds);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mine = useMemo(() => moments.filter(skyStore.isMine), [moments, user.id, mineIds]);
  const roots = mine.filter((m) => !m.parentId);
  const echoesSent = mine.length - roots.length;
  const echoesReceived = useMemo(
    () => mine.reduce((n, m) => n + (children.get(m.id)?.filter((c) => !skyStore.isMine(c)).length ?? 0), 0),
    [mine, children],
  );
  const reactionsReceived = mine.reduce((n, m) => n + totalReactions(m), 0);
  const moodCounts = MOODS.map((m) => ({ ...m, count: mine.filter((x) => x.mood === m.id).length })).filter((m) => m.count > 0);
  const mineKey = mine.map((m) => m.id).join(',');

  useEffect(() => {
    if (!mine.length) {
      engine.setHighlight(null);
      return;
    }
    engine.setHighlight(new Set(mine.map((m) => m.id)));
    const vp = engine.viewport;
    if (isDesktop) {
      // Keep the constellation in the open sky to the right of the panel.
      const listW = 470;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of mine) {
        minX = Math.min(minX, s.x);
        minY = Math.min(minY, s.y);
        maxX = Math.max(maxX, s.x);
        maxY = Math.max(maxY, s.y);
      }
      const z = Math.min(1.3, (vp.w - listW - 220) / Math.max(260, maxX - minX), (vp.h - 220) / Math.max(260, maxY - minY));
      engine.flyTo((minX + maxX) / 2 - listW / 2 / Math.max(0.22, z), (minY + maxY) / 2, Math.max(0.22, z), 2.4);
    } else engine.fitTo(mine, 80, 1.2, vp.h * 0.6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, mineKey, isDesktop]);

  useEffect(() => () => engine.setHighlight(null), [engine]);

  const saveName = () => {
    skyStore.rename(name);
    setEditing(false);
  };

  return (
    <motion.section
      aria-label="My Universe"
      initial={isDesktop ? { opacity: 0, x: -30, filter: 'blur(8px)' } : { opacity: 0, y: 60 }}
      animate={isDesktop ? { opacity: 1, x: 0, filter: 'blur(0px)' } : { opacity: 1, y: 0 }}
      exit={isDesktop ? { opacity: 0, x: -20, filter: 'blur(6px)' } : { opacity: 0, y: 60 }}
      transition={{ type: 'spring', stiffness: 240, damping: 30 }}
      className={
        isDesktop
          ? 'glass fixed bottom-6 left-6 top-24 z-20 flex w-[430px] flex-col overflow-hidden rounded-[32px]'
          : 'glass fixed inset-x-0 bottom-0 z-20 flex h-[64vh] flex-col overflow-hidden rounded-t-[30px] pb-[88px]'
      }
    >
      <div className="scroll-quiet flex-1 overflow-y-auto">
        <header className="px-6 pb-2 pt-6">
          <div className="flex items-center gap-2 text-gold">
            <UniverseNav size={16} />
            <span className="label !text-gold">My Universe</span>
          </div>
          {editing ? (
            <form
              className="mt-2 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                saveName();
              }}
            >
              <input
                autoFocus
                value={name}
                maxLength={32}
                onChange={(e) => setName(e.target.value)}
                onBlur={saveName}
                aria-label="Your stargazer name"
                className="field h-11 px-4 font-display text-[26px]"
              />
              <button type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-ink" aria-label="Save name">
                <CheckIcon size={16} />
              </button>
            </form>
          ) : (
            <button onClick={() => { setName(user.name); setEditing(true); }} className="group mt-2 flex items-center gap-3 text-left" aria-label="Edit your name">
              <h1 className="font-display text-[34px] leading-none">{user.name}’s sky</h1>
              <PencilIcon size={15} className="text-mist opacity-0 transition group-hover:opacity-100 max-md:opacity-60" />
            </button>
          )}
          <p className="mt-2 text-[13px] text-mist">Every star you have released, and every one you have answered.</p>
        </header>

        {mine.length === 0 ? (
          <EmptyState
            title="Your universe is waiting for its first star"
            body="Share something small that made you smile. It will glow here, and in everyone’s sky."
            action={
              <button onClick={onRelease} className="rounded-full bg-gold px-5 py-2.5 text-[13px] font-semibold text-void shadow-[0_8px_28px_-8px_rgba(255,223,160,0.8)] transition hover:bg-white">
                Release your first star
              </button>
            }
          />
        ) : (
          <div className="px-6 pb-6">
            <div className="mt-4 rounded-[26px] bg-void/40 px-3 py-2 shadow-[inset_0_0_0_1px_rgba(185,214,255,0.05)]">
              <ConstellationGraph stars={mine} height={150} chronological onPick={onOpen} />
              <p className="pb-1 text-center text-[11px] text-mist">Your personal constellation, joined in the order you lit it</p>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-2">
              {[
                ['Stars released', roots.length, '#FFDFA0'],
                ['Echoes received', echoesReceived, '#B9D6FF'],
                ['Reactions', reactionsReceived, '#FF91C8'],
                ['Echoes sent', echoesSent, '#B6A6FF'],
              ].map(([label, value, color]) => (
                <div key={label as string} className="rounded-[20px] bg-white/[0.03] px-4 py-3.5 shadow-[inset_0_0_0_1px_rgba(185,214,255,0.05)]">
                  <dt className="text-[11.5px] text-mist">{label}</dt>
                  <dd className="mt-1 font-display text-[32px] leading-none" style={{ color: color as string, textShadow: `0 0 22px ${color}55` }}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            {moodCounts.length > 0 && (
              <div className="mt-5">
                <h2 className="label">Your spectrum</h2>
                <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-white/5">
                  {moodCounts.map((m) => (
                    <motion.div key={m.id} initial={{ width: 0 }} animate={{ width: `${(m.count / mine.length) * 100}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} style={{ background: m.color, boxShadow: `0 0 12px ${m.color}` }} />
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-mist">
                  {moodCounts.map((m) => (
                    <span key={m.id} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
                      {m.label} {m.count}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <h2 className="label mt-7">Your stars</h2>
            <ul className="mt-2 space-y-1">
              {[...mine].reverse().map((m) => {
                const replies = children.get(m.id)?.length ?? 0;
                return (
                  <li key={m.id}>
                    <button onClick={() => onOpen(m.id)} className="flex w-full gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/[0.04]">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: m.color, boxShadow: `0 0 8px 2px ${m.color}` }} />
                      <span className="min-w-0">
                        <span className="line-clamp-2 block text-[13.5px] leading-snug text-ink/90">{m.text}</span>
                        <span className="mt-1 flex items-center gap-1.5 text-[11.5px] text-mist">
                          {m.parentId && <EchoIcon size={12} className="text-starblue" />}
                          <span style={{ color: MOOD_MAP[m.mood].color }}>{MOOD_MAP[m.mood].label}</span>· {relativeTime(m.createdAt)}
                          {m.anonymous && ' · anonymous'}
                          {replies > 0 && ` · ${replies} ${replies === 1 ? 'echo' : 'echoes'}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </motion.section>
  );
}
