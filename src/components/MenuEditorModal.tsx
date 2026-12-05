import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { MenuCategory, MenuItem } from '../types/database';

interface MenuEditorModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onSave: (input: {
    id?: number;
    name: string;
    category: MenuCategory;
    price: number;
    is_active: boolean;
    sort_order?: number;
  }) => Promise<boolean>;
  onDelete: (id: number) => Promise<boolean>;
}

const CATEGORIES: Array<{ id: MenuCategory; label: string }> = [
  { id: 'desayuno', label: 'Desayuno' },
  { id: 'almuerzo', label: 'Almuerzo' },
  { id: 'bebida', label: 'Bebida' },
  { id: 'extra', label: 'Extra' },
];

export function MenuEditorModal({ item, onClose, onSave, onDelete }: MenuEditorModalProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<MenuCategory>(item?.category ?? 'desayuno');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [isActive, setIsActive] = useState(item?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number.parseFloat(price);
    if (!name.trim() || !Number.isFinite(numericPrice) || numericPrice < 0 || saving) return;

    setSaving(true);
    const ok = await onSave({
      id: item?.id,
      name: name.trim(),
      category,
      price: numericPrice,
      is_active: isActive,
      sort_order: item?.sort_order ?? 100,
    });
    setSaving(false);
    if (ok) onClose();
  };

  const handleDelete = async () => {
    if (!item || saving) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    const ok = await onDelete(item.id);
    setSaving(false);
    if (ok) onClose();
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
            {item ? 'Editar plato' : 'Nuevo plato'}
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
              Nombre del plato
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Pan con Chancho"
              className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MenuCategory)}
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3 py-2.5 text-sm text-white focus:border-amber-500/60 focus:outline-none"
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
                Precio (USD)
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.25"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="7.00"
                className="w-full rounded-xl border border-white/10 bg-[#15151B] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/[0.08] bg-[#14141A] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">Disponible hoy</p>
              <p className="text-[11px] text-zinc-500">
                Desactívalo si no lo preparan hoy para ocultarlo del menú rápido
              </p>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            {item && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDelete()}
                className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                  confirmDelete
                    ? 'border-rose-500 bg-rose-500 font-extrabold text-zinc-950 hover:bg-rose-400'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                }`}
              >
                <Trash2 className="h-4 w-4" />
                <span>{confirmDelete ? '¿Seguro? Borrar' : 'Eliminar'}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar plato'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
