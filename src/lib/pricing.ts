export const OPERATIONAL_COST_BRL = 10;
export const TARGET_PROFIT_MARGIN = 0.35; // 35%
export const PAYMENT_FEE_RATE = 0.051; // 5.1%

export interface SuggestedPriceBreakdown {
  costPrice: number;
  operationalCost: number;
  profitRate: number;
  feeRate: number;
  baseWithOperational: number;
  profitAmount: number;
  feeAmount: number;
  suggestedPrice: number;
}

/**
 * Calculates the suggested retail price using:
 * ((Custo + R$ 10,00 operacional) * (1 + 35% lucro)) / (1 - 5,1% taxa)
 */
export function calculateSuggestedPrice(costPriceRaw: number): SuggestedPriceBreakdown {
  const cost = Number.isFinite(costPriceRaw) && costPriceRaw > 0 ? costPriceRaw : 0;
  if (cost <= 0) {
    return {
      costPrice: 0,
      operationalCost: OPERATIONAL_COST_BRL,
      profitRate: TARGET_PROFIT_MARGIN,
      feeRate: PAYMENT_FEE_RATE,
      baseWithOperational: 0,
      profitAmount: 0,
      feeAmount: 0,
      suggestedPrice: 0,
    };
  }

  const baseWithOperational = cost + OPERATIONAL_COST_BRL;
  const targetNetAfterFee = baseWithOperational * (1 + TARGET_PROFIT_MARGIN);
  const suggestedPrice = Number((targetNetAfterFee / (1 - PAYMENT_FEE_RATE)).toFixed(2));
  const feeAmount = Number((suggestedPrice * PAYMENT_FEE_RATE).toFixed(2));
  const profitAmount = Number((targetNetAfterFee - baseWithOperational).toFixed(2));

  return {
    costPrice: Number(cost.toFixed(2)),
    operationalCost: OPERATIONAL_COST_BRL,
    profitRate: TARGET_PROFIT_MARGIN,
    feeRate: PAYMENT_FEE_RATE,
    baseWithOperational: Number(baseWithOperational.toFixed(2)),
    profitAmount,
    feeAmount,
    suggestedPrice,
  };
}

export const CREDIT_CARD_INSTALLMENT_RATES: Record<number, number> = {
  1: 3.11,
  2: 5.11,
  3: 5.78,
  4: 6.47,
  5: 7.13,
  6: 7.8,
  7: 9.01,
  8: 9.66,
  9: 10.3,
  10: 10.95,
};

export interface CardFeeBreakdown {
  grossAmount: number;
  installments: number;
  feePercent: number;
  feeAmount: number;
  netReceived: number;
}

export function normalizeCardInstallments(installmentsRaw: number | undefined | null): number {
  const n = Math.floor(Number(installmentsRaw || 1));
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > 10) return 10;
  return n;
}

export function isCreditCardPaymentMethod(paymentMethod: string | undefined | null): boolean {
  const norm = (paymentMethod || '').trim().toLowerCase();
  return norm.startsWith('cartão de crédito') || norm.startsWith('cartao de credito');
}

export function parseCardInstallments(paymentMethod: string | undefined | null): number {
  if (!paymentMethod) return 1;
  const match = paymentMethod.match(/(\d{1,2})\s*x/i);
  if (!match) return 1;
  return normalizeCardInstallments(Number(match[1]));
}

export function parseCardFeePercent(paymentMethod: string | undefined | null): number | null {
  if (!paymentMethod) return null;
  const match = paymentMethod.match(/taxa\s*([\d.,]+)\s*%/i);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed >= 100) return null;
  return Number(parsed.toFixed(2));
}

