import express from 'express';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  authorizedDevices,
  customers,
  financialEntries,
  investments,
  orderItems,
  orders,
  orderStatusHistory,
  products,
  stockMovements,
  storeSettings,
  users,
} from './src/db/schema.ts';
import {
  type SupabaseStockUpdateInput,
  importMissingSupabaseProducts,
  syncCatalogAndPdfProducts,
  syncProductsStockToSupabase,
} from './src/db/importRealData.ts';
import { ensureInitialCatalogSeed, ensureSchemaExtensions } from './src/db/seed.ts';
import {
  type AuthRequest,
  MAX_AUTHORIZED_DEVICES,
  ensureDeviceSlotAuthorized,
  getStoreSecurityConfig,
  requireAuth,
  requireRole,
} from './src/middleware/auth.ts';
import {
  type PaymentSplitInput,
  type ResolvedPaymentSplit,
  buildMonthlyInvestmentForecast,
  calculateCardFee,
  calculateSuggestedPrice,
  formatCreditCardMethod,
  formatMixedPaymentMethod,
  getInvestmentDisplayPeriod,
  isCashPaymentMethod,
  isCreditCardPaymentMethod,
  isPixPaymentMethod,
  normalizeCardFeePercent,
  normalizeCardInstallments,
  parseCardFeePercent,
  parseCardInstallments,
  parseFormattedPaymentSplits,
  resolveInvestmentInstallments,
  resolveOrderPaymentSplits,
} from './src/lib/pricing.ts';
import {
  CHRISTMAS_GIFT_SKU,
  isChristmasGiftProductName,
  isDecemberPromotionActive,
} from './src/lib/christmasGift.ts';
import {
  checkAuthRateLimit,
  hashPassword,
  parseAuthorizedEmails,
  sanitizeDeviceId,
  signAdminSessionToken,
  verifyConstantTimeString,
  verifyPasswordHash,
} from './src/lib/security.ts';
import {
  getTelemetrySummary,
  observabilityMiddleware,
  reportServerError,
} from './src/server/observability.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

// CORS allowlist when the static storefront (Netlify / Cloudflare) calls the Node.js backend via VITE_API_BASE_URL
const DEFAULT_ALLOWED_STOREFRONT_ORIGINS = [
  'https://whstore.netlify.app',
  'https://whstore.pages.dev',
  'https://whstore.workers.dev',
  'https://wh-store-cat-logo-gest-o-comercial.ai.studio',
];

const configuredCorsOrigins = new Set(
  [
    ...DEFAULT_ALLOWED_STOREFRONT_ORIGINS,
    ...(process.env.CORS_ORIGINS || '').split(','),
    process.env.APP_URL || '',
  ]
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

function isAllowedStorefrontOrigin(origin: string): boolean {
  if (configuredCorsOrigins.has('*') || configuredCorsOrigins.has(origin)) {
    return true;
  }
  return /^https:\/\/[a-z0-9-]+--whstore\.netlify\.app$/i.test(origin);
}

app.use((req, res, next) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  if (origin && isAllowedStorefrontOrigin(origin)) {
    const isWildcard = configuredCorsOrigins.has('*');
    res.setHeader('Access-Control-Allow-Origin', isWildcard ? '*' : origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Device-Id, X-Device-Name, X-Device-Platform, X-Replace-Slot, traceparent, tracestate'
    );
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(observabilityMiddleware);

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

function serializeProduct(p: typeof products.$inferSelect) {
  const costPrice = toNum(p.costPrice);
  const salePrice = toNum(p.salePrice);
  const marginPercent =
    salePrice > 0 ? Number((((salePrice - costPrice) / salePrice) * 100).toFixed(1)) : 0;
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    description: p.description,
    category: p.category,
    stockCategory: p.stockCategory || p.category,
    warrantyCode: p.warrantyCode || '',
    imageUrl: p.imageUrl,
    extraImages: parseJsonArray(p.extraImages),
    videoUrl: p.videoUrl || '',
    installmentsText: p.installmentsText || '',
    costPrice,
    suggestedPrice: toNum(p.suggestedPrice) || salePrice,
    salePrice,
    unitProfit: toNum(p.unitProfit) || Number((salePrice - costPrice).toFixed(2)),
    marginPercent,
    purchasedQty: p.purchasedQty,
    soldQty: p.soldQty,
    stockQty: p.stockQty,
    minStock: p.minStock,
    inCatalog: p.inCatalog,
    active: p.active,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

async function hydrateOrders(orderRows: Array<typeof orders.$inferSelect>) {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));
  const history = await db
    .select()
    .from(orderStatusHistory)
    .where(inArray(orderStatusHistory.orderId, orderIds))
    .orderBy(desc(orderStatusHistory.createdAt));

  return orderRows.map((o) => ({
    id: o.id,
    orderCode: o.orderCode,
    customerId: o.customerId,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    source: o.source,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    itemsSummary: o.itemsSummary || '',
    warrantyCodes: o.warrantyCodes || '',
    couponDiscount: o.couponDiscount || '',
    subtotal: toNum(o.subtotal),
    discount: toNum(o.discount),
    shippingCost: toNum(o.shippingCost),
    totalAmount: toNum(o.totalAmount),
    paidAmount: toNum(o.paidAmount),
    remainingAmount: toNum(o.remainingAmount),
    totalCost: toNum(o.totalCost),
    estimatedProfit: toNum(o.estimatedProfit),
    saleDate: o.saleDate || o.createdAt.toISOString().slice(0, 10),
    paymentDate: o.paymentDate || (o.paidAt ? o.paidAt.toISOString().slice(0, 10) : null),
    billingMonth: o.billingMonth || (o.saleDate ? o.saleDate.slice(0, 7) : o.createdAt.toISOString().slice(0, 7)),
    stockDeducted: o.stockDeducted,
    whatsappMessage: o.whatsappMessage,
    notes: o.notes,
    confirmedAt: o.confirmedAt ? o.confirmedAt.toISOString() : null,
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    items: items
      .filter((i) => i.orderId === o.id)
      .map((i) => ({
        id: i.id,
        orderId: i.orderId,
        productId: i.productId,
        productName: i.productName,
        category: i.category,
        quantity: i.quantity,
        unitPrice: toNum(i.unitPrice),
        unitCost: toNum(i.unitCost),
        lineTotal: toNum(i.lineTotal),
      })),
    history: history
      .filter((h) => h.orderId === o.id)
      .map((h) => ({
        id: h.id,
        orderId: h.orderId,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        previousPaymentStatus: h.previousPaymentStatus,
        newPaymentStatus: h.newPaymentStatus,
        changedByEmail: h.changedByEmail,
        note: h.note,
        createdAt: h.createdAt.toISOString(),
      })),
  }));
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function getSupabaseServerApiKey(): string | undefined {
  const k =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    '';
  return k.trim() || undefined;
}

async function syncVitrineStock(items: SupabaseStockUpdateInput[]): Promise<{ updated: number; skipped: number }> {
  if (!items || items.length === 0) return { updated: 0, skipped: 0 };
  try {
    return await syncProductsStockToSupabase(items, getSupabaseServerApiKey());
  } catch (err) {
    console.warn('[VitrineSync] Falha ao sincronizar estoque na vitrine Supabase:', err);
    return { updated: 0, skipped: items.length };
  }
}

let lastMissingSupabaseSyncAt = 0;
async function throttledImportMissingSupabaseProducts(): Promise<void> {
  const now = Date.now();
  if (now - lastMissingSupabaseSyncAt < 15_000) return;
  lastMissingSupabaseSyncAt = now;
  try {
    await importMissingSupabaseProducts(getSupabaseServerApiKey());
  } catch (err) {
    console.warn('[VitrineSync] Falha ao importar novos produtos da vitrine:', err);
  }
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface BankBalanceUpdateInfo {
  previousBalance: number;
  newBalance: number;
  delta: number;
}

async function adjustBankBalanceTx(
  tx: DbTx,
  deltaPix: number
): Promise<BankBalanceUpdateInfo | null> {
  const roundedDelta = Number(deltaPix.toFixed(2));
  if (!Number.isFinite(roundedDelta) || Math.abs(roundedDelta) < 0.005) {
    return null;
  }
  const rows = await tx.select().from(storeSettings).limit(1);
  const current = rows[0];
  if (!current) {
    const newBalance = Math.max(0, roundedDelta);
    await tx.insert(storeSettings).values({
      whatsappNumber: '5581989947016',
      storeName: 'WH Store',
      bankBalance: newBalance.toFixed(2),
    });
    return { previousBalance: 0, newBalance, delta: roundedDelta };
  }
  const previousBalance = toNum(current.bankBalance);
  const newBalance = Math.max(0, Number((previousBalance + roundedDelta).toFixed(2)));
  await tx
    .update(storeSettings)
    .set({ bankBalance: newBalance.toFixed(2), updatedAt: new Date() })
    .where(eq(storeSettings.id, current.id));
  return { previousBalance, newBalance, delta: roundedDelta };
}

async function adjustCashBalanceTx(
  tx: DbTx,
  deltaCash: number
): Promise<BankBalanceUpdateInfo | null> {
  const roundedDelta = Number(deltaCash.toFixed(2));
  if (!Number.isFinite(roundedDelta) || Math.abs(roundedDelta) < 0.005) {
    return null;
  }
  const rows = await tx.select().from(storeSettings).limit(1);
  const current = rows[0];
  if (!current) {
    const newBalance = Math.max(0, roundedDelta);
    await tx.insert(storeSettings).values({
      whatsappNumber: '5581989947016',
      storeName: 'WH Store',
      cashBalance: newBalance.toFixed(2),
    });
    return { previousBalance: 0, newBalance, delta: roundedDelta };
  }
  const previousBalance = toNum(current.cashBalance);
  const newBalance = Math.max(0, Number((previousBalance + roundedDelta).toFixed(2)));
  await tx
    .update(storeSettings)
    .set({ cashBalance: newBalance.toFixed(2), updatedAt: new Date() })
    .where(eq(storeSettings.id, current.id));
  return { previousBalance, newBalance, delta: roundedDelta };
}

function formatPixAutoTag(delta: number): string {
  const rounded = Number(delta.toFixed(2));
  if (!Number.isFinite(rounded) || Math.abs(rounded) < 0.005) return '';
  return `[PixAuto:${rounded >= 0 ? '+' : ''}${rounded.toFixed(2)}]`;
}

function formatCashAutoTag(delta: number): string {
  const rounded = Number(delta.toFixed(2));
  if (!Number.isFinite(rounded) || Math.abs(rounded) < 0.005) return '';
  return `[CashAuto:${rounded >= 0 ? '+' : ''}${rounded.toFixed(2)}]`;
}

async function getOrderAutoPixNetCreditedTx(tx: DbTx, orderId: number): Promise<number> {
  const rows = await tx
    .select({ note: orderStatusHistory.note })
    .from(orderStatusHistory)
    .where(eq(orderStatusHistory.orderId, orderId));
  let sum = 0;
  for (const row of rows) {
    const matches = (row.note || '').matchAll(/\[PixAuto:([+-]?\d+(?:\.\d+)?)\]/g);
    for (const m of matches) {
      const val = Number.parseFloat(m[1]);
      if (Number.isFinite(val)) sum += val;
    }
  }
  return Number(sum.toFixed(2));
}

async function getOrderAutoCashNetCreditedTx(tx: DbTx, orderId: number): Promise<number> {
  const rows = await tx
    .select({ note: orderStatusHistory.note })
    .from(orderStatusHistory)
    .where(eq(orderStatusHistory.orderId, orderId));
  let sum = 0;
  for (const row of rows) {
    const matches = (row.note || '').matchAll(/\[CashAuto:([+-]?\d+(?:\.\d+)?)\]/g);
    for (const m of matches) {
      const val = Number.parseFloat(m[1]);
      if (Number.isFinite(val)) sum += val;
    }
  }
  return Number(sum.toFixed(2));
}

function mergePaymentMethodLabelsAfterReceipt(
  existingMethod: string,
  previousPaidGross: number,
  receiptSplits: ResolvedPaymentSplit[]
): string {
  const receiptFormatted = formatMixedPaymentMethod(receiptSplits);
  if (previousPaidGross <= 0 || !existingMethod.trim() || existingMethod.trim() === 'A definir') {
    return receiptFormatted;
  }
  const prevSplits = parseFormattedPaymentSplits(existingMethod);
  const combined: ResolvedPaymentSplit[] =
    prevSplits.length >= 2
      ? resolveOrderPaymentSplits({ grossPaid: previousPaidGross, paymentSplits: prevSplits }).splits
      : resolveOrderPaymentSplits({
          paymentMethod: existingMethod,
          grossPaid: previousPaidGross,
        }).splits;

  const allSameMethod =
    combined.length === 1 &&
    receiptSplits.length === 1 &&
    combined[0].method.toLowerCase() === receiptSplits[0].method.toLowerCase();
  if (allSameMethod) {
    return combined[0].method;
  }

  // Merge amounts by method label while keeping order
  const merged = [...combined];
  for (const rSplit of receiptSplits) {
    if (rSplit.grossAmount <= 0) continue;
    const match = merged.find((m) => m.method.toLowerCase() === rSplit.method.toLowerCase());
    if (match) {
      match.grossAmount = Number((match.grossAmount + rSplit.grossAmount).toFixed(2));
      match.netAmount = Number((match.netAmount + rSplit.netAmount).toFixed(2));
      match.feeAmount = Number((match.feeAmount + rSplit.feeAmount).toFixed(2));
    } else {
      merged.push({ ...rSplit });
    }
  }
  return formatMixedPaymentMethod(merged);
}

function getPeriodStart(period: string | undefined): Date | null {
  const now = new Date();
  if (period === 'today' || period === '1d') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === '7d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === '30d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === '90d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 89);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  return null;
}

const MONTH_LABEL_MAP: Record<string, string> = {
  '2026-08': 'Agosto',
  '2026-09': 'Setembro',
  '2026-10': 'Outubro',
  '2026-11': 'Novembro',
  '2026-12': 'Dezembro',
};

function formatMonthLabel(monthKey: string): string {
  if (MONTH_LABEL_MAP[monthKey]) return MONTH_LABEL_MAP[monthKey];
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  const d = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(d.getTime())) return monthKey;
  const label = d.toLocaleDateString('pt-BR', { month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// Safely find or insert a customer inside a transaction (phone is optional/non-unique for historical records)
async function upsertCustomerTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  cleanName: string,
  cleanPhone: string
) {
  let existing: typeof customers.$inferSelect | undefined;

  if (cleanPhone.length >= 8) {
    const localDigits = cleanPhone.length === 13 && cleanPhone.startsWith('55')
      ? cleanPhone.slice(2)
      : cleanPhone;
    const [byPhone] = await tx
      .select()
      .from(customers)
      .where(
        sql`${customers.phone} = ${cleanPhone} OR ${customers.phone} = ${localDigits}`
      )
      .limit(1);
    existing = byPhone;
  }

  if (!existing) {
    const [byName] = await tx
      .select()
      .from(customers)
      .where(sql`LOWER(TRIM(${customers.name})) = ${cleanName.trim().toLowerCase()}`)
      .limit(1);
    existing = byName;
  }

  if (existing) {
    const [updated] = await tx
      .update(customers)
      .set({
        name: cleanName.trim() || existing.name,
        ...(cleanPhone.length >= 8 ? { phone: cleanPhone } : {}),
      })
      .where(eq(customers.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await tx
    .insert(customers)
    .values({
      name: cleanName.trim(),
      phone: cleanPhone,
      notes: '',
      preferences: '',
      pieceTypesSummary: '',
    })
    .returning();
  return created;
}

// ======================= HEALTH & PUBLIC CATALOG ROUTES =======================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'wh-store-api' });
});

// ======================= PUBLIC CATALOG ROUTES =======================

app.get('/api/public/catalog', async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const activeProducts = await db
      .select()
      .from(products)
      .where(eq(products.active, true))
      .orderBy(desc(products.createdAt));

    const settingsRows = await db.select().from(storeSettings).limit(1);
    const settings = settingsRows[0] ?? {
      id: 1,
      whatsappNumber: '5581989947016',
      storeName: 'WH Store',
    };

    res.json({
      products: activeProducts.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        category: p.category,
        imageUrl: p.imageUrl,
        salePrice: toNum(p.salePrice),
        stockQty: p.stockQty,
      })),
      settings: {
        storeName: settings.storeName,
        whatsappNumber: settings.whatsappNumber,
      },
    });
  } catch (error) {
    console.error('Failed to load public catalog:', error);
    res.status(500).json({ error: 'Não foi possível carregar o catálogo da loja.' });
  }
});

app.get('/api/public/christmas-kit', async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const allProducts = await db.select().from(products);
    const kit = allProducts.find(
      (p) =>
        (p.sku === CHRISTMAS_GIFT_SKU || isChristmasGiftProductName(p.name)) &&
        p.active &&
        p.stockQty > 0
    );

    if (!kit || !isDecemberPromotionActive()) {
      return res.json({ active: false, product: null });
    }

    return res.json({
      active: true,
      product: {
        id: kit.sku,
        dbId: kit.id,
        name: kit.name,
        category: kit.category || 'Kits para presentear',
        price: toNum(kit.salePrice),
        image: kit.imageUrl,
        description: kit.description,
        inStock: kit.active && kit.stockQty > 0,
        stockQty: kit.stockQty,
      },
    });
  } catch (error) {
    console.error('Failed to load christmas kit product:', error);
    res.status(500).json({ active: false, product: null });
  }
});

