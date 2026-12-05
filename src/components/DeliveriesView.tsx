import { useMemo, useState } from 'react';
import {
  Banknote,
  BookMarked,
  CheckCircle2,
  Clock,
  PackageCheck,
  RotateCcw,
  Search,
  Smartphone,
} from 'lucide-react';
import { formatUSD } from '../lib/money';
import { normalizeSearch } from '../lib/text';
import type { Order, OrderPaymentMethod } from '../types/database';
import { DateStrip } from './DateStrip';

interface DeliveriesViewProps {
  orders: Order[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  onDeliverPaid: (order: Order, method: OrderPaymentMethod) => Promise<boolean>;
  onDeliverFiado: (order: Order) => Promise<boolean>;
  onUndoDelivery: (order: Order) => Promise<boolean>;
}

export function DeliveriesView({
  orders,
  selectedDate,
  onDateChange,
  onDeliverPaid,
  onDeliverFiado,
  onUndoDelivery,
}: DeliveriesViewProps) {
  const [filterMode, setFilterMode] = useState<'por_entregar' | 'entregados'>('por_entregar');
  const [searchQuery, setSearchQuery] = useState('');
  const [methodByOrderId, setMethodByOrderId] = useState<Record<number, OrderPaymentMethod>>({});
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);

  const pendingDeliveryBadgeByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const o of orders) {
      if (o.kitchen_status === 'pendiente' || o.kitchen_status === 'listo') {
        map[o.delivery_date] = (map[o.delivery_date] ?? 0) + 1;
      }
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    const list = orders.filter((o) => {
      if (o.delivery_date !== selectedDate || o.kitchen_status === 'cancelado') return false;
      if (filterMode === 'por_entregar') {
        if (o.kitchen_status !== 'listo' && o.kitchen_status !== 'pendiente') return false;
      } else if (o.kitchen_status !== 'entregado') {
        return false;
      }
      if (q) {
        const matchCustomer = normalizeSearch(o.customer_name).includes(q);
        const matchItem = normalizeSearch(o.item_name).includes(q);
        if (!matchCustomer && !matchItem) return false;
      }
      return true;
    });

    // Prioritize "listo" first in por_entregar
    return list.sort((a, b) => {
      if (filterMode === 'por_entregar') {
        if (a.kitchen_status !== b.kitchen_status) {
          return a.kitchen_status === 'listo' ? -1 : 1;
        }
      }
      return b.id - a.id;
    });
  }, [orders, selectedDate, filterMode, searchQuery]);

  const counts = useMemo(() => {
    let toDeliver = 0;
    let delivered = 0;
    for (const o of orders) {
      if (o.delivery_date !== selectedDate) continue;
      if (o.kitchen_status === 'pendiente' || o.kitchen_status === 'listo') toDeliver += 1;
      if (o.kitchen_status === 'entregado') delivered += 1;
    }
    return { toDeliver, delivered };
  }, [orders, selectedDate]);

  const getMethod = (orderId: number): OrderPaymentMethod =>
    methodByOrderId[orderId] ?? 'efectivo';

  const handleDeliverPaid = async (order: Order) => {
    setBusyOrderId(order.id);
    await onDeliverPaid(order, getMethod(order.id));
    setBusyOrderId(null);
  };

  const handleDeliverFiado = async (order: Order) => {
    setBusyOrderId(order.id);
    await onDeliverFiado(order);
    setBusyOrderId(null);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-white">Entregas (Zack)</h1>
        <p className="text-xs text-zinc-400">
          Marca cada entrega como pagada o fiada al instante para sumar a la cuenta del cliente.
        </p>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <DateStrip
          value={selectedDate}
          onChange={onDateChange}
          badgeByDate={pendingDeliveryBadgeByDate}
        />

        <div className="relative w-full md:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar cliente o plato..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#111115] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterMode('por_entregar')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            filterMode === 'por_entregar'
              ? 'bg-zinc-100 text-zinc-950'
              : 'border border-white/[0.08] bg-[#111115] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>Por entregar</span>
          <span className="font-mono text-[11px] tabular-nums">({counts.toDeliver})</span>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode('entregados')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            filterMode === 'entregados'
              ? 'bg-zinc-100 text-zinc-950'
              : 'border border-white/[0.08] bg-[#111115] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>Entregados</span>
          <span className="font-mono text-[11px] tabular-nums">({counts.delivered})</span>
        </button>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-[#0E0E12] px-6 py-12 text-center">
          <PackageCheck className="mb-2.5 h-8 w-8 text-zinc-600" />
          <p className="text-sm font-semibold text-zinc-300">
            {filterMode === 'por_entregar'
              ? 'No hay entregas pendientes para esta fecha'
              : 'Aún no hay entregas registradas en esta fecha'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredOrders.map((order) => {
            const isReady = order.kitchen_status === 'listo';
            const isDelivered = order.kitchen_status === 'entregado';
            const method = getMethod(order.id);
            const busy = busyOrderId === order.id;

            return (
              <div
                key={order.id}
                className={`flex flex-col justify-between rounded-3xl border p-4 transition ${
                  isReady
                    ? 'border-emerald-500/30 bg-[#111115]'
                    : 'border-white/[0.08] bg-[#111115]'
                }`}
              >
                <div>
                  {/* Customer + Status Pill */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-white">
                        {order.customer_name}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-zinc-300">
                        <span className="font-mono text-amber-400 tabular-nums">
                          {order.quantity}×
                        </span>{' '}
                        {order.item_name}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="font-mono text-base font-bold text-white tabular-nums">
                        {formatUSD(order.total_amount)}
                      </span>
                      <div className="mt-1">
                        {isDelivered ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              order.payment_status === 'pagado'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {order.payment_status === 'pagado'
                              ? `Pagado · ${order.payment_method === 'transferencia' ? 'Transf.' : 'Efectivo'}`
                              : 'Fiado'}
                          </span>
                        ) : isReady ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Listo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Clock className="h-3 w-3" /> En cocina
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {order.note && (
                    <p className="mt-2 inline-block rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200">
                      Nota: {order.note}
                    </p>
                  )}
                </div>

                {/* Delivery Actions */}
                {!isDelivered ? (
                  <div className="mt-4 space-y-2.5">
                    {/* Quick payment method selector for ENTREGADO PAGADO */}
                    <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#16161C] px-3 py-1.5">
                      <span className="text-[11px] font-medium text-zinc-400">
                        Si paga ahora:
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setMethodByOrderId((prev) => ({
                              ...prev,
                              [order.id]: 'efectivo',
                            }))
                          }
                          className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                            method === 'efectivo'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          <Banknote className="h-3 w-3" /> Efectivo
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMethodByOrderId((prev) => ({
                              ...prev,
                              [order.id]: 'transferencia',
                            }))
                          }
                          className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                            method === 'transferencia'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          <Smartphone className="h-3 w-3" /> Transf.
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeliverPaid(order)}
                        className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 px-3 py-3 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>ENTREGADO PAGADO</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeliverFiado(order)}
                        className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-500/50 bg-amber-500/15 px-3 py-3 text-xs font-extrabold text-amber-300 transition hover:bg-amber-500/25 active:scale-[0.98] disabled:opacity-50"
                      >
                        <BookMarked className="h-4 w-4 shrink-0" />
                        <span>ENTREGADO FIADO</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                    <span className="text-[11px] text-zinc-500">
                      {order.payment_status === 'fiado' && order.amount_paid > 0
                        ? `Abonado ${formatUSD(order.amount_paid)} de ${formatUSD(order.total_amount)}`
                        : 'Entregado correctamente'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onUndoDelivery(order)}
                      className="flex items-center gap-1 rounded-lg border border-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-zinc-400 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Deshacer</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
