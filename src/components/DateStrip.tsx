import { Calendar } from 'lucide-react';
import { addDays, formatShortDate, getLocalDateISO } from '../lib/dates';

interface DateStripProps {
  value: string;
  onChange: (nextDate: string) => void;
  badgeByDate?: Record<string, number>;
}

export function DateStrip({ value, onChange, badgeByDate }: DateStripProps) {
  const today = getLocalDateISO();
  const tomorrow = addDays(today, 1);
  const isCustom = value !== today && value !== tomorrow;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(today)}
        className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
          value === today
            ? 'bg-zinc-100 text-zinc-950 shadow-sm'
            : 'border border-white/[0.08] bg-[#111115] text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <span>Hoy</span>
        {(badgeByDate?.[today] ?? 0) > 0 && (
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
              value === today ? 'bg-zinc-900 text-zinc-100' : 'bg-amber-500/20 text-amber-400'
            }`}
          >
            {badgeByDate?.[today]}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => onChange(tomorrow)}
        className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
          value === tomorrow
            ? 'bg-zinc-100 text-zinc-950 shadow-sm'
            : 'border border-white/[0.08] bg-[#111115] text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <span>Mañana</span>
        {(badgeByDate?.[tomorrow] ?? 0) > 0 && (
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
              value === tomorrow ? 'bg-zinc-900 text-zinc-100' : 'bg-amber-500/20 text-amber-400'
            }`}
          >
            {badgeByDate?.[tomorrow]}
          </span>
        )}
      </button>

      <label
        className={`relative flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
          isCustom
            ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
            : 'border border-white/[0.08] bg-[#111115] text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <Calendar className="h-3.5 w-3.5" />
        <span>{isCustom ? formatShortDate(value) : 'Otra fecha'}</span>
        <input
          type="date"
          value={value}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="Seleccionar fecha"
        />
      </label>
    </div>
  );
}