app.get('/api/config/supabase', (_req, res) => {
  try {
    let url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
    let anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

    if (!url || !anonKey) {
      const configPath = path.resolve(__dirname, 'public/supabase-config.json');
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
          url?: string;
          anonKey?: string;
        };
        url = (parsed.url || url).trim();
        anonKey = (parsed.anonKey || anonKey).trim();
      }
    }

    if (url && anonKey) {
      return res.json({ configured: true, url, anonKey });
    }
    return res.json({ configured: false, url: '', anonKey: '' });
  } catch (error) {
    console.error('Failed to read Supabase config:', error);
    res.status(500).json({ configured: false, error: 'Erro ao carregar configuração Supabase.' });
  }
});

app.post('/api/public/whatsapp-intent', async (req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const { customerName, customerPhone, whatsappNumber, notes, items } = req.body as {
      customerName?: string;
      customerPhone?: string;
      whatsappNumber?: string;
      notes?: string;
      items?: Array<{
        productId?: number;
        externalId?: string;
        name?: string;
        category?: string;
        price?: number;
        imageUrl?: string;
        quantity: number;
      }>;
    };

    const cleanName = (customerName || '').trim();
    const cleanPhone = normalizePhone(customerPhone || '');

    if (!cleanName || cleanPhone.length < 10) {
      return res.status(400).json({ error: 'Informe nome completo e WhatsApp com DDD.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Selecione ao menos um produto na sacola.' });
    }

    const numericIds = items
      .map((i) => Number(i.productId))
      .filter((id) => Number.isFinite(id) && id > 0);
    const externalSkus = items
      .map((i) => (i.externalId ? String(i.externalId).trim().slice(0, 64) : ''))
      .filter(Boolean);

    const existingById =
      numericIds.length > 0
        ? await db.select().from(products).where(inArray(products.id, numericIds))
        : [];
    const existingBySku =
      externalSkus.length > 0
        ? await db.select().from(products).where(inArray(products.sku, externalSkus))
        : [];

    const idMap = new Map(existingById.map((p) => [p.id, p]));
    const skuMap = new Map(existingBySku.map((p) => [p.sku, p]));

    let subtotal = 0;
    let totalCost = 0;
    const preparedItems: Array<{
      productId: number;
      productName: string;
      category: string;
      quantity: number;
      unitPrice: number;
      unitCost: number;
      lineTotal: number;
    }> = [];

    for (const item of items) {
      const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
      const numericId = Number(item.productId);
      const skuKey = item.externalId ? String(item.externalId).trim().slice(0, 64) : '';

      const product =
        (Number.isFinite(numericId) && numericId > 0 ? idMap.get(numericId) : undefined) ||
        (skuKey ? skuMap.get(skuKey) : undefined);

      if (!product || !product.active) {
        return res.status(400).json({ error: 'Um dos produtos selecionados não está disponível.' });
      }
      if (product.stockQty < qty) {
        return res.status(400).json({
          error: `Quantidade solicitada indisponível para "${product.name}" (disponível: ${product.stockQty}).`,
        });
      }

      const unitPrice = toNum(product.salePrice);
      const unitCost = toNum(product.costPrice);
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      totalCost += unitCost * qty;
      preparedItems.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        quantity: qty,
        unitPrice,
        unitCost,
        lineTotal,
      });
    }

    const settingsRows = await db.select().from(storeSettings).limit(1);
    const storeWhatsapp = normalizePhone(
      whatsappNumber || settingsRows[0]?.whatsappNumber || '5581989947016'
    );
    const storeName = settingsRows[0]?.storeName || 'WH Store';

    const created = await db.transaction(async (tx) => {
      const customer = await upsertCustomerTx(tx, cleanName, cleanPhone);

      const suffix = Math.floor(1000 + Math.random() * 9000);
      const orderCode = `WH-${Date.now().toString().slice(-4)}${suffix.toString().slice(-2)}`;
      const todayIso = new Date().toISOString().slice(0, 10);

      const hasOpenPriceItems = preparedItems.some((it) => it.unitPrice <= 0);
      const linesText = preparedItems
        .map((it) =>
          it.unitPrice <= 0
            ? `• ${it.quantity}x ${it.productName} — *Valor a definir (confirmar com a loja)*`
            : `• ${it.quantity}x ${it.productName} (${formatBRL(it.unitPrice)}) = ${formatBRL(it.lineTotal)}`
        )
        .join('\n');

      const itemsSummary = preparedItems
        .map((it) => (it.quantity > 1 ? `${it.quantity}x ${it.productName}` : it.productName))
        .join(', ');

      const whatsappMessage = [
        `Olá, *${storeName}*! Gostaria de finalizar meu pedido *#${orderCode}*:`,
        '',
        `*Cliente:* ${cleanName}`,
        `*WhatsApp:* ${customerPhone}`,
        '',
        '*Peças selecionadas:*',
        linesText,
        '',
        `*Subtotal estimado:* ${formatBRL(subtotal)}${hasOpenPriceItems ? ' (+ item com valor a definir)' : ''}`,
        notes?.trim() ? `*Observações:* ${notes.trim()}` : '',
        '',
        '_Aguardando confirmação de disponibilidade, frete e dados para pagamento._',
      ]
        .filter(Boolean)
        .join('\n');

      const [newOrder] = await tx
        .insert(orders)
        .values({
          orderCode,
          customerId: customer.id,
          customerName: cleanName,
          customerPhone: cleanPhone,
          source: 'whatsapp_catalog',
          status: 'aguardando_confirmacao',
          paymentStatus: 'pendente',
          paymentMethod: 'Pix',
          itemsSummary,
          subtotal: subtotal.toFixed(2),
          discount: '0.00',
          shippingCost: '0.00',
          totalAmount: subtotal.toFixed(2),
          paidAmount: '0.00',
          remainingAmount: subtotal.toFixed(2),
          totalCost: totalCost.toFixed(2),
          estimatedProfit: Math.max(0, subtotal - totalCost).toFixed(2),
          saleDate: todayIso,
          billingMonth: todayIso.slice(0, 7),
          stockDeducted: false,
          whatsappMessage,
          notes: (notes || '').trim(),
        })
        .returning();

      await tx.insert(orderItems).values(
        preparedItems.map((it) => ({
          orderId: newOrder.id,
          productId: it.productId,
          productName: it.productName,
          category: it.category,
          quantity: it.quantity,
          unitPrice: it.unitPrice.toFixed(2),
          unitCost: it.unitCost.toFixed(2),
          lineTotal: it.lineTotal.toFixed(2),
        }))
      );

      await tx.insert(orderStatusHistory).values({
        orderId: newOrder.id,
        previousStatus: null,
        newStatus: 'aguardando_confirmacao',
        previousPaymentStatus: null,
        newPaymentStatus: 'pendente',
        changedByEmail: 'catalogo_publico',
        note: 'Intenção de compra registrada via catálogo e encaminhada ao WhatsApp (estoque não baixado).',
      });

      return { newOrder, whatsappMessage };
    });

    const whatsappUrl = `https://wa.me/${storeWhatsapp}?text=${encodeURIComponent(
      created.whatsappMessage
    )}`;

    res.status(201).json({
      orderId: created.newOrder.id,
      orderCode: created.newOrder.orderCode,
      whatsappMessage: created.whatsappMessage,
      whatsappUrl,
    });
  } catch (error) {
    console.error('Failed to register WhatsApp intent:', error);
    res.status(500).json({ error: 'Erro ao registrar intenção de pedido.' });
  }
});

// ======================= AUTHENTICATION, DEVICES & SECURITY =======================

const webauthnChallenges = new Map<string, { challenge: string; expiresAt: number }>();

app.get('/api/auth/admin-status', async (req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const cfg = await getStoreSecurityConfig();
    const envPassword = (process.env.ADMIN_ACCESS_PASSWORD || '').trim();
    const hasPasswordConfigured = Boolean(envPassword || cfg.adminPasswordHash);
    const devices = await db.select().from(authorizedDevices).orderBy(asc(authorizedDevices.slotNumber));

    const deviceId = sanitizeDeviceId(
      typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : ''
    );
    const current = deviceId ? devices.find((d) => d.deviceId === deviceId) : undefined;

    res.json({
      hasPasswordConfigured,
      hasEnvOverride: Boolean(envPassword),
      deviceCount: devices.length,
      maxDevices: MAX_AUTHORIZED_DEVICES,
      currentDeviceAuthorized: Boolean(current),
      currentDeviceSlot: current ? current.slotNumber : null,
      currentDeviceHasBiometric: Boolean(current?.webauthnCredentialId),
    });
  } catch (error) {
    reportServerError(error, { route: '/api/auth/admin-status' });
    res.status(500).json({ error: 'Erro ao verificar status de acesso.' });
  }
});

app.post('/api/auth/bootstrap-password', async (req, res) => {
  try {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    await ensureInitialCatalogSeed();
    const cfg = await getStoreSecurityConfig();
    const envPassword = (process.env.ADMIN_ACCESS_PASSWORD || '').trim();
    if (envPassword || cfg.adminPasswordHash) {
      return res.status(403).json({ error: 'Senha administrativa já configurada.' });
    }

    const { password, deviceId, deviceName, platform } = req.body as {
      password?: string;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
    };

    const cleanPassword = (password || '').trim();
    if (cleanPassword.length < 4 || cleanPassword.length > 64) {
      return res.status(400).json({ error: 'A senha deve ter entre 4 e 64 caracteres.' });
    }

    const slotRes = await ensureDeviceSlotAuthorized({
      deviceIdRaw: deviceId || (typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : ''),
      deviceName: deviceName || 'Dispositivo Principal',
      platform: platform || '',
      authMethod: 'password',
      email: cfg.ownerEmail,
    });
    if (!slotRes.ok) {
      return res.status(slotRes.status).json({ error: slotRes.error });
    }

    const newHash = hashPassword(cleanPassword);
    if (cfg.settingsRow) {
      await db
        .update(storeSettings)
        .set({ adminPasswordHash: newHash, updatedAt: new Date() })
        .where(eq(storeSettings.id, cfg.settingsRow.id));
    } else {
      await db.insert(storeSettings).values({
        whatsappNumber: '5581989947016',
        storeName: 'WH Store',
        adminPasswordHash: newHash,
      });
    }

    const [ownerRow] = await db
      .insert(users)
      .values({
        uid: `pass_${cfg.ownerEmail}`,
        email: cfg.ownerEmail,
        name: 'Lojista WH Store',
        role: 'admin',
        active: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { role: 'admin', active: true },
      })
      .returning();

    const token = signAdminSessionToken({
      email: cfg.ownerEmail,
      name: ownerRow.name,
      role: ownerRow.role,
      deviceId: slotRes.device.deviceId,
      slotNumber: slotRes.slotNumber,
    });

    res.status(201).json({
      token,
      user: ownerRow,
      slotNumber: slotRes.slotNumber,
    });
  } catch (error) {
    reportServerError(error, { route: '/api/auth/bootstrap-password' });
    res.status(500).json({ error: 'Erro ao definir senha inicial.' });
  }
});

app.post('/api/auth/login-password', async (req, res) => {
  try {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Muitas tentativas incorretas. Aguarde alguns minutos.' });
    }
    await ensureInitialCatalogSeed();
    const cfg = await getStoreSecurityConfig();

    const { password, deviceId, deviceName, platform, replaceSlot } = req.body as {
      password?: string;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
      replaceSlot?: number;
    };

    const cleanPassword = (password || '').trim();
    if (!cleanPassword) {
      return res.status(400).json({ error: 'Informe a senha de acesso do lojista.' });
    }

    const envPassword = (process.env.ADMIN_ACCESS_PASSWORD || '').trim();
    let valid = false;
    if (envPassword) {
      valid = verifyConstantTimeString(cleanPassword, envPassword);
    } else if (cfg.adminPasswordHash) {
      valid = verifyPasswordHash(cleanPassword, cfg.adminPasswordHash);
    } else {
      return res.status(400).json({
        error: 'Nenhuma senha cadastrada ainda. Use a configuração inicial ou entre com Google.',
      });
    }

    if (!valid) {
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    const slotRes = await ensureDeviceSlotAuthorized({
      deviceIdRaw: deviceId || (typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : ''),
      deviceName: deviceName || 'Navegador Autorizado',
      platform: platform || '',
      authMethod: 'password',
      email: cfg.ownerEmail,
      replaceSlot: typeof replaceSlot === 'number' ? replaceSlot : Number(replaceSlot) || undefined,
    });
    if (!slotRes.ok) {
      return res.status(slotRes.status).json({
        error: slotRes.error,
        ...(slotRes.code ? { code: slotRes.code } : {}),
        ...(slotRes.slots ? { slots: slotRes.slots } : {}),
      });
    }

    const [ownerRow] = await db
      .insert(users)
      .values({
        uid: `pass_${cfg.ownerEmail}`,
        email: cfg.ownerEmail,
        name: 'Lojista WH Store',
        role: 'admin',
        active: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { role: 'admin', active: true },
      })
      .returning();

    const token = signAdminSessionToken({
      email: cfg.ownerEmail,
      name: ownerRow.name,
      role: ownerRow.role,
      deviceId: slotRes.device.deviceId,
      slotNumber: slotRes.slotNumber,
    });

    res.json({
      token,
      user: ownerRow,
      slotNumber: slotRes.slotNumber,
    });
  } catch (error) {
    reportServerError(error, { route: '/api/auth/login-password' });
    res.status(500).json({ error: 'Erro ao validar senha de acesso.' });
  }
});

app.post('/api/auth/webauthn/challenge', async (req, res) => {
  try {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    const { deviceId } = req.body as { deviceId?: string };
    const cleanDeviceId = sanitizeDeviceId(deviceId);
    if (!cleanDeviceId) {
      return res.status(400).json({ error: 'Dispositivo não identificado.' });
    }
    const [device] = await db
      .select()
      .from(authorizedDevices)
      .where(eq(authorizedDevices.deviceId, cleanDeviceId))
      .limit(1);

    if (!device || !device.webauthnCredentialId) {
      return res.status(404).json({ error: 'Biometria não cadastrada para este aparelho.' });
    }

    const challenge = crypto.randomBytes(32).toString('base64url');
    webauthnChallenges.set(cleanDeviceId, {
      challenge,
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    res.json({ challenge, credentialId: device.webauthnCredentialId });
  } catch (error) {
    reportServerError(error, { route: '/api/auth/webauthn/challenge' });
    res.status(500).json({ error: 'Erro ao iniciar biometria.' });
  }
});

app.post('/api/auth/webauthn/verify', async (req, res) => {
  try {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    const { deviceId, credentialId, clientDataJSON } = req.body as {
      deviceId?: string;
      credentialId?: string;
      clientDataJSON?: string;
    };
    const cleanDeviceId = sanitizeDeviceId(deviceId);
    if (!cleanDeviceId || !credentialId || !clientDataJSON) {
      return res.status(400).json({ error: 'Dados biométricos incompletos.' });
    }

    const pending = webauthnChallenges.get(cleanDeviceId);
    webauthnChallenges.delete(cleanDeviceId);
    if (!pending || pending.expiresAt < Date.now()) {
      return res.status(401).json({ error: 'Desafio biométrico expirado. Tente novamente.' });
    }

    const parsedClientData = JSON.parse(
      Buffer.from(clientDataJSON, 'base64url').toString('utf8')
    ) as { challenge?: string; type?: string };

    if (
      parsedClientData.type !== 'webauthn.get' ||
      !parsedClientData.challenge ||
      !verifyConstantTimeString(parsedClientData.challenge, pending.challenge)
    ) {
      return res.status(401).json({ error: 'Validação biométrica falhou.' });
    }

    const [device] = await db
      .select()
      .from(authorizedDevices)
      .where(eq(authorizedDevices.deviceId, cleanDeviceId))
      .limit(1);

    if (!device || device.webauthnCredentialId !== credentialId) {
      return res.status(403).json({ error: 'Credencial biométrica não autorizada neste aparelho.' });
    }

    await db
      .update(authorizedDevices)
      .set({ lastUsedAt: new Date() })
      .where(eq(authorizedDevices.id, device.id));

    const cfg = await getStoreSecurityConfig();
    const [ownerRow] = await db
      .insert(users)
      .values({
        uid: `pass_${cfg.ownerEmail}`,
        email: cfg.ownerEmail,
        name: 'Lojista WH Store',
        role: 'admin',
        active: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { role: 'admin', active: true },
      })
      .returning();

    const token = signAdminSessionToken({
      email: cfg.ownerEmail,
      name: ownerRow.name,
      role: ownerRow.role,
      deviceId: device.deviceId,
      slotNumber: device.slotNumber,
    });

    res.json({ token, user: ownerRow, slotNumber: device.slotNumber });
  } catch (error) {
    reportServerError(error, { route: '/api/auth/webauthn/verify' });
    res.status(500).json({ error: 'Erro ao verificar autenticação biométrica.' });
  }
});

// ======================= ADMIN AUTH & SETTINGS =======================

app.get('/api/admin/me', requireAuth, async (req: AuthRequest, res) => {
  await ensureInitialCatalogSeed();
  res.json({ user: req.dbUser, deviceSlot: req.deviceSlot ?? null });
});

app.get('/api/admin/security', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureInitialCatalogSeed();
    const cfg = await getStoreSecurityConfig();
    const devices = await db
      .select()
      .from(authorizedDevices)
      .orderBy(asc(authorizedDevices.slotNumber));

    const reqDeviceId = sanitizeDeviceId(
      req.deviceId ||
        (typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : '')
    );

    res.json({
      authorizedEmails: cfg.authorizedEmails,
      ownerEmail: cfg.ownerEmail,
      hasPasswordConfigured: Boolean(process.env.ADMIN_ACCESS_PASSWORD || cfg.adminPasswordHash),
      hasEnvOverride: Boolean((process.env.ADMIN_ACCESS_PASSWORD || '').trim()),
      maxDevices: MAX_AUTHORIZED_DEVICES,
      devices: devices.map((d) => ({
        id: d.id,
        slotNumber: d.slotNumber,
        deviceId: d.deviceId,
        deviceName: d.deviceName,
        platform: d.platform,
        authMethod: d.authMethod,
        hasBiometric: Boolean(d.webauthnCredentialId),
        registeredByEmail: d.registeredByEmail,
        lastUsedAt: d.lastUsedAt.toISOString(),
        createdAt: d.createdAt.toISOString(),
        isCurrentDevice: Boolean(reqDeviceId && d.deviceId === reqDeviceId),
      })),
      telemetrySummary: getTelemetrySummary(),
    });
  } catch (error) {
    reportServerError(error, { route: '/api/admin/security' });
    res.status(500).json({ error: 'Erro ao carregar configurações de segurança.' });
  }
});

