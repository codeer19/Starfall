import { motion } from 'framer-motion';
import { useId, useMemo } from 'react';
import type { Moment } from '@starfall/shared';

interface Props {
  stars: Moment[];
  height?: number;
  activeId?: string | null;
  onPick?: (id: string) => void;
  /** Connect stars in time order instead of by parent (used for a personal constellation). */
  chronological?: boolean;
  animate?: boolean;
}

/** An SVG rendering of a constellation, normalised to fit its box. */
export function ConstellationGraph({ stars, height = 150, activeId, onPick, chronological = false, animate = true }: Props) {
  const gid = useId().replace(/:/g, '');
  const width = 320;
  const pad = 22;

  const layout = useMemo(() => {
    if (!stars.length) return { pts: new Map<string, { x: number; y: number }>(), edges: [] as [string, string][] };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of stars) {
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x);
      maxY = Math.max(maxY, s.y);
    }
    const rawW = maxX - minX;
    const rawH = maxY - minY;
    // A minimum extent keeps two-star constellations from stretching into a line.
    const bw = Math.max(rawW, 90);
    const bh = Math.max(rawH, 90);
    const scale = Math.min((width - pad * 2) / bw, (height - pad * 2) / bh);
    const ox = (width - rawW * scale) / 2;
    const oy = (height - rawH * scale) / 2;
    const pts = new Map(stars.map((s) => [s.id, { x: ox + (s.x - minX) * scale, y: oy + (s.y - minY) * scale }]));
    const edges: [string, string][] = [];
    if (chronological) {
      const sorted = [...stars].sort((a, b) => a.createdAt - b.createdAt);
      for (let i = 1; i < sorted.length; i++) edges.push([sorted[i - 1].id, sorted[i].id]);
    } else {
      for (const s of stars) if (s.parentId && pts.has(s.parentId)) edges.push([s.parentId, s.id]);
    }
    return { pts, edges };
  }, [stars, height, chronological]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full overflow-visible" role="img" aria-label={`Constellation of ${stars.length} stars`}>
      <defs>
        {stars.map((s) => (
          <radialGradient key={s.id} id={`${gid}-${s.id}`}>
            <stop offset="0" stopColor="#fff" />
            <stop offset=".22" stopColor={s.color} stopOpacity=".85" />
            <stop offset="1" stopColor={s.color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      {layout.edges.map(([a, b], i) => {
        const p = layout.pts.get(a)!;
        const q = layout.pts.get(b)!;
        const highlighted = activeId === a || activeId === b;
        return (
          <motion.line
            key={a + b}
            x1={p.x}
            y1={p.y}
            x2={q.x}
            y2={q.y}
            stroke={stars.find((s) => s.id === b)?.color ?? '#B9D6FF'}
            strokeOpacity={highlighted ? 0.75 : 0.38}
            strokeWidth={highlighted ? 1.2 : 0.9}
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
          />
        );
      })}
      {stars.map((s, i) => {
        const p = layout.pts.get(s.id)!;
        const root = !s.parentId || chronological;
        const active = s.id === activeId;
        const r = root ? 13 : 8.5;
        return (
          <motion.g
            key={s.id}
            initial={animate ? { opacity: 0, scale: 0.4 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: `${p.x}px ${p.y}px`, cursor: onPick ? 'pointer' : undefined }}
            onClick={onPick ? () => onPick(s.id) : undefined}
          >
            {onPick && <circle cx={p.x} cy={p.y} r={16} fill="transparent" />}
            <circle cx={p.x} cy={p.y} r={active ? r * 1.6 : r} fill={`url(#${gid}-${s.id})`} />
            <circle cx={p.x} cy={p.y} r={root ? 2 : 1.3} fill="#fff" />
            {active && (
              <motion.circle
                cx={p.x}
                cy={p.y}
                r={r}
                fill="none"
                stroke={s.color}
                strokeOpacity=".7"
                animate={{ r: [r * 0.9, r * 1.9], opacity: [0.8, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
              />
            )}
          </motion.g>
        );
      })}
    </svg>
  );
}
