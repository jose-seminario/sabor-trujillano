import { useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck, UtensilsCrossed } from 'lucide-react';
import { STAFF_PROFILES, toStaffEmail, toStaffPassword } from '../lib/auth';
import { supabase } from '../lib/supabase';

interface LoginScreenProps {
  onSuccess?: () => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [selectedUser, setSelectedUser] = useState<'zack' | 'medelin'>('zack');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitPin = async (pinValue: string) => {
    if (!supabase || pinValue.length !== 4 || loading) return;
    setLoading(true);
    setErrorMsg(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: toStaffEmail(selectedUser),
      password: toStaffPassword(pinValue),
    });

    if (error) {
      setErrorMsg('Clave incorrecta. Intenta nuevamente.');
      setPin('');
      setLoading(false);
      return;
    }

    setLoading(false);
    onSuccess?.();
  };

  const handleDigit = (digit: string) => {
    if (loading || pin.length >= 4) return;
    setErrorMsg(null);
    const next = `${pin}${digit}`;
    setPin(next);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (loading || pin.length === 0) return;
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length === 4) {
        void submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#070709] px-5 py-8 text-zinc-100">
      {/* Subtle obsidian ambient glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-amber-500/10 blur-[120px]" />

      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#111115] shadow-lg shadow-black/50">
            <UtensilsCrossed className="h-5 w-5 text-amber-400" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">Zack &amp; Medelin</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Pedidos, cocina en vivo, fiados y caja semanal
          </p>
        </div>

        {/* Profile Selector */}
        <div className="mb-6 grid grid-cols-2 gap-2.5">
          {STAFF_PROFILES.map((profile) => {
            const active = selectedUser === profile.username;
            return (
              <button
                key={profile.username}
                type="button"
                onClick={() => {
                  setSelectedUser(profile.username);
                  setErrorMsg(null);
                }}
                className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  active
                    ? 'border-amber-500/60 bg-amber-500/10 shadow-[0_0_24px_-8px_rgba(245,158,11,0.35)]'
                    : 'border-white/[0.08] bg-[#111115] hover:border-white/15 hover:bg-[#16161c]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-sm font-bold text-white">{profile.displayName}</span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      active ? 'bg-amber-400' : 'bg-zinc-700'
                    }`}
                  />
                </div>
                <span className="mt-1 text-[11px] leading-tight text-zinc-400">
                  {profile.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        {/* PIN Card */}
        <div className="rounded-3xl border border-white/[0.08] bg-[#111115]/95 p-5 shadow-2xl shadow-black/70 backdrop-blur">
          <div className="mb-4 flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-zinc-500" />
              Clave de {selectedUser === 'zack' ? 'Zack' : 'Medelin'}
            </span>
            <span className="font-mono text-[11px] text-zinc-500">4 dígitos</span>
          </div>

          {/* PIN Dots */}
          <div className="mb-5 flex justify-center gap-3.5">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < pin.length;
              return (
                <div
                  key={idx}
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border transition ${
                    filled
                      ? 'border-amber-500/60 bg-amber-500/15'
                      : 'border-white/[0.08] bg-[#09090C]'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full transition ${
                      filled ? 'scale-100 bg-amber-400' : 'scale-75 bg-zinc-700'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {errorMsg && (
            <p className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-center text-xs font-medium text-rose-300">
              {errorMsg}
            </p>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2">
            {keys.map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={loading}
                onClick={() => handleDigit(digit)}
                className="flex h-13 items-center justify-center rounded-2xl border border-white/[0.06] bg-[#18181F] font-mono text-lg font-semibold text-zinc-100 transition hover:bg-[#202029] active:scale-[0.96] disabled:opacity-50"
              >
                {digit}
              </button>
            ))}

            <div className="flex h-13 items-center justify-center text-zinc-600">
              <ShieldCheck className="h-4 w-4" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleDigit('0')}
              className="flex h-13 items-center justify-center rounded-2xl border border-white/[0.06] bg-[#18181F] font-mono text-lg font-semibold text-zinc-100 transition hover:bg-[#202029] active:scale-[0.96] disabled:opacity-50"
            >
              0
            </button>

            <button
              type="button"
              disabled={loading || pin.length === 0}
              onClick={handleBackspace}
              aria-label="Borrar dígito"
              className="flex h-13 items-center justify-center rounded-2xl border border-white/[0.06] bg-[#14141A] text-zinc-400 transition hover:bg-[#1D1D25] hover:text-zinc-100 active:scale-[0.96] disabled:opacity-35"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          {loading && (
            <p className="mt-4 text-center text-xs font-medium text-amber-400">
              Entrando al sistema...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