app.patch('/api/admin/security/emails', requireAuth, requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const cfg = await getStoreSecurityConfig();
    const { emails } = req.body as { emails?: string[] };
    if (!Array.isArray(emails)) {
      return res.status(400).json({ error: 'Lista de e-mails inválida.' });
    }
    const normalized = Array.from(
      new Set(
        [cfg.ownerEmail, ...emails]
          .map((e) => String(e || '').trim().toLowerCase())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      )
    );

    if (cfg.settingsRow) {
      await db
        .update(storeSettings)
        .set({
          authorizedEmails: JSON.stringify(normalized),
          updatedAt: new Date(),
        })
        .where(eq(storeSettings.id, cfg.settingsRow.id));
    }

    res.json({ authorizedEmails: normalized });
  } catch (error) {
    reportServerError(error, { route: '/api/admin/security/emails' });
    res.status(500).json({ error: 'Erro ao salvar e-mails autorizados.' });
  }
});

app.patch('/api/admin/security/password', requireAuth, requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const { password, newPassword } = req.body as { password?: string; newPassword?: string };
    const clean = (password || newPassword || '').trim();
    if (clean.length < 4 || clean.length > 64) {
      return res.status(400).json({ error: 'A senha deve ter entre 4 e 64 caracteres.' });
    }
    const cfg = await getStoreSecurityConfig();
    const newHash = hashPassword(clean);
    if (cfg.settingsRow) {
      await db
        .update(storeSettings)
        .set({ adminPasswordHash: newHash, updatedAt: new Date() })
        .where(eq(storeSettings.id, cfg.settingsRow.id));
    }
    res.json({ updated: true, hasPasswordConfigured: true });
  } catch (error) {
    reportServerError(error, { route: '/api/admin/security/password' });
    res.status(500).json({ error: 'Erro ao atualizar senha de acesso.' });
  }
});

app.post('/api/admin/devices/webauthn', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { deviceId, credentialId, publicKey, deviceName, platform } = req.body as {
      deviceId?: string;
      credentialId?: string;
      publicKey?: string;
      deviceName?: string;
      platform?: string;
    };
    if (!credentialId || credentialId.length < 8) {
      return res.status(400).json({ error: 'Credencial biométrica inválida.' });
    }
    const slotRes = await ensureDeviceSlotAuthorized({
      deviceIdRaw: deviceId || req.deviceId,
      deviceName: deviceName || 'Aparelho com Biometria',
      platform: platform || '',
      authMethod: 'webauthn',
      email: req.dbUser?.email || '',
    });
    if (!slotRes.ok) {
      return res.status(slotRes.status).json({ error: slotRes.error });
    }

    const [updated] = await db
      .update(authorizedDevices)
      .set({
        webauthnCredentialId: credentialId,
        webauthnPublicKey: publicKey || '',
        authMethod: 'webauthn',
        lastUsedAt: new Date(),
      })
      .where(eq(authorizedDevices.id, slotRes.device.id))
      .returning();

    res.json({
      slotNumber: updated.slotNumber,
      hasBiometric: true,
    });
  } catch (error) {
    reportServerError(error, { route: '/api/admin/devices/webauthn' });
    res.status(500).json({ error: 'Erro ao cadastrar Face ID / Biometria.' });
  }
});

app.delete('/api/admin/devices/:slotNumber', requireAuth, requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const slot = Number(req.params.slotNumber);
    if (![1, 2, 3].includes(slot)) {
      return res.status(400).json({ error: 'Slot de dispositivo inválido.' });
    }
    await db.delete(authorizedDevices).where(eq(authorizedDevices.slotNumber, slot));
    res.json({ removedSlot: slot });
  } catch (error) {
    reportServerError(error, { route: '/api/admin/devices/:slotNumber' });
    res.status(500).json({ error: 'Erro ao remover dispositivo.' });
  }
});

app.get('/api/admin/users', requireAuth, requireRole(['admin']), async (_req, res) => {
  try {
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    res.json({
      users: allUsers.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to list users:', error);
    res.status(500).json({ error: 'Erro ao carregar usuários.' });
  }
});

app.patch('/api/admin/users/:id', requireAuth, requireRole(['admin']), async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const { role, active } = req.body as { role?: string; active?: boolean };
    const allowedRoles = ['admin', 'gerente', 'operador'];

    if (role && !allowedRoles.includes(role)) {
      return res.status(400).json({ error: 'Perfil inválido.' });
    }

    const [updated] = await db
      .update(users)
      .set({
        ...(role ? { role } : {}),
        ...(typeof active === 'boolean' ? { active } : {}),
      })
      .where(eq(users.id, targetId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    res.json({ user: updated });
  } catch (error) {
    console.error('Failed to update user:', error);
    res.status(500).json({ error: 'Erro ao atualizar permissões do usuário.' });
  }
});

app.get('/api/admin/settings', requireAuth, async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const rows = await db.select().from(storeSettings).limit(1);
    const s = rows[0];
    res.json({
      settings: s
        ? {
            id: s.id,
            whatsappNumber: s.whatsappNumber,
            storeName: s.storeName,
            bankBalance: toNum(s.bankBalance),
            cashBalance: toNum(s.cashBalance),
            updatedAt: s.updatedAt,
          }
        : null,
    });
  } catch (error) {
    console.error('Failed to fetch store settings:', error);
    res.status(500).json({ error: 'Erro ao buscar configurações.' });
  }
});

app.patch('/api/admin/settings', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    const { whatsappNumber, storeName, bankBalance, cashBalance } = req.body as {
      whatsappNumber?: string;
      storeName?: string;
      bankBalance?: number;
      cashBalance?: number;
    };
    const rows = await db.select().from(storeSettings).limit(1);
    const existing = rows[0];
    const hasBankBalance = bankBalance !== undefined && Number.isFinite(Number(bankBalance));
    const safeBankBalance = hasBankBalance ? Number(bankBalance).toFixed(2) : undefined;
    const hasCashBalance = cashBalance !== undefined && Number.isFinite(Number(cashBalance));
    const safeCashBalance = hasCashBalance ? Number(cashBalance).toFixed(2) : undefined;

    if (!existing) {
      const [created] = await db
        .insert(storeSettings)
        .values({
          whatsappNumber: normalizePhone(whatsappNumber || '5581989947016'),
          storeName: (storeName || 'WH Store').trim(),
          bankBalance: safeBankBalance ?? '0.00',
          cashBalance: safeCashBalance ?? '0.00',
        })
        .returning();
      return res.json({
        settings: {
          id: created.id,
          whatsappNumber: created.whatsappNumber,
          storeName: created.storeName,
          bankBalance: toNum(created.bankBalance),
          cashBalance: toNum(created.cashBalance),
          updatedAt: created.updatedAt,
        },
      });
    }

    const [updated] = await db
      .update(storeSettings)
      .set({
        ...(whatsappNumber ? { whatsappNumber: normalizePhone(whatsappNumber) } : {}),
        ...(storeName ? { storeName: storeName.trim() } : {}),
        ...(safeBankBalance !== undefined ? { bankBalance: safeBankBalance } : {}),
        ...(safeCashBalance !== undefined ? { cashBalance: safeCashBalance } : {}),
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, existing.id))
      .returning();
    res.json({
      settings: {
        id: updated.id,
        whatsappNumber: updated.whatsappNumber,
        storeName: updated.storeName,
        bankBalance: toNum(updated.bankBalance),
        cashBalance: toNum(updated.cashBalance),
        updatedAt: updated.updatedAt,
      },
    });
  } catch (error) {
    console.error('Failed to update settings:', error);
    res.status(500).json({ error: 'Erro ao atualizar configurações.' });
  }
});

// ======================= DASHBOARD =======================

app.get('/api/admin/dashboard', requireAuth, async (req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const period = (req.query.period as string) || 'all';
    const periodStart = getPeriodStart(period);

    const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const allProducts = await db.select().from(products);
    const allOrderItems = await db.select().from(orderItems);
    const allFinancial = await db.select().from(financialEntries);
    const allInvestments = await db.select().from(investments);

    const orderDateObj = (o: typeof orders.$inferSelect): Date => {
      if (o.saleDate) return new Date(`${o.saleDate}T12:00:00Z`);
      return o.createdAt;
    };

    const paidDateObj = (o: typeof orders.$inferSelect): Date => {
      if (o.paymentDate) return new Date(`${o.paymentDate}T14:00:00Z`);
      return o.paidAt || o.updatedAt || o.createdAt;
    };

    // Validated commercial sales (all PDF historical sales + confirmed/paid live sales, excluding unconfirmed WhatsApp clicks)
    const registeredSales = allOrders.filter(
      (o) =>
        o.status !== 'cancelado' &&
        o.status !== 'aguardando_confirmacao'
    );

    const paidOrders = allOrders.filter(
      (o) => o.paymentStatus === 'pago' && o.status !== 'cancelado'
    );

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now);
    monthStart.setDate(monthStart.getDate() - 29);
    monthStart.setHours(0, 0, 0, 0);

    const dailyRevenue = paidOrders
      .filter((o) => paidDateObj(o) >= todayStart)
      .reduce((acc, o) => acc + toNum(o.totalAmount), 0);

    const weeklyRevenue = paidOrders
      .filter((o) => paidDateObj(o) >= weekStart)
      .reduce((acc, o) => acc + toNum(o.totalAmount), 0);

    const monthlyRevenue = paidOrders
      .filter((o) => paidDateObj(o) >= monthStart)
      .reduce((acc, o) => acc + toNum(o.totalAmount), 0);

    const filteredSales = periodStart
      ? registeredSales.filter((o) => orderDateObj(o) >= periodStart)
      : registeredSales;

    const periodRevenue = filteredSales.reduce((acc, o) => acc + toNum(o.totalAmount), 0);
    const salesCount = filteredSales.length;
    const averageTicket = salesCount > 0 ? periodRevenue / salesCount : 0;

    // Estimated profit: sum order-level estimatedProfit minus any period non-order expenses if applicable
    const extraExpenses = allFinancial
      .filter(
        (f) =>
          f.type === 'despesa' &&
          f.status === 'liquidado' &&
          !f.orderId &&
          f.createdByEmail !== 'historico@whstore.com.br' &&
          (!periodStart || f.createdAt >= periodStart)
      )
      .reduce((acc, f) => acc + toNum(f.amount), 0);

    const grossEstimatedProfit = filteredSales.reduce(
      (acc, o) => acc + (toNum(o.estimatedProfit) || (toNum(o.totalAmount) - toNum(o.totalCost))),
      0
    );
    const estimatedProfit = grossEstimatedProfit - extraExpenses;

    const totalRegisteredSalesAmount = registeredSales.reduce((acc, o) => acc + toNum(o.totalAmount), 0);
    const totalRegisteredSalesCount = registeredSales.length;

    const totalInvested = allInvestments.reduce((acc, inv) => acc + toNum(inv.totalAmount), 0);
    const investmentsCount = allInvestments.length;
    const roiPercent = totalInvested > 0 ? Math.round((totalRegisteredSalesAmount / totalInvested) * 100) : 0;

    const stockUnitsTotal = allProducts.reduce((acc, p) => acc + p.stockQty, 0);
    const stockCostTotal = allProducts.reduce((acc, p) => acc + p.stockQty * toNum(p.costPrice), 0);
    const catalogProductsCount = allProducts.filter((p) => p.inCatalog).length;

    const pendingIntentsCount = allOrders.filter(
      (o) => o.status === 'aguardando_confirmacao'
    ).length;

    const lowStockCount = allProducts.filter(
      (p) => p.stockQty > 0 && p.stockQty <= p.minStock
    ).length;

    const outOfStockCount = allProducts.filter((p) => p.stockQty <= 0).length;

    // Monthly Sales Breakdown (Agosto, Setembro, Outubro, Novembro...)
    const monthlyMap = new Map<
      string,
      { monthKey: string; monthLabel: string; salesCount: number; totalRevenue: number; estimatedProfit: number }
    >();

    for (const o of registeredSales) {
      const mKey = o.billingMonth || (o.saleDate ? o.saleDate.slice(0, 7) : o.createdAt.toISOString().slice(0, 7));
      const prev = monthlyMap.get(mKey) || {
        monthKey: mKey,
        monthLabel: formatMonthLabel(mKey),
        salesCount: 0,
        totalRevenue: 0,
        estimatedProfit: 0,
      };
      prev.salesCount += 1;
      prev.totalRevenue += toNum(o.totalAmount);
      prev.estimatedProfit += toNum(o.estimatedProfit) || (toNum(o.totalAmount) - toNum(o.totalCost));
      monthlyMap.set(mKey, prev);
    }

    const monthlySales = Array.from(monthlyMap.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );

    // Pending Receivables grouped by customer (like PDF Page 2)
    const pendingOrders = allOrders.filter(
      (o) => o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao' && toNum(o.remainingAmount) > 0
    );
    const pendingByCustomerMap = new Map<
      string,
      {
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
    >();

    for (const o of pendingOrders) {
      const key = o.customerName.trim();
      const group = pendingByCustomerMap.get(key) || {
        customerName: key,
        totalRemaining: 0,
        orders: [],
      };
      const rem = toNum(o.remainingAmount);
      group.totalRemaining += rem;
      group.orders.push({
        orderId: o.id,
        orderCode: o.orderCode,
        saleDate: o.saleDate || o.createdAt.toISOString().slice(0, 10),
        itemsSummary: o.itemsSummary || 'Itens do pedido',
        totalAmount: toNum(o.totalAmount),
        paidAmount: toNum(o.paidAmount),
        remainingAmount: rem,
        paymentStatus: o.paymentStatus,
      });
      pendingByCustomerMap.set(key, group);
    }

    const pendingReceivables = Array.from(pendingByCustomerMap.values()).sort((a, b) =>
      a.customerName.localeCompare(b.customerName, 'pt-BR')
    );
    const pendingReceivablesTotal = pendingReceivables.reduce((acc, g) => acc + g.totalRemaining, 0);

    // Low & Out of stock products (PDF Page 2 section)
    const lowAndOutOfStockProducts = allProducts
      .filter((p) => p.stockQty <= 1)
      .sort((a, b) => a.stockQty - b.stockQty || a.name.localeCompare(b.name, 'pt-BR'))
      .map(serializeProduct);

    // Sales Series (Monthly if period === 'all', Daily otherwise)
    let salesSeries: Array<{ date: string; label: string; revenue: number; orders: number; profit: number }> = [];
    if (period === 'all') {
      salesSeries = [...monthlySales]
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        .map((m) => ({
          date: m.monthKey,
          label: m.monthLabel,
          revenue: Number(m.totalRevenue.toFixed(2)),
          orders: m.salesCount,
          profit: Number(m.estimatedProfit.toFixed(2)),
        }));
    } else {
      const daysCount = period === '7d' ? 7 : period === '90d' ? 30 : 14;
      const seriesMap = new Map<string, { date: string; label: string; revenue: number; orders: number; profit: number }>();
      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const iso = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        seriesMap.set(iso, { date: iso, label, revenue: 0, orders: 0, profit: 0 });
      }
      for (const o of filteredSales) {
        const iso = (o.saleDate || o.createdAt.toISOString().slice(0, 10));
        const bucket = seriesMap.get(iso);
        if (bucket) {
          bucket.revenue += toNum(o.totalAmount);
          bucket.orders += 1;
          bucket.profit += toNum(o.estimatedProfit) || (toNum(o.totalAmount) - toNum(o.totalCost));
        }
      }
      salesSeries = Array.from(seriesMap.values());
    }

    // Top products combining live paid order items + historical soldQty on products
    const paidOrderIds = new Set(paidOrders.map((o) => o.id));
    const productAgg = new Map<
      number,
      { productId: number; productName: string; category: string; unitsSold: number; revenue: number }
    >();

    for (const item of allOrderItems) {
      if (!paidOrderIds.has(item.orderId)) continue;
      const prev = productAgg.get(item.productId) || {
        productId: item.productId,
        productName: item.productName,
        category: item.category,
        unitsSold: 0,
        revenue: 0,
      };
      prev.unitsSold += item.quantity;
      prev.revenue += toNum(item.lineTotal);
      productAgg.set(item.productId, prev);
    }

    if (productAgg.size < 5) {
      const topSoldFromCatalog = [...allProducts]
        .filter((p) => p.soldQty > 0 && !p.stockCategory.toLowerCase().includes('embalagen'))
        .sort((a, b) => b.soldQty - a.soldQty || toNum(b.salePrice) - toNum(a.salePrice))
        .slice(0, 8);

      for (const p of topSoldFromCatalog) {
        if (!productAgg.has(p.id)) {
          productAgg.set(p.id, {
            productId: p.id,
            productName: p.name,
            category: p.stockCategory || p.category,
            unitsSold: p.soldQty,
            revenue: p.soldQty * toNum(p.salePrice),
          });
        }
      }
    }

    const topProducts = Array.from(productAgg.values())
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
      .slice(0, 6);

    const recentOrdersSorted = allOrders
      .filter((o) => o.status !== 'aguardando_confirmacao')
      .sort((a, b) => {
        const da = a.saleDate || a.createdAt.toISOString().slice(0, 10);
        const dbStr = b.saleDate || b.createdAt.toISOString().slice(0, 10);
        return dbStr.localeCompare(da) || b.id - a.id;
      });
    const recentOrders = await hydrateOrders(recentOrdersSorted.slice(0, 10));

    res.json({
      dailyRevenue,
      weeklyRevenue,
      monthlyRevenue,
      periodRevenue,
      salesCount,
      totalRegisteredSalesAmount,
      totalRegisteredSalesCount,
      averageTicket,
      estimatedProfit,
      totalInvested,
      investmentsCount,
      roiPercent,
      stockCostTotal,
      stockUnitsTotal,
      catalogProductsCount,
      totalProductsCount: allProducts.length,
      pendingIntentsCount,
      pendingReceivablesTotal,
      lowStockCount,
      outOfStockCount,
      monthlySales,
      pendingReceivables,
      lowAndOutOfStockProducts: lowAndOutOfStockProducts.slice(0, 15),
      monthlyInstallments: buildMonthlyInvestmentForecast(allInvestments),
      salesSeries,
      topProducts,
      recentOrders,
    });
  } catch (error) {
    console.error('Failed to build dashboard metrics:', error);
    res.status(500).json({ error: 'Erro ao carregar indicadores do painel.' });
  }
});

