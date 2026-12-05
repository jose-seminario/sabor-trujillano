import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { formatTimeShort } from '../lib/dates';
import type { Order } from '../types/database';
import { DateStrip } from './DateStrip';

interface KitchenViewProps {
  orders: Order[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkDishBatchReady: (orderIds: number[], itemName: string) => Promise<boolean>;
  onSetOrderStatus: (
    orderId: number,
    nextStatus: 'pendiente' | 'listo' | 'cancelado',
  ) => Promise<boolean>;
}

interface DishBatchGroup {
  itemName: string;
  orderIds: number[];
  totalQty: number;
  normalQty: number;
  noteBreakdown: Array<{ note: string; qty: number }>;
}

export function KitchenView({
  orders,
  selectedDate,
  onDateChange,
  soundEnabled,
  onToggleSound,
  onMarkDishBatchReady,
  onSetOrderStatus,
}: KitchenViewProps) {
  const [showReadySection, setShowReadySection] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  useEffect(() => {
    if (confirmCancelId === null) return;
    const t = window.setTimeout(() => setConfirmCancelId(null), 3500);
    return () => window.clearTimeout(t);
  }, [confirmCancelId]);

  const pendingBadgeByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const o of orders) {
      if (o.kitchen_status === 'pendiente') {
        map[o.delivery_date] = (map[o.delivery_date] ?? 0) + o.quantity;
      }
    }
    return map;
  }, [orders]);

  const dateOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.delivery_date === selectedDate && o.kitchen_status !== 'cancelado',
      ),
    [orders, selectedDate],
  );

  const pendingOrders = useMemo(
    () =>
      dateOrders
        .filter((o) => o.kitchen_status === 'pendiente')
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [dateOrders],
  );

  const readyOrders = useMemo(
    () =>
      dateOrders
        .filter((o) => o.kitchen_status === 'listo')
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [dateOrders],
  );

  const dishBatches = useMemo<DishBatchGroup[]>(() => {
    const map = new Map<
      string,
      { orderIds: number[]; totalQty: number; normalQty: number; notes: Map<string, number> }
    >();

    for (const o of pendingOrders) {
      const entry = map.get(o.item_name) ?? {
        orderIds: [],
        totalQty: 0,
        normalQty: 0,
        notes: new Map<string, number>(),
      };
      entry.orderIds.push(o.id);
      entry.totalQty += o.quantity;
      const cleanNote = o.note?.trim();
      if (cleanNote) {
        entry.notes.set(cleanNote, (entry.notes.get(cleanNote) ?? 0) + o.quantity);
      } else {
        entry.normalQty += o.quantity;
      }
      map.set(o.item_name, entry);
    }

    return Array.from(map.entries())
      .map(([itemName, data]) => ({
        itemName,
        orderIds: data.orderIds,
        totalQty: data.totalQty,
        normalQty: data.normalQty,
        noteBreakdown: Array.from(data.notes.entries()).map(([note, qty]) => ({
          note,
          qty,
        })),
      }))
      .sort((a, b) => b.totalQty - a.totalQty || a.itemName.localeCompare(b.itemName));
  }, [pendingOrders]);

  const totalPendingUnits = useMemo(
    () => pendingOrders.reduce((acc, o) => acc + o.quantity, 0),
    [pendingOrders],
  );

  const handleBatchReady = async (batch: DishBatchGroup) => {
    setBusyKey(`batch:${batch.itemName}`);
    await onMarkDishBatchReady(batch.orderIds, batch.itemName);
    setBusyKey(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">Cocina en Vivo</h1>
          <p className="text-xs text-zinc-400">
            Recuento total por plato para preparar rápido + detalle de notas por cliente.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          className={`flex items-center gap-1.5 self-start rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            soundEnabled
              ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border border-white/[0.08] bg-[#111115] text-zinc-400'
          }`}
        >
          {soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
          <span>{soundEnabled ? 'Alerta sonora activa' : 'Sonido silenciado'}</span>
        </button>
      </div>

      <DateStrip
        value={selectedDate}
        onChange={onDateChange}
        badgeByDate={pendingBadgeByDate}
      />

      {/* SECTION 1: Batch Totals by Dish */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Recuento total por preparar
          </h2>
          <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
            {totalPendingUnits} {totalPendingUnits === 1 ? 'plato pendiente' : 'platos pendientes'}
          </span>
        </div>

        {dishBatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-[#0E0E12] px-6 py-10 text-center">
            <ChefHat className="mb-2.5 h-8 w-8 text-emerald-400/70" />
            <p className="text-sm font-semibold text-zinc-200">
              Todo cocinado para esta fecha
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Los pedidos nuevos de Zack aparecerán aquí al instante.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {dishBatches.map((batch) => {
              const isBusy = busyKey === `batch:${batch.itemName}`;
              return (
                <div
                  key={batch.itemName}
                  className="flex flex-col justify-between rounded-3xl border border-amber-500/25 bg-[#111115] p-4 shadow-lg shadow-black/40"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-3xl font-extrabold text-amber-400 tabular-nums">
                          {batch.totalQty}
                        </span>
                        <h3 className="text-base font-bold text-white">{batch.itemName}</h3>
                      </div>
                    </div>

                    {/* Note Breakdown */}
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {batch.normalQty > 0 && (
                        <span className="rounded-full border border-white/[0.08] bg-[#18181F] px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                          {batch.normalQty} {batch.normalQty === 1 ? 'normal' : 'normales'}
                        </span>
                      )}
                      {batch.noteBreakdown.map((nb) => (
                        <span
                          key={nb.note}
                          className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200"
                        >
                          {nb.qty} · {nb.note}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleBatchReady(batch)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-extrabold tracking-wide text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {isBusy ? 'MARCANDO...' : `MARCAR LISTOS (${batch.totalQty})`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: Detailed Queue by Customer (for packing notes) */}
      {pendingOrders.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Detalle por cliente (para empacar con sus notas)
          </h2>

          <div className="space-y-2">
            {pendingOrders.map((order) => {
              const confirmingCancel = confirmCancelId === order.id;
              return (
                <div
                  key={order.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#111115] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                        {order.quantity}×
                      </span>
                      <span className="text-sm font-bold text-white">{order.item_name}</span>
                      <span className="text-xs text-zinc-400">→ {order.customer_name}</span>
                      {order.is_extra && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          <Sparkles className="h-2.5 w-2.5" /> Extra
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.note ? (
                        <span className="rounded-lg border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-xs font-semibold text-amber-200">
                          Nota: {order.note}
                        </span>
                      ) : (
                        <span className="text-[11px] text-zinc-500">Sin nota</span>
                      )}
                      <span className="text-[11px] text-zinc-600">
                        · {formatTimeShort(order.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {confirmingCancel ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmCancelId(null);
                          void onSetOrderStatus(order.id, 'cancelado');
                        }}
                        className="flex h-9 items-center gap-1 rounded-xl bg-rose-500 px-3 text-xs font-extrabold text-zinc-950 transition hover:bg-rose-400 active:scale-[0.97]"
                      >
                        <span>¿Cancelar?</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        title="Cancelar pedido"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-[#16161C] text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void onSetOrderStatus(order.id, 'listo')}
                      className="flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/35 transition hover:bg-emerald-500/25 active:scale-[0.97]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Listo</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 3: Already Marked Ready (collapsible undo safety net) */}
      {readyOrders.length > 0 && (
        <section className="rounded-2xl border border-white/[0.06] bg-[#0D0D11]">
          <button
            type="button"
            onClick={() => setShowReadySection((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Ya marcados como listos ({readyOrders.length})
            </span>
            {showReadySection ? (
              <ChevronUp className="h-4 w-4 text-zinc-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-500" />
            )}
          </button>

          {showReadySection && (
            <div className="space-y-2 border-t border-white/[0.06] p-3">
              {readyOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#131318] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-200">
                      <span className="font-mono text-emerald-400">{order.quantity}×</span>{' '}
                      {order.item_name} · {order.customer_name}
                    </p>
                    {order.note && (
                      <p className="truncate text-[11px] text-amber-300/80">
                        Nota: {order.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void onSetOrderStatus(order.id, 'pendiente')}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-400 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Devolver</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
