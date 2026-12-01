import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DAY_MS, dayNumber, dayRegionCenter, dayStart, MOOD_MAP, MOODS, type Moment } from '@starfall/shared';
import { EmptyState } from '../components/EmptyState';
import { ChevronLeft, ChevronRight, PauseIcon, PlayIcon, ReplayRestartIcon } from '../components/icons';
import { skyStore, totalReactions, useSky } from '../data/store';
import { clock, dayDate, dayTitle, plural } from '../lib/format';
import { navigate } from '../lib/route';
import { useIsDesktop } from '../lib/useMedia';
import { useEngine } from '../sky/SkyContext';
import { homeView } from '../sky/camera';

const BASE_DURATION_S = 34;
const SPEEDS = [1, 2, 4] as const;

export function ReplayView({ paused, onRelease }: { paused: boolean; onRelease: () => void }) {
  const engine = useEngine();
  const isDesktop = useIsDesktop();
  const moments = useSky((s) => s.moments);
  const byId = useSky((s) => s.byId);
  const today = dayNumber(Date.now());

  const days = useMemo(() => [...new Set(moments.map((m) => dayNumber(m.createdAt)))].sort((a, b) => a - b), [moments]);
  const [day, setDay] = useState(() => (days.includes(today) ? today : days[days.length - 1] ?? today));
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [displayT, setDisplayT] = useState(0);
  const tRef = useRef(0);

  // Snapshot the day's stars when the day is chosen so live arrivals don't reshuffle playback.
  const snapshotKey = `${day}`;
  const dayMoments = useMemo(() => {
    const start = dayStart(day);
    const end = start + DAY_MS;
    return moments.filter((m) => m.createdAt >= start && m.createdAt < end);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshotKey, moments.length]);

  const range = useMemo(() => {
    const start = dayStart(day);
    const end = Math.min(start + DAY_MS, day === today ? Date.now() : start + DAY_MS);
    if (!dayMoments.length) return { start, end, playStart: start, playEnd: end };
    const first = dayMoments[0].createdAt;
    const last = dayMoments[dayMoments.length - 1].createdAt;
    return { start, end, playStart: Math.max(start, first - 40 * 60_000), playEnd: Math.min(end, last + 25 * 60_000) };
  }, [day, dayMoments, today]);

  // Enter replay mode for this day.
  useEffect(() => {
    const ids = new Set(dayMoments.map((m) => m.id));
    const ghosts = new Set<string>();
    for (const m of dayMoments) if (m.parentId && !ids.has(m.parentId)) ghosts.add(m.parentId);
    engine.setReplay(ids, ghosts);
    const pts = [...dayMoments, ...[...ghosts].map((g) => byId.get(g)).filter(Boolean)] as Moment[];
    if (pts.length) engine.fitTo(pts, isDesktop ? 120 : 50, 1.1, isDesktop ? 170 : 300);
    else {
      const c = dayRegionCenter(day);
      engine.flyTo(c.x, c.y, 0.6);
    }
    tRef.current = range.playStart;
    setDisplayT(range.playStart);
    engine.setReplayTime(range.playStart, false);
    setFinished(false);
    setPlaying(false);
    const auto = setTimeout(() => dayMoments.length && setPlaying(true), 1300);
    return () => clearTimeout(auto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, snapshotKey, dayMoments.length > 0]);

  useEffect(
    () => () => {
      engine.setReplay(null);
      const v = homeView(skyStore.getState().moments, engine.viewport);
      engine.flyTo(v.x, v.y, v.z, 2.2);
    },
    [engine],
  );

  useEffect(() => {
    if (paused) setPlaying(false);
  }, [paused]);

  // Playback clock
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const span = Math.max(60_000, range.playEnd - range.playStart);
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      tRef.current = Math.min(range.playEnd, tRef.current + (span / BASE_DURATION_S) * speed * dt);
      engine.setReplayTime(tRef.current, true);
      if (now - lastUi > 66) {
        lastUi = now;
        setDisplayT(tRef.current);
      }
      if (tRef.current >= range.playEnd) {
        setDisplayT(tRef.current);
        setPlaying(false);
        setTimeout(() => setFinished(true), 1400);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, range, engine]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.max(range.start, Math.min(range.end, t));
      tRef.current = clamped;
      setDisplayT(clamped);
      engine.setReplayTime(clamped, false);
      setFinished(false);
    },
    [engine, range],
  );

  const togglePlay = () => {
    if (!dayMoments.length) return;
    if (finished || tRef.current >= range.playEnd) {
      seek(range.playStart);
      setFinished(false);
    }
    setPlaying((p) => !p);
  };

  const revealed = dayMoments.filter((m) => m.createdAt <= displayT);
  const latest = revealed[revealed.length - 1];
  const rootsShown = revealed.filter((m) => !m.parentId).length;
  const echoesShown = revealed.length - rootsShown;
  const dayIdx = days.indexOf(day);
  const prevDay = dayIdx > 0 ? days[dayIdx - 1] : null;
  const nextDay = dayIdx >= 0 && dayIdx < days.length - 1 ? days[dayIdx + 1] : null;

  const bins = useMemo(() => {
    const b = new Array(24).fill(0) as number[];
    for (const m of dayMoments) b[Math.min(23, Math.floor((m.createdAt - range.start) / 3_600_000))]++;
    return b;
  }, [dayMoments, range.start]);
  const maxBin = Math.max(1, ...bins);
  const fullEnd = range.start + DAY_MS;
  const progress = (displayT - range.start) / DAY_MS;
  const nowFrac = day === today ? (Date.now() - range.start) / DAY_MS : 1;

  return (
    <>
      {/* Caption: the moment that just arrived */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[262px] z-20 flex justify-center px-6 md:bottom-[196px]">
        <AnimatePresence mode="wait">
          {latest && playing && (
            <motion.figure
              key={latest.id}
              initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -8, filter: 'blur(6px)' }}
              transition={{ duration: speed > 1 ? 0.25 : 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="sky-text max-w-[640px] text-center"
            >
              <figcaption className="mb-2 flex items-center justify-center gap-2 text-[11.5px] font-semibold tracking-wide text-mist">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: latest.color, boxShadow: `0 0 8px 2px ${latest.color}` }} />
                {clock(latest.createdAt)} · {latest.parentId ? `${latest.authorName} echoed` : latest.authorName}
              </figcaption>
              <blockquote className="line-clamp-3 font-display text-[22px] italic leading-snug text-ink text-glow md:text-[26px]">“{latest.text}”</blockquote>
            </motion.figure>
          )}
        </AnimatePresence>
      </div>

      {/* Control deck */}
      <motion.section
        aria-label="Daily replay controls"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 30 }}
        transition={{ type: 'spring', stiffness: 240, damping: 30 }}
        className="glass fixed inset-x-3 bottom-[96px] z-20 mx-auto max-w-[880px] rounded-[28px] px-4 pb-4 pt-3.5 md:inset-x-6 md:bottom-7 md:px-6"
      >
        <div className="flex items-center gap-3">
          <button
            onClick={() => prevDay !== null && setDay(prevDay)}
            disabled={prevDay === null}
            className="flex h-9 w-9 items-center justify-center rounded-full text-mist transition hover:bg-white/5 hover:text-ink disabled:opacity-25"
            aria-label="Previous day"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-0 flex-1 text-center md:flex-none md:text-left">
            <p className="label !text-[9.5px]">Daily Replay</p>
            <h1 className="truncate font-display text-[24px] leading-tight">
              {dayTitle(day, today)}
              <span className="ml-2 text-[15px] text-mist">{dayDate(day)}</span>
            </h1>
          </div>
          <button
            onClick={() => nextDay !== null && setDay(nextDay)}
            disabled={nextDay === null}
            className="flex h-9 w-9 items-center justify-center rounded-full text-mist transition hover:bg-white/5 hover:text-ink disabled:opacity-25"
            aria-label="Next day"
          >
            <ChevronRight size={18} />
          </button>
          <div className="ml-auto hidden items-center gap-5 text-[12px] text-mist md:flex">
            <Counter value={rootsShown} label={rootsShown === 1 ? 'moment' : 'moments'} color="#FFDFA0" />
            <Counter value={echoesShown} label={echoesShown === 1 ? 'echo' : 'echoes'} color="#B9D6FF" />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3 md:gap-4">
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={togglePlay}
            disabled={!dayMoments.length}
            aria-label={playing ? 'Pause replay' : 'Play replay'}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-void shadow-[0_0_30px_-6px_rgba(244,242,255,0.6)] transition hover:bg-white disabled:opacity-30"
          >
            {playing ? <PauseIcon size={18} /> : finished ? <ReplayRestartIcon size={18} strokeWidth={2} /> : <PlayIcon size={18} />}
          </motion.button>
          <span className="w-12 shrink-0 text-[12.5px] font-semibold tabular-nums text-ink">{clock(displayT)}</span>

          <div className="relative h-11 flex-1">
            {/* Hourly density */}
            <div className="pointer-events-none absolute inset-x-0 bottom-[14px] flex h-6 items-end gap-[2px]">
              {bins.map((b, i) => {
                const lit = (i + 1) / 24 <= progress + 1 / 24 && i / 24 <= progress;
                return (
                  <div
                    key={i}
                    className="flex-1 rounded-t-sm transition-colors duration-500"
                    style={{
                      height: `${b ? 18 + (b / maxBin) * 82 : 6}%`,
                      background: lit ? (b ? 'linear-gradient(to top, rgba(255,223,160,0.25), rgba(255,223,160,0.75))' : 'rgba(255,223,160,0.25)') : b ? 'rgba(164,169,204,0.22)' : 'rgba(164,169,204,0.08)',
                    }}
                  />
                );
              })}
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-[13px] h-px bg-white/10" />
            <div className="pointer-events-none absolute bottom-[13px] left-0 h-px bg-gold shadow-[0_0_8px_rgba(255,223,160,0.9)]" style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
            {nowFrac < 1 && (
              <div className="pointer-events-none absolute bottom-[6px] top-1 w-px bg-[#A6F0DA]/50" style={{ left: `${nowFrac * 100}%` }} title="Now" />
            )}
            <input
              type="range"
              className="timeline absolute inset-x-0 bottom-0"
              min={range.start}
              max={fullEnd}
              step={60_000}
              value={displayT}
              onChange={(e) => {
                setPlaying(false);
                seek(Number(e.target.value));
              }}
              aria-label="Replay timeline"
              aria-valuetext={clock(displayT)}
            />
            <div className="pointer-events-none absolute inset-x-0 -bottom-1.5 flex justify-between text-[9.5px] tabular-nums text-mist/60">
              <span>00:00</span>
              <span className="hidden sm:inline">06:00</span>
              <span>12:00</span>
              <span className="hidden sm:inline">18:00</span>
              <span>24:00</span>
            </div>
          </div>

          <div className="hidden shrink-0 rounded-full bg-void/40 p-0.5 sm:flex" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                aria-pressed={speed === s}
                className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold tabular-nums transition ${speed === s ? 'bg-white/10 text-ink' : 'text-mist hover:text-ink'}`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
      </motion.section>

      {!dayMoments.length && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="glass pointer-events-auto rounded-[32px]">
            <EmptyState
              title="A quiet sky"
              body="No one shared a moment on this day yet. Skies fill up as the day goes on."
              action={
                <button onClick={onRelease} className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-semibold text-void">
                  Be the first star
                </button>
              }
            />
          </div>
        </div>
      )}

      <AnimatePresence>
        {finished && (
          <Summary
            day={day}
            moments={dayMoments}
            onReplay={() => {
              setFinished(false);
              seek(range.playStart);
              setPlaying(true);
            }}
            onExplore={() => {
              navigate('explore');
              const c = dayRegionCenter(day);
              setTimeout(() => engine.flyTo(c.x, c.y, 0.55, 2), 150);
            }}
            onPrev={prevDay !== null ? () => setDay(prevDay) : undefined}
            onClose={() => setFinished(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}


function Counter({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <motion.span key={value} initial={{ opacity: 0.4, y: -3 }} animate={{ opacity: 1, y: 0 }} className="font-display text-[22px] leading-none tabular-nums" style={{ color, textShadow: `0 0 16px ${color}66` }}>
        {value}
      </motion.span>
      {label}
    </span>
  );
}

function Summary({ day, moments, onReplay, onExplore, onPrev, onClose }: { day: number; moments: Moment[]; onReplay: () => void; onExplore: () => void; onPrev?: () => void; onClose: () => void }) {
  const roots = moments.filter((m) => !m.parentId);
  const echoes = moments.length - roots.length;
  const counts = MOODS.map((m) => ({ ...m, count: moments.filter((x) => x.mood === m.id).length })).filter((m) => m.count);
  const top = [...counts].sort((a, b) => b.count - a.count)[0];
  const brightest = [...roots].sort((a, b) => totalReactions(b) - totalReactions(a))[0];
  const people = new Set(moments.map((m) => (m.anonymous ? m.id : m.authorId))).size;

  return (
    <motion.div className="fixed inset-0 z-40 flex items-center justify-center p-4 md:pb-[150px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-void/40" onClick={onClose} />
      <motion.div
        role="dialog"
        aria-label="Replay summary"
        initial={{ y: 30, scale: 0.95, filter: 'blur(10px)' }}
        animate={{ y: 0, scale: 1, filter: 'blur(0px)' }}
        exit={{ y: 20, scale: 0.97, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 26 }}
        className="glass relative w-full max-w-[480px] overflow-hidden rounded-[36px] px-7 pb-7 pt-9 text-center md:px-10"
      >
        <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,223,160,0.22),transparent_65%)] blur-2xl" />
        <p className="label relative">{dayDate(day)}</p>
        <h2 className="relative mt-2 font-display text-[40px] leading-none">{dayTitle(day)}’s sky</h2>
        <div className="relative mt-7 flex items-end justify-center gap-8">
          <div>
            <p className="font-display text-[64px] leading-none text-gold" style={{ textShadow: '0 0 40px rgba(255,223,160,0.5)' }}>
              {roots.length}
            </p>
            <p className="mt-1 text-[12.5px] text-mist">{roots.length === 1 ? 'moment' : 'moments'} of happiness</p>
          </div>
          <div>
            <p className="font-display text-[64px] leading-none text-starblue" style={{ textShadow: '0 0 40px rgba(185,214,255,0.5)' }}>
              {echoes}
            </p>
            <p className="mt-1 text-[12.5px] text-mist">echoes between strangers</p>
          </div>
        </div>
        <p className="relative mt-5 text-[13px] text-mist">Shared by {plural(people, 'stargazer')}.</p>

        {counts.length > 0 && (
          <div className="relative mt-6">
            <div className="flex h-1.5 overflow-hidden rounded-full">
              {counts.map((m) => (
                <motion.div key={m.id} initial={{ width: 0 }} animate={{ width: `${(m.count / moments.length) * 100}%` }} transition={{ duration: 1, delay: 0.3 }} style={{ background: m.color }} />
              ))}
            </div>
            {top && (
              <p className="mt-3 text-[13px] text-mist">
                Most felt: <span className="font-semibold" style={{ color: MOOD_MAP[top.id].color }}>{top.label}</span> · {MOOD_MAP[top.id].phrase}
              </p>
            )}
          </div>
        )}

        {brightest && (
          <figure className="relative mt-6 rounded-3xl bg-white/[0.03] px-5 py-4 text-left">
            <figcaption className="label !text-[9.5px]">Brightest star</figcaption>
            <blockquote className="mt-1.5 line-clamp-3 font-display text-[18px] leading-snug text-ink">“{brightest.text}”</blockquote>
          </figure>
        )}

        <div className="relative mt-7 flex flex-col gap-2 sm:flex-row">
          <button onClick={onReplay} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[13px] font-semibold text-void transition hover:bg-white">
            <ReplayRestartIcon size={15} strokeWidth={2} /> Watch again
          </button>
          <button onClick={onExplore} className="h-11 flex-1 rounded-full bg-white/[0.07] text-[13px] font-semibold text-ink transition hover:bg-white/[0.12]">
            Explore this sky
          </button>
        </div>
        {onPrev && (
          <button onClick={onPrev} className="relative mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-mist transition hover:text-ink">
            <ChevronLeft size={14} /> Replay the day before
          </button>
        )}
      </motion.div>
    </motion.div>
  );
}