// ======================= PRODUCTS & INVENTORY SYNC =======================

app.get('/api/admin/products', requireAuth, async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    await throttledImportMissingSupabaseProducts();
    const rows = await db.select().from(products).orderBy(products.stockCategory, products.name);
    res.json({ products: rows.map(serializeProduct) });
  } catch (error) {
    console.error('Failed to list products:', error);
    res.status(500).json({ error: 'Erro ao listar produtos.' });
  }
});

app.post('/api/admin/products/sync-catalog', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (_req, res) => {
  try {
    const result = await syncCatalogAndPdfProducts(getSupabaseServerApiKey());
    const rows = await db.select().from(products).orderBy(products.stockCategory, products.name);
    res.json({
      ...result,
      importedFromSupabase: result.catalogSynced,
      products: rows.map(serializeProduct),
    });
  } catch (error) {
    console.error('Failed to sync catalog products:', error);
    res.status(500).json({ error: 'Erro ao sincronizar produtos do catálogo.' });
  }
});

app.post('/api/admin/products/upsert-by-sku', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req: AuthRequest, res) => {
  try {
    const {
      sku,
      name,
      description,
      category,
      imageUrl,
      extraImages,
      videoUrl,
      installmentsText,
      salePrice,
      costPrice,
      inStock,
    } = req.body as {
      sku: string;
      name: string;
      description?: string;
      category: string;
      imageUrl: string;
      extraImages?: string[];
      videoUrl?: string;
      installmentsText?: string;
      salePrice: number;
      costPrice?: number;
      inStock?: boolean;
    };

    if (!sku || !name) {
      return res.status(400).json({ error: 'SKU e nome são obrigatórios.' });
    }

    const [existing] = await db.select().from(products).where(eq(products.sku, sku)).limit(1);
    const saleVal = Math.max(0, toNum(salePrice));
    const costVal =
      costPrice !== undefined
        ? Math.max(0, toNum(costPrice))
        : existing
          ? toNum(existing.costPrice)
          : Number((saleVal * 0.45).toFixed(2));
    const unitProfitVal = Number((saleVal - costVal).toFixed(2));
    const activeBool = inStock !== false;

    if (existing) {
      const nextStockQty =
        inStock === false ? 0 : existing.stockQty > 0 ? existing.stockQty : 1;

      const [updated] = await db
        .update(products)
        .set({
          name: name.trim(),
          description: (description ?? existing.description).trim(),
          category: (category || existing.category).trim(),
          stockCategory: existing.stockCategory || (category || existing.category).trim(),
          imageUrl: imageUrl || existing.imageUrl,
          extraImages: JSON.stringify(extraImages || parseJsonArray(existing.extraImages)),
          videoUrl: videoUrl ?? existing.videoUrl,
          installmentsText: installmentsText ?? existing.installmentsText,
          salePrice: saleVal.toFixed(2),
          costPrice: costVal.toFixed(2),
          unitProfit: unitProfitVal.toFixed(2),
          stockQty: nextStockQty,
          inCatalog: true,
          active: activeBool,
          updatedAt: new Date(),
        })
        .where(eq(products.id, existing.id))
        .returning();

      return res.json({ product: serializeProduct(updated) });
    }

    const initialStock = activeBool ? 1 : 0;
    const [inserted] = await db
      .insert(products)
      .values({
        sku: sku.trim(),
        name: name.trim(),
        description: (description || '').trim(),
        category: (category || 'Joias').trim(),
        stockCategory: (category || 'Joias').trim(),
        imageUrl: imageUrl || '/src/assets/images/product_prata_925_1795140075389.jpg',
        extraImages: JSON.stringify(extraImages || []),
        videoUrl: videoUrl || '',
        installmentsText: installmentsText || '',
        costPrice: costVal.toFixed(2),
        suggestedPrice: saleVal.toFixed(2),
        salePrice: saleVal.toFixed(2),
        unitProfit: unitProfitVal.toFixed(2),
        purchasedQty: initialStock,
        soldQty: 0,
        stockQty: initialStock,
        minStock: 1,
        inCatalog: true,
        active: activeBool,
      })
      .returning();

    if (initialStock > 0) {
      await db.insert(stockMovements).values({
        productId: inserted.id,
        productName: inserted.name,
        type: 'entrada',
        quantity: initialStock,
        previousStock: 0,
        newStock: initialStock,
        reason: 'Cadastro no Catálogo Vitrine',
        createdByEmail: req.dbUser?.email || 'admin',
      });
    }

    res.status(201).json({ product: serializeProduct(inserted) });
  } catch (error) {
    console.error('Failed to upsert product by sku:', error);
    res.status(500).json({ error: 'Erro ao sincronizar produto no estoque.' });
  }
});

