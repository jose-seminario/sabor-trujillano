import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Sparkles, SlidersHorizontal, Utensils } from 'lucide-react';
import { formatUSD } from '../lib/money';
import { normalizeSearch } from '../lib/text';
import type { Customer, MenuCategory, MenuItem, Order } from '../types/database';
import { DateStrip } from './DateStrip';
import { MenuEditorModal } from './MenuEditorModal';
import { OrderFlowModal } from './OrderFlowModal';

interface MenuViewProps {
  menuItems: MenuItem[];
  customers: Customer[];
  orders: Order[];
  debtByCustomerId: Map<number, number>;
  selectedDate: string;
  onDateChange: (date: string) => void;
  onCreateCustomer: (input: { name: string; phone?: string; notes?: string }) => Promise<Customer | null>;
  onCreateOrder: (input: {
    deliveryDate: string;
    customer: Customer;
    menuItem: MenuItem;
    quantity: number;
    note: string | null;
    isExtra: boolean;
  }) => Promise<Order | null>;
  onUpsertMenuItem: (input: {
    id?: number;
    name: string;
    category: MenuCategory;
    price: number;
    is_active: boolean;
    sort_order?: number;
  }) => Promise<boolean>;
  onDeleteMenuItem: (id: number) => Promise<boolean>;
}

const CATEGORIES: Array<{ id: 'todos' | MenuCategory; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'desayuno', label: 'Desayunos' },
  { id: 'almuerzo', label: 'Almuerzos' },
  { id: 'bebida', label: 'Bebidas' },
  { id: 'extra', label: 'Extras' },
];

const CATEGORY_BADGE: Record<MenuCategory, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  bebida: 'Bebida',
  extra: 'Extra',
};

export function MenuView({
  menuItems,
  customers,
  orders,
  debtByCustomerId,
  selectedDate,
  onDateChange,
  onCreateCustomer,
  onCreateOrder,
  onUpsertMenuItem,
  onDeleteMenuItem,
}: MenuViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'todos' | MenuCategory>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [editMode, setEditMode] = useState(false);

  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [stickyCustomer, setStickyCustomer] = useState<Customer | null>(null);
  const [editorTarget, setEditorTarget] = useState<MenuItem | null | undefined>(undefined);

  const todayOrderCountByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const o of orders) {
      if (o.kitchen_status !== 'cancelado') {
        counts[o.delivery_date] = (counts[o.delivery_date] ?? 0) + o.quantity;
      }
    }
    return counts;
  }, [orders]);

  const visibleItems = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    return menuItems.filter((item) => {
      if (!editMode && !item.is_active) return false;
      if (categoryFilter !== 'todos' && item.category !== categoryFilter) return false;
      if (q && !normalizeSearch(item.name).includes(q)) return false;
      return true;
    });
  }, [menuItems, editMode, categoryFilter, searchQuery]);

  const handleDishTap = (item: MenuItem) => {
    if (editMode) {
      setEditorTarget(item);
      return;
    }
    setSelectedDish(item);
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">Menú &amp; Nuevo Pedido</h1>
          <p className="text-xs text-zinc-400">
            {editMode
              ? 'Toca cualquier plato para editarlo, pausarlo o cambiar el precio.'
              : stickyCustomer
                ? `Agregando otro plato para ${stickyCustomer.name} (toca para cambiar)`
                : 'Toca un plato para elegir cliente y enviar directo a cocina.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {stickyCustomer && !editMode && (
            <button
              type="button"
              onClick={() => setStickyCustomer(null)}
              className="flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Para: {stickyCustomer.name} ×</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
              editMode
                ? 'bg-amber-500 text-zinc-950'
                : 'border border-white/[0.08] bg-[#111115] text-zinc-300 hover:border-white/20 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{editMode ? 'Listo de editar' : 'Editar menú'}</span>
          </button>
        </div>
      </div>

      {/* Date Strip + Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <DateStrip
          value={selectedDate}
          onChange={onDateChange}
          badgeByDate={todayOrderCountByDate}
        />

        <div className="relative w-full md:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar plato..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#111115] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = categoryFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-white/[0.12] text-white ring-1 ring-white/20'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              {cat.label}
            </button>
          );
        })}

        {editMode && (
          <button
            type="button"
            onClick={() => setEditorTarget(null)}
            className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition hover:bg-emerald-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nuevo plato</span>
          </button>
        )}
      </div>

      {/* Menu Grid */}
      {visibleItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-[#0E0E12] px-6 py-12 text-center">
          <Utensils className="mb-3 h-7 w-7 text-zinc-600" />
          <p className="text-sm font-semibold text-zinc-300">No hay platos para mostrar</p>
          <p className="mt-1 text-xs text-zinc-500">
            Prueba otra categoría o activa &ldquo;Editar menú&rdquo; para agregar platos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleDishTap(item)}
              className={`group flex items-center justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                item.is_active
                  ? 'border-white/[0.08] bg-[#111115] hover:border-amber-500/40 hover:bg-[#16161C]'
                  : 'border-white/[0.04] bg-[#0B0B0E] opacity-55 hover:opacity-85'
              }`}
            >
              <div className="min-w-0 pr-3">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-white group-hover:text-amber-200">
                    {item.name}
                  </span>
                  {!item.is_active && (
                    <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                      Pausado
                    </span>
                  )}
                </div>
                <span className="mt-1 inline-block text-[11px] font-medium text-zinc-500">
                  {CATEGORY_BADGE[item.category]}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span className="font-mono text-base font-bold text-amber-400 tabular-nums">
                  {formatUSD(item.price)}
                </span>
                {editMode ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.07] text-zinc-300">
                    <Pencil className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-400 transition group-hover:bg-amber-500 group-hover:text-zinc-950">
                    <Plus className="h-4 w-4" />
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Order Flow Modal */}
      {selectedDish && (
        <OrderFlowModal
          dish={selectedDish}
          initialDate={selectedDate}
          initialCustomer={stickyCustomer}
          customers={customers}
          debtByCustomerId={debtByCustomerId}
          onClose={() => setSelectedDish(null)}
          onCreateCustomer={onCreateCustomer}
          onSubmitOrder={async (payload) => {
            const created = await onCreateOrder(payload);
            if (created) {
              setSelectedDish(null);
            }
            return created;
          }}
          onSubmitAndContinueSameCustomer={async (payload) => {
            const created = await onCreateOrder(payload);
            if (created) {
              setStickyCustomer(payload.customer);
              setSelectedDish(null);
            }
            return created;
          }}
        />
      )}

      {/* Menu Editor Modal */}
      {editorTarget !== undefined && (
        <MenuEditorModal
          item={editorTarget}
          onClose={() => setEditorTarget(undefined)}
          onSave={onUpsertMenuItem}
          onDelete={onDeleteMenuItem}
        />
      )}
    </div>
  );
}
