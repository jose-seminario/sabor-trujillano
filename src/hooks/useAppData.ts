import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { getLocalDateISO } from '../lib/dates';
import { roundMoney } from '../lib/money';
import { playNewOrderChime } from '../lib/sound';
import { normalizeSearch } from '../lib/text';
import type {
  CreditPayment,
  Customer,
  CustomerBalance,
  Expense,
  ExpenseCategory,
  ExpensePaymentMethod,
  MenuCategory,
  MenuItem,
  Order,
  OrderPaymentMethod,
  StaffUser,
} from '../types/database';

export type RealtimeState = 'connecting' | 'live' | 'reconnecting';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export function useAppData(user: StaffUser | null, soundEnabled: boolean) {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [creditPayments, setCreditPayments] = useState<CreditPayment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [realtimeState, setRealtimeState] = useState<RealtimeState>('connecting');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const userRef = useRef(user);
  userRef.current = user;

  const customersRef = useRef<Customer[]>([]);
  customersRef.current = customers;

  const lastSilentFetchAtRef = useRef(0);
  const hadDisconnectRef = useRef(false);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    [],
  );

  const fetchAll = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!supabase || !userRef.current) return;
      if (!options?.silent) {
        setLoading(true);
      }

      const [menuRes, custRes, orderRes, openFiadoRes, payRes, expRes] = await Promise.all([
        supabase
          .from('menu_items')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('customers')
          .select('*')
          .order('name', { ascending: true }),
        supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(1500),
        supabase
          .from('orders')
          .select('*')
          .eq('is_fiado_open', true)
          .order('delivery_date', { ascending: true }),
        supabase
          .from('credit_payments')
          .select('*')
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1000),
        supabase
          .from('expenses')
          .select('*')
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1000),
      ]);

      if (
        menuRes.error ||
        custRes.error ||
        orderRes.error ||
        openFiadoRes.error ||
        payRes.error ||
        expRes.error
      ) {
        const firstErr =
          menuRes.error ||
          custRes.error ||
          orderRes.error ||
          openFiadoRes.error ||
          payRes.error ||
          expRes.error;
        pushToast(`Error cargando datos: ${firstErr?.message ?? 'desconocido'}`, 'error');
        setLoading(false);
        return;
      }

      // Merge recent 1500 orders + all unbounded open fiados without duplicates
      const mergedOrdersMap = new Map<number, Order>();
      for (const raw of orderRes.data ?? []) {
        const norm = normalizeOrder(raw as Record<string, unknown>);
        mergedOrdersMap.set(norm.id, norm);
      }
      for (const raw of openFiadoRes.data ?? []) {
        const norm = normalizeOrder(raw as Record<string, unknown>);
        mergedOrdersMap.set(norm.id, norm);
      }
      const mergedOrders = Array.from(mergedOrdersMap.values()).sort((a, b) =>
        b.created_at.localeCompare(a.created_at) || b.id - a.id,
      );

      setMenuItems((menuRes.data ?? []).map(normalizeMenuItem));
      setCustomers(custRes.data ?? []);
      setOrders(mergedOrders);
      setCreditPayments((payRes.data ?? []).map(normalizeCreditPayment));
      setExpenses((expRes.data ?? []).map(normalizeExpense));
      setLoading(false);
    },
    [pushToast],
  );

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId || !supabase) {
      setMenuItems([]);
      setCustomers([]);
      setOrders([]);
      setCreditPayments([]);
      setExpenses([]);
      setLoading(false);
      return;
    }

    hadDisconnectRef.current = false;
    void fetchAll({ silent: false });

    let channel: RealtimeChannel | null = null;
    setRealtimeState('connecting');

    channel = supabase
      .channel('zm-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const incoming = normalizeOrder(payload.new as Record<string, unknown>);
            setOrders((prev) => {
              if (prev.some((o) => o.id === incoming.id)) return prev;
              return [incoming, ...prev];
            });
            if (incoming.created_by !== userRef.current?.username) {
              if (soundEnabledRef.current) {
                playNewOrderChime();
              }
              pushToast(
                `Nuevo pedido: ${incoming.quantity}× ${incoming.item_name} (${incoming.customer_name})`,
                'warning',
              );
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = normalizeOrder(payload.new as Record<string, unknown>);
            setOrders((prev) =>
              prev.some((o) => o.id === updated.id)
                ? prev.map((o) => (o.id === updated.id ? updated : o))
                : [updated, ...prev],
            );
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: number };
            if (oldRow?.id) {
              setOrders((prev) => prev.filter((o) => o.id !== oldRow.id));
            }
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const item = normalizeMenuItem(payload.new as Record<string, unknown>);
            setMenuItems((prev) =>
              prev.some((m) => m.id === item.id)
                ? prev
                : [...prev, item].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
            );
          } else if (payload.eventType === 'UPDATE') {
            const item = normalizeMenuItem(payload.new as Record<string, unknown>);
            setMenuItems((prev) =>
              prev
                .map((m) => (m.id === item.id ? item : m))
                .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
            );
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: number };
            if (oldRow?.id) {
              setMenuItems((prev) => prev.filter((m) => m.id !== oldRow.id));
            }
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customers' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const cust = payload.new as Customer;
            setCustomers((prev) =>
              prev.some((c) => c.id === cust.id)
                ? prev
                : [...prev, cust].sort((a, b) => a.name.localeCompare(b.name)),
            );
          } else if (payload.eventType === 'UPDATE') {
            const cust = payload.new as Customer;
            setCustomers((prev) =>
              prev
                .map((c) => (c.id === cust.id ? cust : c))
                .sort((a, b) => a.name.localeCompare(b.name)),
            );
            setOrders((prev) =>
              prev.map((o) =>
                o.customer_id === cust.id && o.customer_name !== cust.name
                  ? { ...o, customer_name: cust.name }
                  : o,
              ),
            );
            setCreditPayments((prev) =>
              prev.map((p) =>
                p.customer_id === cust.id && p.customer_name !== cust.name
                  ? { ...p, customer_name: cust.name }
                  : p,
              ),
            );
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: number };
            if (oldRow?.id) {
              setCustomers((prev) => prev.filter((c) => c.id !== oldRow.id));
            }
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'credit_payments' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const pay = normalizeCreditPayment(payload.new as Record<string, unknown>);
            setCreditPayments((prev) =>
              prev.some((p) => p.id === pay.id) ? prev : [pay, ...prev],
            );
          } else if (payload.eventType === 'UPDATE') {
            const pay = normalizeCreditPayment(payload.new as Record<string, unknown>);
            setCreditPayments((prev) => prev.map((p) => (p.id === pay.id ? pay : p)));
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: number };
            if (oldRow?.id) {
              setCreditPayments((prev) => prev.filter((p) => p.id !== oldRow.id));
            }
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const exp = normalizeExpense(payload.new as Record<string, unknown>);
            setExpenses((prev) =>
              prev.some((e) => e.id === exp.id) ? prev : [exp, ...prev],
            );
          } else if (payload.eventType === 'UPDATE') {
            const exp = normalizeExpense(payload.new as Record<string, unknown>);
            setExpenses((prev) => prev.map((e) => (e.id === exp.id ? exp : e)));
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: number };
            if (oldRow?.id) {
              setExpenses((prev) => prev.filter((e) => e.id !== oldRow.id));
            }
          }
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeState('live');
          if (hadDisconnectRef.current) {
            hadDisconnectRef.current = false;
            void fetchAll({ silent: true });
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          hadDisconnectRef.current = true;
          setRealtimeState('reconnecting');
        }
      });

    // Catch up silently when returning from phone lock screen or regaining connectivity
    const maybeSilentResync = () => {
      const now = Date.now();
      if (now - lastSilentFetchAtRef.current < 5000) return;
      lastSilentFetchAtRef.current = now;
      void fetchAll({ silent: true });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        maybeSilentResync();
      }
    };
    const onOnline = () => {
      maybeSilentResync();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [userId, fetchAll, pushToast]);

  // Derived customer debt map & full balances
  const customerBalances = useMemo<CustomerBalance[]>(() => {
    const ordersByCust = new Map<number, Order[]>();
    for (const ord of orders) {
      if (
        ord.kitchen_status === 'entregado' &&
        ord.payment_status === 'fiado' &&
        ord.amount_paid < ord.total_amount
      ) {
        const list = ordersByCust.get(ord.customer_id) ?? [];
        list.push(ord);
        ordersByCust.set(ord.customer_id, list);
      }
    }

    const paymentsByCust = new Map<number, CreditPayment[]>();
    for (const pay of creditPayments) {
      const list = paymentsByCust.get(pay.customer_id) ?? [];
      list.push(pay);
      paymentsByCust.set(pay.customer_id, list);
    }

    return customers.map((customer) => {
      const openOrders = (ordersByCust.get(customer.id) ?? []).sort((a, b) =>
        a.delivery_date.localeCompare(b.delivery_date) || a.id - b.id,
      );
      const totalDebt = roundMoney(
        openOrders.reduce((acc, o) => acc + Math.max(0, o.total_amount - o.amount_paid), 0),
      );
      const recentPayments = paymentsByCust.get(customer.id) ?? [];
      return {
        customer,
        openOrders,
        totalDebt,
        recentPayments,
      };
    });
  }, [customers, orders, creditPayments]);

  const debtByCustomerId = useMemo(() => {
    const map = new Map<number, number>();
    for (const entry of customerBalances) {
      if (entry.totalDebt > 0) {
        map.set(entry.customer.id, entry.totalDebt);
      }
    }
    return map;
  }, [customerBalances]);

  // Mutations
  const createCustomer = useCallback(
    async (input: { name: string; phone?: string; notes?: string }): Promise<Customer | null> => {
      if (!supabase) return null;
      const cleanName = input.name.trim();
      if (!cleanName) return null;

      const normNew = normalizeSearch(cleanName);
      const existing = customersRef.current.find((c) => normalizeSearch(c.name) === normNew);
      if (existing) {
        pushToast(`Ya existe un cliente llamado "${existing.name}"`, 'warning');
        return null;
      }

      const { data, error } = await supabase
        .from('customers')
        .insert({
          name: cleanName,
          phone: input.phone?.trim() || null,
          notes: input.notes?.trim() || null,
        })
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          pushToast(`Ya existe un cliente con el nombre "${cleanName}"`, 'warning');
        } else {
          pushToast(`No se pudo crear el cliente: ${error.message}`, 'error');
        }
        return null;
      }

      setCustomers((prev) =>
        prev.some((c) => c.id === data.id)
          ? prev
          : [...prev, data].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return data;
    },
    [pushToast],
  );

  const updateCustomer = useCallback(
    async (id: number, input: { name: string; phone?: string; notes?: string }): Promise<boolean> => {
      if (!supabase) return false;
      const cleanName = input.name.trim();
      if (!cleanName) return false;

      const normNew = normalizeSearch(cleanName);
      const duplicate = customersRef.current.find(
        (c) => c.id !== id && normalizeSearch(c.name) === normNew,
      );
      if (duplicate) {
        pushToast(`Ya existe otro cliente llamado "${duplicate.name}"`, 'warning');
        return false;
      }

      const { data, error } = await supabase
        .from('customers')
        .update({
          name: cleanName,
          phone: input.phone?.trim() || null,
          notes: input.notes?.trim() || null,
        })
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          pushToast(`Ya existe otro cliente llamado "${cleanName}"`, 'warning');
        } else {
          pushToast(`Error actualizando cliente: ${error.message}`, 'error');
        }
        return false;
      }

      setCustomers((prev) =>
        prev
          .map((c) => (c.id === id ? data : c))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.customer_id === id && o.customer_name !== cleanName
            ? { ...o, customer_name: cleanName }
            : o,
        ),
      );
      setCreditPayments((prev) =>
        prev.map((p) =>
          p.customer_id === id && p.customer_name !== cleanName
            ? { ...p, customer_name: cleanName }
            : p,
        ),
      );
      pushToast('Cliente actualizado', 'success');
      return true;
    },
    [pushToast],
  );

  const createOrder = useCallback(
    async (input: {
      deliveryDate: string;
      customer: Customer;
      menuItem: MenuItem;
      quantity: number;
      note: string | null;
      isExtra: boolean;
    }): Promise<Order | null> => {
      if (!supabase || !userRef.current) return null;

      const { data, error } = await supabase
        .from('orders')
        .insert({
          delivery_date: input.deliveryDate,
          customer_id: input.customer.id,
          customer_name: input.customer.name,
          menu_item_id: input.menuItem.id,
          item_name: input.menuItem.name,
          item_category: input.menuItem.category,
          unit_price: input.menuItem.price,
          quantity: input.quantity,
          note: input.note?.trim() || null,
          is_extra: input.isExtra,
          kitchen_status: 'pendiente',
          payment_status: 'pendiente',
          created_by: userRef.current.username,
        })
        .select('*')
        .single();

      if (error) {
        pushToast(`No se pudo enviar el pedido: ${error.message}`, 'error');
        return null;
      }

      const normalized = normalizeOrder(data);
      setOrders((prev) =>
        prev.some((o) => o.id === normalized.id) ? prev : [normalized, ...prev],
      );
      pushToast(
        `Enviado a cocina: ${normalized.quantity}× ${normalized.item_name} · ${normalized.customer_name}`,
        'success',
      );
      return normalized;
    },
    [pushToast],
  );

  const markDishBatchReady = useCallback(
    async (orderIds: number[], itemName: string): Promise<boolean> => {
      if (!supabase || orderIds.length === 0) return false;
      const nowIso = new Date().toISOString();

      const { data, error } = await supabase
        .from('orders')
        .update({
          kitchen_status: 'listo',
          ready_at: nowIso,
        })
        .in('id', orderIds)
        .eq('kitchen_status', 'pendiente')
        .select('*');

      if (error) {
        pushToast(`Error marcando listos: ${error.message}`, 'error');
        return false;
      }

      const updatedRows = (data ?? []).map(normalizeOrder);
      const updatedMap = new Map(updatedRows.map((o) => [o.id, o]));
      setOrders((prev) => prev.map((o) => updatedMap.get(o.id) ?? o));
      pushToast(`${itemName} marcado como listo`, 'success');
      return true;
    },
    [pushToast],
  );

  const setOrderKitchenStatus = useCallback(
    async (
      orderId: number,
      nextStatus: 'pendiente' | 'listo' | 'cancelado',
    ): Promise<boolean> => {
      if (!supabase) return false;
      const patch =
        nextStatus === 'listo'
          ? { kitchen_status: 'listo', ready_at: new Date().toISOString() }
          : nextStatus === 'pendiente'
            ? {
                kitchen_status: 'pendiente',
                ready_at: null,
                delivered_at: null,
                payment_status: 'pendiente',
                payment_method: null,
                amount_paid: 0,
                paid_date: null,
                paid_at: null,
              }
            : { kitchen_status: 'cancelado' };

      const { data, error } = await supabase
        .from('orders')
        .update(patch)
        .eq('id', orderId)
        .select('*')
        .single();

      if (error) {
        pushToast(`Error actualizando pedido: ${error.message}`, 'error');
        return false;
      }

      const normalized = normalizeOrder(data);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? normalized : o)));
      if (nextStatus === 'cancelado') {
        pushToast('Pedido cancelado', 'info');
      }
      return true;
    },
    [pushToast],
  );

  const deliverOrderPaid = useCallback(
    async (order: Order, method: OrderPaymentMethod): Promise<boolean> => {
      if (!supabase) return false;
      const nowIso = new Date().toISOString();
      const today = getLocalDateISO();

      const { data, error } = await supabase
        .from('orders')
        .update({
          kitchen_status: 'entregado',
          ready_at: order.ready_at ?? nowIso,
          delivered_at: nowIso,
          payment_status: 'pagado',
          payment_method: method,
          amount_paid: order.total_amount,
          paid_date: today,
          paid_at: nowIso,
        })
        .eq('id', order.id)
        .select('*')
        .single();

      if (error) {
        pushToast(`Error entregando pedido: ${error.message}`, 'error');
        return false;
      }

      const normalized = normalizeOrder(data);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? normalized : o)));
      pushToast(
        `Entregado pagado (${method === 'efectivo' ? 'Efectivo' : 'Transf.'}) · ${order.customer_name}`,
        'success',
      );
      return true;
    },
    [pushToast],
  );

  const deliverOrderFiado = useCallback(
    async (order: Order): Promise<boolean> => {
      if (!supabase) return false;
      const nowIso = new Date().toISOString();

      const { data, error } = await supabase
        .from('orders')
        .update({
          kitchen_status: 'entregado',
          ready_at: order.ready_at ?? nowIso,
          delivered_at: nowIso,
          payment_status: 'fiado',
          payment_method: null,
          amount_paid: 0,
          paid_date: null,
          paid_at: null,
        })
        .eq('id', order.id)
        .select('*')
        .single();

      if (error) {
        pushToast(`Error registrando fiado: ${error.message}`, 'error');
        return false;
      }

      const normalized = normalizeOrder(data);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? normalized : o)));
      pushToast(`Entregado fiado · sumado a ${order.customer_name}`, 'warning');
      return true;
    },
    [pushToast],
  );

  const undoDeliveryToReady = useCallback(
    async (order: Order): Promise<boolean> => {
      if (!supabase) return false;

      if (order.payment_status === 'fiado' && order.amount_paid > 0) {
        pushToast('Este fiado ya tiene abonos registrados y no puede deshacerse.', 'error');
        return false;
      }

      const { data, error } = await supabase
        .from('orders')
        .update({
          kitchen_status: 'listo',
          delivered_at: null,
          payment_status: 'pendiente',
          payment_method: null,
          amount_paid: 0,
          paid_date: null,
          paid_at: null,
        })
        .eq('id', order.id)
        .select('*')
        .single();

      if (error) {
        pushToast(`No se pudo deshacer entrega: ${error.message}`, 'error');
        return false;
      }

      const normalized = normalizeOrder(data);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? normalized : o)));
      pushToast('Entrega devuelta a pendientes de entrega', 'info');
      return true;
    },
    [pushToast],
  );

  const recordFiadoPayment = useCallback(
    async (input: {
      customerId: number;
      amount: number;
      paymentMethod: OrderPaymentMethod;
      referenceNote?: string;
    }): Promise<boolean> => {
      if (!supabase || !userRef.current) return false;

      const { error } = await supabase.rpc('record_credit_payment', {
        p_customer_id: input.customerId,
        p_amount: roundMoney(input.amount),
        p_payment_method: input.paymentMethod,
        p_payment_date: getLocalDateISO(),
        p_reference_note: input.referenceNote?.trim() || null,
        p_recorded_by: userRef.current.username,
      });

      if (error) {
        pushToast(`Error registrando pago: ${error.message}`, 'error');
        return false;
      }

      await fetchAll({ silent: true });
      pushToast('Pago registrado correctamente', 'success');
      return true;
    },
    [fetchAll, pushToast],
  );

  const deleteOrder = useCallback(
    async (order: Order): Promise<boolean> => {
      if (!supabase) return false;

      if (order.payment_status === 'fiado' && order.amount_paid > 0) {
        pushToast(
          'Este pedido ya tiene un abono aplicado y no puede eliminarse directamente.',
          'warning',
        );
        return false;
      }

      const { error } = await supabase.from('orders').delete().eq('id', order.id);
      if (error) {
        pushToast(`Error eliminando pedido: ${error.message}`, 'error');
        return false;
      }

      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      pushToast(`Eliminado: ${order.quantity}× ${order.item_name}`, 'info');
      return true;
    },
    [pushToast],
  );

  const updateOrderDate = useCallback(
    async (
      orderId: number,
      input: { deliveryDate: string; createdAtISO: string },
    ): Promise<boolean> => {
      if (!supabase) return false;

      const { data, error } = await supabase
        .from('orders')
        .update({
          delivery_date: input.deliveryDate,
          created_at: input.createdAtISO,
        })
        .eq('id', orderId)
        .select('*')
        .single();

      if (error) {
        pushToast(`Error cambiando fecha: ${error.message}`, 'error');
        return false;
      }

      const normalized = normalizeOrder(data);
      setOrders((prev) =>
        prev
          .map((o) => (o.id === orderId ? normalized : o))
          .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id),
      );
      pushToast('Fecha del pedido actualizada', 'success');
      return true;
    },
    [pushToast],
  );

  const upsertMenuItem = useCallback(
    async (input: {
      id?: number;
      name: string;
      category: MenuCategory;
      price: number;
      is_active: boolean;
      sort_order?: number;
    }): Promise<boolean> => {
      if (!supabase) return false;
      const payload = {
        name: input.name.trim(),
        category: input.category,
        price: roundMoney(input.price),
        is_active: input.is_active,
        sort_order: input.sort_order ?? 100,
      };

      if (input.id) {
        const { data, error } = await supabase
          .from('menu_items')
          .update(payload)
          .eq('id', input.id)
          .select('*')
          .single();

        if (error) {
          pushToast(`Error actualizando plato: ${error.message}`, 'error');
          return false;
        }
        const norm = normalizeMenuItem(data);
        setMenuItems((prev) =>
          prev
            .map((m) => (m.id === norm.id ? norm : m))
            .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
        );
        pushToast('Plato actualizado', 'success');
        return true;
      }

      const { data, error } = await supabase
        .from('menu_items')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        pushToast(`Error creando plato: ${error.message}`, 'error');
        return false;
      }
      const norm = normalizeMenuItem(data);
      setMenuItems((prev) =>
        [...prev, norm].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
      );
      pushToast('Plato agregado al menú', 'success');
      return true;
    },
    [pushToast],
  );

  const deleteMenuItem = useCallback(
    async (id: number): Promise<boolean> => {
      if (!supabase) return false;
      const { error } = await supabase.from('menu_items').delete().eq('id', id);
      if (error) {
        pushToast(`Error eliminando plato: ${error.message}`, 'error');
        return false;
      }
      setMenuItems((prev) => prev.filter((m) => m.id !== id));
      pushToast('Plato eliminado', 'info');
      return true;
    },
    [pushToast],
  );

  const saveExpense = useCallback(
    async (input: {
      id?: number;
      expenseDate: string;
      description: string;
      category: ExpenseCategory;
      amount: number;
      paymentMethod: ExpensePaymentMethod;
    }): Promise<boolean> => {
      if (!supabase || !userRef.current) return false;
      const payload = {
        expense_date: input.expenseDate,
        description: input.description.trim(),
        category: input.category,
        amount: roundMoney(input.amount),
        payment_method: input.paymentMethod,
        recorded_by: userRef.current.username,
      };

      if (input.id) {
        const { data, error } = await supabase
          .from('expenses')
          .update(payload)
          .eq('id', input.id)
          .select('*')
          .single();
        if (error) {
          pushToast(`Error actualizando gasto: ${error.message}`, 'error');
          return false;
        }
        const norm = normalizeExpense(data);
        setExpenses((prev) => prev.map((e) => (e.id === norm.id ? norm : e)));
        pushToast('Gasto actualizado', 'success');
        return true;
      }

      const { data, error } = await supabase
        .from('expenses')
        .insert(payload)
        .select('*')
        .single();
      if (error) {
        pushToast(`Error guardando gasto: ${error.message}`, 'error');
        return false;
      }
      const norm = normalizeExpense(data);
      setExpenses((prev) => [norm, ...prev]);
      pushToast('Gasto registrado', 'success');
      return true;
    },
    [pushToast],
  );

  const deleteExpense = useCallback(
    async (id: number): Promise<boolean> => {
      if (!supabase) return false;
      const { error } = await supabase.from('expenses').delete().eq('id', id);
      if (error) {
        pushToast(`Error eliminando gasto: ${error.message}`, 'error');
        return false;
      }
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      pushToast('Gasto eliminado', 'info');
      return true;
    },
    [pushToast],
  );

  return {
    menuItems,
    customers,
    orders,
    creditPayments,
    expenses,
    customerBalances,
    debtByCustomerId,
    loading,
    realtimeState,
    toasts,
    pushToast,
    refreshAll: fetchAll,
    createCustomer,
    updateCustomer,
    createOrder,
    markDishBatchReady,
    setOrderKitchenStatus,
    deliverOrderPaid,
    deliverOrderFiado,
    undoDeliveryToReady,
    recordFiadoPayment,
    deleteOrder,
    updateOrderDate,
    upsertMenuItem,
    deleteMenuItem,
    saveExpense,
    deleteExpense,
  };
}

function normalizeMenuItem(raw: Record<string, unknown>): MenuItem {
  return {
    ...(raw as unknown as MenuItem),
    price: Number(raw.price ?? 0),
    sort_order: Number(raw.sort_order ?? 0),
  };
}

function normalizeOrder(raw: Record<string, unknown>): Order {
  return {
    ...(raw as unknown as Order),
    unit_price: Number(raw.unit_price ?? 0),
    quantity: Number(raw.quantity ?? 1),
    total_amount: Number(raw.total_amount ?? 0),
    amount_paid: Number(raw.amount_paid ?? 0),
  };
}

function normalizeCreditPayment(raw: Record<string, unknown>): CreditPayment {
  return {
    ...(raw as unknown as CreditPayment),
    amount: Number(raw.amount ?? 0),
  };
}

function normalizeExpense(raw: Record<string, unknown>): Expense {
  return {
    ...(raw as unknown as Expense),
    amount: Number(raw.amount ?? 0),
  };
}