app.post('/api/admin/products', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req: AuthRequest, res) => {
  try {
    const {
      sku,
      name,
      description,
      category,
      stockCategory,
      warrantyCode,
      imageUrl,
      costPrice,
      suggestedPrice,
      salePrice,
      stockQty,
      minStock,
      inCatalog,
      active,
    } = req.body;

    if (!name || !category || salePrice === undefined || costPrice === undefined) {
      return res.status(400).json({ error: 'Nome, categoria, preço de custo e venda são obrigatórios.' });
    }

    const initialStock = Math.max(0, Math.floor(Number(stockQty || 0)));
    const finalSku =
      (sku || '').trim() ||
      `WH-${category.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
    const costVal = toNum(costPrice);
    const saleVal = toNum(salePrice);
    const computedSuggested =
      suggestedPrice !== undefined && toNum(suggestedPrice) > 0
        ? toNum(suggestedPrice)
        : calculateSuggestedPrice(costVal).suggestedPrice || saleVal;

    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(products)
        .values({
          sku: finalSku,
          name: name.trim(),
          description: (description || '').trim(),
          category: category.trim(),
          stockCategory: (stockCategory || category).trim(),
          warrantyCode: (warrantyCode || '').trim(),
          imageUrl:
            (imageUrl || '').trim() || '/src/assets/images/product_prata_925_1795140075389.jpg',
          costPrice: costVal.toFixed(2),
          suggestedPrice: computedSuggested.toFixed(2),
          salePrice: saleVal.toFixed(2),
          unitProfit: (saleVal - costVal).toFixed(2),
          purchasedQty: initialStock,
          soldQty: 0,
          stockQty: initialStock,
          minStock: Math.max(0, Math.floor(Number(minStock ?? 1))),
          inCatalog: inCatalog !== false,
          active: active !== false,
        })
        .returning();

      if (initialStock > 0) {
        await tx.insert(stockMovements).values({
          productId: inserted.id,
          productName: inserted.name,
          type: 'entrada',
          quantity: initialStock,
          previousStock: 0,
          newStock: initialStock,
          reason: 'Cadastro inicial de produto',
          createdByEmail: req.dbUser?.email || 'admin',
        });
      }

      return inserted;
    });

    if (created.inCatalog || created.sku.startsWith('prod-')) {
      await syncVitrineStock([
        {
          sku: created.sku,
          name: created.name,
          inCatalog: created.inCatalog,
          stockQty: created.active ? created.stockQty : 0,
        },
      ]);
    }

    res.status(201).json({ product: serializeProduct(created) });
  } catch (error: unknown) {
    console.error('Failed to create product:', error);
    res.status(500).json({ error: 'Erro ao cadastrar produto. Verifique se o SKU é único.' });
  }
});

app.patch('/api/admin/products/:id', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      sku,
      name,
      description,
      category,
      stockCategory,
      warrantyCode,
      imageUrl,
      costPrice,
      suggestedPrice,
      salePrice,
      minStock,
      inCatalog,
      active,
    } = req.body;

    const [current] = await db.select().from(products).where(eq(products.id, id));
    if (!current) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }

    const nextCost = costPrice !== undefined ? toNum(costPrice) : toNum(current.costPrice);
    const nextSale = salePrice !== undefined ? toNum(salePrice) : toNum(current.salePrice);
    const nextSuggested =
      suggestedPrice !== undefined && toNum(suggestedPrice) > 0
        ? toNum(suggestedPrice)
        : costPrice !== undefined
          ? calculateSuggestedPrice(nextCost).suggestedPrice
          : toNum(current.suggestedPrice);

    const [updated] = await db
      .update(products)
      .set({
        ...(sku !== undefined ? { sku: sku.trim() } : {}),
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(description !== undefined ? { description: description.trim() } : {}),
        ...(category !== undefined ? { category: category.trim() } : {}),
        ...(stockCategory !== undefined ? { stockCategory: stockCategory.trim() } : {}),
        ...(warrantyCode !== undefined ? { warrantyCode: warrantyCode.trim() } : {}),
        ...(imageUrl !== undefined ? { imageUrl: imageUrl.trim() } : {}),
        costPrice: nextCost.toFixed(2),
        salePrice: nextSale.toFixed(2),
        unitProfit: (nextSale - nextCost).toFixed(2),
        suggestedPrice: nextSuggested.toFixed(2),
        ...(minStock !== undefined ? { minStock: Math.max(0, Math.floor(Number(minStock))) } : {}),
        ...(typeof inCatalog === 'boolean' ? { inCatalog } : {}),
        ...(typeof active === 'boolean' ? { active } : {}),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (updated.inCatalog || updated.sku.startsWith('prod-')) {
      await syncVitrineStock([
        {
          sku: updated.sku,
          name: updated.name,
          inCatalog: updated.inCatalog,
          stockQty: updated.active ? updated.stockQty : 0,
        },
      ]);
    }

    res.json({ product: serializeProduct(updated) });
  } catch (error) {
    console.error('Failed to update product:', error);
    res.status(500).json({ error: 'Erro ao atualizar produto.' });
  }
});

app.delete('/api/admin/products/:id', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const linked = await db.select().from(orderItems).where(eq(orderItems.productId, id)).limit(1);
    if (linked.length > 0) {
      await db.update(products).set({ active: false, inCatalog: false }).where(eq(products.id, id));
      return res.json({ deleted: false, archived: true });
    }
    await db.delete(products).where(eq(products.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete product:', error);
    res.status(500).json({ error: 'Erro ao excluir produto.' });
  }
});

// ======================= STOCK / INVENTORY =======================

app.get('/api/admin/stock/movements', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(stockMovements)
      .orderBy(desc(stockMovements.createdAt))
      .limit(300);
    res.json({
      movements: rows.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to list stock movements:', error);
    res.status(500).json({ error: 'Erro ao carregar movimentações de estoque.' });
  }
});

app.post('/api/admin/stock/adjust', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req: AuthRequest, res) => {
  try {
    const { productId, type, quantity, reason, markAsSold } = req.body as {
      productId: number;
      type: 'entrada' | 'saida' | 'esgotar';
      quantity?: number;
      reason?: string;
      markAsSold?: boolean;
    };

    const isEsgotar = type === 'esgotar';
    const qtyInput = Math.floor(Number(quantity ?? 0));
    if (!productId || !['entrada', 'saida', 'esgotar'].includes(type)) {
      return res.status(400).json({ error: 'Produto e tipo de movimentação são obrigatórios.' });
    }
    if (!isEsgotar && (qtyInput <= 0 || !reason?.trim())) {
      return res.status(400).json({ error: 'Produto, tipo, quantidade positiva e motivo são obrigatórios.' });
    }

    const result = await db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, Number(productId)));

      if (!product) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      const previousStock = product.stockQty;
      const movedQty = isEsgotar ? Math.max(0, previousStock) : qtyInput;
      const newStock = isEsgotar
        ? 0
        : type === 'entrada'
          ? previousStock + qtyInput
          : previousStock - qtyInput;

      if (newStock < 0) {
        throw new Error('INSUFFICIENT_STOCK');
      }

      const countAsSold = isEsgotar && markAsSold !== false && previousStock > 0;
      const reasonText =
        (reason || '').trim() ||
        (isEsgotar
          ? countAsSold
            ? 'Marcado como esgotado (peça já vendida fora do sistema)'
            : 'Marcado como esgotado manualmente'
          : '');

      const [updatedProduct] = await tx
        .update(products)
        .set({
          stockQty: newStock,
          ...(type === 'entrada' ? { purchasedQty: product.purchasedQty + qtyInput } : {}),
          ...(countAsSold ? { soldQty: product.soldQty + previousStock } : {}),
          active: newStock > 0,
          updatedAt: new Date(),
        })
        .where(eq(products.id, product.id))
        .returning();

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          productId: product.id,
          productName: product.name,
          type: isEsgotar ? 'esgotado' : type,
          quantity: movedQty,
          previousStock,
          newStock,
          reason: reasonText,
          createdByEmail: req.dbUser?.email || 'admin',
        })
        .returning();

      return { updatedProduct, movement };
    });

    const syncRes = await syncVitrineStock([
      {
        sku: result.updatedProduct.sku,
        name: result.updatedProduct.name,
        inCatalog: result.updatedProduct.inCatalog,
        stockQty: result.updatedProduct.stockQty,
      },
    ]);

    res.status(201).json({
      product: serializeProduct(result.updatedProduct),
      movement: {
        ...result.movement,
        createdAt: result.movement.createdAt.toISOString(),
      },
      vitrineSynced: syncRes.updated > 0,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'PRODUCT_NOT_FOUND') {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }
    if (msg === 'INSUFFICIENT_STOCK') {
      return res.status(400).json({ error: 'Estoque insuficiente para registrar esta saída.' });
    }
    console.error('Failed to adjust stock:', error);
    res.status(500).json({ error: 'Erro ao movimentar estoque.' });
  }
});

// ======================= ORDERS & SALES =======================

app.get('/api/admin/orders', requireAuth, async (req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const statusFilter = (req.query.status as string) || 'all';
    const monthFilter = (req.query.month as string) || 'all';
    const search = ((req.query.search as string) || '').trim().toLowerCase();

    const conditions = [];
    if (statusFilter === 'pendentes_receber') {
      conditions.push(sql`${orders.remainingAmount} > 0 AND ${orders.status} <> 'cancelado'`);
    } else if (statusFilter === 'all') {
      conditions.push(sql`${orders.status} <> 'aguardando_confirmacao'`);
    } else {
      conditions.push(eq(orders.status, statusFilter));
    }
    if (monthFilter !== 'all') {
      conditions.push(eq(orders.billingMonth, monthFilter));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(orders)
            .where(and(...conditions))
            .orderBy(desc(orders.saleDate), desc(orders.id))
        : await db.select().from(orders).orderBy(desc(orders.saleDate), desc(orders.id));

    const hydrated = await hydrateOrders(rows);
    const filtered = search
      ? hydrated.filter(
          (o) =>
            o.orderCode.toLowerCase().includes(search) ||
            o.customerName.toLowerCase().includes(search) ||
            o.customerPhone.includes(search) ||
            o.itemsSummary.toLowerCase().includes(search) ||
            o.warrantyCodes.toLowerCase().includes(search)
        )
      : hydrated;

    res.json({ orders: filtered });
  } catch (error) {
    console.error('Failed to list orders:', error);
    res.status(500).json({ error: 'Erro ao listar pedidos.' });
  }
});

app.post('/api/admin/orders', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req: AuthRequest, res) => {
  try {
    const {
      customerName,
      customerPhone,
      items,
      discount,
      shippingCost,
      paymentMethod,
      cardInstallments,
      cardFeePercent,
      paymentSplits,
      status,
      confirmPaymentNow,
      paidAmountInput,
      saleDate,
      warrantyCodes,
      couponDiscount,
      notes,
    } = req.body as {
      customerName: string;
      customerPhone?: string;
      items: Array<{ productId: number; quantity: number; isGift?: boolean }>;
      discount?: number;
      shippingCost?: number;
      paymentMethod?: string;
      cardInstallments?: number;
      cardFeePercent?: number | string;
      paymentSplits?: PaymentSplitInput[];
      status?: string;
      confirmPaymentNow?: boolean;
      paidAmountInput?: number;
      saleDate?: string;
      warrantyCodes?: string;
      couponDiscount?: string;
      notes?: string;
    };

    const cleanName = (customerName || '').trim();
    const cleanPhone = normalizePhone(customerPhone || '');

    if (!cleanName) {
      return res.status(400).json({ error: 'Informe o nome do cliente.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Adicione pelo menos um produto ao pedido.' });
    }

    const txResult = await db.transaction(async (tx) => {
      const productIds = items.map((i) => Number(i.productId));
      const dbProducts = await tx
        .select()
        .from(products)
        .where(inArray(products.id, productIds));
      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      // Track total qty requested per product across lines (e.g. if gift item shares SKU)
      const qtyByProductId = new Map<number, number>();
      for (const item of items) {
        const pid = Number(item.productId);
        const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
        qtyByProductId.set(pid, (qtyByProductId.get(pid) || 0) + qty);
      }

      let subtotal = 0;
      let totalCost = 0;
      const preparedItems: Array<{
        productId: number;
        sku: string;
        productName: string;
        category: string;
        inCatalog: boolean;
        quantity: number;
        unitPrice: number;
        unitCost: number;
        lineTotal: number;
        currentStock: number;
        soldQty: number;
        warrantyCode: string;
      }> = [];

      for (const item of items) {
        const product = productMap.get(Number(item.productId));
        const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
        if (!product) throw new Error('PRODUCT_NOT_FOUND');
        const totalRequestedForProduct = qtyByProductId.get(product.id) ?? qty;
        if (product.stockQty < totalRequestedForProduct) {
          throw new Error(`INSUFFICIENT_STOCK:${product.name}`);
        }
        const unitPrice = item.isGift ? 0 : toNum(product.salePrice);
        const unitCost = toNum(product.costPrice);
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        totalCost += unitCost * qty;
        preparedItems.push({
          productId: product.id,
          sku: product.sku,
          productName: item.isGift ? `${product.name} (Brinde)` : product.name,
          category: product.stockCategory || product.category,
          inCatalog: product.inCatalog,
          quantity: qty,
          unitPrice,
          unitCost,
          lineTotal,
          currentStock: product.stockQty,
          soldQty: product.soldQty,
          warrantyCode: product.warrantyCode || '',
        });
      }

      const disc = Math.max(0, toNum(discount));
      const ship = Math.max(0, toNum(shippingCost));
      const totalAmount = Math.max(0, Number((subtotal - disc + ship).toFixed(2)));
      const isPaidFull = Boolean(confirmPaymentNow) || status === 'pago';

      const cleanSplits = Array.isArray(paymentSplits)
        ? paymentSplits.filter((s) => s && (s.method || '').trim() && Number(s.amount) > 0)
        : [];
      const splitsSum = Number(
        cleanSplits.reduce((sum, s) => sum + Number(s.amount || 0), 0).toFixed(2)
      );

      if (cleanSplits.length > 0) {
        if (isPaidFull && Math.abs(splitsSum - totalAmount) > 0.05) {
          throw new Error(`SPLIT_MISMATCH:${splitsSum.toFixed(2)}:${totalAmount.toFixed(2)}`);
        }
        if (!isPaidFull && splitsSum > totalAmount + 0.05) {
          throw new Error(`SPLIT_EXCEEDS:${splitsSum.toFixed(2)}:${totalAmount.toFixed(2)}`);
        }
      }

      const grossPaid = isPaidFull
        ? totalAmount
        : cleanSplits.length > 0
          ? Math.min(totalAmount, splitsSum)
          : Math.min(totalAmount, Math.max(0, toNum(paidAmountInput)));

      const resolvedPayments = resolveOrderPaymentSplits({
        paymentMethod: (paymentMethod || 'Pix').trim(),
        cardInstallments,
        cardFeePercent,
        grossPaid,
        paymentSplits: cleanSplits.length > 0 ? cleanSplits : undefined,
      });

      const resolvedPaymentMethod = resolvedPayments.formattedMethod;
      const paidVal = grossPaid > 0 ? resolvedPayments.totalNetPaid : 0;
      const cardFeeAmount = grossPaid > 0 ? resolvedPayments.totalCardFee : 0;
      const remainingVal = isPaidFull
        ? 0
        : Math.max(0, Number((totalAmount - grossPaid).toFixed(2)));
      const initialStatus = isPaidFull ? 'pago' : status || 'confirmado';
      const initialPaymentStatus =
        remainingVal <= 0 ? 'pago' : paidVal > 0 ? 'parcial' : 'pendente';

      const customer = await upsertCustomerTx(tx, cleanName, cleanPhone);

      const finalSaleDate = saleDate || new Date().toISOString().slice(0, 10);
      const orderCode = `WH-${finalSaleDate.replace(/-/g, '').slice(2)}-${Math.floor(100 + Math.random() * 899)}`;
      const itemsSummary = preparedItems
        .map((it) => (it.quantity > 1 ? `${it.quantity}x ${it.productName}` : it.productName))
        .join(', ');
      const autoWarranties = preparedItems.map((i) => i.warrantyCode).filter(Boolean).join(', ');
      const estProfit = Number(Math.max(0, subtotal - disc - cardFeeAmount - totalCost).toFixed(2));

      // All registered sales (both paid AND fiado/a prazo) deduct stock immediately so Stock, Sales & Vitrine stay synchronized
      const shouldDeductStockNow = initialStatus !== 'cancelado' && initialStatus !== 'aguardando_confirmacao';

      const [newOrder] = await tx
        .insert(orders)
        .values({
          orderCode,
          customerId: customer.id,
          customerName: cleanName,
          customerPhone: cleanPhone,
          source: 'whatsapp_manual',
          status: initialStatus,
          paymentStatus: initialPaymentStatus,
          paymentMethod: resolvedPaymentMethod,
          itemsSummary,
          warrantyCodes: (warrantyCodes || autoWarranties).trim(),
          couponDiscount: (couponDiscount || '').trim(),
          subtotal: subtotal.toFixed(2),
          discount: disc.toFixed(2),
          shippingCost: ship.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          paidAmount: paidVal.toFixed(2),
          remainingAmount: remainingVal.toFixed(2),
          totalCost: totalCost.toFixed(2),
          estimatedProfit: estProfit.toFixed(2),
          saleDate: finalSaleDate,
          paymentDate: paidVal > 0 ? finalSaleDate : null,
          billingMonth: finalSaleDate.slice(0, 7),
          stockDeducted: shouldDeductStockNow,
          notes: (notes || '').trim(),
          confirmedAt: new Date(),
          paidAt: remainingVal <= 0 ? new Date() : null,
        })
        .returning();

      await tx.insert(orderItems).values(
        preparedItems.map((it) => ({
          orderId: newOrder.id,
          productId: it.productId,
          productName: it.productName,
          category: it.category,
          quantity: it.quantity,
          unitPrice: it.unitPrice.toFixed(2),
          unitCost: it.unitCost.toFixed(2),
          lineTotal: it.lineTotal.toFixed(2),
        }))
      );

      const vitrineSyncItems: SupabaseStockUpdateInput[] = [];
      if (shouldDeductStockNow) {
        const runningStock = new Map<number, { stock: number; sold: number; prod: typeof preparedItems[number] }>();
        for (const it of preparedItems) {
          const prevState = runningStock.get(it.productId) || {
            stock: it.currentStock,
            sold: it.soldQty,
            prod: it,
          };
          const prevStock = prevState.stock;
          const newStock = prevStock - it.quantity;
          const newSold = prevState.sold + it.quantity;
          runningStock.set(it.productId, { stock: newStock, sold: newSold, prod: it });

          await tx
            .update(products)
            .set({
              stockQty: newStock,
              soldQty: newSold,
              active: newStock > 0,
              updatedAt: new Date(),
            })
            .where(eq(products.id, it.productId));

          await tx.insert(stockMovements).values({
            productId: it.productId,
            productName: it.productName,
            type: 'venda_confirmada',
            quantity: it.quantity,
            previousStock: prevStock,
            newStock,
            reason: isPaidFull
              ? `Baixa automática — Pedido #${orderCode}`
              : `Baixa automática (Fiado / A prazo) — Pedido #${orderCode}`,
            orderId: newOrder.id,
            createdByEmail: req.dbUser?.email || 'admin',
          });
        }

        for (const [, st] of runningStock) {
          vitrineSyncItems.push({
            sku: st.prod.sku,
            name: st.prod.productName.replace(/\s*\(Brinde\)$/, ''),
            inCatalog: st.prod.inCatalog,
            stockQty: st.stock,
          });
        }
      }

      if (paidVal > 0) {
        const settledSplits = resolvedPayments.splits.filter((s) => s.netAmount > 0);
        for (let idx = 0; idx < settledSplits.length; idx++) {
          const split = settledSplits[idx];
          const feeNote = split.isCreditCard
            ? ` · Crédito ${split.installments}x (Taxa ${split.feePercent
                .toFixed(2)
                .replace('.', ',')}%: -${formatBRL(split.feeAmount)})`
            : '';
          await tx.insert(financialEntries).values({
            type: 'receita',
            category: remainingVal <= 0 ? 'Venda Confirmada' : 'Recebimento Parcial',
            description: `Venda · ${cleanName} (#${orderCode}) [${split.method}]${feeNote}`,
            paymentMethod: split.method,
            amount: split.netAmount.toFixed(2),
            costAmount: remainingVal <= 0 && idx === 0 ? totalCost.toFixed(2) : '0.00',
            status: 'liquidado',
            dueDate: finalSaleDate,
            orderId: newOrder.id,
            createdByEmail: req.dbUser?.email || 'admin',
          });
        }
      }

      if (remainingVal > 0) {
        await tx.insert(financialEntries).values({
          type: 'a_receber',
          category: paidVal > 0 ? 'Saldo Parcial a Receber' : 'Venda Pendente',
          description: `${cleanName} — ${itemsSummary.slice(0, 90)}`,
          paymentMethod: resolvedPaymentMethod,
          amount: remainingVal.toFixed(2),
          costAmount: totalCost.toFixed(2),
          status: 'pendente',
          dueDate: finalSaleDate,
          orderId: newOrder.id,
          createdByEmail: req.dbUser?.email || 'admin',
        });
      }

      const bankBalanceUpdate =
        resolvedPayments.pixPaidAmount > 0
          ? await adjustBankBalanceTx(tx, resolvedPayments.pixPaidAmount)
          : null;
      const cashBalanceUpdate =
        resolvedPayments.cashPaidAmount > 0
          ? await adjustCashBalanceTx(tx, resolvedPayments.cashPaidAmount)
          : null;

      const pixTag = bankBalanceUpdate ? ` ${formatPixAutoTag(bankBalanceUpdate.delta)}` : '';
      const cashTag = cashBalanceUpdate ? ` ${formatCashAutoTag(cashBalanceUpdate.delta)}` : '';
      const balanceHumanNotes = [
        bankBalanceUpdate ? `Saldo Pix em conta atualizado (+${formatBRL(bankBalanceUpdate.delta)}).` : '',
        cashBalanceUpdate ? `Dinheiro em espécie atualizado (+${formatBRL(cashBalanceUpdate.delta)}).` : '',
      ]
        .filter(Boolean)
        .join(' ');

      await tx.insert(orderStatusHistory).values({
        orderId: newOrder.id,
        previousStatus: null,
        newStatus: initialStatus,
        previousPaymentStatus: null,
        newPaymentStatus: initialPaymentStatus,
        changedByEmail: req.dbUser?.email || 'admin',
        note: `${
          isPaidFull
            ? cardFeeAmount > 0
              ? `Pedido cadastrado (${resolvedPaymentMethod} · Líquido recebido: ${formatBRL(paidVal)}, taxa cartão ${formatBRL(cardFeeAmount)}).`
              : `Pedido cadastrado (${resolvedPaymentMethod}) com pagamento confirmado e baixa automática de estoque.`
            : paidVal > 0
              ? `Pedido cadastrado com entrada de ${formatBRL(paidVal)} (${resolvedPaymentMethod}), saldo de ${formatBRL(remainingVal)} e baixa automática no estoque.`
              : 'Pedido fiado cadastrado com baixa automática no estoque aguardando pagamento.'
        }${balanceHumanNotes ? ` ${balanceHumanNotes}` : ''}${pixTag}${cashTag}`,
      });

      return { newOrder, vitrineSyncItems, bankBalanceUpdate, cashBalanceUpdate };
    });

    const syncRes = await syncVitrineStock(txResult.vitrineSyncItems);
    const [hydrated] = await hydrateOrders([txResult.newOrder]);
    res.status(201).json({
      order: hydrated,
      bankBalanceUpdate: txResult.bankBalanceUpdate,
      cashBalanceUpdate: txResult.cashBalanceUpdate,
      vitrineSyncedCount: syncRes.updated,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      const pName = msg.split(':')[1];
      return res.status(400).json({ error: `Estoque insuficiente para "${pName}".` });
    }
    if (msg.startsWith('SPLIT_MISMATCH:')) {
      const [, sumStr, totStr] = msg.split(':');
      return res.status(400).json({
        error: `A soma das formas de pagamento (R$ ${sumStr}) deve ser igual ao total da venda (R$ ${totStr}).`,
      });
    }
    if (msg.startsWith('SPLIT_EXCEEDS:')) {
      const [, sumStr, totStr] = msg.split(':');
      return res.status(400).json({
        error: `A soma das entradas (R$ ${sumStr}) não pode ultrapassar o total da venda (R$ ${totStr}).`,
      });
    }
    console.error('Failed to create manual order:', error);
    res.status(500).json({ error: 'Erro ao cadastrar pedido.' });
  }
});

