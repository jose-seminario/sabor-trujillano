import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MessageSquarePlus,
  Minus,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { addDays, formatRelativeDateLabel, getLocalDateISO } from '../lib/dates';
import { formatUSD } from '../lib/money';
import { normalizeSearch, rankAndFilterCustomers } from '../lib/text';
import type { Customer, MenuItem, Order } from '../types/database';

interface OrderFlowModalProps {
  dish: MenuItem;
  initialDate: string;
  initialCustomer: Customer | null;
  customers: Customer[];
  debtByCustomerId: Map<number, number>;
  onClose: () => void;
  onCreateCustomer: (input: { name: string }) => Promise<Customer | null>;
  onSubmitOrder: (input: {
    deliveryDate: string;
    customer: Customer;
    menuItem: MenuItem;
    quantity: number;
    note: string | null;
    isExtra: boolean;
  }) => Promise<Order | null>;
  onSubmitAndContinueSameCustomer: (input: {
    deliveryDate: string;
    customer: Customer;
    menuItem: MenuItem;
    quantity: number;
    note: string | null;
    isExtra: boolean;
  }) => Promise<Order | null>;
}

const QUICK_NOTES = [
  'Sin ají',
  'Sin ensalada',
  'Sin cebolla',
  'Extra salsa',
  'Para llevar',
];

