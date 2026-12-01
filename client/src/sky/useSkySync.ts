import { useEffect, useMemo } from 'react';
import { DAY_REGION_HEIGHT, dayNumber, dayRegionCenter, type Moment } from '@starfall/shared';
import type { EngineStar } from '../engine/SkyEngine';
import { skyStore, totalReactions, useSky } from '../data/store';
import { dayDate, dayTitle } from '../lib/format';
import { useEngine } from './SkyContext';

/** Mirrors application state into the renderer. Rendering never reads React state directly. */
export function useSkySync(enabled: boolean) {
  const engine = useEngine();
  const moments = useSky((s) => s.moments);
  const userId = useSky((s) => s.user.id);
  const mineIds = useSky((s) => s.mineIds);

  const stars = useMemo(() => toEngineStars(moments, skyStore.isMine), [moments, userId, mineIds]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled) return;
    engine.setStars(stars, { animateNew: true });
  }, [engine, stars, enabled]);

  useEffect(() => {
    const days = new Set(moments.filter((m) => !m.parentId).map((m) => dayNumber(m.createdAt)));
    const today = dayNumber(Date.now());
    engine.setDayMarkers(
      [...days].map((d) => {
        const c = dayRegionCenter(d);
        return { x: c.x, y: -DAY_REGION_HEIGHT / 2 - 70, title: dayTitle(d, today), subtitle: dayDate(d) };
      }),
    );
  }, [engine, moments]);
}

export function toEngineStars(moments: Moment[], isMine: (m: Moment) => boolean): EngineStar[] {
  const descendants = new Map<string, number>();
  for (const m of moments) if (m.rootId) descendants.set(m.rootId, (descendants.get(m.rootId) ?? 0) + 1);
  return moments.map((m) => ({
    id: m.id,
    x: m.x,
    y: m.y,
    color: m.color,
    createdAt: m.createdAt,
    parentId: m.parentId,
    rootId: m.rootId,
    echoCount: descendants.get(m.id) ?? 0,
    reactionTotal: totalReactions(m),
    mine: isMine(m),
    mood: m.mood,
  }));
}

export const toEngineStar = (m: Moment): EngineStar => ({ ...toEngineStars([m], () => true)[0] });