app.patch('/api/admin/orders/:id', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const {
      status,
      paymentStatus,
      items: bodyItems,
      discount,
      couponDiscount,
      shippingCost,
      paymentMethod,
      cardInstallments,
      cardFeePercent,
      paymentSplits,
      registerPaymentAmount,
      receiptPaymentMethod,
      receiptCardInstallments,
      receiptCardFeePercent,
      receiptPaymentSplits,
      notes,
      changeNote,
    } = req.body as {
      status?: string;
      paymentStatus?: string;
      items?: Array<{ productId: number; quantity: number }>;
      discount?: number;
      couponDiscount?: string;
      shippingCost?: number;
      paymentMethod?: string;
      cardInstallments?: number;
      cardFeePercent?: number | string;
      paymentSplits?: PaymentSplitInput[];
      registerPaymentAmount?: number;
      receiptPaymentMethod?: string;
      receiptCardInstallments?: number;
      receiptCardFeePercent?: number | string;
      receiptPaymentSplits?: PaymentSplitInput[];
      notes?: string;
      changeNote?: string;
    };

    const txResult = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, orderId));
      if (!existing) throw new Error('ORDER_NOT_FOUND');

      let items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, existing.id));

      let subtotal = toNum(existing.subtotal);
      let totalCost = toNum(existing.totalCost);
      let nextItemsSummary = existing.itemsSummary;
      let nextWarrantyCodes = existing.warrantyCodes;

      const nextStatusCandidate = status || existing.status;

      // Allow updating items/quantities when stock has not been deducted yet and order is not cancelled
      if (
        Array.isArray(bodyItems) &&
        bodyItems.length > 0 &&
        !existing.stockDeducted &&
        nextStatusCandidate !== 'cancelado'
      ) {
        const productIds = bodyItems.map((i) => Number(i.productId));
        const dbProducts = await tx
          .select()
          .from(products)
          .where(inArray(products.id, productIds));
        const productMap = new Map(dbProducts.map((p) => [p.id, p]));

        let newSubtotal = 0;
        let newTotalCost = 0;
        const prepared: Array<{
          orderId: number;
          productId: number;
          productName: string;
          category: string;
          quantity: number;
          unitPrice: string;
          unitCost: string;
          lineTotal: string;
          warrantyCode: string;
        }> = [];

        for (const it of bodyItems) {
          const prod = productMap.get(Number(it.productId));
          const qty = Math.max(1, Math.floor(Number(it.quantity || 1)));
          if (!prod) throw new Error('PRODUCT_NOT_FOUND');
          const unitPrice = toNum(prod.salePrice);
          const unitCost = toNum(prod.costPrice);
          const lineTotal = unitPrice * qty;
          newSubtotal += lineTotal;
          newTotalCost += unitCost * qty;
          prepared.push({
            orderId: existing.id,
            productId: prod.id,
            productName: prod.name,
            category: prod.stockCategory || prod.category,
            quantity: qty,
            unitPrice: unitPrice.toFixed(2),
            unitCost: unitCost.toFixed(2),
            lineTotal: lineTotal.toFixed(2),
            warrantyCode: prod.warrantyCode || '',
          });
        }

        await tx.delete(orderItems).where(eq(orderItems.orderId, existing.id));
        items = await tx
          .insert(orderItems)
          .values(
            prepared.map(({ warrantyCode: _wc, ...row }) => row)
          )
          .returning();

        subtotal = Number(newSubtotal.toFixed(2));
        totalCost = Number(newTotalCost.toFixed(2));
        nextItemsSummary = prepared
          .map((it) => (it.quantity > 1 ? `${it.quantity}x ${it.productName}` : it.productName))
          .join(', ');
        const warranties = prepared.map((it) => it.warrantyCode).filter(Boolean).join(', ');
        if (warranties) nextWarrantyCodes = warranties;
      }

      const nextDiscount = discount !== undefined ? Math.max(0, toNum(discount)) : toNum(existing.discount);
      const nextShipping =
        shippingCost !== undefined ? Math.max(0, toNum(shippingCost)) : toNum(existing.shippingCost);
      const nextTotalAmount = Math.max(0, Number((subtotal - nextDiscount + nextShipping).toFixed(2)));

      const cleanReceiptSplits = Array.isArray(receiptPaymentSplits)
        ? receiptPaymentSplits.filter((s) => s && (s.method || '').trim() && Number(s.amount) > 0)
        : [];
      const receiptSplitsSum = Number(
        cleanReceiptSplits.reduce((sum, s) => sum + Number(s.amount || 0), 0).toFixed(2)
      );
      const rawPayDelta = Math.max(0, toNum(registerPaymentAmount));
      const payDelta = cleanReceiptSplits.length > 0 ? receiptSplitsSum : rawPayDelta;

      const cleanOrderSplits = Array.isArray(paymentSplits)
        ? paymentSplits.filter((s) => s && (s.method || '').trim() && Number(s.amount) > 0)
        : [];

      const rawMethod = paymentMethod !== undefined ? paymentMethod.trim() : existing.paymentMethod;
      let resolvedPaymentMethod = rawMethod || 'Pix';
      let nextPaidAmount = toNum(existing.paidAmount);
      let nextRemainingAmount = Math.max(0, Number((nextTotalAmount - nextPaidAmount).toFixed(2)));
      let nextStatus = nextStatusCandidate;
      let nextPaymentStatus = paymentStatus || existing.paymentStatus;
      let cardFeeTotal = 0;

      const isReopeningFromCancel = existing.status === 'cancelado' && nextStatus !== 'cancelado';
      if (isReopeningFromCancel && nextPaymentStatus === 'pendente') {
        nextPaidAmount = 0;
        nextRemainingAmount = nextTotalAmount;
        cardFeeTotal = 0;
      }

      const prevAutoPix = await getOrderAutoPixNetCreditedTx(tx, existing.id);
      const prevAutoCash = await getOrderAutoCashNetCreditedTx(tx, existing.id);
      let bankBalanceUpdate: BankBalanceUpdateInfo | null = null;
      let cashBalanceUpdate: BankBalanceUpdateInfo | null = null;
      let receiptHistoryExtra = '';

      if (payDelta > 0) {
        const currentRemainingGross =
          toNum(existing.remainingAmount) > 0 ? toNum(existing.remainingAmount) : nextRemainingAmount;
        if (cleanReceiptSplits.length > 0 && payDelta > currentRemainingGross + 0.05) {
          throw new Error(
            `SPLIT_EXCEEDS:${payDelta.toFixed(2)}:${currentRemainingGross.toFixed(2)}`
          );
        }

        const receiptResolved = resolveOrderPaymentSplits({
          paymentMethod: receiptPaymentMethod || rawMethod,
          cardInstallments: receiptCardInstallments ?? cardInstallments,
          cardFeePercent: receiptCardFeePercent ?? cardFeePercent,
          grossPaid: payDelta,
          paymentSplits: cleanReceiptSplits.length > 0 ? cleanReceiptSplits : undefined,
        });

        const prevPaidGross = Math.max(0, Number((nextTotalAmount - currentRemainingGross).toFixed(2)));
        resolvedPaymentMethod = mergePaymentMethodLabelsAfterReceipt(
          existing.paymentMethod,
          prevPaidGross,
          receiptResolved.splits
        );
        nextPaidAmount = Number((nextPaidAmount + receiptResolved.totalNetPaid).toFixed(2));
        nextRemainingAmount = Math.max(0, Number((currentRemainingGross - payDelta).toFixed(2)));
        cardFeeTotal = Math.max(0, Number((nextTotalAmount - nextPaidAmount - nextRemainingAmount).toFixed(2)));

        if (nextRemainingAmount <= 0) {
          nextPaymentStatus = 'pago';
          nextStatus = 'pago';
        } else {
          nextPaymentStatus = 'parcial';
          if (nextStatus === 'aguardando_confirmacao') nextStatus = 'confirmado';
        }

        if (receiptResolved.pixPaidAmount > 0) {
          bankBalanceUpdate = await adjustBankBalanceTx(tx, receiptResolved.pixPaidAmount);
        }
        if (receiptResolved.cashPaidAmount > 0) {
          cashBalanceUpdate = await adjustCashBalanceTx(tx, receiptResolved.cashPaidAmount);
        }
        receiptHistoryExtra = ` (${receiptResolved.formattedMethod})`;

        // Insert 1 financial revenue row per split in receipt
        const todayIso = new Date().toISOString().slice(0, 10);
        const settledReceiptSplits = receiptResolved.splits.filter((s) => s.netAmount > 0);
        for (let idx = 0; idx < settledReceiptSplits.length; idx++) {
          const split = settledReceiptSplits[idx];
          const feeNote = split.isCreditCard
            ? ` · Crédito ${split.installments}x (Taxa ${split.feePercent
                .toFixed(2)
                .replace('.', ',')}%: -${formatBRL(split.feeAmount)})`
            : '';
          await tx.insert(financialEntries).values({
            type: 'receita',
            category: nextRemainingAmount <= 0 ? 'Quitação de Venda' : 'Recebimento Parcial',
            description: `Recebimento · ${existing.customerName} (#${existing.orderCode}) [${split.method}]${feeNote}`,
            paymentMethod: split.method,
            amount: split.netAmount.toFixed(2),
            costAmount: nextRemainingAmount <= 0 && idx === 0 ? totalCost.toFixed(2) : '0.00',
            status: 'liquidado',
            dueDate: todayIso,
            orderId: existing.id,
            createdByEmail: req.dbUser?.email || 'admin',
          });
        }

        const pendingFin = await tx
          .select()
          .from(financialEntries)
          .where(
            and(
              eq(financialEntries.orderId, existing.id),
              eq(financialEntries.type, 'a_receber'),
              eq(financialEntries.status, 'pendente')
            )
          );

        if (pendingFin.length > 0) {
          if (nextRemainingAmount <= 0) {
            await tx
              .update(financialEntries)
              .set({ status: 'cancelado', amount: '0.00' })
              .where(
                and(
                  eq(financialEntries.orderId, existing.id),
                  eq(financialEntries.type, 'a_receber'),
                  eq(financialEntries.status, 'pendente')
                )
              );
          } else {
            await tx
              .update(financialEntries)
              .set({ amount: nextRemainingAmount.toFixed(2) })
              .where(eq(financialEntries.id, pendingFin[0].id));
          }
        } else if (nextRemainingAmount > 0) {
          await tx.insert(financialEntries).values({
            type: 'a_receber',
            category: 'Saldo Parcial a Receber',
            description: `${existing.customerName} — ${nextItemsSummary.slice(0, 90)}`,
            paymentMethod: resolvedPaymentMethod,
            amount: nextRemainingAmount.toFixed(2),
            costAmount: '0.00',
            status: 'pendente',
            dueDate: todayIso,
            orderId: existing.id,
            createdByEmail: req.dbUser?.email || 'admin',
          });
        }
      } else {
        if (nextStatus === 'pago') {
          nextPaymentStatus = 'pago';
        }

        if (nextPaymentStatus === 'pago' && nextStatus !== 'cancelado') {
          const isSettlingFromPartial =
            existing.paymentStatus === 'parcial' &&
            toNum(existing.remainingAmount) > 0 &&
            cleanOrderSplits.length === 0;

          if (isSettlingFromPartial) {
            const remGross = toNum(existing.remainingAmount);
            const remResolved = resolveOrderPaymentSplits({
              paymentMethod: rawMethod,
              cardInstallments,
              cardFeePercent,
              grossPaid: remGross,
            });
            resolvedPaymentMethod = mergePaymentMethodLabelsAfterReceipt(
              existing.paymentMethod,
              Math.max(0, Number((nextTotalAmount - remGross).toFixed(2))),
              remResolved.splits
            );
            nextPaidAmount = Number((toNum(existing.paidAmount) + remResolved.totalNetPaid).toFixed(2));
            nextRemainingAmount = 0;
            cardFeeTotal = Math.max(0, Number((nextTotalAmount - nextPaidAmount).toFixed(2)));
            if (remResolved.pixPaidAmount > 0) {
              bankBalanceUpdate = await adjustBankBalanceTx(tx, remResolved.pixPaidAmount);
            }
            if (remResolved.cashPaidAmount > 0) {
              cashBalanceUpdate = await adjustCashBalanceTx(tx, remResolved.cashPaidAmount);
            }
          } else {
            if (cleanOrderSplits.length > 0) {
              const orderSplitsSum = Number(
                cleanOrderSplits.reduce((sum, s) => sum + Number(s.amount || 0), 0).toFixed(2)
              );
              if (Math.abs(orderSplitsSum - nextTotalAmount) > 0.05) {
                throw new Error(
                  `SPLIT_MISMATCH:${orderSplitsSum.toFixed(2)}:${nextTotalAmount.toFixed(2)}`
                );
              }
            }

            const fullResolved = resolveOrderPaymentSplits({
              paymentMethod: rawMethod,
              cardInstallments,
              cardFeePercent,
              grossPaid: nextTotalAmount,
              paymentSplits: cleanOrderSplits.length > 0 ? cleanOrderSplits : undefined,
            });
            resolvedPaymentMethod = fullResolved.formattedMethod;
            nextPaidAmount = fullResolved.totalNetPaid;
            cardFeeTotal = fullResolved.totalCardFee;
            nextRemainingAmount = 0;

            const isSettlingNow = existing.paymentStatus !== 'pago';
            const paymentChanged =
              resolvedPaymentMethod.toLowerCase() !== existing.paymentMethod.toLowerCase() ||
              cleanOrderSplits.length > 0;

            let pixDelta = 0;
            let cashDelta = 0;
            if (isSettlingNow || prevAutoPix > 0 || prevAutoCash > 0) {
              pixDelta = Number((fullResolved.pixPaidAmount - prevAutoPix).toFixed(2));
              cashDelta = Number((fullResolved.cashPaidAmount - prevAutoCash).toFixed(2));
            } else if (paymentChanged) {
              const prevResolved = resolveOrderPaymentSplits({
                paymentMethod: existing.paymentMethod,
                grossPaid: toNum(existing.totalAmount),
              });
              pixDelta = Number((fullResolved.pixPaidAmount - prevResolved.pixPaidAmount).toFixed(2));
              cashDelta = Number((fullResolved.cashPaidAmount - prevResolved.cashPaidAmount).toFixed(2));
            }

            if (Math.abs(pixDelta) >= 0.01) {
              bankBalanceUpdate = await adjustBankBalanceTx(tx, pixDelta);
            }
            if (Math.abs(cashDelta) >= 0.01) {
              cashBalanceUpdate = await adjustCashBalanceTx(tx, cashDelta);
            }
          }

          if (nextStatus === 'aguardando_confirmacao' || nextStatus === 'confirmado') {
            nextStatus = 'pago';
          }
        } else if (nextStatus === 'cancelado') {
          nextPaymentStatus = 'cancelado';
          nextRemainingAmount = 0;
          cardFeeTotal = 0;
          if (prevAutoPix > 0) {
            bankBalanceUpdate = await adjustBankBalanceTx(tx, -prevAutoPix);
          }
          if (prevAutoCash > 0) {
            cashBalanceUpdate = await adjustCashBalanceTx(tx, -prevAutoCash);
          }
        } else {
          // Non-paid edit (e.g. pending/confirmado)
          const nonPaidResolved = resolveOrderPaymentSplits({
            paymentMethod: rawMethod,
            cardInstallments,
            cardFeePercent,
            grossPaid: toNum(existing.paidAmount),
            paymentSplits: cleanOrderSplits.length > 0 ? cleanOrderSplits : undefined,
          });
          resolvedPaymentMethod = nonPaidResolved.formattedMethod;
        }
      }

      const nextEstProfit = Number(
        Math.max(0, subtotal - nextDiscount - cardFeeTotal - totalCost).toFixed(2)
      );

      let nextStockDeducted = existing.stockDeducted;
      let confirmedAt = existing.confirmedAt;
      let paidAt = isReopeningFromCancel && nextPaymentStatus === 'pendente' ? null : existing.paidAt;
      let paymentDate = isReopeningFromCancel && nextPaymentStatus === 'pendente' ? null : existing.paymentDate;

      if (nextStatus !== 'aguardando_confirmacao' && nextStatus !== 'cancelado' && !confirmedAt) {
        confirmedAt = new Date();
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      if (payDelta > 0 && nextStatus !== 'cancelado') {
        paymentDate = todayIso;
        if (nextPaymentStatus === 'pago' && !paidAt) {
          paidAt = new Date();
        }
      }

      const vitrineSyncItems: SupabaseStockUpdateInput[] = [];

      // Case 1: Any confirmed/fiado/paid sale deducts stock immediately (even if unpaid/fiado)
      if (nextStatus !== 'cancelado' && nextStatus !== 'aguardando_confirmacao' && !existing.stockDeducted) {
        for (const item of items) {
          const [prod] = await tx
            .select()
            .from(products)
            .where(eq(products.id, item.productId));
          if (!prod) throw new Error('PRODUCT_NOT_FOUND');
          if (prod.stockQty < item.quantity) {
            throw new Error(`INSUFFICIENT_STOCK:${prod.name}`);
          }
          const newStock = prod.stockQty - item.quantity;
          await tx
            .update(products)
            .set({
              stockQty: newStock,
              soldQty: prod.soldQty + item.quantity,
              active: newStock > 0,
              updatedAt: new Date(),
            })
            .where(eq(products.id, prod.id));

          vitrineSyncItems.push({
            sku: prod.sku,
            name: prod.name,
            inCatalog: prod.inCatalog,
            stockQty: newStock,
          });

          await tx.insert(stockMovements).values({
            productId: prod.id,
            productName: prod.name,
            type: nextPaymentStatus === 'pago' ? 'venda_confirmada' : 'venda_fiado',
            quantity: item.quantity,
            previousStock: prod.stockQty,
            newStock,
            reason:
              nextPaymentStatus === 'pago'
                ? `Baixa automática — Confirmação de pagamento #${existing.orderCode}`
                : `Baixa automática — Venda confirmada / fiado #${existing.orderCode}`,
            orderId: existing.id,
            createdByEmail: req.dbUser?.email || 'admin',
          });
        }
        nextStockDeducted = true;
      }

      // Case 1B: Full payment confirmed -> settle financial revenue
      if (nextPaymentStatus === 'pago' && nextStatus !== 'cancelado') {
        if (!paidAt) paidAt = new Date();
        if (!paymentDate) paymentDate = todayIso;

        if (payDelta === 0) {
          const settledFromPartial =
            existing.paymentStatus === 'parcial' &&
            toNum(existing.remainingAmount) > 0 &&
            cleanOrderSplits.length === 0;

          if (settledFromPartial) {
            const remGross = toNum(existing.remainingAmount);
            const remResolved = resolveOrderPaymentSplits({
              paymentMethod: rawMethod,
              cardInstallments,
              cardFeePercent,
              grossPaid: remGross,
            });
            for (let idx = 0; idx < remResolved.splits.length; idx++) {
              const split = remResolved.splits[idx];
              if (split.netAmount <= 0) continue;
              await tx.insert(financialEntries).values({
                type: 'receita',
                category: 'Quitação de Venda',
                description: `Quitação · ${existing.customerName} (#${existing.orderCode}) [${split.method}]`,
                paymentMethod: split.method,
                amount: split.netAmount.toFixed(2),
                costAmount: idx === 0 ? totalCost.toFixed(2) : '0.00',
                status: 'liquidado',
                dueDate: paymentDate,
                orderId: existing.id,
                createdByEmail: req.dbUser?.email || 'admin',
              });
            }
            await tx
              .update(financialEntries)
              .set({ status: 'cancelado', amount: '0.00' })
              .where(
                and(
                  eq(financialEntries.orderId, existing.id),
                  eq(financialEntries.type, 'a_receber'),
                  eq(financialEntries.status, 'pendente')
                )
              );
          } else {
            const fullResolved = resolveOrderPaymentSplits({
              paymentMethod: rawMethod,
              cardInstallments,
              cardFeePercent,
              grossPaid: nextTotalAmount,
              paymentSplits: cleanOrderSplits.length > 0 ? cleanOrderSplits : undefined,
            });

            // Replace linked financial entries cleanly when settling or updating splits on a full-paid order
            await tx.delete(financialEntries).where(eq(financialEntries.orderId, existing.id));
            const settledSplits = fullResolved.splits.filter((s) => s.netAmount > 0);
            for (let idx = 0; idx < settledSplits.length; idx++) {
              const split = settledSplits[idx];
              const feeNote = split.isCreditCard
                ? ` · Crédito ${split.installments}x (Taxa ${split.feePercent
                    .toFixed(2)
                    .replace('.', ',')}%: -${formatBRL(split.feeAmount)})`
                : '';
              await tx.insert(financialEntries).values({
                type: 'receita',
                category: 'Venda Confirmada',
                description: `Venda · ${existing.customerName} (#${existing.orderCode}) [${split.method}]${feeNote}`,
                paymentMethod: split.method,
                amount: split.netAmount.toFixed(2),
                costAmount: idx === 0 ? totalCost.toFixed(2) : '0.00',
                status: 'liquidado',
                dueDate: paymentDate,
                orderId: existing.id,
                createdByEmail: req.dbUser?.email || 'admin',
              });
            }
          }
        }
      }

      // Case 2: Confirmed order awaiting payment -> ensure pending 'a_receber' entry
      if (nextStatus === 'confirmado' && nextPaymentStatus === 'pendente' && payDelta === 0) {
        const existingFin = await tx
          .select()
          .from(financialEntries)
          .where(eq(financialEntries.orderId, existing.id));

        if (existingFin.length === 0) {
          await tx.insert(financialEntries).values({
            type: 'a_receber',
            category: 'Pedido Confirmado',
            description: `${existing.customerName} (#${existing.orderCode})`,
            paymentMethod: resolvedPaymentMethod,
            amount: nextTotalAmount.toFixed(2),
            costAmount: totalCost.toFixed(2),
            status: 'pendente',
            dueDate: todayIso,
            orderId: existing.id,
            createdByEmail: req.dbUser?.email || 'admin',
          });
        } else {
          await tx
            .update(financialEntries)
            .set({
              type: 'a_receber',
              category: 'Pedido Confirmado',
              description: `${existing.customerName} (#${existing.orderCode})`,
              paymentMethod: resolvedPaymentMethod,
              amount: nextRemainingAmount.toFixed(2),
              costAmount: totalCost.toFixed(2),
              status: 'pendente',
              dueDate: todayIso,
            })
            .where(eq(financialEntries.id, existingFin[0].id));
        }
      }

      // Case 3: Cancelled -> restore stock if previously deducted and cancel linked financial entries
      if (nextStatus === 'cancelado') {
        if (existing.stockDeducted) {
          for (const item of items) {
            const [prod] = await tx
              .select()
              .from(products)
              .where(eq(products.id, item.productId));
            if (prod) {
              const restored = prod.stockQty + item.quantity;
              await tx
                .update(products)
                .set({
                  stockQty: restored,
                  soldQty: Math.max(0, prod.soldQty - item.quantity),
                  active: restored > 0 ? true : prod.active,
                  updatedAt: new Date(),
                })
                .where(eq(products.id, prod.id));

              vitrineSyncItems.push({
                sku: prod.sku,
                name: prod.name,
                inCatalog: prod.inCatalog,
                stockQty: restored,
              });

              await tx.insert(stockMovements).values({
                productId: prod.id,
                productName: prod.name,
                type: 'estorno',
                quantity: item.quantity,
                previousStock: prod.stockQty,
                newStock: restored,
                reason: `Estorno automático — Cancelamento #${existing.orderCode}`,
                orderId: existing.id,
                createdByEmail: req.dbUser?.email || 'admin',
              });
            }
          }
          nextStockDeducted = false;
        }

        await tx
          .update(financialEntries)
          .set({ status: 'cancelado' })
          .where(eq(financialEntries.orderId, existing.id));
      }

      const [updated] = await tx
        .update(orders)
        .set({
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          itemsSummary: nextItemsSummary,
          warrantyCodes: nextWarrantyCodes,
          subtotal: subtotal.toFixed(2),
          totalCost: totalCost.toFixed(2),
          discount: nextDiscount.toFixed(2),
          ...(couponDiscount !== undefined ? { couponDiscount: couponDiscount.trim() } : {}),
          shippingCost: nextShipping.toFixed(2),
          totalAmount: nextTotalAmount.toFixed(2),
          paidAmount: nextPaidAmount.toFixed(2),
          remainingAmount: nextRemainingAmount.toFixed(2),
          estimatedProfit: nextEstProfit.toFixed(2),
          paymentMethod: resolvedPaymentMethod,
          notes: notes !== undefined ? notes : existing.notes,
          stockDeducted: nextStockDeducted,
          confirmedAt,
          paidAt,
          paymentDate,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, existing.id))
        .returning();

      const pixTag = bankBalanceUpdate ? ` ${formatPixAutoTag(bankBalanceUpdate.delta)}` : '';
      const cashTag = cashBalanceUpdate ? ` ${formatCashAutoTag(cashBalanceUpdate.delta)}` : '';
      const pixNote = bankBalanceUpdate
        ? ` Saldo Pix em conta ${bankBalanceUpdate.delta >= 0 ? '+' : '-'}${formatBRL(Math.abs(bankBalanceUpdate.delta))}.`
        : '';
      const cashNote = cashBalanceUpdate
        ? ` Dinheiro em espécie ${cashBalanceUpdate.delta >= 0 ? '+' : '-'}${formatBRL(Math.abs(cashBalanceUpdate.delta))}.`
        : '';

      await tx.insert(orderStatusHistory).values({
        orderId: existing.id,
        previousStatus: existing.status,
        newStatus: nextStatus,
        previousPaymentStatus: existing.paymentStatus,
        newPaymentStatus: nextPaymentStatus,
        changedByEmail: req.dbUser?.email || 'admin',
        note: `${
          changeNote?.trim() ||
          (payDelta > 0
            ? `Recebimento registrado: ${formatBRL(payDelta)}${receiptHistoryExtra} (restante: ${formatBRL(nextRemainingAmount)}).`
            : `Atualizado para status "${nextStatus}" (pagamento: "${nextPaymentStatus}" · ${resolvedPaymentMethod}).`)
        }${pixNote}${cashNote}${pixTag}${cashTag}`,
      });

      return { updated, vitrineSyncItems, bankBalanceUpdate, cashBalanceUpdate };
    });

    const syncRes = await syncVitrineStock(txResult.vitrineSyncItems);
    const [hydrated] = await hydrateOrders([txResult.updated]);
    res.json({
      order: hydrated,
      bankBalanceUpdate: txResult.bankBalanceUpdate,
      cashBalanceUpdate: txResult.cashBalanceUpdate,
      vitrineSyncedCount: syncRes.updated,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'ORDER_NOT_FOUND') {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      const pName = msg.split(':')[1];
      return res.status(400).json({
        error: `Estoque insuficiente para "${pName}" ao confirmar venda.`,
      });
    }
    if (msg.startsWith('SPLIT_MISMATCH:')) {
      const [, sumStr, totStr] = msg.split(':');
      return res.status(400).json({
        error: `A soma das formas de pagamento (R$ ${sumStr}) deve ser igual ao total da venda (R$ ${totStr}).`,
      });
    }
    if (msg.startsWith('SPLIT_EXCEEDS:')) {
      const [, sumStr, totStr] = msg.split(':');
      return res.status(400).json({
        error: `O recebimento informado (R$ ${sumStr}) ultrapassa o saldo em aberto (R$ ${totStr}).`,
      });
    }
    console.error('Failed to update order:', error);
    res.status(500).json({ error: 'Erro ao atualizar pedido.' });
  }
});

