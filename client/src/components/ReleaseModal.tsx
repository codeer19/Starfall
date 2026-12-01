import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_MOMENT_LENGTH, MOOD_MAP, MOODS, STAR_COLORS, type Moment, type Mood } from '@starfall/shared';
import { skyStore, useSky } from '../data/store';
import { toast } from '../data/toasts';
import { useEngine } from '../sky/SkyContext';
import { toEngineStar } from '../sky/useSkySync';
import { CheckIcon, CloseIcon, EyeOffIcon, GlobeIcon, MOOD_GLYPHS } from './icons';
import { StarPreview } from './StarPreview';

const PROMPTS = [
  'The barista drew a tiny star on my cup…',
  'My friend called just to hear my voice…',
  'I finally finished the thing I kept putting off…',
  'The sunset turned the whole street gold…',
  'Someone held the door and smiled…',
];

export function ReleaseModal({ open, onClose, onReleased }: { open: boolean; onClose: () => void; onReleased?: (m: Moment) => void }) {
  return <AnimatePresence>{open && <ReleasePortal onClose={onClose} onReleased={onReleased} />}</AnimatePresence>;
}

function ReleasePortal({ onClose, onReleased }: { onClose: () => void; onReleased?: (m: Moment) => void }) {
  const engine = useEngine();
  const user = useSky((s) => s.user);
  const [text, setText] = useState('');
  const [mood, setMood] = useState<Mood>('happy');
  const [color, setColor] = useState(MOOD_MAP.happy.color);
  const [colorTouched, setColorTouched] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const placeholder = useMemo(() => PROMPTS[Math.floor(Math.random() * PROMPTS.length)], []);

  const length = text.trim().length;
  const valid = length >= 2 && text.length <= MAX_MOMENT_LENGTH;

  useEffect(() => {
    const t = setTimeout(() => textRef.current?.focus(), 350);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    engine.setInteractive(false);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', esc);
      engine.setInteractive(true);
    };
  }, [onClose, engine]);

  const pickMood = (m: Mood) => {
    setMood(m);
    if (!colorTouched) setColor(MOOD_MAP[m].color);
  };

  const release = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const rect = previewRef.current?.getBoundingClientRect();
    const from = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 };
    try {
      const m = await skyStore.create({ text, mood, color, anonymous, parentId: null }, (created) =>
        engine.launch(toEngineStar(created), from),
      );
      setReleasing(true);
      onReleased?.(m);
      // Let the "releasing" exit variant render before unmounting.
      requestAnimationFrame(() => onClose());
    } catch (err) {
      setBusy(false);
      toast({ tone: 'error', title: 'Your star could not launch', body: (err as Error).message });
    }
  };

  const ratio = text.length / MAX_MOMENT_LENGTH;
  const over = text.length > MAX_MOMENT_LENGTH;

  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="release-title">
      <motion.div
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(32,23,71,0.55),rgba(8,11,29,0.82)_70%)] backdrop-blur-[3px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: releasing ? 0.5 : 0.3 } }}
        onClick={onClose}
      />
      <motion.div
        className="glass relative mx-0 flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-[34px] sm:mx-4 sm:w-[560px] sm:rounded-[36px]"
        style={{ transformOrigin: '50% 92px' }}
        initial={{ opacity: 0, y: 40, scale: 0.94, filter: 'blur(12px)' }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
        exit={
          releasing
            ? { opacity: 0, scale: 0.04, filter: 'blur(14px)', transition: { duration: 0.6, ease: [0.6, 0, 0.4, 1] } }
            : { opacity: 0, y: 30, scale: 0.97, filter: 'blur(8px)', transition: { duration: 0.28 } }
        }
        transition={{ type: 'spring', stiffness: 240, damping: 28 }}
      >
        {/* Atmosphere inside the portal */}
        <motion.div
          className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[520px] -translate-x-1/2 rounded-full blur-3xl"
          animate={{ background: `radial-gradient(circle, ${color}30, transparent 65%)` }}
          transition={{ duration: 0.6 }}
        />
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.05] text-mist transition hover:bg-white/10 hover:text-ink"
        >
          <CloseIcon size={16} />
        </button>

        <div className="scroll-quiet relative overflow-y-auto px-6 pb-6 pt-7 sm:px-9 sm:pb-8">
          <div className="flex flex-col items-center text-center">
            <div ref={previewRef}>
              <StarPreview color={color} size={104} intensity={1 + Math.min(1, length / 120) * 0.08} />
            </div>
            <h2 id="release-title" className="mt-3 font-display text-[34px] leading-tight sm:text-[40px]">
              What made you smile today?
            </h2>
            <p className="mt-1.5 text-[13.5px] text-mist">Every small moment becomes a star someone else can find.</p>
          </div>

          <div className="relative mt-7">
            <textarea
              ref={textRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_MOMENT_LENGTH + 40))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) release();
              }}
              rows={4}
              placeholder={placeholder}
              aria-label="Your moment"
              aria-describedby="release-count"
              className="field block resize-none px-5 py-4 pb-9 text-[16px] leading-relaxed"
            />
            <div id="release-count" className="pointer-events-none absolute bottom-3 right-4 flex items-center gap-2 text-[11.5px] tabular-nums">
              <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden>
                <circle cx="10" cy="10" r="8" fill="none" stroke="rgba(164,169,204,0.18)" strokeWidth="2" />
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  fill="none"
                  stroke={over ? '#FF91C8' : color}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.min(1, ratio) * 50.3} 50.3`}
                  transform="rotate(-90 10 10)"
                />
              </svg>
              <span className={over ? 'text-rose' : 'text-mist/80'}>
                {text.length}/{MAX_MOMENT_LENGTH}
              </span>
            </div>
          </div>

          <fieldset className="mt-6">
            <legend className="label mb-2.5">Mood</legend>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((m) => {
                const Glyph = MOOD_GLYPHS[m.id];
                const active = m.id === mood;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => pickMood(m.id)}
                    aria-pressed={active}
                    className="relative flex items-center gap-2 rounded-full py-2 pl-3 pr-4 text-[13px] font-semibold transition-colors duration-300"
                    style={{
                      color: active ? m.color : '#A4A9CC',
                      background: active ? `${m.color}17` : 'rgba(255,255,255,0.03)',
                      boxShadow: active ? `inset 0 0 0 1px ${m.color}55, 0 0 22px -8px ${m.color}` : 'inset 0 0 0 1px rgba(185,214,255,0.06)',
                    }}
                  >
                    <Glyph size={16} strokeWidth={1.7} />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-6 grid gap-6 sm:grid-cols-[1fr_auto]">
            <fieldset>
              <legend className="label mb-2.5">Star colour</legend>
              <div className="flex flex-wrap items-center gap-2.5">
                {STAR_COLORS.map((c) => {
                  const active = c.color === color;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setColor(c.color);
                        setColorTouched(true);
                      }}
                      aria-label={c.label}
                      aria-pressed={active}
                      title={c.label}
                      className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-300 hover:scale-110"
                    >
                      <span
                        className="absolute inset-1 rounded-full"
                        style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${c.color} 45%, ${c.color}aa)`, boxShadow: `0 0 ${active ? 16 : 8}px ${active ? 2 : 0}px ${c.color}${active ? 'aa' : '55'}` }}
                      />
                      {active && <motion.span layoutId="swatch-ring" className="absolute -inset-0.5 rounded-full" style={{ boxShadow: `inset 0 0 0 1.5px ${c.color}` }} />}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="label mb-2.5">Shown as</legend>
              <div className="relative flex rounded-full bg-void/40 p-1 shadow-[inset_0_0_0_1px_rgba(185,214,255,0.07)]">
                {[
                  { id: false, label: user.name, Icon: GlobeIcon },
                  { id: true, label: 'Anonymous', Icon: EyeOffIcon },
                ].map((o) => {
                  const active = anonymous === o.id;
                  return (
                    <button
                      key={String(o.id)}
                      type="button"
                      onClick={() => setAnonymous(o.id)}
                      aria-pressed={active}
                      className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${active ? 'text-ink' : 'text-mist hover:text-ink'}`}
                    >
                      {active && <motion.span layoutId="vis-pill" className="absolute inset-0 rounded-full bg-white/10" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                      <o.Icon size={14} className="relative" />
                      <span className="relative max-w-[110px] truncate">{o.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <div className="mt-8 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-[11.5px] text-mist/70 sm:text-left">
              <kbd className="font-sans">Ctrl</kbd> + <kbd className="font-sans">Enter</kbd> to release
            </p>
            <motion.button
              type="button"
              onClick={release}
              disabled={!valid || busy}
              whileHover={valid ? { scale: 1.02 } : undefined}
              whileTap={valid ? { scale: 0.98 } : undefined}
              className="group relative flex h-12 items-center justify-center gap-2.5 overflow-hidden rounded-full px-7 text-[14px] font-semibold text-void transition-opacity disabled:opacity-35"
              style={{ background: `linear-gradient(120deg, #ffffff, ${color} 60%, #FFC9E4)`, boxShadow: valid ? `0 10px 36px -10px ${color}` : 'none' }}
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/60 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              {busy ? <CheckIcon size={16} className="relative" /> : <SparkGlyph />}
              <span className="relative">{busy ? 'Releasing…' : 'Release into the sky'}</span>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function SparkGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" className="relative" aria-hidden>
      <path d="M12 2.5l2 7.5 7.5 2-7.5 2-2 7.5-2-7.5-7.5-2 7.5-2z" fill="currentColor" />
    </svg>
  );
}
