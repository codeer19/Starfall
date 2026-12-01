import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HoverCard } from './components/HoverCard';
import { SkyLoader } from './components/Loader';
import { MobileNav, ReleaseButton } from './components/Nav';
import { ReleaseModal } from './components/ReleaseModal';
import { StoryPanel } from './components/StoryPanel';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { skyStore, useSky } from './data/store';
import { toast } from './data/toasts';
import { useRoute } from './lib/route';
import { useIsDesktop } from './lib/useMedia';
import { homeView } from './sky/camera';
import { SkyProvider, useEngine } from './sky/SkyContext';
import { useSkySync } from './sky/useSkySync';
import { EchoesView } from './views/EchoesView';
import { ExploreView } from './views/ExploreView';
import { ReplayView } from './views/ReplayView';
import { UniverseView } from './views/UniverseView';

export default function App() {
  return (
    <SkyProvider>
      <Starfall />
    </SkyProvider>
  );
}

function Starfall() {
  const engine = useEngine();
  const status = useSky((s) => s.status);
  const error = useSky((s) => s.error);
  const route = useRoute();
  const isDesktop = useIsDesktop();
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [visible, setVisible] = useState(0);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [minDelayDone, setMinDelayDone] = useState(false);
  const introDone = useRef(false);
  const unread = useSky((s) => s.notifications.filter((n) => !n.read).length);

  useEffect(() => {
    skyStore.init();
    const t = setTimeout(() => setMinDelayDone(true), 1500);
    return () => clearTimeout(t);
  }, []);

  const ready = status === 'ready' && minDelayDone;
  useSkySync(ready);

  // Opening shot: start wide, then drift down into tonight's sky.
  useEffect(() => {
    if (!ready || introDone.current) return;
    introDone.current = true;
    const v = homeView(skyStore.getState().moments, engine.viewport);
    engine.jumpTo(v.x - 260, v.y + 120, v.z * 0.42);
    engine.flyTo(v.x, v.y, v.z, 0.9);
  }, [ready, engine]);

  const select = useCallback((id: string | null) => setSelected(id), []);

  // Engine → React
  useEffect(() => {
    engine.callbacks.onSelect = (id) => setSelected(id);
    engine.callbacks.onHover = (id) => setHovered(id);
    engine.callbacks.onVisibleCount = setVisible;
    engine.callbacks.onLaunchComplete = (id) => {
      const m = skyStore.getState().byId.get(id);
      if (!m) return;
      if (m.parentId) {
        toast({ tone: 'echo', title: 'Your echo joined the constellation', body: 'A new line of light connects two moments.', color: m.color, action: { label: 'View', run: () => setSelected(id) } });
      } else {
        toast({ tone: 'star', title: 'Your star is now part of the sky', body: 'Anyone wandering by can find it, react, and echo it.', color: m.color, action: { label: 'Read it', run: () => setSelected(id) } });
      }
    };
  }, [engine]);

  // New echoes on your stars
  useEffect(
    () =>
      skyStore.onCreated((m, source) => {
        if (source !== 'remote' || !m.parentId) return;
        const s = skyStore.getState();
        const parent = s.byId.get(m.parentId);
        if (!parent || !skyStore.isMine(parent) || skyStore.isMine(m)) return;
        toast(
          { tone: 'echo', title: `${m.authorName} echoed your star`, body: `“${m.text}”`, color: m.color, action: { label: 'See it', run: () => setSelected(m.id) } },
          7000,
        );
      }),
    [],
  );

  // React → Engine: selection and camera focus
  useEffect(() => {
    engine.setSelected(selected);
    if (!selected) return;
    const vp = engine.viewport;
    if (isDesktop) engine.focusOn(selected, { offsetX: 210 });
    else engine.focusOn(selected, { offsetY: vp.h * 0.27 });
  }, [selected, engine, isDesktop]);

  useEffect(() => {
    setSelected(null);
    engine.setAmbientDim(route === 'echoes' || route === 'universe' ? 0.18 : 0);
  }, [route, engine]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && ready) setReleaseOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);

  const openRelease = useCallback(() => {
    setSelected(null);
    setReleaseOpen(true);
  }, []);
  const closeRelease = useCallback(() => setReleaseOpen(false), []);
  const closePanel = useCallback(() => setSelected(null), []);

  const sidePanel = route === 'echoes' || route === 'universe';

  return (
    <>
      <AnimatePresence>{!ready && <SkyLoader key="loader" error={error} onRetry={() => skyStore.retry()} />}</AnimatePresence>

      {ready && (
        <>
          <TopBar route={route} visibleCount={visible} onOpenMoment={select} />

          <AnimatePresence mode="wait">
            {route === 'explore' && <ExploreView key="explore" onSelect={select} panelOpen={!!selected} />}
            {route === 'echoes' && <EchoesView key="echoes" onOpen={select} onRelease={openRelease} />}
            {route === 'universe' && <UniverseView key="universe" onOpen={select} onRelease={openRelease} />}
            {route === 'replay' && <ReplayView key="replay" paused={!!selected} onRelease={openRelease} />}
          </AnimatePresence>

          <HoverCard id={hovered && hovered !== selected ? hovered : null} />

          {route !== 'replay' && (
            <motion.div
              className="fixed bottom-7 z-20 hidden -translate-x-1/2 md:block"
              style={{ left: sidePanel ? 'calc(454px + (100vw - 454px) / 2)' : '50%' }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: releaseOpen ? 0 : 1, y: 0, scale: releaseOpen ? 0.8 : 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.3 }}
            >
              <ReleaseButton onClick={openRelease} />
            </motion.div>
          )}

          <MobileNav route={route} onRelease={openRelease} echoBadge={unread} />

          <a
            href="https://www.eso.org/public/images/eso0932a/"
            target="_blank"
            rel="noreferrer"
            className="sky-text fixed bottom-2 right-6 z-10 hidden text-[9.5px] tracking-wide text-mist/45 transition hover:text-mist md:block"
          >
            Milky Way photograph: ESO/S. Brunier · CC BY 4.0
          </a>

          <StoryPanel id={selected} onClose={closePanel} onSelect={select} />
          <ReleaseModal open={releaseOpen} onClose={closeRelease} />
        </>
      )}
      <Toasts />
    </>
  );
}
