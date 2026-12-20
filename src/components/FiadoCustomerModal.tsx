import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  Check,
  Clock,
  CreditCard,
  Loader2,
  MessageCircle,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  combineLocalDateAndTimeToISO,
  formatDayGroupHeader,
  formatLocalDateTime,
  formatShortDate,
  getLocalDateFromTimestamp,
  getLocalTimeHHMM,
} from '../lib/dates';
import { formatUSD, roundMoney } from '../lib/money';
import type { CustomerBalance, Order } from '../types/database';

interface FiadoCustomerModalProps {
  balance: CustomerBalance;
  onClose: () => void;
  onOpenPayment: (balance: CustomerBalance) => void;
  onDeleteOrder: (order: Order) => Promise<boolean>;
  onUpdateOrderDate: (
    orderId: number,
    input: { deliveryDate: string; createdAtISO: string },
  ) => Promise<boolean>;
  whatsAppUrl: string;
}

interface DayGroup {
  localDate: string;
  label: string;
  dayTotal: number;
  orders: Order[];
}

export function FiadoCustomerModal({
  balance,
  onClose,
  onOpenPayment,
  onDeleteOrder,
  onUpdateOrderDate,
  whatsAppUrl,
}: FiadoCustomerModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [exitingIds, setExitingIds] = useState<Set<number>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<number>>(new Set());

  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [savingDateId, setSavingDateId] = useState<number | null>(null);

  const closeTimerRef = useRef<number | null>(null);
  const hadOrdersRef = useRef(balance.openOrders.length > 0);
  const amountKey = `${balance.totalDebt.toFixed(2)}-${balance.openOrders.length}`;

  const requestClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 200);
  }, [isClosing, onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Auto-close smoothly once the last pending order is deleted
  useEffect(() => {
    if (balance.openOrders.length > 0) {
      hadOrdersRef.current = true;
    } else if (hadOrdersRef.current && !isClosing) {
      const t = window.setTimeout(() => requestClose(), 180);
      return () => window.clearTimeout(t);
    }
  }, [balance.openOrders.length, isClosing, requestClose]);

  // Reset confirm pill after 3.5s so accidental taps don't linger
  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 3500);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  // Lock background page scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Close on Escape (or cancel inline date edit first)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingOrderId !== null) {
          setEditingOrderId(null);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingOrderId, requestClose]);

  // Group open fiado orders by the day they were created in the phone's local timezone (newest day first)
  const dayGroups = useMemo<DayGroup[]>(() => {
    const map = new Map<string, Order[]>();
    const sorted = [...balance.openOrders].sort(
      (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
    );

    for (const order of sorted) {
      const localDate = getLocalDateFromTimestamp(order.created_at);
      const list = map.get(localDate) ?? [];
      list.push(order);
      map.set(localDate, list);
    }

    return Array.from(map.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .map(([localDate, orders]) => ({
        localDate,
        label: formatDayGroupHeader(localDate),
        dayTotal: roundMoney(
          orders.reduce((acc, o) => acc + Math.max(0, o.total_amount - o.amount_paid), 0),
        ),
        orders,
      }));
  }, [balance.openOrders]);

  const openDateEditor = (order: Order) => {
    if (editingOrderId === order.id) {
      setEditingOrderId(null);
      return;
    }
    setConfirmDeleteId(null);
    setEditingOrderId(order.id);
    setEditDate(getLocalDateFromTimestamp(order.created_at));
    setEditTime(getLocalTimeHHMM(order.created_at));
  };

  const handleSaveDate = async (order: Order) => {
    if (!editDate || savingDateId !== null) return;
    const createdAtISO = combineLocalDateAndTimeToISO(editDate, editTime || '12:00');
    if (!createdAtISO) return;

    setSavingDateId(order.id);
    const ok = await onUpdateOrderDate(order.id, {
      deliveryDate: editDate,
      createdAtISO,
    });
    setSavingDateId(null);
    if (ok) {
      setEditingOrderId(null);
    }
  };

  const handleTrashTap = async (order: Order) => {
    if (deletingIds.has(order.id) || exitingIds.has(order.id)) return;

    // If order already has partial credit payment applied, call onDeleteOrder right away so user gets the Spanish warning toast
    if (order.amount_paid > 0) {
      await onDeleteOrder(order);
      return;
    }

    setEditingOrderId(null);

    if (confirmDeleteId !== order.id) {
      setConfirmDeleteId(order.id);
      return;
    }

    // Confirmed: play smooth collapse/fade exit animation, then remove in Supabase
    setConfirmDeleteId(null);
    setDeletingIds((prev) => new Set(prev).add(order.id));
    setExitingIds((prev) => new Set(prev).add(order.id));

    await new Promise((resolve) => window.setTimeout(resolve, 260));
    const ok = await onDeleteOrder(order);

    setDeletingIds((prev) => {
      const next = new Set(prev);
      next.delete(order.id);
      return next;
    });

    if (!ok) {
      setExitingIds((prev) => {
        const next = new Set(prev);
        next.delete(order.id);
        return next;
      });
    }
  };

  let staggerCounter = 0;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-lg ${
        isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
      }`}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de fiados de ${balance.customer.name}`}
    >
      <div
        className={`flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0E0E12] shadow-2xl shadow-black/90 ${
          isClosing ? 'animate-modal-out' : 'animate-modal-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header (shrink-0 prevents clipping the total amount on short mobile screens) */}
        <div className="relative shrink-0 overflow-hidden border-b border-white/[0.08] px-5 pb-3.5 pt-4">
          <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-amber-500/10 blur-3xl" />

          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-lg font-extrabold tracking-tight text-white">
                  {balance.customer.name}
                </h2>
                <span className="shrink-0 rounded-full border border-white/[0.08] bg-[#17171D] px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-300 tabular-nums">
                  {balance.openOrders.length}{' '}
                  {balance.openOrders.length === 1 ? 'pedido' : 'pedidos'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                Revisa el detalle, cambia la fecha o elimina un error.
              </p>
            </div>

            <button
              type="button"
              onClick={requestClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-zinc-400 transition hover:bg-white/[0.12] hover:text-white active:scale-90"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/10 via-[#141310] to-[#121216] px-4 py-2.5">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                Total pendiente
              </span>
              <p
                key={amountKey}
                className="animate-amount-flash font-mono text-2xl font-extrabold leading-tight text-amber-400 tabular-nums"
              >
                {formatUSD(balance.totalDebt)}
              </p>
            </div>
            {balance.customer.phone && (
              <span className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                {balance.customer.phone}
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Order History Grouped by Local Day */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
          {dayGroups.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              No quedan pedidos pendientes para {balance.customer.name}.
            </p>
          ) : (
            dayGroups.map((group) => (
              <div key={group.localDate} className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <CalendarDays className="h-3.5 w-3.5 text-amber-400/80" />
                    {group.label}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-zinc-400 tabular-nums">
                    {formatUSD(group.dayTotal)}
                  </span>
                </div>

                <div>
                  {group.orders.map((order) => {
                    const rem = roundMoney(order.total_amount - order.amount_paid);
                    const isConfirming = confirmDeleteId === order.id;
                    const isEditing = editingOrderId === order.id;
                    const isSavingDate = savingDateId === order.id;
                    const isExiting = exitingIds.has(order.id);
                    const isDeleting = deletingIds.has(order.id);
                    const hasPartialPayment = order.amount_paid > 0;
                    const delayMs = Math.min(staggerCounter * 42, 340);
                    staggerCounter += 1;

                    return (
                      <div
                        key={order.id}
                        style={{ animationDelay: isExiting ? '0ms' : `${delayMs}ms` }}
                        className={`mb-2 rounded-2xl border px-3.5 py-2.5 transition-colors last:mb-0 ${
                          isExiting
                            ? 'animate-row-exit border-rose-500/30 bg-rose-500/10'
                            : isConfirming
                              ? 'animate-item-in border-rose-500/40 bg-rose-500/[0.08]'
                              : isEditing
                                ? 'animate-item-in border-amber-500/45 bg-amber-500/[0.06]'
                                : 'animate-item-in border-white/[0.07] bg-[#14141A] hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span className="font-mono text-xs font-extrabold text-amber-400 tabular-nums">
                                {order.quantity}×
                              </span>
                              <span className="text-sm font-semibold leading-snug text-white">
                                {order.item_name}
                              </span>
                              {order.is_extra && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                                  <Sparkles className="h-2.5 w-2.5" /> Extra
                                </span>
                              )}
                            </div>

                            {/* Exact local phone date & time under dish name */}
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-400">
                              <Clock className="h-3 w-3 shrink-0 text-zinc-500" />
                              <span>{formatLocalDateTime(order.created_at)}</span>
                            </p>

                            {(order.note || hasPartialPayment) && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {order.note && (
                                  <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                                    {order.note}
                                  </span>
                                )}
                                {hasPartialPayment && (
                                  <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                    Abonado {formatUSD(order.amount_paid)} de{' '}
                                    {formatUSD(order.total_amount)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="mr-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                              {formatUSD(rem)}
                            </span>

                            {isConfirming && !isDeleting ? (
                              <button
                                type="button"
                                onClick={() => void handleTrashTap(order)}
                                className="animate-confirm-pop flex h-8 items-center justify-center rounded-xl bg-rose-500 px-2.5 text-[11px] font-extrabold text-zinc-950 shadow-lg shadow-rose-500/25 transition hover:bg-rose-400 active:scale-95"
                              >
                                ¿Eliminar?
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isDeleting || isSavingDate}
                                  onClick={() => openDateEditor(order)}
                                  title="Editar fecha y hora"
                                  aria-label={`Editar fecha de ${order.item_name}`}
                                  className={`flex h-7 w-7 items-center justify-center rounded-xl border transition active:scale-90 ${
                                    isEditing
                                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                                      : 'border-white/[0.07] bg-white/[0.04] text-zinc-400 hover:border-amber-500/40 hover:bg-amber-500/15 hover:text-amber-300'
                                  }`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  disabled={isDeleting || isSavingDate}
                                  onClick={() => void handleTrashTap(order)}
                                  title={
                                    hasPartialPayment
                                      ? 'Tiene abono aplicado'
                                      : 'Eliminar pedido'
                                  }
                                  aria-label={`Eliminar ${order.item_name}`}
                                  className={`flex h-7 w-7 items-center justify-center rounded-xl border transition active:scale-90 ${
                                    hasPartialPayment
                                      ? 'border-white/[0.04] bg-white/[0.02] text-zinc-600 hover:border-amber-500/30 hover:text-amber-300'
                                      : 'border-white/[0.07] bg-white/[0.04] text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300'
                                  }`}
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Inline Date & Time Editor */}
                        {isEditing && (
                          <div className="animate-item-in mt-2.5 border-t border-white/[0.08] pt-2.5">
                            <div className="grid grid-cols-[1.25fr_0.9fr] gap-2">
                              <label className="block">
                                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                  Fecha del pedido
                                </span>
                                <input
                                  type="date"
                                  value={editDate}
                                  onChange={(e) => setEditDate(e.target.value)}
                                  className="w-full rounded-xl border border-white/10 bg-[#0D0D11] px-2.5 py-2 text-xs text-white focus:border-amber-500/60 focus:outline-none"
                                />
                              </label>
                              <label className="block">
                                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                  Hora
                                </span>
                                <input
                                  type="time"
                                  value={editTime}
                                  onChange={(e) => setEditTime(e.target.value)}
                                  className="w-full rounded-xl border border-white/10 bg-[#0D0D11] px-2.5 py-2 text-xs text-white focus:border-amber-500/60 focus:outline-none"
                                />
                              </label>
                            </div>

                            <div className="mt-2 flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isSavingDate}
                                onClick={() => setEditingOrderId(null)}
                                className="flex h-8 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 text-[11px] font-semibold text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={!editDate || isSavingDate}
                                onClick={() => void handleSaveDate(order)}
                                className="flex h-8 items-center justify-center gap-1 rounded-xl bg-amber-500 px-3 text-[11px] font-extrabold text-zinc-950 transition hover:bg-amber-400 active:scale-95 disabled:opacity-50"
                              >
                                {isSavingDate ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                <span>{isSavingDate ? 'Guardando...' : 'Guardar fecha'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          {balance.recentPayments.length > 0 && (
            <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Pagos recientes
              </p>
              {balance.recentPayments.slice(0, 4).map((pay) => (
                <div
                  key={pay.id}
                  className="flex items-center justify-between rounded-xl bg-[#131318] px-3 py-2 text-xs"
                >
                  <span className="text-zinc-400">
                    {formatShortDate(pay.payment_date)} ·{' '}
                    <span className="text-zinc-200">
                      {pay.payment_method === 'transferencia'
                        ? 'Transferencia'
                        : 'Efectivo'}
                    </span>
                    {pay.reference_note ? ` (${pay.reference_note})` : ''}
                  </span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    +{formatUSD(pay.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="grid shrink-0 grid-cols-[auto_1fr] gap-2 border-t border-white/[0.08] bg-[#0B0B0F] px-5 py-3.5">
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-white/[0.09] bg-[#16161C] px-3.5 text-xs font-semibold text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300 active:scale-[0.97]"
            title="Enviar resumen por WhatsApp"
          >
            <MessageCircle className="h-4 w-4" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            disabled={balance.totalDebt <= 0}
            onClick={() => onOpenPayment(balance)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 px-4 text-xs font-extrabold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.97] disabled:opacity-45"
          >
            <CreditCard className="h-4 w-4" />
            <span>REGISTRAR PAGO</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
