import { useState } from 'react';
import { Check, KeyRound, X } from 'lucide-react';
import { updateStaffPin } from '../lib/auth';
import type { StaffUser } from '../types/database';

interface ChangePinModalProps {
  user: StaffUser;
  onClose: () => void;
  onSuccess: () => void;
}

export function ChangePinModal({ user, onClose, onSuccess }: ChangePinModalProps) {
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const sanitizeDigits = (val: string) => val.replace(/\D/g, '').slice(0, 4);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (newPin.length !== 4) {
      setErrorMsg('La nueva clave debe tener 4 dígitos.');
      return;
    }
    if (newPin !== confirmPin) {
      setErrorMsg('Las dos claves no coinciden.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    const { error } = await updateStaffPin(newPin);
    setSaving(false);

    if (error) {
      setErrorMsg(`No se pudo cambiar la clave: ${error}`);
      return;
    }

    onSuccess();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-sm rounded-t-3xl border border-white/10 bg-[#0E0E12] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              Cambiar clave de {user.displayName}
            </h2>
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Nueva clave (4 números)
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
              value={newPin}
              onChange={(e) => {
                setErrorMsg(null);
                setNewPin(sanitizeDigits(e.target.value));
              }}
              placeholder="••••"
              className="w-full rounded-xl border border-white/10 bg-[#15151B] px-4 py-3 text-center font-mono text-lg tracking-[0.4em] text-white placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Confirmar nueva clave
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
              value={confirmPin}
              onChange={(e) => {
                setErrorMsg(null);
                setConfirmPin(sanitizeDigits(e.target.value));
              }}
              placeholder="••••"
              className="w-full rounded-xl border border-white/10 bg-[#15151B] px-4 py-3 text-center font-mono text-lg tracking-[0.4em] text-white placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-center text-xs font-medium text-rose-300">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || newPin.length !== 4 || confirmPin.length !== 4}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-sm font-extrabold text-zinc-950 transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-45"
          >
            <Check className="h-4 w-4" />
            <span>{saving ? 'Guardando...' : 'GUARDAR NUEVA CLAVE'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
