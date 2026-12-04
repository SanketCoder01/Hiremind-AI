import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Eye, EyeOff, X, Plus } from 'lucide-react';
import { cn } from '../lib/utils';
import { haptic } from '../lib/env';

function Wrap({ label, hint, error, children, id, required }: { label?: string; hint?: string; error?: string; children: ReactNode; id: string; required?: boolean }) {
  return (
    <div className="mb-4">
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-[13.5px] font-semibold text-ink">
          {label}
          {required && <span className="text-bad"> *</span>}
        </label>
      )}
      {children}
      {error ? <p className="mt-1.5 text-[12.5px] font-medium text-bad">{error}</p> : hint ? <p className="mt-1.5 text-[12.5px] text-muted">{hint}</p> : null}
    </div>
  );
}

const fieldCls = (error?: string) =>
  cn('w-full rounded-2xl border bg-soft px-4 text-[16px] text-ink placeholder:text-faint outline-none transition-all focus:bg-white focus:ring-4', error ? 'border-bad/60 focus:ring-bad-50' : 'border-transparent focus:border-blue/50 focus:ring-blue-50');

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  icon?: ReactNode;
}
export function Input({ label, hint, error, icon, className, type, required, ...rest }: InputProps) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  return (
    <Wrap label={label} hint={hint} error={error} id={id} required={required}>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted [&_svg]:size-[18px]">{icon}</span>}
        <input id={id} type={isPw && show ? 'text' : type} className={cn(fieldCls(error), 'h-[52px]', icon && 'pl-11', isPw && 'pr-12', className)} {...rest} />
        {isPw && (
          <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center text-muted">
            {show ? <EyeOff className="size-[19px]" /> : <Eye className="size-[19px]" />}
          </button>
        )}
      </div>
    </Wrap>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}
export function Textarea({ label, hint, error, className, rows = 4, required, ...rest }: TextareaProps) {
  const id = useId();
  return (
    <Wrap label={label} hint={hint} error={error} id={id} required={required}>
      <textarea id={id} rows={rows} className={cn(fieldCls(error), 'resize-none py-3.5 leading-relaxed', className)} {...rest} />
    </Wrap>
  );
}

export function Select({ label, hint, error, value, onChange, options, placeholder, required }: { label?: string; hint?: string; error?: string; value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]; placeholder?: string; required?: boolean }) {
  const id = useId();
  return (
    <Wrap label={label} hint={hint} error={error} id={id} required={required}>
      <div className="relative">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn(fieldCls(error), 'h-[52px] appearance-none pr-10', !value && 'text-faint')}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const v = typeof o === 'string' ? o : o.value;
            const l = typeof o === 'string' ? o : o.label;
            return (
              <option key={v} value={v}>
                {l}
              </option>
            );
          })}
        </select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
      </div>
    </Wrap>
  );
}

/** Pick one or many from a set of chips. */
export function Chips({ label, options, value, onChange, multi = true, hint }: { label?: string; options: (string | { value: string; label: string })[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; hint?: string }) {
  const id = useId();
  return (
    <Wrap label={label} id={id} hint={hint}>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const v = typeof o === 'string' ? o : o.value;
          const l = typeof o === 'string' ? o : o.label;
          const on = value.includes(v);
          return (
            <motion.button
              type="button"
              key={v}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                haptic('light');
                onChange(multi ? (on ? value.filter((x) => x !== v) : [...value, v]) : on ? [] : [v]);
              }}
              className={cn('rounded-full border px-3.5 py-2 text-[13.5px] font-semibold transition-colors', on ? 'border-blue bg-blue-50 text-blue-600' : 'border-line bg-white text-body')}
            >
              {l}
            </motion.button>
          );
        })}
      </div>
    </Wrap>
  );
}

export function Toggle({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        haptic('light');
        onChange(!checked);
      }}
      className="flex w-full items-center gap-3 py-3 text-left disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{label}</span>
        {sub && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{sub}</span>}
      </span>
      <span className={cn('relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors', checked ? 'bg-blue' : 'bg-[#d5d9e6]')}>
        <motion.span className="absolute top-[3px] size-6 rounded-full bg-white shadow" animate={{ left: checked ? 25 : 3 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  const id = useId();
  return (
    <div className={cn('flex rounded-2xl bg-soft p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            haptic('light');
            onChange(o.value);
          }}
          className={cn('relative flex-1 rounded-xl py-2.5 text-[14px] font-semibold transition-colors', value === o.value ? 'text-ink' : 'text-muted')}
        >
          {value === o.value && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-xl bg-white shadow-[0_2px_8px_rgba(10,18,64,.1)]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Free-text tags (technologies, skills…). Type and press Enter or comma. */
export function TagInput({ label, value, onChange, placeholder, suggestions = [], hint }: { label?: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[]; hint?: string }) {
  const id = useId();
  const [text, setText] = useState('');
  const add = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    for (const p of parts) if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next.slice(0, 30));
    setText('');
  };
  const q = text.trim().toLowerCase();
  const sugg = q ? suggestions.filter((s) => s.toLowerCase().includes(q) && !value.includes(s)).slice(0, 6) : [];
  return (
    <Wrap label={label} id={id} hint={hint}>
      <div className="rounded-2xl bg-soft p-2">
        {value.length > 0 && (
          <div className="mb-1 flex flex-wrap gap-1.5 p-1">
            {value.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-white py-1 pl-3 pr-1 text-[13px] font-semibold text-ink shadow-sm">
                {t}
                <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="flex size-5 items-center justify-center rounded-full text-muted">
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            id={id}
            value={text}
            onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add(text);
              }
            }}
            onBlur={() => text && add(text)}
            placeholder={placeholder || 'Type and press enter'}
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-[16px] outline-none placeholder:text-faint"
          />
          {text && (
            <button type="button" onClick={() => add(text)} className="flex size-9 items-center justify-center rounded-xl bg-blue text-white">
              <Plus className="size-4" />
            </button>
          )}
        </div>
      </div>
      {sugg.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {sugg.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-blue/40 px-3 py-1.5 text-[13px] font-medium text-blue-600">
              + {s}
            </button>
          ))}
        </div>
      )}
    </Wrap>
  );
}

/** Pick a file (PDF / DOCX / image). Opens the phone's file picker or camera. */
export function FilePick({ accept, onPick, children, className }: { accept: string; onPick: (f: File) => void; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cn('tap block cursor-pointer', className)}>
      {children}
      <input
        id={id}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = '';
        }}
      />
    </label>
  );
}
