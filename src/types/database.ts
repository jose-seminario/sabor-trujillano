export type MenuCategory = 'desayuno' | 'almuerzo' | 'bebida' | 'extra';
export type KitchenStatus = 'pendiente' | 'listo' | 'entregado' | 'cancelado';
export type PaymentStatus = 'pendiente' | 'pagado' | 'fiado';
export type OrderPaymentMethod = 'efectivo' | 'transferencia';
export type ExpenseCategory = 'insumos' | 'empaques' | 'transporte' | 'otros';
export type ExpensePaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta';
export type AppTab = 'menu' | 'cocina' | 'entregas' | 'fiados' | 'caja';

export interface StaffUser {
  id: string;
  username: 'zack' | 'medelin';
  displayName: string;
  defaultView: AppTab;
}

export interface MenuItem {
  id: number;
  name: string;
  category: MenuCategory;
  price: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: number;
  delivery_date: string;
  customer_id: number;
  customer_name: string;
  menu_item_id: number | null;
  item_name: string;
  item_category: MenuCategory;
  unit_price: number;
  quantity: number;
  total_amount: number;
  amount_paid: number;
  is_fiado_open?: boolean;
  note: string | null;
  is_extra: boolean;
  kitchen_status: KitchenStatus;
  payment_status: PaymentStatus;
  payment_method: OrderPaymentMethod | null;
  created_by: string;
  ready_at: string | null;
  delivered_at: string | null;
  paid_date: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreditPayment {
  id: number;
  customer_id: number;
  customer_name: string;
  amount: number;
  payment_method: OrderPaymentMethod;
  reference_note: string | null;
  payment_date: string;
  recorded_by: string;
  created_at: string;
}

export interface Expense {
  id: number;
  expense_date: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  payment_method: ExpensePaymentMethod;
  recorded_by: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerBalance {
  customer: Customer;
  openOrders: Order[];
  totalDebt: number;
  recentPayments: CreditPayment[];
}
