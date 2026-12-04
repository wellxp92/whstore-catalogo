export type ProductCategory = 'Prata 925' | 'Banho Ouro 18k' | 'Relógios';

export type OrderStatus =
  | 'aguardando_confirmacao'
  | 'confirmado'
  | 'pago'
  | 'enviado'
  | 'concluido'
  | 'cancelado';

export type PaymentStatus = 'pendente' | 'parcial' | 'pago' | 'cancelado';

export type UserRole = 'admin' | 'gerente' | 'operador';

export interface ProductRecord {
  id: number;
  sku: string;
  name: string;
  description: string;
  category: ProductCategory | string;
  stockCategory: string;
  warrantyCode: string;
  imageUrl: string;
  extraImages: string[];
  videoUrl: string;
  installmentsText: string;
  costPrice: number;
  suggestedPrice: number;
  salePrice: number;
  unitProfit: number;
  marginPercent: number;
  purchasedQty: number;
  soldQty: number;
  stockQty: number;
  minStock: number;
  inCatalog: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  category: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export interface OrderHistoryRecord {
  id: number;
  orderId: number;
  previousStatus: string | null;
  newStatus: string;
  previousPaymentStatus: string | null;
  newPaymentStatus: string | null;
  changedByEmail: string;
  note: string;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderCode: string;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  source: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  itemsSummary: string;
  warrantyCodes: string;
  couponDiscount: string;
  subtotal: number;
  discount: number;
  shippingCost: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  totalCost: number;
  estimatedProfit: number;
  saleDate: string | null;
  paymentDate: string | null;
  billingMonth: string;
  stockDeducted: boolean;
  whatsappMessage: string;
  notes: string;
  confirmedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
  history: OrderHistoryRecord[];
}

export interface StockMovementRecord {
  id: number;
  productId: number;
  productName: string;
  type: 'entrada' | 'saida' | 'esgotado' | 'venda_confirmada' | 'estorno';
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  orderId: number | null;
  createdByEmail: string;
  createdAt: string;
}

export interface CustomerSummaryRecord {
  id: number;
  name: string;
  phone: string;
  notes: string;
  preferences: string;
  pieceTypesSummary: string;
  totalShippingPaid: number;
  createdAt: string;
  ordersCount: number;
  paidOrdersCount: number;
  pendingBalance: number;
  totalSpent: number;
  lastPurchaseAt: string | null;
  daysSinceLastPurchase: number | null;
}

export interface FinancialEntryRecord {
  id: number;
  type: 'receita' | 'despesa' | 'a_receber';
  category: string;
  description: string;
  paymentMethod: string;
  amount: number;
  costAmount: number;
  status: 'liquidado' | 'pendente' | 'cancelado';
  dueDate: string | null;
  orderId: number | null;
  createdByEmail: string;
  createdAt: string;
}

export interface InvestmentRecord {
  id: number;
  investmentDate: string;
  supplier: string;
  description: string;
  totalAmount: number;
  paymentInfo: string;
  installmentsCount: number;
  installmentAmount: number;
  installmentsPeriod: string;
  startMonth: string;
  endMonth: string;
  createdByEmail: string;
  createdAt: string;
}

export interface PendingReceivableClientGroup {
  customerName: string;
  totalRemaining: number;
  orders: Array<{
    orderId: number;
    orderCode: string;
    saleDate: string;
    itemsSummary: string;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    paymentStatus: string;
  }>;
}

export interface MonthlySalesSummary {
  monthKey: string;
  monthLabel: string;
  salesCount: number;
  totalRevenue: number;
  estimatedProfit: number;
}

export interface DashboardMetrics {
  dailyRevenue: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  periodRevenue: number;
  salesCount: number;
  totalRegisteredSalesAmount: number;
  totalRegisteredSalesCount: number;
  averageTicket: number;
  estimatedProfit: number;
  totalInvested: number;
  investmentsCount: number;
  roiPercent: number;
  stockCostTotal: number;
  stockUnitsTotal: number;
  catalogProductsCount: number;
  totalProductsCount: number;
  pendingIntentsCount: number;
  pendingReceivablesTotal: number;
  lowStockCount: number;
  outOfStockCount: number;
  monthlySales: MonthlySalesSummary[];
  pendingReceivables: PendingReceivableClientGroup[];
  lowAndOutOfStockProducts: ProductRecord[];
  monthlyInstallments: Array<{ month?: string; monthLabel: string; label?: string; amount: number }>;
  salesSeries: Array<{ date: string; label: string; revenue: number; orders: number; profit: number }>;
  topProducts: Array<{ productId: number; productName: string; category: string; unitsSold: number; revenue: number }>;
  recentOrders: OrderRecord[];
}

export interface StoreSettingsRecord {
  id: number;
  whatsappNumber: string;
  storeName: string;
  bankBalance?: number;
  cashBalance?: number;
}

export interface AdminUserRecord {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

export interface AuthorizedDeviceRecord {
  id: number;
  slotNumber: number;
  deviceId: string;
  deviceName: string;
  platform: string;
  authMethod: string;
  hasBiometric: boolean;
  registeredByEmail: string;
  lastUsedAt: string;
  createdAt: string;
  isCurrentDevice?: boolean;
}

export interface OccupiedDeviceSlotSummary {
  slotNumber: number;
  deviceName: string;
  platform: string;
  authMethod: string;
  lastUsedAt: string;
}

export interface AdminStatusResponse {
  hasPasswordConfigured: boolean;
  hasEnvOverride: boolean;
  deviceCount: number;
  maxDevices: number;
  currentDeviceAuthorized: boolean;
  currentDeviceSlot: number | null;
  currentDeviceHasBiometric: boolean;
}

export interface AdminSecurityState {
  authorizedEmails: string[];
  ownerEmail: string;
  hasPasswordConfigured: boolean;
  hasEnvOverride: boolean;
  devices: AuthorizedDeviceRecord[];
  maxDevices: number;
  telemetrySummary?: {
    providers: {
      openTelemetry: boolean;
      sentry: boolean;
      datadog: boolean;
      newRelic: boolean;
    };
    recentRequestsCount: number;
    serverErrorsCount: number;
    avgLatencyMs: number;
  };
}

