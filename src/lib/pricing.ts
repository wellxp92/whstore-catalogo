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
