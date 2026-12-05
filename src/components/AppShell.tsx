import type { ReactNode } from 'react';
import {
  BookUser,
  ChefHat,
  KeyRound,
  LogOut,
  PackageCheck,
  RefreshCw,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import logoMark from '../assets/logo-mark.png';
import type { RealtimeState } from '../hooks/useAppData';
import type { AppTab, StaffUser } from '../types/database';

interface AppShellProps {
  user: StaffUser;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  realtimeState: RealtimeState;
  onRefresh: () => void;
  onOpenChangePin: () => void;
  onLogout: () => void;
  badges: {
    cocina: number;
    entregas: number;
    fiados: number;
  };
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: typeof UtensilsCrossed;
}> = [
  { id: 'menu', label: 'Menú', icon: UtensilsCrossed },
  { id: 'cocina', label: 'Cocina', icon: ChefHat },
  { id: 'entregas', label: 'Entregas', icon: PackageCheck },
  { id: 'fiados', label: 'Fiados', icon: BookUser },
  { id: 'caja', label: 'Caja', icon: Wallet },
];

export function AppShell({
  user,
  activeTab,
  onTabChange,
  realtimeState,
  onRefresh,
  onOpenChangePin,
  onLogout,
  badges,
  children,
}: AppShellProps) {
  const getBadge = (id: AppTab): number => {
    if (id === 'cocina') return badges.cocina;
    if (id === 'entregas') return badges.entregas;
    if (id === 'fiados') return badges.fiados;
    return 0;
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#070709] text-zinc-100">
      {/* Slim Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#070709]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-amber-500/30 bg-[#0B0B0E]">
              <img
                src={logoMark}
                alt="Sabor Trujillano"
                className="h-8 w-8 object-contain mix-blend-screen"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white">
                  Sabor Trujillano
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    realtimeState === 'live'
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      realtimeState === 'live'
                        ? 'animate-pulse-soft bg-emerald-400'
                        : 'bg-amber-400'
                    }`}
                  />
                  {realtimeState === 'live' ? 'En vivo' : 'Conectando'}
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Pills */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badge = getBadge(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                        active
                          ? 'bg-zinc-900 text-zinc-100'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* User Pill + Refresh + Logout */}
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-white/[0.08] bg-[#111115] px-2.5 py-1 text-xs font-semibold text-zinc-200">
              {user.displayName}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              title="Actualizar datos"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#111115] text-zinc-400 transition hover:text-zinc-100 active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenChangePin}
              title="Cambiar mi clave de 4 dígitos"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#111115] text-zinc-400 transition hover:border-amber-500/30 hover:text-amber-300 active:scale-95"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Cambiar de usuario"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#111115] text-zinc-400 transition hover:border-rose-500/30 hover:text-rose-300 active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-4 md:pb-10">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#0B0B0F]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition active:scale-95 ${
                  active ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-bold leading-none text-zinc-950 tabular-nums">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
