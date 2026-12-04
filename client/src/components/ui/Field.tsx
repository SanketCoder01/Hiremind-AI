import { forwardRef, useId, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { X, Check } from 'lucide-react';
import { cn } from '../../lib/utils';

const control =
  'w-full rounded-xl border border-line bg-white px-3.5 text-[14px] text-ink placeholder:text-muted/70 transition-[border,box-shadow] outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100 disabled:bg-mist disabled:text-muted aria-[invalid=true]:border-miss-600 aria-[invalid=true]:ring-miss-50';

export function Field({ label, hint, error, required, children, className, htmlFor }: { label?: string; hint?: string; error?: string; required?: boolean; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="block text-[13px] font-medium text-ink">
          {label}
          {required && <span className="text-miss-600"> *</span>}
        </label>
      )}
      {children}
      {error ? <p className="text-[12.5px] text-miss-600" role="alert">{error}</p> : hint ? <p className="text-[12.5px] text-muted">{hint}</p> : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string; icon?: ReactNode; wrapperClass?: string };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, icon, className, wrapperClass, id, required, ...rest }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapperClass} htmlFor={fid}>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted [&>svg]:size-4">{icon}</span>}
        <input ref={ref} id={fid} required={required} aria-invalid={!!error || undefined} className={cn(control, 'h-11', icon && 'pl-9', className)} {...rest} />
      </div>
    </Field>
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string; error?: string; wrapperClass?: string };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, hint, error, className, wrapperClass, id, required, ...rest }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapperClass} htmlFor={fid}>
      <textarea ref={ref} id={fid} required={required} aria-invalid={!!error || undefined} className={cn(control, 'min-h-[110px] py-2.5 leading-relaxed', className)} {...rest} />
    </Field>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: string; hint?: string; error?: string; options: (string | { value: string; label: string })[]; placeholder?: string; wrapperClass?: string };
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, hint, error, options, placeholder, className, wrapperClass, id, required, ...rest }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapperClass} htmlFor={fid}>
      <select ref={ref} id={fid} required={required} aria-invalid={!!error || undefined} className={cn(control, 'h-11 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 20 20%27 fill=%27%2366746e%27%3E%3Cpath d=%27M5.5 7.5l4.5 4.5 4.5-4.5%27 stroke=%27%2366746e%27 stroke-width=%271.6%27 fill=%27none%27/%3E%3C/svg%3E")] bg-[length:18px] bg-[right_0.75rem_center] bg-no-repeat pr-9', className)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === 'string' ? { value: o, label: o } : o;
          return (
            <option key={v.value} value={v.value}>
              {v.label}
            </option>
          );
        })}
      </select>
    </Field>
  );
});

/** Tag input with optional suggestions (enter / comma to add). */
export function TagInput({ label, hint, error, value, onChange, suggestions = [], placeholder = 'Type and press Enter', max = 30 }: { label?: string; hint?: string; error?: string; value: string[]; onChange: (v: string[]) => void; suggestions?: string[]; placeholder?: string; max?: number }) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const add = (raw: string) => {
    const t = raw.trim().replace(/,$/, '');
    if (!t || value.some((v) => v.toLowerCase() === t.toLowerCase()) || value.length >= max) return setDraft('');
    onChange([...value, t]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
  };
  return (
    <Field label={label} hint={hint} error={error}>
      <div className={cn(control, 'flex min-h-11 flex-wrap items-center gap-1.5 py-1.5 focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100')}>
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 py-0.5 pl-2 pr-1 text-[13px] text-brand-800">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((v) => v !== t))} className="rounded p-0.5 hover:bg-brand-100">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          list={suggestions.length ? listId : undefined}
          value={draft}
          onChange={(e) => {
            const v = e.target.value;
            if (suggestions.includes(v)) add(v);
            else setDraft(v);
          }}
          onKeyDown={onKey}
          onBlur={() => draft && add(draft)}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[8rem] flex-1 bg-transparent py-1 text-[14px] outline-none placeholder:text-muted/70"
        />
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </div>
    </Field>
  );
}

/** Multi-select pill group. */
export function ChoiceChips<T extends string>({ label, options, value, onChange, hint }: { label?: string; options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
              className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors', on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-body hover:border-brand-300')}
            >
              {on && <Check className="size-3.5" />}
              {o.label}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <label htmlFor={id} className="text-[14px] font-medium text-ink">
          {label}
        </label>
        {description && <p className="text-[13px] text-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-[#b9c4c0]')}
      >
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}