app.delete('/api/admin/orders/:id', requireAuth, requireRole(['admin', 'gerente']), async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'ID de pedido inválido.' });
    }

    const txResult = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, orderId));
      if (!existing) throw new Error('ORDER_NOT_FOUND');

      const vitrineSyncItems: SupabaseStockUpdateInput[] = [];

      if (existing.stockDeducted) {
        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, existing.id));

        for (const item of items) {
          const [prod] = await tx
            .select()
            .from(products)
            .where(eq(products.id, item.productId));
          if (prod) {
            const restored = prod.stockQty + item.quantity;
            await tx
              .update(products)
              .set({
                stockQty: restored,
                soldQty: Math.max(0, prod.soldQty - item.quantity),
                active: restored > 0 ? true : prod.active,
                updatedAt: new Date(),
              })
              .where(eq(products.id, prod.id));

            vitrineSyncItems.push({
              sku: prod.sku,
              name: prod.name,
              inCatalog: prod.inCatalog,
              stockQty: restored,
            });

            await tx.insert(stockMovements).values({
              productId: prod.id,
              productName: prod.name,
              type: 'estorno',
              quantity: item.quantity,
              previousStock: prod.stockQty,
              newStock: restored,
              reason: `Estorno automático — Exclusão da venda #${existing.orderCode}`,
              orderId: null,
              createdByEmail: req.dbUser?.email || 'admin',
            });
          }
        }
      }

      const prevAutoPix = await getOrderAutoPixNetCreditedTx(tx, existing.id);
      const prevAutoCash = await getOrderAutoCashNetCreditedTx(tx, existing.id);
      const bankBalanceUpdate =
        prevAutoPix > 0 ? await adjustBankBalanceTx(tx, -prevAutoPix) : null;
      const cashBalanceUpdate =
        prevAutoCash > 0 ? await adjustCashBalanceTx(tx, -prevAutoCash) : null;

      await tx.delete(financialEntries).where(eq(financialEntries.orderId, existing.id));
      await tx.delete(orders).where(eq(orders.id, existing.id));
      return { vitrineSyncItems, bankBalanceUpdate, cashBalanceUpdate };
    });

    const syncRes = await syncVitrineStock(txResult.vitrineSyncItems);
    res.json({
      ok: true,
      deletedId: orderId,
      bankBalanceUpdate: txResult.bankBalanceUpdate,
      cashBalanceUpdate: txResult.cashBalanceUpdate,
      vitrineSyncedCount: syncRes.updated,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'ORDER_NOT_FOUND') {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    console.error('Failed to delete order:', error);
    res.status(500).json({ error: 'Erro ao excluir venda.' });
  }
});

// ======================= CUSTOMERS =======================

app.get('/api/admin/customers', requireAuth, async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const customerRows = await db.select().from(customers).orderBy(customers.name);
    const orderRows = await db.select().from(orders).orderBy(desc(orders.saleDate), desc(orders.id));

    const refNow = Date.now();

    const summaries = customerRows.map((c) => {
      const custOrders = orderRows.filter(
        (o) =>
          o.customerId === c.id ||
          (c.phone && o.customerPhone === c.phone) ||
          o.customerName.trim().toLowerCase() === c.name.trim().toLowerCase()
      );
      const validOrders = custOrders.filter(
        (o) => o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao'
      );
      const paidOrders = validOrders.filter((o) => o.paymentStatus === 'pago');
      const liveTotalSpent = validOrders.reduce((acc, o) => acc + toNum(o.totalAmount), 0);
      const pendingBalance = validOrders.reduce((acc, o) => acc + toNum(o.remainingAmount), 0);
      const liveShippingPaid = validOrders.reduce((acc, o) => acc + toNum(o.shippingCost), 0);

      const histSpent = toNum(c.historicalTotalSpent);
      const totalSpent = validOrders.length > 0 ? liveTotalSpent : histSpent;
      const ordersCount = Math.max(c.historicalPurchasesCount, custOrders.length);
      const totalShippingPaid = Math.max(toNum(c.totalShippingPaid), liveShippingPaid);

      const latestOrder = validOrders[0] || custOrders[0] || null;
      const lastPurchaseAt = latestOrder
        ? (latestOrder.saleDate || latestOrder.createdAt.toISOString().slice(0, 10))
        : c.lastPurchaseDate || null;

      let daysSinceLastPurchase: number | null = null;
      if (lastPurchaseAt) {
        const d = new Date(`${lastPurchaseAt.slice(0, 10)}T12:00:00Z`);
        if (!Number.isNaN(d.getTime())) {
          daysSinceLastPurchase = Math.max(0, Math.round((refNow - d.getTime()) / (1000 * 60 * 60 * 24)));
        }
      }

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        notes: c.notes,
        preferences: c.preferences,
        pieceTypesSummary: c.pieceTypesSummary,
        totalShippingPaid,
        createdAt: c.createdAt.toISOString(),
        ordersCount,
        paidOrdersCount: paidOrders.length,
        pendingBalance,
        totalSpent,
        lastPurchaseAt,
        daysSinceLastPurchase,
      };
    });

    res.json({ customers: summaries });
  } catch (error) {
    console.error('Failed to list customers:', error);
    res.status(500).json({ error: 'Erro ao carregar clientes.' });
  }
});

app.patch('/api/admin/customers/:id', requireAuth, requireRole(['admin', 'gerente', 'operador']), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de cliente inválido.' });
    }

    const { name, phone, preferences, notes } = req.body as {
      name?: string;
      phone?: string;
      preferences?: string;
      notes?: string;
    };

    const trimmedName = name !== undefined ? name.trim() : undefined;
    if (trimmedName !== undefined && !trimmedName) {
      return res.status(400).json({ error: 'Informe o nome do cliente.' });
    }

    const updated = await db.transaction(async (tx) => {
      const [cust] = await tx
        .update(customers)
        .set({
          ...(trimmedName !== undefined ? { name: trimmedName } : {}),
          ...(phone !== undefined ? { phone: normalizePhone(phone) } : {}),
          ...(preferences !== undefined ? { preferences: preferences.trim() } : {}),
          ...(notes !== undefined ? { notes: notes.trim() } : {}),
        })
        .where(eq(customers.id, id))
        .returning();

      if (!cust) return null;

      if (trimmedName !== undefined) {
        await tx
          .update(orders)
          .set({ customerName: trimmedName, updatedAt: new Date() })
          .where(eq(orders.customerId, id));
      }

      return cust;
    });

    if (!updated) return res.status(404).json({ error: 'Cliente não encontrado.' });
    res.json({ customer: updated });
  } catch (error) {
    console.error('Failed to update customer:', error);
    res.status(500).json({ error: 'Erro ao atualizar dados do cliente.' });
  }
});

app.get('/api/admin/customers/:id/orders', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [cust] = await db.select().from(customers).where(eq(customers.id, id));
    if (!cust) return res.status(404).json({ error: 'Cliente não encontrado.' });

    const rows = await db
      .select()
      .from(orders)
      .where(
        sql`${orders.customerId} = ${id} OR LOWER(TRIM(${orders.customerName})) = ${cust.name.trim().toLowerCase()}`
      )
      .orderBy(desc(orders.saleDate), desc(orders.id));

    const hydrated = await hydrateOrders(rows);
    res.json({ customer: cust, orders: hydrated });
  } catch (error) {
    console.error('Failed to fetch customer orders:', error);
    res.status(500).json({ error: 'Erro ao carregar histórico do cliente.' });
  }
});

// ======================= FINANCIAL & INVESTMENTS =======================

app.get('/api/admin/financial', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const period = (req.query.period as string) || 'all';
    const periodStart = getPeriodStart(period);

    const [entries, allOrders, settingsRows] = await Promise.all([
      db
        .select()
        .from(financialEntries)
        .orderBy(desc(financialEntries.dueDate), desc(financialEntries.id)),
      db.select().from(orders),
      db.select().from(storeSettings).limit(1),
    ]);

    const entryDate = (e: typeof financialEntries.$inferSelect) =>
      e.dueDate ? new Date(`${e.dueDate}T12:00:00Z`) : e.createdAt;

    const filteredEntries = periodStart
      ? entries.filter((e) => entryDate(e) >= periodStart)
      : entries;

    const settledRevenues = filteredEntries
      .filter((e) => e.type === 'receita' && e.status === 'liquidado')
      .reduce((acc, e) => acc + toNum(e.amount), 0);

    const productCosts = filteredEntries
      .filter((e) => e.type === 'receita' && e.status === 'liquidado')
      .reduce((acc, e) => acc + toNum(e.costAmount), 0);

    const expenses = filteredEntries
      .filter((e) => e.type === 'despesa' && e.status === 'liquidado')
      .reduce((acc, e) => acc + toNum(e.amount), 0);

    // Accurate accounts receivable combining open order balances + manual pending a_receber entries
    const orderReceivables = allOrders
      .filter((o) => o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao')
      .reduce((acc, o) => acc + toNum(o.remainingAmount), 0);

    const manualReceivables = entries
      .filter((e) => e.type === 'a_receber' && e.status === 'pendente' && !e.orderId)
      .reduce((acc, e) => acc + toNum(e.amount), 0);

    const accountsReceivable = orderReceivables + manualReceivables;

    const grossProfit = settledRevenues - productCosts;
    const netProfit = grossProfit - expenses;
    const bankBalance = toNum(settingsRows[0]?.bankBalance ?? 0);
    const cashBalance = toNum(settingsRows[0]?.cashBalance ?? 0);

    res.json({
      summary: {
        revenues: settledRevenues,
        expenses,
        productCosts,
        grossProfit,
        netProfit,
        accountsReceivable,
        bankBalance,
        cashBalance,
      },
      entries: filteredEntries.map((e) => ({
        ...e,
        amount: toNum(e.amount),
        costAmount: toNum(e.costAmount),
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to load financial module:', error);
    res.status(500).json({ error: 'Erro ao carregar dados financeiros.' });
  }
});

app.patch('/api/admin/financial/bank-balance', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    const body = req.body as { bankBalance?: number; cashBalance?: number };
    const hasBank = body.bankBalance !== undefined;
    const hasCash = body.cashBalance !== undefined;
    if (!hasBank && !hasCash) {
      return res.status(400).json({ error: 'Informe um valor numérico válido.' });
    }

    const nextBank = hasBank ? Number(body.bankBalance) : undefined;
    const nextCash = hasCash ? Number(body.cashBalance) : undefined;
    if ((nextBank !== undefined && !Number.isFinite(nextBank)) || (nextCash !== undefined && !Number.isFinite(nextCash))) {
      return res.status(400).json({ error: 'Informe um valor numérico válido para o saldo.' });
    }

    const rows = await db.select().from(storeSettings).limit(1);
    const existing = rows[0];
    if (!existing) {
      const [created] = await db
        .insert(storeSettings)
        .values({
          bankBalance: (nextBank ?? 0).toFixed(2),
          cashBalance: (nextCash ?? 0).toFixed(2),
        })
        .returning();
      return res.json({
        bankBalance: toNum(created.bankBalance),
        cashBalance: toNum(created.cashBalance),
      });
    }

    const [updated] = await db
      .update(storeSettings)
      .set({
        ...(nextBank !== undefined ? { bankBalance: nextBank.toFixed(2) } : {}),
        ...(nextCash !== undefined ? { cashBalance: nextCash.toFixed(2) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, existing.id))
      .returning();

    res.json({
      bankBalance: toNum(updated.bankBalance),
      cashBalance: toNum(updated.cashBalance),
    });
  } catch (error) {
    console.error('Failed to update bank balance:', error);
    res.status(500).json({ error: 'Erro ao atualizar saldo em conta.' });
  }
});

app.post('/api/admin/financial', requireAuth, requireRole(['admin', 'gerente']), async (req: AuthRequest, res) => {
  try {
    const { type, category, description, paymentMethod, amount, status, dueDate } = req.body as {
      type: 'receita' | 'despesa' | 'a_receber';
      category: string;
      description: string;
      paymentMethod?: string;
      amount: number;
      status?: 'liquidado' | 'pendente';
      dueDate?: string;
    };

    const amt = toNum(amount);
    if (!['receita', 'despesa', 'a_receber'].includes(type) || !description?.trim() || amt <= 0) {
      return res.status(400).json({ error: 'Tipo, descrição e valor positivo são obrigatórios.' });
    }

    const finalStatus = status || (type === 'a_receber' ? 'pendente' : 'liquidado');
    const finalMethod = (paymentMethod || '').trim();

    const txRes = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(financialEntries)
        .values({
          type,
          category: (category || 'Geral').trim(),
          description: description.trim(),
          paymentMethod: finalMethod,
          amount: amt.toFixed(2),
          costAmount: '0.00',
          status: finalStatus,
          dueDate: dueDate || new Date().toISOString().slice(0, 10),
          createdByEmail: req.dbUser?.email || 'admin',
        })
        .returning();

      let bankBalanceUpdate: BankBalanceUpdateInfo | null = null;
      let cashBalanceUpdate: BankBalanceUpdateInfo | null = null;
      if (finalStatus === 'liquidado' && type !== 'a_receber') {
        const delta = type === 'receita' ? amt : -amt;
        if (isPixPaymentMethod(finalMethod)) {
          bankBalanceUpdate = await adjustBankBalanceTx(tx, delta);
        } else if (isCashPaymentMethod(finalMethod)) {
          cashBalanceUpdate = await adjustCashBalanceTx(tx, delta);
        }
      }

      return { created, bankBalanceUpdate, cashBalanceUpdate };
    });

    res.status(201).json({
      entry: {
        ...txRes.created,
        amount: toNum(txRes.created.amount),
        costAmount: toNum(txRes.created.costAmount),
        createdAt: txRes.created.createdAt.toISOString(),
      },
      bankBalanceUpdate: txRes.bankBalanceUpdate,
      cashBalanceUpdate: txRes.cashBalanceUpdate,
    });
  } catch (error) {
    console.error('Failed to create financial entry:', error);
    res.status(500).json({ error: 'Erro ao registrar lançamento financeiro.' });
  }
});

app.patch('/api/admin/financial/:id', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body as { status: 'liquidado' | 'pendente' | 'cancelado' };
    if (!['liquidado', 'pendente', 'cancelado'].includes(status)) {
      return res.status(400).json({ error: 'Status inválido.' });
    }

    const txRes = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(financialEntries)
        .where(eq(financialEntries.id, id));
      if (!existing) return null;

      const [updated] = await tx
        .update(financialEntries)
        .set({
          status,
          ...(status === 'liquidado' && existing.type === 'a_receber' ? { type: 'receita' } : {}),
        })
        .where(eq(financialEntries.id, id))
        .returning();

      let bankBalanceUpdate: BankBalanceUpdateInfo | null = null;
      let cashBalanceUpdate: BankBalanceUpdateInfo | null = null;
      if (!existing.orderId && existing.status !== 'liquidado' && status === 'liquidado') {
        const delta = existing.type === 'despesa' ? -toNum(existing.amount) : toNum(existing.amount);
        if (isPixPaymentMethod(existing.paymentMethod)) {
          bankBalanceUpdate = await adjustBankBalanceTx(tx, delta);
        } else if (isCashPaymentMethod(existing.paymentMethod)) {
          cashBalanceUpdate = await adjustCashBalanceTx(tx, delta);
        }
      }

      return { updated, bankBalanceUpdate, cashBalanceUpdate };
    });

    if (!txRes) return res.status(404).json({ error: 'Lançamento não encontrado.' });

    res.json({
      entry: {
        ...txRes.updated,
        amount: toNum(txRes.updated.amount),
        costAmount: toNum(txRes.updated.costAmount),
        createdAt: txRes.updated.createdAt.toISOString(),
      },
      bankBalanceUpdate: txRes.bankBalanceUpdate,
      cashBalanceUpdate: txRes.cashBalanceUpdate,
    });
  } catch (error) {
    console.error('Failed to update financial entry:', error);
    res.status(500).json({ error: 'Erro ao atualizar lançamento.' });
  }
});

