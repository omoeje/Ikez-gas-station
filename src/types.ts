export type UserRole = 'admin' | 'seller' | 'customer' | 'super_admin';

export interface User {
  id: number;
  email: string;
  role: UserRole;
}

export interface AppConfig {
  pricePerKg: number;
  currentStock: number;
  minThreshold: number;
  isPaused: boolean;
}

export interface SaleRecord {
  id: number;
  user_id: number;
  seller_email?: string;
  quantity_kg: number;
  price_per_kg: number;
  total_amount: number;
  timestamp: string;
}

export interface LedgerEntry {
  id: number;
  user_id: number;
  user_email?: string;
  type: 'sale' | 'supply' | 'adjustment';
  quantity: number;
  previous_stock: number;
  new_stock: number;
  timestamp: string;
}

export interface AnalyticsData {
  totalRevenue: number;
  totalKgSold: number;
  recentSales: SaleRecord[];
  ledger: LedgerEntry[];
}
