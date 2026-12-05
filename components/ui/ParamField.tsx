import type { ParamDef } from '@/lib/catalog/types';
import { formatCents } from '@/lib/pricing/engine';

/**
 * Renders one catalogue parameter as a form control.
 *
 * The catalogue is code-driven, so this is the only place that knows how to
 * turn a `ParamDef` into markup. `showWhen` is evaluated by the caller (it
 * depends on sibling values), which keeps this component purely presentational.
 */

export interface ParamFieldProps {
  def: ParamDef;
  value: string | number | boolean | undefined;
  onChange: (value: string | number | boolean) => void;
  /** Validation message lifted from the resolver. */
  error?: string;
  idPrefix?: string;
}

/** Human summary of what an option does to the price. */
function optionNote(option: NonNullable<ParamDef['options']>[number]): string | null {
  const bits: string[] = [];
  if (option.setupCents) bits.push(`+${formatCents(option.setupCents)} set-up`);
  if (option.unitSurchargeCents) bits.push(`+${formatCents(option.unitSurchargeCents)}/unit`);
  if (option.multiplier && option.multiplier !== 1) {
    const pct = Math.round((option.multiplier - 1) * 100);
    bits.push(pct > 0 ? `+${pct}%` : `${pct}%`);
  }
  return bits.length ? bits.join(' · ') : null;
}

export function ParamField({ def, value, onChange, error, idPrefix = 'p' }: ParamFieldProps) {
  const id = `${idPrefix}-${def.id}`;
  const helpId = `${id}-help`;

  const label = (
    <label htmlFor={id} className="mono-label block text-paper/55">
      {def.label}
      {def.required ? <span className="ml-1 text-signal">*</span> : null}
      {def.unit ? <span className="ml-1 normal-case tracking-normal text-paper/35">({def.unit})</span> : null}
    </label>
  );

  const help = def.help ? (
    <p id={helpId} className="mt-1.5 text-xs leading-relaxed text-paper/45">
      {def.help}
    </p>
  ) : null;

  const errorLine = error ? (
    <p className="mt-1.5 text-xs leading-relaxed text-danger" role="alert">
      {error}
    </p>
  ) : null;

  let control: React.ReactNode = null;

  switch (def.type) {
    case 'select':
      control = (
        <select
          id={id}
          className="field"
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={def.help ? helpId : undefined}
          aria-invalid={error ? true : undefined}
        >
          {(def.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
              {optionNote(option) ? ` — ${optionNote(option)}` : ''}
            </option>
          ))}
        </select>
      );
      break;

    case 'number':
      control = (
        <input
          id={id}
          type="number"
          className="field font-mono tabular-nums"
          value={value === undefined || value === null ? '' : String(value)}
          min={def.min}
          max={def.max}
          step={def.step ?? 1}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          aria-describedby={def.help ? helpId : undefined}
          aria-invalid={error ? true : undefined}
        />
      );
      break;

    case 'toggle':
      control = (
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={value === true}
          onClick={() => onChange(value !== true)}
          className={`flex w-full items-center justify-between border px-3 py-2.5 text-left transition-colors ${
            value === true ? 'border-signal bg-signal/10' : 'border-line bg-ink hover:border-paper/30'
          }`}
        >
          <span className="text-sm text-paper/80">{value === true ? 'On' : 'Off'}</span>
          <span
            aria-hidden
            className={`relative h-4 w-8 border ${value === true ? 'border-signal bg-signal/30' : 'border-line bg-ink-3'}`}
          >
            <span
              className={`absolute top-0.5 h-2.5 w-3 transition-all ${
                value === true ? 'left-4 bg-signal' : 'left-0.5 bg-paper/40'
              }`}
            />
          </span>
        </button>
      );
      break;

    case 'textarea':
      control = (
        <textarea
          id={id}
          className="field min-h-[96px] resize-y"
          value={value === undefined || value === null ? '' : String(value)}
          placeholder={def.placeholder}
          maxLength={500}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={def.help ? helpId : undefined}
          aria-invalid={error ? true : undefined}
        />
      );
      break;

    case 'color':
      control = (
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="color"
            className="h-10 w-14 shrink-0 cursor-pointer border border-line bg-ink p-1"
            value={typeof value === 'string' ? value : '#000000'}
            onChange={(e) => onChange(e.target.value)}
          />
          <input
            type="text"
            className="field font-mono"
            value={typeof value === 'string' ? value : ''}
            placeholder="#000000"
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${def.label} hex value`}
          />
        </div>
      );
      break;

    case 'text':
    default:
      control = (
        <input
          id={id}
          type="text"
          className="field"
          value={value === undefined || value === null ? '' : String(value)}
          placeholder={def.placeholder}
          maxLength={200}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={def.help ? helpId : undefined}
          aria-invalid={error ? true : undefined}
        />
      );
  }

  return (
    <div className="space-y-1.5">
      {label}
      {control}
      {help}
      {errorLine}
    </div>
  );
}
