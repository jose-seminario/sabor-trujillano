import { useMemo, useState } from 'react';
import {
  BookUser,
  ChevronDown,
  ChevronUp,
  CreditCard,
  MessageCircle,
  Search,
  Users,
} from 'lucide-react';
import { formatShortDate } from '../lib/dates';
import { formatUSD, roundMoney } from '../lib/money';
import { rankAndFilterCustomers } from '../lib/text';
import type { Customer, CustomerBalance, OrderPaymentMethod } from '../types/database';
import { CustomersModal } from './CustomersModal';
import { FiadoPaymentModal } from './FiadoPaymentModal';

interface FiadosViewProps {
  customerBalances: CustomerBalance[];
  customers: Customer[];
  onRecordPayment: (input: {
    customerId: number;
    amount: number;
    paymentMethod: OrderPaymentMethod;
    referenceNote?: string;
  }) => Promise<boolean>;
  onCreateCustomer: (input: { name: string; phone?: string; notes?: string }) => Promise<Customer | null>;
  onUpdateCustomer: (
    id: number,
    input: { name: string; phone?: string; notes?: string },
  ) => Promise<boolean>;
}

export function FiadosView({
  customerBalances,
  customers,
  onRecordPayment,
  onCreateCustomer,
  onUpdateCustomer,
}: FiadosViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<CustomerBalance | null>(null);
  const [showCustomersModal, setShowCustomersModal] = useState(false);

  const debtors = useMemo(
    () =>
      customerBalances
        .filter((b) => b.totalDebt > 0)
        .sort((a, b) => b.totalDebt - a.totalDebt || a.customer.name.localeCompare(b.customer.name)),
    [customerBalances],
  );

  const totalPending = useMemo(
    () => roundMoney(debtors.reduce((acc, d) => acc + d.totalDebt, 0)),
    [debtors],
  );

  const filteredDebtors = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return debtors;
    const matchedCustomers = new Set(
      rankAndFilterCustomers(
        debtors.map((d) => d.customer),
        q,
      ).map((c) => c.id),
    );
    return debtors.filter((d) => matchedCustomers.has(d.customer.id));
  }, [debtors, searchQuery]);

  const buildWhatsAppUrl = (entry: CustomerBalance): string => {
    const lines = [
      `Hola ${entry.customer.name}, te comparto el resumen de tu cuenta con Sabor Trujillano:`,
      ...entry.openOrders.map((o) => {
        const rem = roundMoney(o.total_amount - o.amount_paid);
        return `• ${formatShortDate(o.delivery_date)}: ${o.quantity}× ${o.item_name} (${formatUSD(rem)})`;
      }),
      `Total pendiente: ${formatUSD(entry.totalDebt)}. ¡Gracias!`,
    ];
    const encoded = encodeURIComponent(lines.join('\n'));
    const digits = (entry.customer.phone ?? '').replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">Libreta de Fiados</h1>
          <p className="text-xs text-zinc-400">
            Cuentas acumuladas por cliente. Registra pagos en efectivo o cuando te muestren transferencia.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomersModal(true)}
          className="flex items-center gap-1.5 self-start rounded-full border border-white/[0.08] bg-[#111115] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-white/20"
        >
          <Users className="h-3.5 w-3.5 text-amber-400" />
          <span>Clientes ({customers.length})</span>
        </button>
      </div>

      {/* Hero Total Debt */}
      <div className="rounded-3xl border border-amber-500/25 bg-gradient-to-br from-[#141210] via-[#111115] to-[#111115] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Total por cobrar
            </span>
            <p className="mt-1 font-mono text-3xl font-extrabold text-amber-400 tabular-nums">
              {formatUSD(totalPending)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-[#0B0B0F] px-3.5 py-2 text-right">
            <span className="text-[11px] text-zinc-500">Clientes con saldo</span>
            <p className="font-mono text-base font-bold text-white tabular-nums">
              {debtors.length}
            </p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar cliente con fiado (ej. Ri)..."
          className="w-full rounded-2xl border border-white/[0.08] bg-[#111115] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
        />
      </div>

      {/* Debtors List */}
      {filteredDebtors.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-[#0E0E12] px-6 py-12 text-center">
          <BookUser className="mb-2.5 h-8 w-8 text-emerald-400/70" />
          <p className="text-sm font-semibold text-zinc-200">
            {debtors.length === 0
              ? 'No hay cuentas fiadas pendientes'
              : 'Ningún cliente coincide con tu búsqueda'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cuando Zack marque un pedido como &ldquo;ENTREGADO FIADO&rdquo;, aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredDebtors.map((entry) => {
            const expanded = expandedId === entry.customer.id;
            return (
              <div
                key={entry.customer.id}
                className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#111115]"
              >
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((curr) =>
                        curr === entry.customer.id ? null : entry.customer.id,
                      )
                    }
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-base font-bold text-white">
                          {entry.customer.name}
                        </h2>
                        {expanded ? (
                          <ChevronUp className="h-4 w-4 text-zinc-500" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-zinc-500" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {entry.openOrders.length}{' '}
                        {entry.openOrders.length === 1 ? 'pedido pendiente' : 'pedidos pendientes'}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                        Debe
                      </span>
                      <p className="font-mono text-xl font-extrabold text-amber-400 tabular-nums">
                        {formatUSD(entry.totalDebt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <a
                      href={buildWhatsAppUrl(entry)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-10 items-center justify-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#16161C] px-3 text-xs font-semibold text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
                      title="Enviar resumen por WhatsApp"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setPaymentTarget(entry)}
                      className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 px-4 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98] sm:flex-none"
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>REGISTRAR PAGO</span>
                    </button>
                  </div>
                </div>

                {/* Expanded itemized history */}
                {expanded && (
                  <div className="space-y-3 border-t border-white/[0.07] bg-[#0B0B0F] p-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Detalle de pedidos fiados
                      </p>
                      {entry.openOrders.map((order) => {
                        const rem = roundMoney(order.total_amount - order.amount_paid);
                        return (
                          <div
                            key={order.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#131318] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-zinc-200">
                                <span className="font-mono text-amber-400">
                                  {order.quantity}×
                                </span>{' '}
                                {order.item_name}
                                {order.note ? (
                                  <span className="text-zinc-400"> · {order.note}</span>
                                ) : null}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                {formatShortDate(order.delivery_date)}
                                {order.amount_paid > 0
                                  ? ` · Abonado ${formatUSD(order.amount_paid)} de ${formatUSD(order.total_amount)}`
                                  : ''}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-bold text-amber-300 tabular-nums">
                              {formatUSD(rem)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {entry.recentPayments.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                          Pagos recientes
                        </p>
                        {entry.recentPayments.slice(0, 4).map((pay) => (
                          <div
                            key={pay.id}
                            className="flex items-center justify-between rounded-xl bg-[#111115] px-3 py-2 text-xs"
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
                )}
              </div>
            );
          })}
        </div>
      )}

      {paymentTarget && (
        <FiadoPaymentModal
          balance={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSubmit={async (payload) => {
            const ok = await onRecordPayment(payload);
            if (ok) setPaymentTarget(null);
            return ok;
          }}
        />
      )}

      {showCustomersModal && (
        <CustomersModal
          customers={customers}
          customerBalances={customerBalances}
          onClose={() => setShowCustomersModal(false)}
          onCreateCustomer={onCreateCustomer}
          onUpdateCustomer={onUpdateCustomer}
        />
      )}
    </div>
  );
}
