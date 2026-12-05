import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addDays,
  formatShortDate,
  formatWeekdayShort,
  getLocalDateISO,
  getMonthRange,
  getWeekRange,
  listDaysInRange,
  parseLocalDate,
} from '../lib/dates';
import { formatUSD, roundMoney } from '../lib/money';
import type {
  CreditPayment,
  Expense,
  ExpenseCategory,
  ExpensePaymentMethod,
  Order,
} from '../types/database';
import { ExpenseModal } from './ExpenseModal';

interface CashflowViewProps {
  orders: Order[];
  creditPayments: CreditPayment[];
  expenses: Expense[];
  onSaveExpense: (input: {
    id?: number;
    expenseDate: string;
    description: string;
    category: ExpenseCategory;
    amount: number;
    paymentMethod: ExpensePaymentMethod;
  }) => Promise<boolean>;
  onDeleteExpense: (id: number) => Promise<boolean>;
}

type PeriodMode = 'semana' | 'mes' | 'hoy';

const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  insumos: 'Insumos',
  empaques: 'Empaques',
  transporte: 'Transporte',
  otros: 'Otros',
};

export function CashflowView({
  orders,
  creditPayments,
  expenses,
  onSaveExpense,
  onDeleteExpense,
}: CashflowViewProps) {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('semana');
  const [anchorDate, setAnchorDate] = useState<string>(() => getLocalDateISO());
  const [detailTab, setDetailTab] = useState<'egresos' | 'ingresos'>('egresos');
  const [expenseModalTarget, setExpenseModalTarget] = useState<Expense | null | undefined>(
    undefined,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 3500);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const range = useMemo(() => {
    if (periodMode === 'hoy') return { start: anchorDate, end: anchorDate };
    if (periodMode === 'mes') return getMonthRange(anchorDate);
    return getWeekRange(anchorDate);
  }, [periodMode, anchorDate]);

  const shiftPeriod = (direction: -1 | 1) => {
    if (periodMode === 'hoy') {
      setAnchorDate((d) => addDays(d, direction));
    } else if (periodMode === 'semana') {
      setAnchorDate((d) => addDays(d, direction * 7));
    } else {
      const dt = parseLocalDate(anchorDate);
      dt.setMonth(dt.getMonth() + direction);
      setAnchorDate(getLocalDateISO(dt));
    }
  };

  const paidOrdersInPeriod = useMemo(
    () =>
      orders.filter((o) => {
        if (o.kitchen_status !== 'entregado' || o.payment_status !== 'pagado') return false;
        const dt = o.paid_date ?? o.delivery_date;
        return dt >= range.start && dt <= range.end;
      }),
    [orders, range],
  );

  const creditPaymentsInPeriod = useMemo(
    () =>
      creditPayments.filter(
        (p) => p.payment_date >= range.start && p.payment_date <= range.end,
      ),
    [creditPayments, range],
  );

  const expensesInPeriod = useMemo(
    () =>
      expenses.filter(
        (e) => e.expense_date >= range.start && e.expense_date <= range.end,
      ),
    [expenses, range],
  );

  const fiadoGeneratedInPeriod = useMemo(
    () =>
      roundMoney(
        orders
          .filter(
            (o) =>
              o.kitchen_status === 'entregado' &&
              o.payment_status === 'fiado' &&
              o.delivery_date >= range.start &&
              o.delivery_date <= range.end,
          )
          .reduce((acc, o) => acc + Math.max(0, o.total_amount - o.amount_paid), 0),
      ),
    [orders, range],
  );

  const totals = useMemo(() => {
    let cashIn = 0;
    let transferIn = 0;

    for (const o of paidOrdersInPeriod) {
      if (o.payment_method === 'transferencia') transferIn += o.total_amount;
      else cashIn += o.total_amount;
    }

    for (const p of creditPaymentsInPeriod) {
      if (p.payment_method === 'transferencia') transferIn += p.amount;
      else cashIn += p.amount;
    }

    const totalIncome = roundMoney(cashIn + transferIn);
    const totalExpenses = roundMoney(
      expensesInPeriod.reduce((acc, e) => acc + e.amount, 0),
    );
    const netProfit = roundMoney(totalIncome - totalExpenses);

    return {
      cashIn: roundMoney(cashIn),
      transferIn: roundMoney(transferIn),
      totalIncome,
      totalExpenses,
      netProfit,
    };
  }, [paidOrdersInPeriod, creditPaymentsInPeriod, expensesInPeriod]);

  // Daily breakdown for weekly mini chart
  const dailyBars = useMemo(() => {
    const days = listDaysInRange(range.start, range.end);
    const map = new Map<string, { income: number; expense: number }>();
    for (const d of days) map.set(d, { income: 0, expense: 0 });

    for (const o of paidOrdersInPeriod) {
      const dt = o.paid_date ?? o.delivery_date;
      const cell = map.get(dt);
      if (cell) cell.income += o.total_amount;
    }
    for (const p of creditPaymentsInPeriod) {
      const cell = map.get(p.payment_date);
      if (cell) cell.income += p.amount;
    }
    for (const e of expensesInPeriod) {
      const cell = map.get(e.expense_date);
      if (cell) cell.expense += e.amount;
    }

    const rows = days.map((d) => {
      const cell = map.get(d)!;
      return {
        date: d,
        label: periodMode === 'semana' ? formatWeekdayShort(d) : d.slice(8),
        income: roundMoney(cell.income),
        expense: roundMoney(cell.expense),
      };
    });

    const maxVal = Math.max(
      1,
      ...rows.map((r) => Math.max(r.income, r.expense)),
    );

    return { rows, maxVal };
  }, [range, periodMode, paidOrdersInPeriod, creditPaymentsInPeriod, expensesInPeriod]);

  const incomeEntries = useMemo(() => {
    const direct = paidOrdersInPeriod.map((o) => ({
      id: `o-${o.id}`,
      date: o.paid_date ?? o.delivery_date,
      title: `${o.quantity}× ${o.item_name}`,
      subtitle: `${o.customer_name} · Venta directa`,
      method: o.payment_method === 'transferencia' ? 'Transferencia' : 'Efectivo',
      amount: o.total_amount,
    }));
    const fiados = creditPaymentsInPeriod.map((p) => ({
      id: `p-${p.id}`,
      date: p.payment_date,
      title: `Abono fiado · ${p.customer_name}`,
      subtitle: p.reference_note ? `Ref: ${p.reference_note}` : 'Pago de cuenta',
      method: p.payment_method === 'transferencia' ? 'Transferencia' : 'Efectivo',
      amount: p.amount,
    }));
    return [...direct, ...fiados].sort((a, b) => b.date.localeCompare(a.date));
  }, [paidOrdersInPeriod, creditPaymentsInPeriod]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">
            Caja · Ingresos y Egresos
          </h1>
          <p className="text-xs text-zinc-400">
            Diferencia real entre lo cobrado y lo gastado en la semana o el mes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpenseModalTarget(null)}
          className="flex items-center gap-1.5 self-start rounded-full bg-rose-500 px-4 py-2 text-xs font-extrabold text-zinc-950 transition hover:bg-rose-400 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Registrar gasto</span>
        </button>
      </div>

      {/* Period Selector + Range Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111115] p-1">
          {(['semana', 'mes', 'hoy'] as PeriodMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPeriodMode(mode)}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                periodMode === mode
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#111115] px-2 py-1">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.07] hover:text-white"
            aria-label="Periodo anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-1.5 text-xs font-semibold text-zinc-200">
            {range.start === range.end
              ? formatShortDate(range.start)
              : `${formatShortDate(range.start)} – ${formatShortDate(range.end)}`}
          </span>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.07] hover:text-white"
            aria-label="Periodo siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Hero Profit Card */}
      <div className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-[#121318] via-[#101014] to-[#0C0C10] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Ganancia neta ({periodMode})
            </span>
            <p
              className={`mt-1 font-mono text-4xl font-extrabold tabular-nums ${
                totals.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatUSD(totals.netProfit)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Ingresos ({formatUSD(totals.totalIncome)}) − Egresos (
              {formatUSD(totals.totalExpenses)})
            </p>
          </div>

          {fiadoGeneratedInPeriod > 0 && (
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-right">
              <span className="text-[11px] font-medium text-amber-300/80">
                Fiado aún por cobrar
              </span>
              <p className="font-mono text-base font-bold text-amber-300 tabular-nums">
                {formatUSD(fiadoGeneratedInPeriod)}
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/[0.06] bg-[#0B0B0F] p-3">
            <span className="flex items-center gap-1 text-[11px] text-zinc-400">
              <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" /> Ingresos
            </span>
            <p className="mt-1 font-mono text-base font-bold text-emerald-400 tabular-nums">
              {formatUSD(totals.totalIncome)}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0B0B0F] p-3">
            <span className="flex items-center gap-1 text-[11px] text-zinc-400">
              <ArrowDownRight className="h-3.5 w-3.5 text-rose-400" /> Egresos
            </span>
            <p className="mt-1 font-mono text-base font-bold text-rose-400 tabular-nums">
              {formatUSD(totals.totalExpenses)}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0B0B0F] p-3">
            <span className="text-[11px] text-zinc-400">En efectivo</span>
            <p className="mt-1 font-mono text-base font-bold text-zinc-100 tabular-nums">
              {formatUSD(totals.cashIn)}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0B0B0F] p-3">
            <span className="text-[11px] text-zinc-400">Transferencias</span>
            <p className="mt-1 font-mono text-base font-bold text-sky-300 tabular-nums">
              {formatUSD(totals.transferIn)}
            </p>
          </div>
        </div>
      </div>

      {/* Minimalist Bar Chart (for week or month) */}
      {periodMode === 'semana' && (
        <div className="rounded-3xl border border-white/[0.07] bg-[#111115] p-4">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-300">Movimientos de la semana</span>
            <div className="flex items-center gap-3 text-[11px] text-zinc-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Ingresos
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Egresos
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 pt-2">
            {dailyBars.rows.map((bar) => {
              const incHeight = Math.round((bar.income / dailyBars.maxVal) * 72);
              const expHeight = Math.round((bar.expense / dailyBars.maxVal) * 72);
              return (
                <div key={bar.date} className="flex flex-col items-center gap-1.5">
                  <div className="flex h-20 items-end gap-1">
                    <div
                      style={{ height: `${Math.max(bar.income > 0 ? 4 : 2, incHeight)}px` }}
                      className={`w-2.5 rounded-t-md transition-all ${
                        bar.income > 0 ? 'bg-emerald-400/90' : 'bg-white/[0.06]'
                      }`}
                      title={`Ingresos: ${formatUSD(bar.income)}`}
                    />
                    <div
                      style={{ height: `${Math.max(bar.expense > 0 ? 4 : 2, expHeight)}px` }}
                      className={`w-2.5 rounded-t-md transition-all ${
                        bar.expense > 0 ? 'bg-rose-400/90' : 'bg-white/[0.06]'
                      }`}
                      title={`Egresos: ${formatUSD(bar.expense)}`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-zinc-400">{bar.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Egresos / Ingresos Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setDetailTab('egresos')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            detailTab === 'egresos'
              ? 'bg-zinc-100 text-zinc-950'
              : 'border border-white/[0.08] bg-[#111115] text-zinc-400'
          }`}
        >
          Egresos ({expensesInPeriod.length})
        </button>
        <button
          type="button"
          onClick={() => setDetailTab('ingresos')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            detailTab === 'ingresos'
              ? 'bg-zinc-100 text-zinc-950'
              : 'border border-white/[0.08] bg-[#111115] text-zinc-400'
          }`}
        >
          Ingresos ({incomeEntries.length})
        </button>
      </div>

      {/* Detail List */}
      {detailTab === 'egresos' ? (
        expensesInPeriod.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/10 bg-[#0E0E12] px-6 py-10 text-center text-xs text-zinc-500">
            Sin gastos registrados en este periodo. Toca &ldquo;Registrar gasto&rdquo; para anotar compras de insumos.
          </div>
        ) : (
          <div className="space-y-2">
            {expensesInPeriod.map((exp) => {
              const confirmingDelete = confirmDeleteId === exp.id;
              return (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#111115] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{exp.description}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {formatShortDate(exp.expense_date)} ·{' '}
                      {EXPENSE_CATEGORY_LABEL[exp.category]} · {exp.payment_method}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-rose-400 tabular-nums">
                      -{formatUSD(exp.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpenseModalTarget(exp)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-400 hover:text-white"
                      title="Editar gasto"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {confirmingDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDeleteExpense(exp.id);
                        }}
                        className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-extrabold text-zinc-950 transition hover:bg-rose-400"
                      >
                        ¿Borrar?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(exp.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-500 hover:text-rose-300"
                        title="Eliminar gasto"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : incomeEntries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/10 bg-[#0E0E12] px-6 py-10 text-center text-xs text-zinc-500">
          Sin ingresos cobrados en este periodo todavía.
        </div>
      ) : (
        <div className="space-y-2">
          {incomeEntries.map((inc) => (
            <div
              key={inc.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#111115] px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{inc.title}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {formatShortDate(inc.date)} · {inc.subtitle} · {inc.method}
                </p>
              </div>
              <span className="shrink-0 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                +{formatUSD(inc.amount)}
              </span>
            </div>
          ))}
        </div>
      )}

      {expenseModalTarget !== undefined && (
        <ExpenseModal
          expense={expenseModalTarget}
          onClose={() => setExpenseModalTarget(undefined)}
          onSave={async (payload) => {
            const ok = await onSaveExpense(payload);
            if (ok) setExpenseModalTarget(undefined);
            return ok;
          }}
        />
      )}
    </div>
  );
}