export function OrderFlowModal({
  dish,
  initialDate,
  initialCustomer,
  customers,
  debtByCustomerId,
  onClose,
  onCreateCustomer,
  onSubmitOrder,
  onSubmitAndContinueSameCustomer,
}: OrderFlowModalProps) {
  const [step, setStep] = useState<'customer' | 'note'>(
    initialCustomer ? 'note' : 'customer',
  );
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(initialCustomer);
  const [customerQuery, setCustomerQuery] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [deliveryDate, setDeliveryDate] = useState(initialDate);
  const [isExtra, setIsExtra] = useState(dish.category === 'extra');
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === 'customer') {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
    if (step === 'note' && showNoteEditor) {
      const id = window.setTimeout(() => noteInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [step, showNoteEditor]);

  const filteredCustomers = useMemo(
    () => rankAndFilterCustomers(customers, customerQuery),
    [customers, customerQuery],
  );

  const hasExactCustomerMatch = useMemo(() => {
    const q = normalizeSearch(customerQuery);
    if (!q) return true;
    return customers.some((c) => normalizeSearch(c.name) === q);
  }, [customers, customerQuery]);

  const today = getLocalDateISO();
  const tomorrow = addDays(today, 1);

  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setStep('note');
    setShowNoteEditor(false);
  };

  const handleCreateAndSelectCustomer = async () => {
    const clean = customerQuery.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    const created = await onCreateCustomer({ name: clean });
    setSubmitting(false);
    if (created) {
      setSelectedCustomer(created);
      setCustomerQuery('');
      setStep('note');
      setShowNoteEditor(false);
    }
  };

  const handleSendOrder = async (noteValue: string | null, keepCustomer = false) => {
    if (!selectedCustomer || submitting) return;
    setSubmitting(true);
    const payload = {
      deliveryDate,
      customer: selectedCustomer,
      menuItem: dish,
      quantity,
      note: noteValue,
      isExtra,
    };
    if (keepCustomer) {
      await onSubmitAndContinueSameCustomer(payload);
    } else {
      await onSubmitOrder(payload);
    }
    setSubmitting(false);
  };

  const toggleQuickNote = (chip: string) => {
    setNoteText((prev) => {
      const current = prev.trim();
      if (!current) return chip;
      if (normalizeSearch(current).includes(normalizeSearch(chip))) return prev;
      return `${current}, ${chip}`;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-slide-up flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0E0E12] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dish Header */}
        <div className="border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {step === 'note' && (
                  <button
                    type="button"
                    onClick={() => setStep('customer')}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
                    title="Cambiar cliente"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <h2 className="truncate text-base font-bold text-white">{dish.name}</h2>
              </div>
              <p className="mt-1 font-mono text-xs text-amber-400 tabular-nums">
                {formatUSD(dish.price)} c/u · Total {formatUSD(dish.price * quantity)}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:text-white"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Quantity + Date + Extra Controls */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#16161C] p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/[0.08]"
                aria-label="Disminuir cantidad"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-7 text-center font-mono text-sm font-bold text-white tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/[0.08]"
                aria-label="Aumentar cantidad"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDeliveryDate(today)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  deliveryDate === today
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-[#16161C] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setDeliveryDate(tomorrow)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  deliveryDate === tomorrow
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-[#16161C] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Mañana
              </button>
              <button
                type="button"
                onClick={() => setIsExtra((v) => !v)}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  isExtra
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                    : 'bg-[#16161C] text-zinc-400 hover:text-zinc-200'
                }`}
                title="Marcar como pedido extra"
              >
                <Sparkles className="h-3 w-3" />
                Extra
              </button>
            </div>
          </div>
        </div>

        {/* STEP 1: Instant Case-Insensitive Customer Search */}
        {step === 'customer' && (
          <div className="flex min-h-0 flex-1 flex-col p-4">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder="Buscar cliente (ej. Ri para Richard)..."
                className="w-full rounded-2xl border border-white/10 bg-[#15151B] py-3 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            {customerQuery.trim().length > 0 && !hasExactCustomerMatch && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCreateAndSelectCustomer()}
                className="mb-3 flex items-center justify-between rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-left transition hover:bg-emerald-500/15 active:scale-[0.98]"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <UserPlus className="h-4 w-4" />
                  Agregar cliente &ldquo;{customerQuery.trim()}&rdquo;
                </span>
                <span className="text-xs text-emerald-400/80">Crear y elegir</span>
              </button>
            )}

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filteredCustomers.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  {customers.length === 0
                    ? 'Aún no hay clientes guardados. Escribe un nombre arriba para agregarlo.'
                    : 'No coincide ningún cliente. Toca arriba para crearlo.'}
                </div>
              ) : (
                filteredCustomers.map((customer) => {
                  const debt = debtByCustomerId.get(customer.id) ?? 0;
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => handleSelectCustomer(customer)}
                      className="flex w-full items-center justify-between rounded-2xl border border-white/[0.06] bg-[#14141A] px-4 py-3 text-left transition hover:border-amber-500/40 hover:bg-[#191922] active:scale-[0.98]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {customer.name}
                        </p>
                        {customer.phone && (
                          <p className="text-[11px] text-zinc-500">{customer.phone}</p>
                        )}
                      </div>
                      {debt > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                          Debe {formatUSD(debt)}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* STEP 2: SIN NOTA vs AGREGAR NOTA */}
        {step === 'note' && selectedCustomer && (
          <div className="space-y-4 p-5">
            <div className="rounded-2xl border border-white/[0.07] bg-[#14141A] px-4 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Cliente
                  </span>
                  <p className="text-base font-bold text-white">{selectedCustomer.name}</p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Para
                  </span>
                  <p className="text-xs font-semibold text-zinc-300">
                    {formatRelativeDateLabel(deliveryDate)}
                  </p>
                </div>
              </div>
            </div>

            {!showNoteEditor ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSendOrder(null, false)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-4 text-sm font-extrabold tracking-wide text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
                >
                  <Check className="h-5 w-5" />
                  <span>SIN NOTA · ENVIAR A COCINA</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowNoteEditor(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-sm font-bold text-amber-300 transition hover:bg-amber-500/20 active:scale-[0.98]"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>AGREGAR NOTA</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSendOrder(null, true)}
                  className="w-full rounded-xl py-2 text-center text-xs font-medium text-zinc-400 transition hover:text-zinc-200"
                >
                  Enviar sin nota y agregar otro plato para {selectedCustomer.name}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Nota para Medelin (cocina)
                  </label>
                  <input
                    ref={noteInputRef}
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSendOrder(noteText, false);
                      }
                    }}
                    placeholder="Ej. Sin ají, sin ensalada, extra salsa..."
                    className="w-full rounded-2xl border border-amber-500/40 bg-[#15151B] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Quick Note Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_NOTES.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleQuickNote(chip)}
                      className="rounded-full border border-white/[0.08] bg-[#16161C] px-3 py-1 text-xs font-medium text-zinc-300 transition hover:border-amber-500/40 hover:text-amber-200"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSendOrder(noteText, false)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3.5 text-sm font-extrabold text-zinc-950 transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    <span>ENVIAR PEDIDO CON NOTA</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSendOrder(noteText, true)}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#15151B] py-2.5 text-xs font-semibold text-zinc-300 transition hover:text-white"
                  >
                    Enviar y pedir otro plato para {selectedCustomer.name}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
