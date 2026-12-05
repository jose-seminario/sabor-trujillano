import { useMemo, useState } from 'react';
import { Pencil, Search, UserPlus, X } from 'lucide-react';
import { formatUSD } from '../lib/money';
import { rankAndFilterCustomers } from '../lib/text';
import type { Customer, CustomerBalance } from '../types/database';

interface CustomersModalProps {
  customers: Customer[];
  customerBalances: CustomerBalance[];
  onClose: () => void;
  onCreateCustomer: (input: { name: string; phone?: string; notes?: string }) => Promise<Customer | null>;
  onUpdateCustomer: (
    id: number,
    input: { name: string; phone?: string; notes?: string },
  ) => Promise<boolean>;
}

export function CustomersModal({
  customers,
  customerBalances,
  onClose,
  onCreateCustomer,
  onUpdateCustomer,
}: CustomersModalProps) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const debtMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const b of customerBalances) {
      map.set(b.customer.id, b.totalDebt);
    }
    return map;
  }, [customerBalances]);

  const filtered = useMemo(() => rankAndFilterCustomers(customers, query), [customers, query]);

  const openCreate = () => {
    setEditing(null);
    setCreating(true);
    setName(query.trim());
    setPhone('');
    setNotes('');
  };

  const openEdit = (c: Customer) => {
    setCreating(false);
    setEditing(c);
    setName(c.name);
    setPhone(c.phone ?? '');
    setNotes(c.notes ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    if (editing) {
      const ok = await onUpdateCustomer(editing.id, { name, phone, notes });
      if (ok) setEditing(null);
    } else {
      const created = await onCreateCustomer({ name, phone, notes });
      if (created) {
        setCreating(false);
        setQuery('');
      }
    }
    setSaving(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-slide-up flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0E0E12] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-base font-bold text-white">Directorio de Clientes</h2>
          <div className="flex items-center gap-2">
            {!creating && !editing && (
              <button
                type="button"
                onClick={openCreate}
                className="flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Nuevo</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {creating || editing ? (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3 p-5">
            <h3 className="text-sm font-bold text-white">
              {editing ? `Editar a ${editing.name}` : 'Nuevo cliente'}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">Nombre *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Richard"
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">
                WhatsApp / Teléfono (opcional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. +1 305 555 1234"
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">
                Referencia / Área (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Bodega 2, turno mañana"
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
                className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs font-semibold text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-zinc-950"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col p-4">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar clientes..."
                className="w-full rounded-xl border border-white/10 bg-[#15151B] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
              />
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  No hay clientes registrados con ese filtro.
                </p>
              ) : (
                filtered.map((c) => {
                  const debt = debtMap.get(c.id) ?? 0;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-[#14141A] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{c.name}</p>
                        <p className="truncate text-[11px] text-zinc-500">
                          {c.phone || c.notes || 'Sin teléfono'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {debt > 0 && (
                          <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                            {formatUSD(debt)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-400 hover:text-white"
                          title="Editar cliente"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