export function normalizeCardFeePercent(
  customFeePercentRaw: number | string | undefined | null,
  installmentsRaw: number
): number {
  const installments = normalizeCardInstallments(installmentsRaw);
  const defaultRate = CREDIT_CARD_INSTALLMENT_RATES[installments] ?? CREDIT_CARD_INSTALLMENT_RATES[1];
  if (customFeePercentRaw === undefined || customFeePercentRaw === null) {
    return defaultRate;
  }
  const strVal = typeof customFeePercentRaw === 'string' ? customFeePercentRaw.trim() : '';
  if (typeof customFeePercentRaw === 'string' && !strVal) {
    return defaultRate;
  }
  const parsed =
    typeof customFeePercentRaw === 'string'
      ? Number.parseFloat(strVal.replace(',', '.'))
      : Number(customFeePercentRaw);
  if (!Number.isFinite(parsed) || parsed < 0) return defaultRate;
  return Number(Math.min(99.99, parsed).toFixed(2));
}

export function formatCreditCardMethod(
  installments: number,
  customFeePercentRaw?: number | string | null
): string {
  const inst = normalizeCardInstallments(installments);
  const defaultRate = CREDIT_CARD_INSTALLMENT_RATES[inst] ?? CREDIT_CARD_INSTALLMENT_RATES[1];
  const resolvedFee = normalizeCardFeePercent(customFeePercentRaw, inst);
  if (Math.abs(resolvedFee - defaultRate) < 0.005) {
    return `Cartão de Crédito (${inst}x)`;
  }
  return `Cartão de Crédito (${inst}x · taxa ${resolvedFee.toFixed(2).replace('.', ',')}%)`;
}

export function calculateCardFee(
  grossAmountRaw: number,
  installmentsRaw: number,
  customFeePercentRaw?: number | string | null
): CardFeeBreakdown {
  const gross = Number.isFinite(grossAmountRaw) && grossAmountRaw > 0 ? Number(grossAmountRaw.toFixed(2)) : 0;
  const installments = normalizeCardInstallments(installmentsRaw);
  const feePercent = normalizeCardFeePercent(customFeePercentRaw, installments);

  if (gross <= 0) {
    return {
      grossAmount: 0,
      installments,
      feePercent,
      feeAmount: 0,
      netReceived: 0,
    };
  }

  const feeAmount = Number(((gross * feePercent) / 100).toFixed(2));
  const netReceived = Number(Math.max(0, gross - feeAmount).toFixed(2));

  return {
    grossAmount: gross,
    installments,
    feePercent,
    feeAmount,
    netReceived,
  };
}

export const INVESTMENT_PAYMENT_METHODS = [
  'Pix',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Dinheiro',
  'Transferência / Boleto',
] as const;

export type InvestmentPaymentMethod = (typeof INVESTMENT_PAYMENT_METHODS)[number];

const PT_MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/**
 * Saldo residual de parcelas históricas do cartão (Set/26 a Dez/26) que constavam no resumo
 * consolidado do PDF sem lançamento individual correspondente em PDF_INVESTMENTS.
 */
export const HISTORICAL_UNITEMIZED_INSTALLMENT_OFFSETS: Record<string, number> = {
  '2026-09': 601.27,
  '2026-10': 613.27,
  '2026-11': 533.79,
  '2026-12': 189.61,
};

export function isValidYearMonth(yearMonth: string | undefined | null): boolean {
  return typeof yearMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth.trim());
}

