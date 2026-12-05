import { useState } from 'react';
import { X } from 'lucide-react';
import { getLocalDateISO } from '../lib/dates';
import type { Expense, ExpenseCategory, ExpensePaymentMethod } from '../types/database';

interface ExpenseModalProps {
  expense?: Expense | null;
  onClose: () => void;
  onSave: (input: {
    id?: number;
    expenseDate: string;
    description: string;
    category: ExpenseCategory;
    amount: number;
    paymentMethod: ExpensePaymentMethod;
  }) => Promise<boolean>;
}

const CATEGORIES: Array<{ id: ExpenseCategory; label: string }> = [
  { id: 'insumos', label: 'Insumos / Mercado' },
  { id: 'empaques', label: 'Empaques / Envases' },
  { id: 'transporte', label: 'Transporte / Gas' },
  { id: 'otros', label: 'Otros' },
];

const METHODS: Array<{ id: ExpensePaymentMethod; label: string }> = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'tarjeta', label: 'Tarjeta' },
];

export function ExpenseModal({ expense, onClose, onSave }: ExpenseModalProps) {
  const [description, setDescription] = useState(expense?.description ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'insumos');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>(
    expense?.payment_method ?? 'efectivo',
  );
  const [expenseDate, setExpenseDate] = useState(
    () => expense?.expense_date ?? getLocalDateISO(),
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number.parseFloat(amount);
    if (!description.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0 || saving) {
      return;
    }
    setSaving(true);
    await onSave({
      id: expense?.id,
      expenseDate,
      description: description.trim(),
      category,
      amount: numericAmount,
      paymentMethod,
    });
    setSaving(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-md rounded-t-3xl border border-white/10 bg-[#0E0E12] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            {expense ? 'Editar gasto / compra' : 'Registrar gasto / compra'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              ¿Qué se compró o gastó?
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Chancho, panes y bolsas"
              className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Monto (USD)
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="25.00"
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 font-mono text-sm text-white focus:border-rose-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Fecha</label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white focus:border-rose-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3 py-2.5 text-sm text-white focus:border-rose-500/60 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Pagado con
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3 py-2.5 text-sm text-white focus:border-rose-500/60 focus:outline-none"
              >
                {METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-2xl bg-rose-500 py-3.5 text-sm font-extrabold text-zinc-950 transition hover:bg-rose-400 active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? 'Guardando...' : expense ? 'GUARDAR CAMBIOS' : 'GUARDAR GASTO'}
          </button>
        </form>
      </div>
    </div>
  );
}