app.delete('/api/admin/financial/:id', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identificador do lançamento inválido.' });
    }

    const [deleted] = await db
      .delete(financialEntries)
      .where(eq(financialEntries.id, id))
      .returning();

    if (!deleted) {
      return res.status(404).json({ error: 'Lançamento não encontrado.' });
    }

    res.json({ deleted: true, id: deleted.id });
  } catch (error) {
    console.error('Failed to delete financial entry:', error);
    res.status(500).json({ error: 'Erro ao excluir lançamento do extrato.' });
  }
});

app.get('/api/admin/investments', requireAuth, requireRole(['admin', 'gerente']), async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const rows = await db
      .select()
      .from(investments)
      .orderBy(desc(investments.investmentDate), desc(investments.id));

    const totalInvested = rows.reduce((acc, r) => acc + toNum(r.totalAmount), 0);
    const supplierMap = new Map<
      string,
      { supplier: string; count: number; totalAmount: number; lastDate: string }
    >();

    for (const r of rows) {
      const display = (r.supplier || 'Sem fornecedor').trim();
      const key = display.toLowerCase();
      const amt = toNum(r.totalAmount);
      const current = supplierMap.get(key);
      if (!current) {
        supplierMap.set(key, {
          supplier: display,
          count: 1,
          totalAmount: amt,
          lastDate: r.investmentDate,
        });
      } else {
        current.count += 1;
        current.totalAmount = Number((current.totalAmount + amt).toFixed(2));
        if (r.investmentDate > current.lastDate) {
          current.lastDate = r.investmentDate;
        }
      }
    }

    const supplierTotals = Array.from(supplierMap.values()).sort(
      (a, b) => b.totalAmount - a.totalAmount
    );

    res.json({
      totalInvested,
      count: rows.length,
      supplierTotals,
      monthlyInstallments: buildMonthlyInvestmentForecast(rows),
      investments: rows.map((r) => ({
        ...r,
        totalAmount: toNum(r.totalAmount),
        installmentAmount: toNum(r.installmentAmount),
        installmentsPeriod: getInvestmentDisplayPeriod(r),
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to load investments:', error);
    res.status(500).json({ error: 'Erro ao carregar investimentos.' });
  }
});

app.post('/api/admin/investments', requireAuth, requireRole(['admin', 'gerente']), async (req: AuthRequest, res) => {
  try {
    const {
      investmentDate,
      supplier,
      description,
      totalAmount,
      paymentInfo,
      installmentsCount,
      installmentAmount,
      startMonth,
    } = req.body as {
      investmentDate: string;
      supplier: string;
      description: string;
      totalAmount: number;
      paymentInfo?: string;
      installmentsCount?: number;
      installmentAmount?: number;
      startMonth?: string;
    };

    if (!supplier?.trim() || !description?.trim() || toNum(totalAmount) <= 0) {
      return res.status(400).json({ error: 'Fornecedor, descrição e valor são obrigatórios.' });
    }

    const totalVal = toNum(totalAmount);
    const safeDate =
      typeof investmentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(investmentDate.trim())
        ? investmentDate.trim()
        : new Date().toISOString().slice(0, 10);

    const resolved = resolveInvestmentInstallments({
      investmentDate: safeDate,
      totalAmount: totalVal,
      paymentMethod: (paymentInfo || 'Pix').trim(),
      installmentsCount: Number(installmentsCount || 1),
      installmentAmount: installmentAmount ? toNum(installmentAmount) : undefined,
      startMonth,
    });

    const [created] = await db
      .insert(investments)
      .values({
        investmentDate: safeDate,
        supplier: supplier.trim(),
        description: description.trim(),
        totalAmount: totalVal.toFixed(2),
        paymentInfo: resolved.paymentInfo,
        installmentsCount: resolved.installmentsCount,
        installmentAmount: resolved.installmentAmount.toFixed(2),
        installmentsPeriod: resolved.installmentsPeriod,
        startMonth: resolved.startMonth,
        endMonth: resolved.endMonth,
        createdByEmail: req.dbUser?.email || 'admin',
      })
      .returning();

    res.status(201).json({
      investment: {
        ...created,
        totalAmount: toNum(created.totalAmount),
        installmentAmount: toNum(created.installmentAmount),
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Failed to create investment:', error);
    res.status(500).json({ error: 'Erro ao registrar investimento.' });
  }
});

app.delete('/api/admin/investments/:id', requireAuth, requireRole(['admin']), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(investments).where(eq(investments.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete investment:', error);
    res.status(500).json({ error: 'Erro ao remover investimento.' });
  }
});

// ======================= REPORTS =======================

app.get('/api/admin/reports', requireAuth, requireRole(['admin', 'gerente']), async (req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const startParam = req.query.start as string | undefined;
    const endParam = req.query.end as string | undefined;

    const allOrdersRaw = await db
      .select()
      .from(orders)
      .orderBy(desc(orders.saleDate), desc(orders.id));

    const allOrders = allOrdersRaw.filter((o) => {
      const dateStr = o.saleDate || o.createdAt.toISOString().slice(0, 10);
      if (startParam && dateStr < startParam) return false;
      if (endParam && dateStr > endParam) return false;
      return true;
    });

    const registeredSales = allOrders.filter(
      (o) => o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao'
    );
    const paidIds = new Set(registeredSales.map((o) => o.id));

    const allProducts = await db.select().from(products);
    const allItems = await db.select().from(orderItems);

    const productSalesMap = new Map<
      number,
      { productId: number; productName: string; category: string; unitsSold: number; revenue: number; cost: number }
    >();
    const categoryMap = new Map<
      string,
      { category: string; unitsSold: number; revenue: number; cost: number; profit: number }
    >();

    for (const item of allItems) {
      if (!paidIds.has(item.orderId)) continue;
      const rev = toNum(item.lineTotal);
      const cst = toNum(item.unitCost) * item.quantity;

      const pAgg = productSalesMap.get(item.productId) || {
        productId: item.productId,
        productName: item.productName,
        category: item.category,
        unitsSold: 0,
        revenue: 0,
        cost: 0,
      };
      pAgg.unitsSold += item.quantity;
      pAgg.revenue += rev;
      pAgg.cost += cst;
      productSalesMap.set(item.productId, pAgg);

      const cAgg = categoryMap.get(item.category) || {
        category: item.category,
        unitsSold: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      cAgg.unitsSold += item.quantity;
      cAgg.revenue += rev;
      cAgg.cost += cst;
      cAgg.profit += rev - cst;
      categoryMap.set(item.category, cAgg);
    }

    // Also aggregate inventory-backed category stats from products soldQty when orderItems don't cover historical single-string sales
    if (categoryMap.size === 0) {
      for (const p of allProducts) {
        if (p.soldQty <= 0) continue;
        const catName = p.stockCategory || p.category;
        const rev = p.soldQty * toNum(p.salePrice);
        const cst = p.soldQty * toNum(p.costPrice);
        const cAgg = categoryMap.get(catName) || {
          category: catName,
          unitsSold: 0,
          revenue: 0,
          cost: 0,
          profit: 0,
        };
        cAgg.unitsSold += p.soldQty;
        cAgg.revenue += rev;
        cAgg.cost += cst;
        cAgg.profit += rev - cst;
        categoryMap.set(catName, cAgg);
      }
    }

    const productMargins = allProducts.map((p) => {
      const costPrice = toNum(p.costPrice);
      const salePrice = toNum(p.salePrice);
      const unitProfit = salePrice - costPrice;
      const marginPercent = salePrice > 0 ? (unitProfit / salePrice) * 100 : 0;
      const sold = productSalesMap.get(p.id);
      const unitsSold = sold?.unitsSold ?? p.soldQty;
      const totalRevenue = sold?.revenue ?? p.soldQty * salePrice;
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.stockCategory || p.category,
        costPrice,
        salePrice,
        unitProfit,
        marginPercent: Number(marginPercent.toFixed(1)),
        unitsSold,
        totalRevenue,
      };
    });

    const totalRevenue = registeredSales.reduce((acc, o) => acc + toNum(o.totalAmount), 0);
    const totalCost = registeredSales.reduce((acc, o) => acc + toNum(o.totalCost), 0);
    const grossProfit = registeredSales.reduce(
      (acc, o) => acc + (toNum(o.estimatedProfit) || (toNum(o.totalAmount) - toNum(o.totalCost))),
      0
    );

    res.json({
      periodSummary: {
        paidOrdersCount: registeredSales.length,
        totalIntentsCount: allOrders.length,
        totalRevenue,
        totalCost,
        grossProfit,
        averageTicket: registeredSales.length > 0 ? totalRevenue / registeredSales.length : 0,
      },
      topProducts: Array.from(productSalesMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      ),
      productMargins: productMargins.sort((a, b) => b.marginPercent - a.marginPercent),
      categoryPerformance: Array.from(categoryMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      ),
      paidOrders: await hydrateOrders(registeredSales),
    });
  } catch (error) {
    console.error('Failed to generate reports:', error);
    res.status(500).json({ error: 'Erro ao gerar relatórios.' });
  }
});

app.get('/api/admin/reports/full-export', requireAuth, requireRole(['admin', 'gerente']), async (_req, res) => {
  try {
    await ensureInitialCatalogSeed();
    const [
      productRows,
      movementRows,
      orderRows,
      customerRows,
      finRows,
      invRows,
      settingsRows,
    ] = await Promise.all([
      db.select().from(products).orderBy(products.name),
      db.select().from(stockMovements).orderBy(desc(stockMovements.createdAt), desc(stockMovements.id)),
      db.select().from(orders).orderBy(desc(orders.saleDate), desc(orders.id)),
      db.select().from(customers).orderBy(customers.name),
      db.select().from(financialEntries).orderBy(desc(financialEntries.dueDate), desc(financialEntries.id)),
      db.select().from(investments).orderBy(desc(investments.investmentDate), desc(investments.id)),
      db.select().from(storeSettings).limit(1),
    ]);

    const hydratedOrders = await hydrateOrders(orderRows);
    const settings = settingsRows[0];

    const customerExports = customerRows.map((c) => {
      const custOrders = orderRows.filter(
        (o) =>
          o.customerId === c.id ||
          (c.phone && o.customerPhone === c.phone) ||
          o.customerName.trim().toLowerCase() === c.name.trim().toLowerCase()
      );
      const validOrders = custOrders.filter(
        (o) => o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao'
      );
      const paidOrders = validOrders.filter((o) => o.paymentStatus === 'pago');
      const liveTotalSpent = validOrders.reduce((acc, o) => acc + toNum(o.totalAmount), 0);
      const pendingBalance = validOrders.reduce((acc, o) => acc + toNum(o.remainingAmount), 0);
      const totalSpent = validOrders.length > 0 ? liveTotalSpent : toNum(c.historicalTotalSpent);
      const ordersCount = Math.max(c.historicalPurchasesCount, custOrders.length);
      const latestOrder = validOrders[0] || custOrders[0] || null;
      const lastPurchaseAt = latestOrder
        ? latestOrder.saleDate || latestOrder.createdAt.toISOString().slice(0, 10)
        : c.lastPurchaseDate || null;
      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        preferences: c.preferences,
        notes: c.notes,
        ordersCount,
        paidOrdersCount: paidOrders.length,
        totalSpent,
        pendingBalance,
        lastPurchaseAt,
        createdAt: c.createdAt.toISOString(),
      };
    });

    const registeredOrders = hydratedOrders.filter(
      (o) => o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao'
    );
    const stockCostTotal = productRows.reduce(
      (acc, p) => acc + p.stockQty * toNum(p.costPrice),
      0
    );
    const stockSaleTotal = productRows.reduce(
      (acc, p) => acc + p.stockQty * toNum(p.salePrice),
      0
    );
    const openReceivables =
      registeredOrders.reduce((acc, o) => acc + o.remainingAmount, 0) +
      finRows
        .filter((e) => e.type === 'a_receber' && e.status === 'pendente' && !e.orderId)
        .reduce((acc, e) => acc + toNum(e.amount), 0);
    const totalInvested = invRows.reduce((acc, r) => acc + toNum(r.totalAmount), 0);

    res.json({
      exportedAt: new Date().toISOString(),
      storeSettings: settings
        ? {
            storeName: settings.storeName,
            whatsappNumber: settings.whatsappNumber,
            bankBalance: toNum(settings.bankBalance),
            cashBalance: toNum(settings.cashBalance),
          }
        : {
            storeName: 'WH Store',
            whatsappNumber: '',
            bankBalance: 0,
            cashBalance: 0,
          },
      summary: {
        productsCount: productRows.length,
        totalUnitsInStock: productRows.reduce((acc, p) => acc + p.stockQty, 0),
        stockCostTotal,
        stockSaleTotal,
        registeredSalesCount: registeredOrders.length,
        totalRevenue: registeredOrders.reduce((acc, o) => acc + o.totalAmount, 0),
        totalProfit: registeredOrders.reduce((acc, o) => acc + o.estimatedProfit, 0),
        openReceivables,
        customersCount: customerExports.length,
        totalInvested,
      },
      products: productRows.map((p) => {
        const costPrice = toNum(p.costPrice);
        const suggestedPrice = toNum(p.suggestedPrice);
        const salePrice = toNum(p.salePrice);
        const unitProfit = Number((salePrice - costPrice).toFixed(2));
        const marginPercent =
          salePrice > 0 ? Number((((salePrice - costPrice) / salePrice) * 100).toFixed(1)) : 0;
        return {
          ...p,
          costPrice,
          suggestedPrice,
          salePrice,
          unitProfit,
          marginPercent,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
        };
      }),
      stockMovements: movementRows.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
      orders: hydratedOrders,
      customers: customerExports,
      financialEntries: finRows.map((e) => ({
        ...e,
        amount: toNum(e.amount),
        costAmount: toNum(e.costAmount),
        createdAt: e.createdAt.toISOString(),
      })),
      investments: invRows.map((r) => ({
        ...r,
        totalAmount: toNum(r.totalAmount),
        installmentAmount: toNum(r.installmentAmount),
        installmentsPeriod: getInvestmentDisplayPeriod(r),
        createdAt: r.createdAt.toISOString(),
      })),
      monthlyInstallments: buildMonthlyInvestmentForecast(invRows),
    });
  } catch (error) {
    console.error('Failed to generate full system export:', error);
    res.status(500).json({ error: 'Erro ao exportar backup completo do sistema.' });
  }
});

// ======================= VITE / STATIC SERVING =======================

async function startServer() {
  await ensureSchemaExtensions();
  await ensureInitialCatalogSeed();
  const isProdRuntime =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';
  const PORT = isProdRuntime ? Number(process.env.PORT || 3000) : 3000;

  if (!isProdRuntime) {
    const viteReady = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        })
      )
      .catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
        throw err;
      });

    app.use((req, res, next) => {
      viteReady
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Rota da API não encontrada.' });
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WH Store server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
