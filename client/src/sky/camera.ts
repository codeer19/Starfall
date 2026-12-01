import type { Moment } from '@starfall/shared';

/** Where the sky opens: centred on the most recent original moments. */
export function homeView(moments: Moment[], viewport: { w: number; h: number }) {
  const roots = moments.filter((m) => !m.parentId).sort((a, b) => b.createdAt - a.createdAt).slice(0, 10);
  if (!roots.length) return { x: 0, y: 0, z: 0.9 };
  const pts = moments.filter((m) => roots.some((r) => r.id === m.id || r.id === m.rootId));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const z = Math.min(1.15, Math.max(0.45, Math.min((viewport.w - 160) / (maxX - minX + 1), (viewport.h - 260) / (maxY - minY + 1))));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z };
}
