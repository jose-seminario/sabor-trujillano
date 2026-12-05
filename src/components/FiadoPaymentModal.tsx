import { useState } from 'react';
import { Banknote, Check, Smartphone, X } from 'lucide-react';
import { formatUSD } from '../lib/money';
import type { CustomerBalance, OrderPaymentMethod } from '../types/database';

interface FiadoPaymentModalProps {
  balance: CustomerBalance;
  onClose: () => void;
  onSubmit: (input: {
    customerId: number;
    amount: number;
    paymentMethod: OrderPaymentMethod;
    referenceNote?: string;
  }) => Promise<boolean>;
}

const TRANSFER_APPS = ['Zelle', 'Cash App', 'Venmo', 'Otro'];

export function FiadoPaymentModal({ balance, onClose, onSubmit }: FiadoPaymentModalProps) {
  const [amount, setAmount] = useState(balance.totalDebt.toFixed(2));
  const [method, setMethod] = useState<OrderPaymentMethod>('transferencia');
  const [referenceNote, setReferenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const numericAmount = Number.parseFloat(amount);
  const invalidAmount =
    !Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > balance.totalDebt + 0.001;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidAmount || submitting) return;
    setSubmitting(true);
    await onSubmit({
      customerId: balance.customer.id,
      amount: Math.min(numericAmount, balance.totalDebt),
      paymentMethod: method,
      referenceNote: referenceNote.trim() || undefined,
    });
    setSubmitting(false);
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
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Registrar pago de fiado</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {balance.customer.name} · Debe{' '}
              <span className="font-mono font-semibold text-amber-400 tabular-nums">
                {formatUSD(balance.totalDebt)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Method Toggle */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              ¿Cómo pagó?
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMethod('transferencia')}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition ${
                  method === 'transferencia'
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                    : 'border-white/[0.08] bg-[#15151B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span>Transferencia</span>
              </button>

              <button
                type="button"
                onClick={() => setMethod('efectivo')}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition ${
                  method === 'efectivo'
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/[0.08] bg-[#15151B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Banknote className="h-4 w-4" />
                <span>Efectivo</span>
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-300">Monto recibido (USD)</label>
              <button
                type="button"
                onClick={() => setAmount(balance.totalDebt.toFixed(2))}
                className="text-[11px] font-semibold text-amber-400 hover:underline"
              >
                Saldar todo ({formatUSD(balance.totalDebt)})
              </button>
            </div>
            <input
              type="number"
              required
              min="0.01"
              max={balance.totalDebt}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#15151B] px-4 py-3 font-mono text-lg font-bold text-white focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          {/* Reference note (especially useful when customer shows transfer screenshot) */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Nota / Referencia (opcional)
            </label>
            <input
              type="text"
              value={referenceNote}
              onChange={(e) => setReferenceNote(e.target.value)}
              placeholder={
                method === 'transferencia'
                  ? 'Ej. Zelle verificado, Cash App...'
                  : 'Ej. Abono del viernes'
              }
              className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />

            {method === 'transferencia' && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TRANSFER_APPS.map((app) => (
                  <button
                    key={app}
                    type="button"
                    onClick={() => setReferenceNote(app)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      referenceNote === app
                        ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                        : 'border border-white/[0.08] bg-[#16161C] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {app}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={invalidAmount || submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-extrabold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-45"
          >
            <Check className="h-4 w-4" />
            <span>
              {submitting
                ? 'Guardando...'
                : `CONFIRMAR PAGO ${!invalidAmount ? formatUSD(numericAmount) : ''}`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
