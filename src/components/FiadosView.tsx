import { useMemo, useState } from 'react';
import { BookUser, ChevronRight, Search, Users } from 'lucide-react';
import { formatLocalDateTime } from '../lib/dates';
import { formatUSD, roundMoney } from '../lib/money';
import { rankAndFilterCustomers } from '../lib/text';
import type {
  Customer,
  CustomerBalance,
  Order,
  OrderPaymentMethod,
} from '../types/database';
import { CustomersModal } from './CustomersModal';
import { FiadoCustomerModal } from './FiadoCustomerModal';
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
  onDeleteOrder: (order: Order) => Promise<boolean>;
  onUpdateOrderDate: (
    orderId: number,
    input: { deliveryDate: string; createdAtISO: string },
  ) => Promise<boolean>;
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
  onDeleteOrder,
  onUpdateOrderDate,
  onCreateCustomer,
  onUpdateCustomer,
}: FiadosViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<CustomerBalance | null>(null);
  const [showCustomersModal, setShowCustomersModal] = useState(false);

  const debtors = useMemo(
    () =>
      customerBalances
        .filter((b) => b.totalDebt > 0)
        .sort((a, b) => b.totalDebt - a.totalDebt || a.customer.name.localeCompare(b.customer.name)),
    [customerBalances],
  );

  const selectedBalance = useMemo(() => {
    if (selectedCustomerId === null) return null;
    return customerBalances.find((b) => b.customer.id === selectedCustomerId) ?? null;
  }, [customerBalances, selectedCustomerId]);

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
        return `• ${formatLocalDateTime(o.created_at)}: ${o.quantity}× ${o.item_name} (${formatUSD(rem)})`;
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
            Toca un cliente para ver sus pedidos por día, eliminar errores o registrar pagos.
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

      {/* Minimalist Debtors List: Name + Amount Only (click to open animated modal) */}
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
        <div className="space-y-2.5">
          {filteredDebtors.map((entry, idx) => (
            <button
              key={entry.customer.id}
              type="button"
              style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
              onClick={() => setSelectedCustomerId(entry.customer.id)}
              className="animate-item-in group flex w-full items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#111115] px-5 py-4 text-left transition hover:border-amber-500/40 hover:bg-[#16161C] active:scale-[0.985]"
            >
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-white transition group-hover:text-amber-200">
                  {entry.customer.name}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {entry.openOrders.length}{' '}
                  {entry.openOrders.length === 1 ? 'pedido pendiente' : 'pedidos pendientes'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Debe
                  </span>
                  <span className="font-mono text-xl font-extrabold text-amber-400 tabular-nums">
                    {formatUSD(entry.totalDebt)}
                  </span>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.04] text-zinc-500 transition group-hover:translate-x-0.5 group-hover:bg-amber-500/15 group-hover:text-amber-300">
                  <ChevronRight className="h-4 w-4" />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Animated Customer Fiado Detail Modal */}
      {selectedBalance && (
        <FiadoCustomerModal
          balance={selectedBalance}
          onClose={() => setSelectedCustomerId(null)}
          onDeleteOrder={onDeleteOrder}
          onUpdateOrderDate={onUpdateOrderDate}
          whatsAppUrl={buildWhatsAppUrl(selectedBalance)}
          onOpenPayment={(bal) => {
            setSelectedCustomerId(null);
            setPaymentTarget(bal);
          }}
        />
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
