import { useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { CashflowView } from './components/CashflowView';
import { DeliveriesView } from './components/DeliveriesView';
import { FiadosView } from './components/FiadosView';
import { KitchenView } from './components/KitchenView';
import { LoginScreen } from './components/LoginScreen';
import { MenuView } from './components/MenuView';
import { useAppData } from './hooks/useAppData';
import { extractStaffUser } from './lib/auth';
import { getLocalDateISO } from './lib/dates';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { AppTab, StaffUser } from './types/database';

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<StaffUser | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('menu');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateISO());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const staff = extractStaffUser(data.session?.user ?? null);
      setUser(staff);
      if (staff) {
        setActiveTab(staff.defaultView);
      }
      setAuthReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const staff = extractStaffUser(session?.user ?? null);
      setUser(staff);
      if (event === 'SIGNED_IN' && staff) {
        setActiveTab(staff.defaultView);
      }
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const appData = useAppData(user, soundEnabled);

  const badges = useMemo(() => {
    let cocina = 0;
    let entregas = 0;

    for (const o of appData.orders) {
      if (o.delivery_date === selectedDate) {
        if (o.kitchen_status === 'pendiente') cocina += o.quantity;
        if (o.kitchen_status === 'pendiente' || o.kitchen_status === 'listo') entregas += 1;
      }
    }

    const fiados = appData.customerBalances.filter((b) => b.totalDebt > 0).length;
    return { cocina, entregas, fiados };
  }, [appData.orders, appData.customerBalances, selectedDate]);

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  };

  if (!isSupabaseConfigured) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#070709] p-6 text-center text-zinc-200">
        <div className="max-w-md rounded-3xl border border-rose-500/30 bg-[#111115] p-6">
          <h1 className="text-base font-bold text-white">Falta configurar Supabase</h1>
          <p className="mt-2 text-xs text-zinc-400">
            Define <code className="text-amber-300">VITE_SUPABASE_URL</code> y{' '}
            <code className="text-amber-300">VITE_SUPABASE_PUBLISHABLE_KEY</code> en tus
            variables de entorno.
          </p>
        </div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#070709] text-xs text-zinc-400">
        Cargando Zack &amp; Medelin...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <>
      <AppShell
        user={user}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        realtimeState={appData.realtimeState}
        onRefresh={() => void appData.refreshAll()}
        onLogout={() => void handleLogout()}
        badges={badges}
      >
        {appData.loading ? (
          <div className="space-y-3 py-6">
            <div className="h-24 animate-pulse rounded-3xl bg-[#111115]" />
            <div className="h-24 animate-pulse rounded-3xl bg-[#111115]" />
            <div className="h-24 animate-pulse rounded-3xl bg-[#111115]" />
          </div>
        ) : (
          <>
            {activeTab === 'menu' && (
              <MenuView
                menuItems={appData.menuItems}
                customers={appData.customers}
                orders={appData.orders}
                debtByCustomerId={appData.debtByCustomerId}
                selectedDate={selectedDate}
                onDateChange={setSelectedDate}
                onCreateCustomer={appData.createCustomer}
                onCreateOrder={appData.createOrder}
                onUpsertMenuItem={appData.upsertMenuItem}
                onDeleteMenuItem={appData.deleteMenuItem}
              />
            )}

            {activeTab === 'cocina' && (
              <KitchenView
                orders={appData.orders}
                selectedDate={selectedDate}
                onDateChange={setSelectedDate}
                soundEnabled={soundEnabled}
                onToggleSound={() => setSoundEnabled((s) => !s)}
                onMarkDishBatchReady={appData.markDishBatchReady}
                onSetOrderStatus={appData.setOrderKitchenStatus}
              />
            )}

            {activeTab === 'entregas' && (
              <DeliveriesView
                orders={appData.orders}
                selectedDate={selectedDate}
                onDateChange={setSelectedDate}
                onDeliverPaid={appData.deliverOrderPaid}
                onDeliverFiado={appData.deliverOrderFiado}
                onUndoDelivery={appData.undoDeliveryToReady}
              />
            )}

            {activeTab === 'fiados' && (
              <FiadosView
                customerBalances={appData.customerBalances}
                customers={appData.customers}
                onRecordPayment={appData.recordFiadoPayment}
                onCreateCustomer={appData.createCustomer}
                onUpdateCustomer={appData.updateCustomer}
              />
            )}

            {activeTab === 'caja' && (
              <CashflowView
                orders={appData.orders}
                creditPayments={appData.creditPayments}
                expenses={appData.expenses}
                onSaveExpense={appData.saveExpense}
                onDeleteExpense={appData.deleteExpense}
              />
            )}
          </>
        )}
      </AppShell>

      {/* Toast Stack */}
      {appData.toasts.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
          {appData.toasts.map((t) => (
            <div
              key={t.id}
              className={`animate-slide-up max-w-sm rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-xl ${
                t.tone === 'success'
                  ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                  : t.tone === 'warning'
                    ? 'border-amber-500/40 bg-amber-950/90 text-amber-200'
                    : t.tone === 'error'
                      ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
                      : 'border-white/15 bg-[#15151C]/95 text-zinc-100'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default App;
