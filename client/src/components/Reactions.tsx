import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { REACTIONS, type Moment, type ReactionKind } from '@starfall/shared';
import { skyStore, useSky } from '../data/store';
import { useEngine } from '../sky/SkyContext';
import { REACTION_ICONS } from './icons';

/** Tiny motes that drift off a reaction button. */
function Burst({ color }: { color: string }) {
  return (
    <span className="pointer-events-none absolute inset-0">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 h-1 w-1 rounded-full"
            style={{ background: color, boxShadow: `0 0 6px 1px ${color}` }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * 22, y: Math.sin(a) * 22 - 8, opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
          />
        );
      })}
    </span>
  );
}

export function ReactionBar({ moment, compact = false }: { moment: Moment; compact?: boolean }) {
  const engine = useEngine();
  const mine = useSky((s) => s.myReactions[moment.id]);
  const [bursts, setBursts] = useState<Record<string, number>>({});

  const react = async (kind: ReactionKind, color: string) => {
    const willAdd = !(mine ?? []).includes(kind);
    if (willAdd) {
      engine.emitReaction(moment.id, kind, color);
      setBursts((b) => ({ ...b, [kind]: (b[kind] ?? 0) + 1 }));
    }
    await skyStore.toggleReaction(moment.id, kind);
  };

  return (
    <div className={`flex flex-wrap gap-1.5 ${compact ? '' : 'gap-2'}`} role="group" aria-label="React to this star">
      {REACTIONS.map((r) => {
        const Icon = REACTION_ICONS[r.id];
        const active = (mine ?? []).includes(r.id);
        const count = moment.reactions[r.id];
        return (
          <motion.button
            key={r.id}
            whileTap={{ scale: 0.92 }}
            onClick={() => react(r.id, r.color)}
            aria-pressed={active}
            title={r.label}
            className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold tabular-nums transition-all duration-300 ${
              active ? 'text-void' : 'bg-white/[0.04] text-mist hover:bg-white/[0.08] hover:text-ink'
            }`}
            style={
              active
                ? { background: r.color, boxShadow: `0 0 20px -4px ${r.color}, inset 0 1px 0 rgba(255,255,255,0.5)` }
                : { boxShadow: 'inset 0 0 0 1px rgba(185,214,255,0.07)' }
            }
          >
            <AnimatePresence>{bursts[r.id] ? <Burst key={bursts[r.id]} color={r.color} /> : null}</AnimatePresence>
            <Icon size={15} strokeWidth={1.7} />
            <span>{count > 0 ? count : compact ? '' : r.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
