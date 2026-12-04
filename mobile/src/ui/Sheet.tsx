/** Bottom sheets (drag down to close), toasts and confirm dialogs. */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useBackHandler } from '../lib/nav';
import { cn } from '../lib/utils';
import { haptic } from '../lib/env';
import { Button } from './core';

export function Sheet({ open, onClose, title, subtitle, children, footer, full }: { open: boolean; onClose: () => void; title?: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; full?: boolean }) {
  useBackHandler(onClose, open);
  const controls = useDragControls();
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 700) onClose();
  };
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100]">
          <motion.div className="absolute inset-0 bg-navy/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cn('absolute inset-x-0 bottom-0 flex flex-col rounded-t-[28px] bg-white shadow-2xl', full ? 'top-[max(env(safe-area-inset-top),24px)]' : 'max-h-[92%]')}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            dragListener={false}
            dragControls={controls}
            onDragEnd={onDragEnd}
          >
            <div className="flex shrink-0 justify-center pb-2 pt-3" onPointerDown={(e) => controls.start(e)} style={{ touchAction: 'none' }}>
              <span className="h-1.5 w-11 rounded-full bg-line" />
            </div>
            {(title || subtitle) && (
              <div className="flex items-start gap-3 px-5 pb-3">
                <div className="min-w-0 flex-1">
                  {title && <h3 className="text-[19px] font-bold tracking-tight text-ink">{title}</h3>}
                  {subtitle && <p className="mt-0.5 text-[13.5px] text-muted">{subtitle}</p>}
                </div>
                <button aria-label="Close" onClick={onClose} className="tap -mr-1 flex size-9 items-center justify-center rounded-full bg-soft text-body">
                  <X className="size-[18px]" />
                </button>
              </div>
            )}
            <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
            {footer && <div className="safe-bottom shrink-0 border-t border-line/70 px-5 pt-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ---------- Toasts ----------
type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  body?: string;
}
interface ToastApi {
  success: (t: string, b?: string) => void;
  error: (t: string, b?: string) => void;
  info: (t: string, b?: string) => void;
}
const ToastCtx = createContext<ToastApi | null>(null);

// ---------- Confirm ----------
interface ConfirmOpts {
  title: string;
  text?: string;
  confirm?: string;
  danger?: boolean;
}
const ConfirmCtx = createContext<((o: ConfirmOpts) => Promise<boolean>) | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const n = useRef(0);
  const push = useCallback((tone: ToastTone, title: string, body?: string) => {
    const id = ++n.current;
    haptic(tone === 'success' ? 'success' : tone === 'error' ? 'warning' : 'light');
    setItems((s) => [...s.slice(-2), { id, tone, title, body }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), tone === 'error' ? 4500 : 3000);
  }, []);
  const api = useRef<ToastApi>({ success: (t, b) => push('success', t, b), error: (t, b) => push('error', t, b), info: (t, b) => push('info', t, b) }).current;

  const [conf, setConf] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConf({ ...o, resolve })), []);
  const close = (v: boolean) => {
    conf?.resolve(v);
    setConf(null);
  };

  return (
    <ToastCtx.Provider value={api}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        {createPortal(
          <div className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
            <AnimatePresence>
              {items.map((t) => (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, y: -30, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -20, scale: 0.95 }}
                  className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl bg-navy px-4 py-3 text-white shadow-2xl"
                >
                  {t.tone === 'success' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#5ee0b5]" /> : t.tone === 'error' ? <AlertCircle className="mt-0.5 size-5 shrink-0 text-[#ff8da1]" /> : <Info className="mt-0.5 size-5 shrink-0 text-[#9cc0ff]" />}
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-semibold">{t.title}</p>
                    {t.body && <p className="mt-0.5 text-[13px] text-white/75">{t.body}</p>}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>,
          document.body
        )}
        <Sheet open={!!conf} onClose={() => close(false)}>
          {conf && (
            <div className="pt-1 text-center">
              <h3 className="text-[19px] font-bold text-ink">{conf.title}</h3>
              {conf.text && <p className="mx-auto mt-2 max-w-[300px] text-[14.5px] leading-relaxed text-muted">{conf.text}</p>}
              <div className="mt-6 space-y-2.5">
                <Button block variant={conf.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
                  {conf.confirm || 'Confirm'}
                </Button>
                <Button block variant="outline" onClick={() => close(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </Sheet>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error('useToast outside provider');
  return c;
}
export function useConfirm() {
  const c = useContext(ConfirmCtx);
  if (!c) throw new Error('useConfirm outside provider');
  return c;
}
