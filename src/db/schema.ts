import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default(''),
  role: text('role').notNull().default('admin'), // 'admin' | 'gerente' | 'operador'
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull(),
  stockCategory: text('stock_category').notNull().default(''),
  warrantyCode: text('warranty_code').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  extraImages: text('extra_images').notNull().default('[]'),
  videoUrl: text('video_url').notNull().default(''),
  installmentsText: text('installments_text').notNull().default(''),
  costPrice: numeric('cost_price', { precision: 12, scale: 2 }).notNull(),
  suggestedPrice: numeric('suggested_price', { precision: 12, scale: 2 }).notNull().default('0'),
  salePrice: numeric('sale_price', { precision: 12, scale: 2 }).notNull(),
  unitProfit: numeric('unit_profit', { precision: 12, scale: 2 }).notNull().default('0'),
  purchasedQty: integer('purchased_qty').notNull().default(0),
  soldQty: integer('sold_qty').notNull().default(0),
  stockQty: integer('stock_qty').notNull().default(0),
  minStock: integer('min_stock').notNull().default(1),
  inCatalog: boolean('in_catalog').notNull().default(true),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  notes: text('notes').notNull().default(''),
  preferences: text('preferences').notNull().default(''),
  pieceTypesSummary: text('piece_types_summary').notNull().default(''),
  totalShippingPaid: numeric('total_shipping_paid', { precision: 12, scale: 2 }).notNull().default('0'),
  historicalPurchasesCount: integer('historical_purchases_count').notNull().default(0),
  historicalTotalSpent: numeric('historical_total_spent', { precision: 12, scale: 2 }).notNull().default('0'),
  lastPurchaseDate: text('last_purchase_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull().default(''),
  source: text('source').notNull().default('whatsapp_catalog'), // 'whatsapp_catalog' | 'whatsapp_manual' | 'historico_pdf'
  status: text('status').notNull().default('aguardando_confirmacao'), // 'aguardando_confirmacao' | 'confirmado' | 'pago' | 'enviado' | 'concluido' | 'cancelado'
  paymentStatus: text('payment_status').notNull().default('pendente'), // 'pendente' | 'parcial' | 'pago' | 'cancelado'
  paymentMethod: text('payment_method').notNull().default('Pix'),
  itemsSummary: text('items_summary').notNull().default(''),
  warrantyCodes: text('warranty_codes').notNull().default(''),
  couponDiscount: text('coupon_discount').notNull().default(''),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0'),
  discount: numeric('discount', { precision: 12, scale: 2 }).notNull().default('0'),
  shippingCost: numeric('shipping_cost', { precision: 12, scale: 2 }).notNull().default('0'),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  paidAmount: numeric('paid_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  remainingAmount: numeric('remaining_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  totalCost: numeric('total_cost', { precision: 12, scale: 2 }).notNull().default('0'),
  estimatedProfit: numeric('estimated_profit', { precision: 12, scale: 2 }).notNull().default('0'),
  saleDate: text('sale_date'),
  paymentDate: text('payment_date'),
  billingMonth: text('billing_month').notNull().default(''),
  stockDeducted: boolean('stock_deducted').notNull().default(false),
  whatsappMessage: text('whatsapp_message').notNull().default(''),
  notes: text('notes').notNull().default(''),
  confirmedAt: timestamp('confirmed_at'),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  productName: text('product_name').notNull(),
  category: text('category').notNull(),
  quantity: integer('quantity').notNull(),
  unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
  unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
  lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
});

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  previousStatus: text('previous_status'),
  newStatus: text('new_status').notNull(),
  previousPaymentStatus: text('previous_payment_status'),
  newPaymentStatus: text('new_payment_status'),
  changedByEmail: text('changed_by_email').notNull(),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stockMovements = pgTable('stock_movements', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  productName: text('product_name').notNull(),
  type: text('type').notNull(), // 'entrada' | 'saida' | 'venda_confirmada' | 'estorno'
  quantity: integer('quantity').notNull(),
  previousStock: integer('previous_stock').notNull(),
  newStock: integer('new_stock').notNull(),
  reason: text('reason').notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  createdByEmail: text('created_by_email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const financialEntries = pgTable('financial_entries', {
  id: serial('id').primaryKey(),
  type: text('type').notNull(), // 'receita' | 'despesa' | 'a_receber'
  category: text('category').notNull(),
  description: text('description').notNull(),
  paymentMethod: text('payment_method').notNull().default(''),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  costAmount: numeric('cost_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  status: text('status').notNull().default('liquidado'), // 'liquidado' | 'pendente' | 'cancelado'
  dueDate: text('due_date'),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  createdByEmail: text('created_by_email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const investments = pgTable('investments', {
  id: serial('id').primaryKey(),
  investmentDate: text('investment_date').notNull(),
  supplier: text('supplier').notNull(),
  description: text('description').notNull(),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
  paymentInfo: text('payment_info').notNull().default(''),
  installmentsCount: integer('installments_count').notNull().default(1),
  installmentAmount: numeric('installment_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  installmentsPeriod: text('installments_period').notNull().default(''),
  startMonth: text('start_month').notNull().default(''),
  endMonth: text('end_month').notNull().default(''),
  createdByEmail: text('created_by_email').notNull().default('sistema@whstore.com.br'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  whatsappNumber: text('whatsapp_number').notNull().default('5581989947016'),
  storeName: text('store_name').notNull().default('WH Store'),
  bankBalance: numeric('bank_balance', { precision: 12, scale: 2 }).notNull().default('0'),
  cashBalance: numeric('cash_balance', { precision: 12, scale: 2 }).notNull().default('0'),
  adminPasswordHash: text('admin_password_hash').notNull().default(''),
  authorizedEmails: text('authorized_emails')
    .notNull()
    .default('["wellysondasilva92@gmail.com","whstore081@gmail.com"]'),
  ownerEmail: text('owner_email').notNull().default('wellysondasilva92@gmail.com'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authorizedDevices = pgTable('authorized_devices', {
  id: serial('id').primaryKey(),
  slotNumber: integer('slot_number').notNull().unique(), // 1 | 2 | 3
  deviceId: text('device_id').notNull().unique(),
  deviceName: text('device_name').notNull(),
  platform: text('platform').notNull().default(''),
  authMethod: text('auth_method').notNull().default('password'), // 'password' | 'google' | 'webauthn'
  webauthnCredentialId: text('webauthn_credential_id').notNull().default(''),
  webauthnPublicKey: text('webauthn_public_key').notNull().default(''),
  registeredByEmail: text('registered_by_email').notNull().default(''),
  lastUsedAt: timestamp('last_used_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  items: many(orderItems),
  history: many(orderStatusHistory),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, {
    fields: [orderStatusHistory.orderId],
    references: [orders.id],
  }),
}));

export const productsRelations = relations(products, ({ many }) => ({
  movements: many(stockMovements),
  orderItems: many(orderItems),
}));

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  product: one(products, {
    fields: [stockMovements.productId],
    references: [products.id],
  }),
  order: one(orders, {
    fields: [stockMovements.orderId],
    references: [orders.id],
  }),
}));