export function addMonthsToYearMonth(yearMonth: string, offsetMonths: number): string {
  const base = isValidYearMonth(yearMonth)
    ? yearMonth.trim()
    : new Date().toISOString().slice(0, 7);
  const [yearStr, monthStr] = base.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  const totalMonths = year * 12 + monthIdx + Math.trunc(offsetMonths || 0);
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonthIdx = ((totalMonths % 12) + 12) % 12;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonthIdx + 1).padStart(2, '0')}`;
}

export function getDefaultCreditFirstBillMonth(investmentDate: string | undefined | null): string {
  const iso =
    typeof investmentDate === 'string' && /^\d{4}-\d{2}/.test(investmentDate.trim())
      ? investmentDate.trim().slice(0, 7)
      : new Date().toISOString().slice(0, 7);
  return addMonthsToYearMonth(iso, 1);
}

export function formatYearMonthPtBR(yearMonth: string | undefined | null): string {
  if (!isValidYearMonth(yearMonth)) return '';
  const [yearStr, monthStr] = yearMonth!.trim().split('-');
  const monthIdx = Number(monthStr) - 1;
  const shortMonth = PT_MONTH_SHORT[monthIdx] || monthStr;
  return `${shortMonth}/${yearStr.slice(-2)}`;
}

export function formatInstallmentsPeriod(
  startMonth: string | undefined | null,
  installmentsCountRaw: number
): string {
  if (!isValidYearMonth(startMonth)) return '';
  const start = startMonth!.trim();
  const count = Math.max(1, Math.floor(Number(installmentsCountRaw || 1)));
  const startLabel = formatYearMonthPtBR(start);
  if (count <= 1) return startLabel;
  const end = addMonthsToYearMonth(start, count - 1);
  return `${startLabel} a ${formatYearMonthPtBR(end)}`;
}

export function isInvestmentCreditMethod(paymentMethodOrInfo: string | undefined | null): boolean {
  const norm = (paymentMethodOrInfo || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!norm) return false;
  if (norm.includes('debito')) return false;
  return (
    norm.includes('credito') ||
    norm.includes('cartao') ||
    norm.includes('nubank')
  );
}

export function formatInvestmentPaymentLabel(
  paymentMethod: string,
  totalAmountRaw: number,
  installmentsCountRaw: number
): string {
  const method = (paymentMethod || '').trim() || 'Pix';
  if (!isInvestmentCreditMethod(method)) {
    return method;
  }
  const count = Math.max(1, Math.floor(Number(installmentsCountRaw || 1)));
  const total = Number.isFinite(totalAmountRaw) && totalAmountRaw > 0 ? totalAmountRaw : 0;
  const formattedTotal = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
    .format(total)
    .replace(/\u00a0/g, ' ');
  return `Crédito ${count}x ${formattedTotal}`;
}

export interface ResolvedInvestmentInstallments {
  isCredit: boolean;
  installmentsCount: number;
  installmentAmount: number;
  paymentInfo: string;
  startMonth: string;
  endMonth: string;
  installmentsPeriod: string;
}

export function resolveInvestmentInstallments(params: {
  investmentDate: string;
  totalAmount: number;
  paymentMethod: string;
  installmentsCount?: number;
  installmentAmount?: number;
  startMonth?: string;
}): ResolvedInvestmentInstallments {
  const totalVal =
    Number.isFinite(params.totalAmount) && params.totalAmount > 0
      ? Number(params.totalAmount.toFixed(2))
      : 0;
  const isCredit = isInvestmentCreditMethod(params.paymentMethod);

  if (!isCredit) {
    return {
      isCredit: false,
      installmentsCount: 1,
      installmentAmount: totalVal,
      paymentInfo: (params.paymentMethod || '').trim() || 'Pix',
      startMonth: '',
      endMonth: '',
      installmentsPeriod: '',
    };
  }

  const count = Math.min(36, Math.max(1, Math.floor(Number(params.installmentsCount || 1))));
  const instAmount =
    params.installmentAmount && Number.isFinite(params.installmentAmount) && params.installmentAmount > 0
      ? Number(params.installmentAmount.toFixed(2))
      : Number((totalVal / count).toFixed(2));
  const resolvedStart = isValidYearMonth(params.startMonth)
    ? params.startMonth!.trim()
    : getDefaultCreditFirstBillMonth(params.investmentDate);
  const resolvedEnd = addMonthsToYearMonth(resolvedStart, count - 1);
  const period = formatInstallmentsPeriod(resolvedStart, count);
  const paymentInfo = formatInvestmentPaymentLabel(params.paymentMethod, totalVal, count);

  return {
    isCredit: true,
    installmentsCount: count,
    installmentAmount: instAmount,
    paymentInfo,
    startMonth: resolvedStart,
    endMonth: resolvedEnd,
    installmentsPeriod: period,
  };
}

export interface InvestmentForecastSource {
  investmentDate: string;
  totalAmount: number | string;
  paymentInfo?: string | null;
  installmentsCount?: number | null;
  installmentAmount?: number | string | null;
  installmentsPeriod?: string | null;
  startMonth?: string | null;
  endMonth?: string | null;
}

export interface MonthlyInstallmentForecastItem {
  month: string;
  monthLabel: string;
  label: string;
  amount: number;
}

export function isCreditInvestmentRecord(row: InvestmentForecastSource): boolean {
  if (isValidYearMonth(row.startMonth)) return true;
  if (Number(row.installmentsCount || 1) > 1) return true;
  return isInvestmentCreditMethod(row.paymentInfo);
}

export function getInvestmentDisplayPeriod(row: InvestmentForecastSource): string {
  if (row.installmentsPeriod && row.installmentsPeriod.trim()) {
    return row.installmentsPeriod.trim();
  }
  if (!isCreditInvestmentRecord(row)) return '';
  const start = isValidYearMonth(row.startMonth)
    ? row.startMonth!.trim()
    : getDefaultCreditFirstBillMonth(row.investmentDate);
  const count = Math.max(1, Math.floor(Number(row.installmentsCount || 1)));
  return formatInstallmentsPeriod(start, count);
}

export function buildMonthlyInvestmentForecast(
  rows: InvestmentForecastSource[],
  includeHistoricalOffsets = true
): MonthlyInstallmentForecastItem[] {
  const monthTotals = new Map<string, number>();

  if (includeHistoricalOffsets) {
    for (const [month, offsetAmount] of Object.entries(HISTORICAL_UNITEMIZED_INSTALLMENT_OFFSETS)) {
      monthTotals.set(month, offsetAmount);
    }
  }

  for (const row of rows) {
    if (!isCreditInvestmentRecord(row)) continue;

    const total = Number(row.totalAmount || 0);
    const count = Math.max(1, Math.floor(Number(row.installmentsCount || 1)));
    const rawInst = Number(row.installmentAmount || 0);
    const instAmount =
      Number.isFinite(rawInst) && rawInst > 0
        ? rawInst
        : Number(((Number.isFinite(total) ? total : 0) / count).toFixed(2));

    if (instAmount <= 0) continue;

    const startMonth = isValidYearMonth(row.startMonth)
      ? row.startMonth!.trim()
      : getDefaultCreditFirstBillMonth(row.investmentDate);

    for (let i = 0; i < count; i++) {
      const targetMonth = addMonthsToYearMonth(startMonth, i);
      const prev = monthTotals.get(targetMonth) ?? 0;
      monthTotals.set(targetMonth, Number((prev + instAmount).toFixed(2)));
    }
  }

  return Array.from(monthTotals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => {
      const monthLabel = formatYearMonthPtBR(month) || month;
      return {
        month,
        monthLabel,
        label: monthLabel,
        amount: Number(amount.toFixed(2)),
      };
    });
}

export interface PaymentSplitInput {
  method: string;
  amount: number;
  cardInstallments?: number;
  cardFeePercent?: number | string | null;
}

export interface ResolvedPaymentSplit {
  method: string;
  grossAmount: number;
  netAmount: number;
  feeAmount: number;
  feePercent: number;
  installments: number;
  isPix: boolean;
  isCash: boolean;
  isCreditCard: boolean;
}

export interface ResolvedOrderPayments {
  splits: ResolvedPaymentSplit[];
  formattedMethod: string;
  totalGrossPaid: number;
  totalNetPaid: number;
  totalCardFee: number;
  pixPaidAmount: number;
  cashPaidAmount: number;
}

function formatBRLInline(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
    .format(value)
    .replace(/\u00a0/g, ' ');
}

export function isPixPaymentMethod(paymentMethod: string | undefined | null): boolean {
  const raw = (paymentMethod || '').trim();
  if (!raw || raw.includes('+')) return false;
  const norm = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return norm === 'pix' || /^pix(\s|\(|$)/.test(norm);
}

export function isCashPaymentMethod(paymentMethod: string | undefined | null): boolean {
  const raw = (paymentMethod || '').trim();
  if (!raw || raw.includes('+')) return false;
  const norm = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    norm === 'dinheiro' ||
    norm === 'especie' ||
    norm === 'em especie' ||
    /^dinheiro(\s|\(|$)/.test(norm) ||
    /^(em\s+)?especie(\s|\(|$)/.test(norm)
  );
}

export function parseFormattedPaymentSplits(
  paymentMethod: string | undefined | null
): Array<{ method: string; amount: number; cardInstallments?: number; cardFeePercent?: number | null }> {
  const raw = (paymentMethod || '').trim();
  if (!raw || !raw.includes('+')) return [];
  const parts = raw
    .split(/\s*\+\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return [];

  const parsed: Array<{
    method: string;
    amount: number;
    cardInstallments?: number;
    cardFeePercent?: number | null;
  }> = [];

  for (const part of parts) {
    const amountMatch = part.match(/\(\s*R\$\s*([\d.,]+)\s*\)$/i);
    if (!amountMatch) return [];
    const numeric = Number.parseFloat(amountMatch[1].replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 0) return [];
    const label = part.slice(0, amountMatch.index).trim();
    if (!label) return [];
    const isCard = isCreditCardPaymentMethod(label);
    parsed.push({
      method: isCard ? 'Cartão de Crédito' : label,
      amount: Number(numeric.toFixed(2)),
      ...(isCard
        ? {
            cardInstallments: parseCardInstallments(label),
            cardFeePercent: parseCardFeePercent(label),
          }
        : {}),
    });
  }
  return parsed;
}

export function formatMixedPaymentMethod(splits: ResolvedPaymentSplit[]): string {
  const nonZero = splits.filter((s) => s.grossAmount > 0);
  if (nonZero.length === 0) {
    return splits[0]?.method || 'Pix';
  }
  if (nonZero.length === 1) {
    return nonZero[0].method;
  }
  return nonZero.map((s) => `${s.method} (${formatBRLInline(s.grossAmount)})`).join(' + ');
}

export function resolveOrderPaymentSplits(params: {
  paymentMethod?: string;
  cardInstallments?: number;
  cardFeePercent?: number | string | null;
  grossPaid: number;
  paymentSplits?: PaymentSplitInput[];
}): ResolvedOrderPayments {
  const grossTotal = Number(Math.max(0, Number(params.grossPaid || 0)).toFixed(2));
  const rawSplits = Array.isArray(params.paymentSplits)
    ? params.paymentSplits.filter((s) => s && (s.method || '').trim() && Number(s.amount) > 0)
    : [];

  if (rawSplits.length > 0) {
    const resolved: ResolvedPaymentSplit[] = rawSplits.map((split) => {
      const rawMethod = split.method.trim();
      const amount = Number(Math.max(0, Number(split.amount)).toFixed(2));
      const isCard = isCreditCardPaymentMethod(rawMethod);
      if (isCard) {
        const inst = normalizeCardInstallments(
          split.cardInstallments ?? parseCardInstallments(rawMethod)
        );
        const feePct = normalizeCardFeePercent(
          split.cardFeePercent ?? parseCardFeePercent(rawMethod),
          inst
        );
        const breakdown = calculateCardFee(amount, inst, feePct);
        return {
          method: formatCreditCardMethod(inst, feePct),
          grossAmount: amount,
          netAmount: breakdown.netReceived,
          feeAmount: breakdown.feeAmount,
          feePercent: breakdown.feePercent,
          installments: inst,
          isPix: false,
          isCash: false,
          isCreditCard: true,
        };
      }
      return {
        method: rawMethod,
        grossAmount: amount,
        netAmount: amount,
        feeAmount: 0,
        feePercent: 0,
        installments: 1,
        isPix: isPixPaymentMethod(rawMethod),
        isCash: isCashPaymentMethod(rawMethod),
        isCreditCard: false,
      };
    });

    const totalGrossPaid = Number(
      resolved.reduce((sum, s) => sum + s.grossAmount, 0).toFixed(2)
    );
    const totalNetPaid = Number(
      resolved.reduce((sum, s) => sum + s.netAmount, 0).toFixed(2)
    );
    const totalCardFee = Number(
      resolved.reduce((sum, s) => sum + s.feeAmount, 0).toFixed(2)
    );
    const pixPaidAmount = Number(
      resolved
        .filter((s) => s.isPix)
        .reduce((sum, s) => sum + s.netAmount, 0)
        .toFixed(2)
    );
    const cashPaidAmount = Number(
      resolved
        .filter((s) => s.isCash)
        .reduce((sum, s) => sum + s.netAmount, 0)
        .toFixed(2)
    );

    return {
      splits: resolved,
      formattedMethod: formatMixedPaymentMethod(resolved),
      totalGrossPaid,
      totalNetPaid,
      totalCardFee,
      pixPaidAmount,
      cashPaidAmount,
    };
  }

  // Fallback: check if paymentMethod string itself encodes splits (e.g. "Dinheiro (R$ 70,00) + Pix (R$ 110,00)")
  const parsedFromLabel = parseFormattedPaymentSplits(params.paymentMethod);
  if (parsedFromLabel.length >= 2) {
    return resolveOrderPaymentSplits({
      grossPaid: grossTotal,
      paymentSplits: parsedFromLabel,
    });
  }

  const rawMethod = (params.paymentMethod || 'Pix').trim() || 'Pix';
  const isCard = isCreditCardPaymentMethod(rawMethod);
  if (isCard) {
    const inst = normalizeCardInstallments(
      params.cardInstallments ?? parseCardInstallments(rawMethod)
    );
    const feePct = normalizeCardFeePercent(
      params.cardFeePercent ?? parseCardFeePercent(rawMethod),
      inst
    );
    const formatted = formatCreditCardMethod(inst, feePct);
    const breakdown = grossTotal > 0 ? calculateCardFee(grossTotal, inst, feePct) : null;
    const singleSplit: ResolvedPaymentSplit = {
      method: formatted,
      grossAmount: grossTotal,
      netAmount: breakdown ? breakdown.netReceived : 0,
      feeAmount: breakdown ? breakdown.feeAmount : 0,
      feePercent: feePct,
      installments: inst,
      isPix: false,
      isCash: false,
      isCreditCard: true,
    };
    return {
      splits: [singleSplit],
      formattedMethod: formatted,
      totalGrossPaid: grossTotal,
      totalNetPaid: singleSplit.netAmount,
      totalCardFee: singleSplit.feeAmount,
      pixPaidAmount: 0,
      cashPaidAmount: 0,
    };
  }

  const pixFlag = isPixPaymentMethod(rawMethod);
  const cashFlag = isCashPaymentMethod(rawMethod);
  const singleSplit: ResolvedPaymentSplit = {
    method: rawMethod,
    grossAmount: grossTotal,
    netAmount: grossTotal,
    feeAmount: 0,
    feePercent: 0,
    installments: 1,
    isPix: pixFlag,
    isCash: cashFlag,
    isCreditCard: false,
  };
  return {
    splits: [singleSplit],
    formattedMethod: rawMethod,
    totalGrossPaid: grossTotal,
    totalNetPaid: grossTotal,
    totalCardFee: 0,
    pixPaidAmount: pixFlag ? grossTotal : 0,
    cashPaidAmount: cashFlag ? grossTotal : 0,
  };
}
