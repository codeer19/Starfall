import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_ECHO_LENGTH, MOOD_MAP, MOODS, type Moment, type Mood } from '@starfall/shared';
import { constellationOf, skyStore, useSky } from '../data/store';
import { toast } from '../data/toasts';
import { clock, plural, relativeTime } from '../lib/format';
import { useIsDesktop } from '../lib/useMedia';
import { useEngine } from '../sky/SkyContext';
import { toEngineStar } from '../sky/useSkySync';
import { Avatar } from './Avatar';
import { ConstellationGraph } from './ConstellationGraph';
import { CloseIcon, EchoIcon, EyeOffIcon, MOOD_GLYPHS } from './icons';
import { ReactionBar } from './Reactions';

export function StoryPanel({ id, onClose, onSelect }: { id: string | null; onClose: () => void; onSelect: (id: string) => void }) {
  const isDesktop = useIsDesktop();
  const moment = useSky((s) => (id ? s.byId.get(id) : undefined));
  const dragControls = useDragControls();

  useEffect(() => {
    if (!id) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(document.activeElement instanceof HTMLTextAreaElement)) onClose();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [id, onClose]);

  return (
    <AnimatePresence>
      {moment && (
        <motion.aside
          key="story"
          aria-label="Story of this star"
          className={
            isDesktop
              ? 'glass fixed bottom-6 right-6 top-24 z-40 flex w-[408px] flex-col overflow-hidden rounded-[32px]'
              : 'glass fixed inset-x-0 bottom-0 z-40 flex max-h-[78vh] flex-col overflow-hidden rounded-t-[30px] pb-[env(safe-area-inset-bottom)]'
          }
          initial={isDesktop ? { opacity: 0, x: 40, scale: 0.96, filter: 'blur(10px)' } : { y: '100%' }}
          animate={isDesktop ? { opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' } : { y: 0 }}
          exit={isDesktop ? { opacity: 0, x: 30, scale: 0.97, filter: 'blur(8px)' } : { y: '100%' }}
          transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          drag={isDesktop ? false : 'y'}
          dragListener={false}
          dragControls={dragControls}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          onDragEnd={(_: unknown, info: PanInfo) => {
            if (info.offset.y > 110 || info.velocity.y > 600) onClose();
          }}
        >
          <PanelGlow color={moment.color} />
          {!isDesktop && (
            <div className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2.5" onPointerDown={(e) => dragControls.start(e)}>
              <div className="h-1 w-10 rounded-full bg-white/20" />
            </div>
          )}
          <button
            onClick={onClose}
            aria-label="Close story"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.05] text-mist transition hover:bg-white/10 hover:text-ink"
          >
            <CloseIcon size={16} />
          </button>
          <div className="scroll-quiet relative flex-1 overflow-y-auto overscroll-contain">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={moment.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              >
                <StoryBody moment={moment} onSelect={onSelect} />
              </motion.div>
            </AnimatePresence>
          </div>
          <EchoComposer parent={moment} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function PanelGlow({ color }: { color: string }) {
  return (
    <motion.div
      className="pointer-events-none absolute -left-24 -top-28 h-72 w-72 rounded-full blur-3xl"
      animate={{ background: `radial-gradient(circle, ${color}33, transparent 65%)` }}
      transition={{ duration: 0.8 }}
    />
  );
}

function MoodTag({ mood }: { mood: Mood }) {
  const info = MOOD_MAP[mood];
  const Glyph = MOOD_GLYPHS[mood];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full py-1 pl-2 pr-3 text-[11.5px] font-semibold" style={{ color: info.color, background: `${info.color}14`, boxShadow: `inset 0 0 0 1px ${info.color}26` }}>
      <Glyph size={14} strokeWidth={1.7} />
      {info.label}
    </span>
  );
}

function StoryBody({ moment, onSelect }: { moment: Moment; onSelect: (id: string) => void }) {
  const state = useSky((s) => s);
  const parent = moment.parentId ? state.byId.get(moment.parentId) : undefined;
  const rootId = moment.rootId ?? moment.id;
  const constellation = useMemo(() => constellationOf(state, rootId), [state, rootId]);
  const children = state.children.get(moment.id) ?? [];
  const isEcho = !!moment.parentId;
  const isMine = skyStore.isMine(moment);
  const long = moment.text.length > 150;

  return (
    <div className="px-6 pb-6 pt-6 md:px-7 md:pt-7">
      <div className="flex flex-wrap items-center gap-2 pr-10">
        <MoodTag mood={moment.mood} />
        {isEcho && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-2.5 py-1 text-[11.5px] font-semibold text-starblue">
            <EchoIcon size={13} /> Echo
          </span>
        )}
        {isMine && <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11.5px] font-semibold text-gold">Your star</span>}
      </div>

      {parent && (
        <button
          onClick={() => onSelect(parent.id)}
          className="group mt-5 flex w-full items-start gap-3 rounded-2xl bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06]"
        >
          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: parent.color, boxShadow: `0 0 8px 2px ${parent.color}` }} />
          <span className="min-w-0">
            <span className="label block !text-[9.5px]">In reply to {parent.authorName}</span>
            <span className="mt-1 line-clamp-2 block text-[13px] leading-snug text-mist transition group-hover:text-ink">{parent.text}</span>
          </span>
        </button>
      )}

      <blockquote
        className={`mt-5 font-display leading-[1.22] text-ink text-glow ${isEcho ? 'text-[23px]' : long ? 'text-[25px]' : 'text-[30px]'}`}
      >
        {moment.text}
      </blockquote>

      <div className="mt-6 flex items-center gap-3">
        <Avatar name={moment.authorName} anonymous={moment.anonymous} color={moment.color} />
        <div className="min-w-0 text-[12.5px] leading-tight">
          <p className="truncate font-semibold text-ink">{moment.authorName}</p>
          <p className="mt-0.5 text-mist">
            {relativeTime(moment.createdAt)} · {clock(moment.createdAt)}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <ReactionBar moment={moment} />
      </div>

      <div className="my-7 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

      <section aria-label="Constellation">
        <div className="flex items-baseline justify-between">
          <h3 className="label">Constellation</h3>
          <span className="text-[11.5px] text-mist">{plural(constellation.length - 1, 'echo', 'echoes')}</span>
        </div>
        {constellation.length > 1 ? (
          <div className="mt-3 rounded-3xl bg-void/30 px-2 py-1">
            <ConstellationGraph stars={constellation} activeId={moment.id} onPick={onSelect} height={140} />
          </div>
        ) : (
          <p className="mt-3 text-[13px] leading-relaxed text-mist">
            No echoes yet. If this moment reminds you of one of your own, send an echo and start a constellation.
          </p>
        )}
        {children.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {children.map((c) => (
              <li key={c.id}>
                <button onClick={() => onSelect(c.id)} className="group flex w-full gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/[0.04]">
                  <span className="relative mt-[7px] flex h-2 w-2 shrink-0">
                    <span className="absolute inset-0 rounded-full" style={{ background: c.color, boxShadow: `0 0 8px 2px ${c.color}` }} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] leading-snug text-ink/90">{c.text}</span>
                    <span className="mt-1 block text-[11.5px] text-mist">
                      {c.authorName} · {relativeTime(c.createdAt)}
                      {(state.children.get(c.id)?.length ?? 0) > 0 && ` · ${plural(state.children.get(c.id)!.length, 'reply', 'replies')}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function EchoComposer({ parent }: { parent: Moment }) {
  const engine = useEngine();
  const [text, setText] = useState('');
  const [mood, setMood] = useState<Mood>(parent.mood);
  const [anonymous, setAnonymous] = useState(false);
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const sendRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setText('');
    setMood(parent.mood);
  }, [parent.id, parent.mood]);

  const remaining = MAX_ECHO_LENGTH - text.length;
  const valid = text.trim().length >= 2 && remaining >= 0;
  const expanded = focused || text.length > 0;

  const send = async () => {
    if (!valid || sending) return;
    setSending(true);
    const rect = sendRef.current?.getBoundingClientRect();
    const from = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: innerWidth / 2, y: innerHeight - 80 };
    try {
      // The confirmation toast appears when the echo lands (see App's onLaunchComplete).
      await skyStore.create({ text, mood, color: MOOD_MAP[mood].color, anonymous, parentId: parent.id }, (created) =>
        engine.launch(toEngineStar(created), from),
      );
      setText('');
      setFocused(false);
      (document.activeElement as HTMLElement | null)?.blur();
    } catch (err) {
      toast({ tone: 'error', title: 'The echo could not reach the sky', body: (err as Error).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="relative shrink-0 border-t border-white/[0.06] bg-void/30 px-4 py-4 md:px-5">
      <div className="field flex flex-col !rounded-[22px] p-1.5" onFocus={() => setFocused(true)}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_ECHO_LENGTH + 20))}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
          }}
          rows={expanded ? 3 : 1}
          placeholder="Echo this moment with one of your own…"
          aria-label="Write an echo"
          className="w-full resize-none bg-transparent px-3 py-2 text-[14px] leading-relaxed text-ink outline-none placeholder:text-mist/60"
        />
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
              onMouseDown={(e) => e.preventDefault()}
            >
              <div className="flex items-center gap-1 px-2 pb-1 pt-1">
                {MOODS.map((m) => {
                  const Glyph = MOOD_GLYPHS[m.id];
                  const active = m.id === mood;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMood(m.id)}
                      title={m.label}
                      aria-label={m.label}
                      aria-pressed={active}
                      className="flex h-8 w-8 items-center justify-center rounded-full transition"
                      style={{ color: active ? m.color : '#A4A9CC', background: active ? `${m.color}1c` : 'transparent' }}
                    >
                      <Glyph size={16} strokeWidth={1.7} />
                    </button>
                  );
                })}
                <span className="mx-1 h-4 w-px bg-white/10" />
                <button
                  onClick={() => setAnonymous((a) => !a)}
                  aria-pressed={anonymous}
                  title={anonymous ? 'Sending anonymously' : 'Send anonymously'}
                  className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold transition ${anonymous ? 'bg-white/10 text-ink' : 'text-mist hover:text-ink'}`}
                >
                  <EyeOffIcon size={14} /> Anon
                </button>
                <span className={`ml-auto pr-1 text-[11px] tabular-nums ${remaining < 20 ? 'text-rose' : 'text-mist/70'}`}>{remaining}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden" onMouseDown={(e) => e.preventDefault()}>
            <button
              ref={sendRef}
              onClick={send}
              disabled={!valid || sending}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-starblue text-[13.5px] font-semibold text-void shadow-[0_8px_28px_-8px_rgba(185,214,255,0.7)] transition enabled:hover:bg-white disabled:opacity-40"
            >
              <EchoIcon size={16} strokeWidth={1.8} />
              {sending ? 'Sending…' : 'Send echo into the sky'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
