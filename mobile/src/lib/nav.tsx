/**
 * App navigation: a native-style screen stack. Screens slide in from the right, the screen below
 * shifts left and dims, swiping from the left edge goes back, and the Android back button closes
 * sheets first, then screens, then switches to the first tab, then leaves the app.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AnimatePresence, motion, useMotionValue, animate, type PanInfo } from 'framer-motion';
import { haptic, isNative } from './env';

export type Params = Record<string, any>;
export interface Route {
  key: string;
  name: string;
  params: Params;
}

interface NavApi {
  stack: Route[];
  push: (name: string, params?: Params) => void;
  replace: (name: string, params?: Params) => void;
  pop: () => void;
  popToRoot: () => void;
  canGoBack: boolean;
  tab: string;
  setTab: (t: string) => void;
}

const NavCtx = createContext<NavApi | null>(null);
const RouteCtx = createContext<{ route: Route; isTop: boolean; depth: number } | null>(null);

let counter = 0;
const mk = (name: string, params: Params = {}): Route => ({ key: `${name}-${++counter}`, name, params });

// ---------- back-button handlers (sheets register here so Back closes them first) ----------
const backHandlers: (() => boolean)[] = [];
export function useBackHandler(handler: () => void, active: boolean) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const fn = () => {
      ref.current();
      return true;
    };
    backHandlers.push(fn);
    return () => {
      const i = backHandlers.lastIndexOf(fn);
      if (i >= 0) backHandlers.splice(i, 1);
    };
  }, [active]);
}

export function NavProvider({ screens, rootName, initialTab, children }: { screens: Record<string, ComponentType<{ params: Params }>>; rootName: string; initialTab: string; children?: ReactNode }) {
  const [stack, setStack] = useState<Route[]>(() => [mk(rootName)]);
  const [tab, setTabState] = useState(initialTab);
  const busy = useRef(false);

  const guard = (fn: () => void) => {
    if (busy.current) return;
    busy.current = true;
    fn();
    setTimeout(() => (busy.current = false), 320);
  };

  const push = useCallback((name: string, params?: Params) => guard(() => setStack((s) => [...s, mk(name, params)])), []);
  const replace = useCallback((name: string, params?: Params) => setStack((s) => [...s.slice(0, -1), mk(name, params)]), []);
  const pop = useCallback(() => guard(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))), []);
  const popToRoot = useCallback(() => setStack((s) => s.slice(0, 1)), []);
  const setTab = useCallback((t: string) => {
    setTabState((cur) => {
      if (cur !== t) haptic('light');
      return t;
    });
  }, []);

  // Android hardware back button
  const state = useRef({ stack, tab, initialTab });
  state.current = { stack, tab, initialTab };
  useEffect(() => {
    if (!isNative) return;
    let remove: (() => void) | undefined;
    import('@capacitor/app').then(({ App }) => {
      App.addListener('backButton', () => {
        const h = backHandlers[backHandlers.length - 1];
        if (h && h()) return;
        const s = state.current;
        if (s.stack.length > 1) setStack((st) => st.slice(0, -1));
        else if (s.tab !== s.initialTab) setTabState(s.initialTab);
        else App.minimizeApp().catch(() => App.exitApp());
      }).then((l) => (remove = () => l.remove()));
    });
    return () => remove?.();
  }, []);

  const api = useMemo<NavApi>(() => ({ stack, push, replace, pop, popToRoot, canGoBack: stack.length > 1, tab, setTab }), [stack, push, replace, pop, popToRoot, tab, setTab]);

  return (
    <NavCtx.Provider value={api}>
      <div className="relative h-full w-full overflow-hidden bg-white">
        <AnimatePresence initial={false}>
          {stack.map((r, i) => {
            const Screen = screens[r.name] || (() => <div className="p-10 text-center">Unknown screen: {r.name}</div>);
            return (
              <Layer key={r.key} route={r} depth={i} isTop={i === stack.length - 1} onSwipeBack={pop}>
                <Screen params={r.params} />
              </Layer>
            );
          })}
        </AnimatePresence>
        {children}
      </div>
    </NavCtx.Provider>
  );
}

function Layer({ route, depth, isTop, onSwipeBack, children }: { route: Route; depth: number; isTop: boolean; onSwipeBack: () => void; children: ReactNode }) {
  const dragX = useMotionValue(0);
  const root = depth === 0;
  const onEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 110 || info.velocity.x > 600) {
      haptic('light');
      onSwipeBack();
    } else animate(dragX, 0, { type: 'spring', stiffness: 500, damping: 40 });
  };
  const value = useMemo(() => ({ route, isTop, depth }), [route, isTop, depth]);
  return (
    <motion.div
      className="absolute inset-0 bg-white"
      style={{ zIndex: depth + 1, boxShadow: root ? undefined : '-12px 0 30px -12px rgba(10,18,64,.25)' }}
      initial={root ? false : { x: '100%' }}
      animate={{ x: isTop ? '0%' : '-26%' }}
      exit={{ x: '100%', transition: { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.3 } }}
      transition={{ type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.34 }}
      aria-hidden={!isTop}
    >
      <motion.div className="absolute inset-0" style={{ x: dragX }}>
        <RouteCtx.Provider value={value}>{children}</RouteCtx.Provider>
      </motion.div>
      {!isTop && <motion.div className="absolute inset-0 bg-navy" initial={{ opacity: 0 }} animate={{ opacity: 0.12 }} exit={{ opacity: 0 }} />}
      {!root && isTop && (
        <motion.div
          className="absolute inset-y-0 left-0 z-50 w-5"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{ left: 0, right: 1 }}
          dragMomentum={false}
          onDrag={(_, info) => dragX.set(Math.max(0, info.offset.x))}
          onDragEnd={onEnd}
          style={{ touchAction: 'pan-y' }}
        />
      )}
    </motion.div>
  );
}

export function useNav() {
  const c = useContext(NavCtx);
  if (!c) throw new Error('useNav outside NavProvider');
  return c;
}
export function useRoute() {
  return useContext(RouteCtx) ?? { route: { key: 'root', name: 'root', params: {} }, isTop: true, depth: 0 };
}

/** Event bus so one screen can ask another (e.g. a list) to refresh after a change. */
export const emitRefresh = (topic: string) => window.dispatchEvent(new CustomEvent('hm:refresh', { detail: topic }));
export function useRefreshOn(topic: string | string[], cb: () => void) {
  const ref = useRef(cb);
  ref.current = cb;
  const key = Array.isArray(topic) ? topic.join(',') : topic;
  useEffect(() => {
    const h = (e: Event) => key.split(',').includes((e as CustomEvent).detail) && ref.current();
    window.addEventListener('hm:refresh', h);
    return () => window.removeEventListener('hm:refresh', h);
  }, [key]);
}
