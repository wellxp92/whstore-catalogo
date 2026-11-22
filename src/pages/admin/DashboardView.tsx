import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Calendar, RefreshCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  DashboardSkeleton,
  FadeInItem,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { DashboardMetrics } from '../../types/wh.ts';
import {
  formatBRL,
  formatDateBR,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../utils/format.ts';

interface DashboardViewProps {
  onNavigateOrders: (filterStatus?: string) => void;
  onNavigateStock: () => void;
}

const PERIOD_OPTIONS = [
  { id: 'all', label: 'Todo período' },
  { id: '90d', label: '90 dias' },
  { id: '30d', label: '30 dias' },
  { id: '7d', label: '7 dias' },
];

export function DashboardView({ onNavigateOrders, onNavigateStock }: DashboardViewProps) {
  const { apiFetch } = useAuth();
  const [period, setPeriod] = useState('all');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const reduced = useReducedMotion();

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DashboardMetrics>(`/api/admin/dashboard?period=${period}`);
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dashboard.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, period]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const salesSeries = Array.isArray(metrics?.salesSeries) ? metrics.salesSeries : [];
  const monthlySales = Array.isArray(metrics?.monthlySales) ? metrics.monthlySales : [];
  const monthlyInstallments = Array.isArray(metrics?.monthlyInstallments)
    ? metrics.monthlyInstallments
    : [];
  const pendingReceivables = Array.isArray(metrics?.pendingReceivables)
    ? metrics.pendingReceivables
    : [];
  const topProducts = Array.isArray(metrics?.topProducts) ? metrics.topProducts : [];
  const recentOrders = Array.isArray(metrics?.recentOrders) ? metrics.recentOrders : [];

  const maxChartRevenue = Math.max(1, ...salesSeries.map((d) => d.revenue));

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading} />

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Visão Geral Comercial
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Vendas confirmadas, lucro estimado, investimentos, estoque e contas a receber em tempo real.
          </p>
        </div>

        <div className="flex items-center gap-2 max-w-full">
          <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto scrollbar-none max-w-full">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  period === opt.id
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadMetrics}
            className="p-2 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 cursor-pointer shrink-0"
            aria-label="Atualizar indicadores"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !metrics ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* Primary KPI Grid */}
          <FadeInItem delay={0.02}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-1">
                <p className="text-[11px] sm:text-xs font-medium text-zinc-500 truncate">
                  {period === 'all' ? 'Vendas Registradas' : 'Vendas no Período'}
                </p>
                <p className="text-base sm:text-2xl font-semibold text-zinc-950 font-mono tabular-nums truncate">
                  {formatBRL(metrics?.periodRevenue ?? 0)}
                </p>
                <p className="text-[10px] sm:text-xs text-zinc-500 truncate">
                  {`${metrics?.salesCount ?? 0} venda(s)`}
                </p>
              </div>

              <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-3 sm:p-5 space-y-1 text-white">
                <p className="text-[11px] sm:text-xs font-medium text-amber-400 truncate">
                  Lucro Estimado
                </p>
                <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums truncate">
                  {formatBRL(metrics?.estimatedProfit ?? 0)}
                </p>
                <p className="text-[10px] sm:text-xs text-zinc-400 truncate">
                  Margem líquida vendas
                </p>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-1">
                <p className="text-[11px] sm:text-xs font-medium text-zinc-500 truncate">
                  Total Investido
                </p>
                <p className="text-base sm:text-2xl font-semibold text-zinc-950 font-mono tabular-nums truncate">
                  {formatBRL(metrics?.totalInvested ?? 0)}
                </p>
                <p className="text-[10px] sm:text-xs text-zinc-500 truncate">
                  {`${metrics?.investmentsCount ?? 0} lanç. · V÷Inv: ${metrics?.roiPercent ?? 0}%`}
                </p>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-1">
                <p className="text-[11px] sm:text-xs font-medium text-zinc-500 truncate">
                  Estoque a Custo
                </p>
                <p className="text-base sm:text-2xl font-semibold text-zinc-950 font-mono tabular-nums truncate">
                  {formatBRL(metrics?.stockCostTotal ?? 0)}
                </p>
                <p className="text-[10px] sm:text-xs text-zinc-500 truncate">
                  {`${metrics?.stockUnitsTotal ?? 0} un. · ${metrics?.catalogProductsCount ?? 0} vitrine`}
                </p>
              </div>
            </div>
          </FadeInItem>

          {/* Secondary KPI Row (Balanced Strip) */}
          <FadeInItem delay={0.06}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
              <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs text-zinc-500 truncate">Ticket Médio</p>
                  <p className="text-sm sm:text-xl font-semibold text-zinc-950 font-mono tabular-nums mt-0.5 sm:mt-1 truncate">
                    {formatBRL(metrics?.averageTicket ?? 0)}
                  </p>
                </div>
                <span className="hidden sm:inline text-xs text-zinc-500 shrink-0">Por venda</span>
              </div>

              <button
                type="button"
                onClick={() => onNavigateOrders('pendentes_receber')}
                className="bg-white border border-zinc-200 hover:border-amber-400 rounded-xl p-3 sm:p-5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs text-zinc-500 truncate">Saldo a Receber</p>
                  <p className="text-sm sm:text-xl font-semibold text-amber-700 font-mono tabular-nums mt-0.5 sm:mt-1 truncate">
                    {formatBRL(metrics?.pendingReceivablesTotal ?? 0)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-0.5 sm:gap-1 text-[11px] sm:text-xs font-medium text-zinc-700 shrink-0">
                  <span className="hidden sm:inline">Cobrar</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={onNavigateStock}
                className="col-span-2 sm:col-span-1 bg-white border border-zinc-200 hover:border-zinc-400 rounded-xl p-3 sm:p-5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs text-zinc-500">Peças em Estoque</p>
                  <p className="text-sm sm:text-xl font-semibold text-zinc-950 font-mono tabular-nums mt-0.5 sm:mt-1 truncate">
                    {metrics?.stockUnitsTotal ?? 0} un. · {metrics?.totalProductsCount ?? 0} SKUs
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-zinc-700 shrink-0">
                  Estoque <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>
          </FadeInItem>

          {/* Chart + Monthly Sales & Installments */}
          <FadeInItem delay={0.1}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
              <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 flex flex-col justify-between space-y-4 sm:space-y-5 min-w-0">
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                      Evolução de Vendas
                    </h2>
                    <p className="text-[11px] sm:text-xs text-zinc-500">
                      {period === 'all'
                        ? 'Receita apurada mês a mês'
                        : 'Receita diária no período selecionado'}
                    </p>
                  </div>
                  {hoveredIdx !== null && salesSeries[hoveredIdx] && (
                    <div className="text-right shrink-0">
                      <p className="text-[11px] sm:text-xs text-zinc-500">
                        {salesSeries[hoveredIdx].label} ·{' '}
                        {salesSeries[hoveredIdx].orders} v.
                      </p>
                      <p className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-zinc-950">
                        {formatBRL(salesSeries[hoveredIdx].revenue)}
                      </p>
                    </div>
                  )}
                </div>

                {salesSeries.length === 0 ? (
                  <div className="h-44 sm:h-56 flex items-center justify-center text-xs text-zinc-500">
                    Sem dados para o período.
                  </div>
                ) : (
                  <div className="space-y-2.5 sm:space-y-3">
                    <div className="h-40 sm:h-52 flex items-end gap-1.5 sm:gap-2 pt-3 border-b border-zinc-200 pb-2">
                      {salesSeries.map((point, idx) => {
                        const pct = Math.round((point.revenue / maxChartRevenue) * 100);
                        const barHeight = point.revenue > 0 ? Math.max(8, pct) : 3;
                        const isHovered = hoveredIdx === idx;
                        return (
                          <div
                            key={`bar-${point.date || 'd'}-${idx}`}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            onClick={() => setHoveredIdx(idx)}
                            className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                          >
                            <motion.div
                              initial={reduced ? false : { scaleY: 0 }}
                              animate={{ scaleY: 1 }}
                              transition={{
                                duration: reduced ? 0.05 : 0.35,
                                delay: reduced ? 0 : idx * 0.03,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              style={{ height: `${barHeight}%`, transformOrigin: 'bottom' }}
                              className={`w-full max-w-[56px] rounded-t-sm transition-colors ${
                                point.revenue === 0
                                  ? 'bg-zinc-100'
                                  : isHovered
                                    ? 'bg-amber-600 wh-chart-bar-hover'
                                    : 'bg-zinc-950 wh-chart-bar'
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[11px] text-zinc-500 font-mono overflow-x-auto scrollbar-none">
                      {salesSeries.map((pt, idx) => (
                        <span key={`lbl-${pt.date || 'd'}-${idx}`} className="truncate shrink-0">
                          {pt.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Vendas por Mês + Parcelas a Pagar */}
              <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-5 min-w-0">
                <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex-1 min-w-0">
                  <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-zinc-200 flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-semibold text-zinc-950">Vendas por Mês</h2>
                    <span className="text-[11px] text-zinc-500 font-mono tabular-nums whitespace-nowrap">
                      Total: {formatBRL(metrics?.totalRegisteredSalesAmount ?? 0)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] sm:text-xs">
                      <thead>
                        <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                          <th className="py-2 px-2.5 sm:py-2.5 sm:px-5">Mês</th>
                          <th className="py-2 px-1.5 sm:py-2.5 sm:px-3 text-right">
                            <span className="sm:hidden">Qtd</span>
                            <span className="hidden sm:inline">Vendas</span>
                          </th>
                          <th className="py-2 px-2 sm:py-2.5 sm:px-3 text-right">Total</th>
                          <th className="py-2 px-2.5 sm:py-2.5 sm:px-5 text-right">
                            <span className="sm:hidden">Lucro</span>
                            <span className="hidden sm:inline">Lucro est.</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {monthlySales.map((m, idx) => (
                          <tr key={`month-${m.monthKey || 'm'}-${idx}`} className="hover:bg-zinc-50">
                            <td className="py-2 px-2.5 sm:py-2.5 sm:px-5 font-medium text-zinc-950 whitespace-nowrap">
                              {m.monthLabel}
                            </td>
                            <td className="py-2 px-1.5 sm:py-2.5 sm:px-3 text-right font-mono tabular-nums text-zinc-600 whitespace-nowrap">
                              {m.salesCount}
                            </td>
                            <td className="py-2 px-2 sm:py-2.5 sm:px-3 text-right font-mono tabular-nums font-semibold text-zinc-950 whitespace-nowrap">
                              {formatBRL(m.totalRevenue)}
                            </td>
                            <td className="py-2 px-2.5 sm:py-2.5 sm:px-5 text-right font-mono tabular-nums text-emerald-700 font-medium whitespace-nowrap">
                              {formatBRL(m.estimatedProfit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <h2 className="text-xs sm:text-sm font-semibold text-zinc-950 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      Parcelas a Pagar por Mês
                    </h2>
                    <span className="text-[10px] sm:text-[11px] text-zinc-500">
                      Cartão / Fornecedores
                    </span>
                  </div>
                  <div className="grid grid-cols-2 min-[400px]:grid-cols-3 sm:grid-cols-7 lg:grid-cols-4 gap-2">
                    {monthlyInstallments.map((inst, idx) => {
                      const label = inst.monthLabel || inst.label || inst.month || `Mês ${idx + 1}`;
                      return (
                        <div
                          key={`inst-${inst.month || label}-${idx}`}
                          className="p-2 sm:p-2.5 rounded-lg bg-zinc-50 border border-zinc-200 text-center min-w-0"
                        >
                          <p className="text-[10px] sm:text-[11px] font-medium text-zinc-500 truncate">
                            {label}
                          </p>
                          <p className="text-[11px] sm:text-xs font-mono font-semibold text-zinc-950 mt-0.5 tabular-nums whitespace-nowrap">
                            {formatBRL(inst.amount)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </FadeInItem>

          {/* Balanced 2-Column Row: Pending Receivables + Top Products */}
          <FadeInItem delay={0.14}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
              <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col min-w-0">
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                      Pendências de Recebimento
                    </h2>
                    <p className="text-[11px] sm:text-xs text-zinc-500">
                      Clientes com saldo aberto ({formatBRL(metrics?.pendingReceivablesTotal ?? 0)})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateOrders('pendentes_receber')}
                    className="text-[11px] sm:text-xs font-semibold text-zinc-900 hover:underline cursor-pointer shrink-0"
                  >
                    Receber
                  </button>
                </div>

                {pendingReceivables.length === 0 ? (
                  <div className="p-6 sm:p-8 text-center text-xs text-zinc-500 flex-1 flex items-center justify-center">
                    Nenhuma pendência de recebimento em aberto.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 max-h-[340px] overflow-y-auto">
                    {pendingReceivables.map((group, gIdx) => (
                      <div key={`cust-${group.customerName || 'c'}-${gIdx}`} className="p-3 sm:p-4 hover:bg-zinc-50/70 space-y-1.5 sm:space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-semibold text-zinc-950 truncate">
                            {group.customerName}
                          </span>
                          <span className="text-[11px] sm:text-xs font-mono font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md tabular-nums shrink-0 whitespace-nowrap">
                            Resta {formatBRL(group.totalRemaining)}
                          </span>
                        </div>
                        <div className="space-y-1">
                          {(Array.isArray(group.orders) ? group.orders : []).map((ord, oIdx) => (
                            <div
                              key={`ord-${ord.orderId}-${oIdx}`}
                              onClick={() => onNavigateOrders('pendentes_receber')}
                              className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-zinc-600 cursor-pointer hover:text-zinc-950"
                            >
                              <span className="truncate min-w-0">
                                {formatDateBR(ord.saleDate)} · {ord.itemsSummary}
                              </span>
                              <span className="font-mono shrink-0 tabular-nums whitespace-nowrap">
                                {formatBRL(ord.remainingAmount)} ({PAYMENT_STATUS_LABELS[ord.paymentStatus] || ord.paymentStatus})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-3 sm:space-y-4 min-w-0">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                      Peças Mais Vendidas
                    </h2>
                    <p className="text-[11px] sm:text-xs text-zinc-500">
                      Ranking histórico e de pedidos pagos
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-zinc-100">
                  {topProducts.map((item, idx) => (
                    <div key={`top-${item.productId ?? 'p'}-${idx}`} className="py-2 sm:py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] text-zinc-500">
                          0{idx + 1}. {item.category}
                        </p>
                        <p className="text-xs sm:text-sm font-medium text-zinc-950 truncate">
                          {item.productName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-zinc-950 whitespace-nowrap">
                          {formatBRL(item.revenue)}
                        </p>
                        <p className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
                          {item.unitsSold} un.
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </FadeInItem>

          {/* Recent Sales Table (Desktop) + Compact Cards (Mobile) */}
          <FadeInItem delay={0.18}>
            <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                    Últimos Pedidos e Vendas
                  </h2>
                  <p className="text-[11px] sm:text-xs text-zinc-500 truncate">
                    Histórico de vendas e pedidos registrados
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateOrders('all')}
                  className="text-[11px] sm:text-xs font-semibold text-zinc-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ver todas ({metrics?.totalRegisteredSalesCount ?? 0})
                </button>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-zinc-100">
                {recentOrders.map((order, idx) => (
                  <div
                    key={`recent-mob-${order.id}-${idx}`}
                    onClick={() => onNavigateOrders('all')}
                    className="p-3.5 space-y-1 active:bg-zinc-50 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 truncate">
                          {order.customerName}
                        </p>
                        <p className="text-[10px] font-mono text-zinc-400">
                          {formatDateBR(order.saleDate || order.createdAt)} · #{order.orderCode}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap shrink-0">
                        {formatBRL(order.totalAmount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 truncate">
                      {order.itemsSummary || `${(order.items ?? []).length} item(ns)`}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                      <span className="text-zinc-500 truncate">
                        {order.paymentMethod}
                        {order.remainingAmount > 0 && (
                          <span className="ml-1 text-amber-700 font-medium">
                            (Resta {formatBRL(order.remainingAmount)})
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-medium shrink-0 ${
                          order.paymentStatus === 'pago'
                            ? 'text-emerald-700'
                            : order.paymentStatus === 'parcial'
                              ? 'text-amber-700'
                              : order.status === 'cancelado'
                                ? 'text-red-700'
                                : 'text-zinc-700'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[order.status] || order.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                      <th className="py-3 px-6">Data</th>
                      <th className="py-3 px-4">Cliente</th>
                      <th className="py-3 px-4">Peças</th>
                      <th className="py-3 px-4">Pagamento</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-sm">
                    {recentOrders.map((order, idx) => (
                      <tr
                        key={`recent-${order.id}-${idx}`}
                        onClick={() => onNavigateOrders('all')}
                        className="hover:bg-zinc-50 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-6 font-mono text-xs text-zinc-600 tabular-nums">
                          {formatDateBR(order.saleDate || order.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-zinc-950">{order.customerName}</p>
                          <p className="text-[11px] font-mono text-zinc-400">#{order.orderCode}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-zinc-600 max-w-xs truncate">
                          {order.itemsSummary || `${(order.items ?? []).length} item(ns)`}
                        </td>
                        <td className="py-3 px-4 text-xs text-zinc-600">
                          {order.paymentMethod}
                          {order.remainingAmount > 0 && (
                            <span className="ml-1.5 text-amber-700 font-medium">
                              (Resta {formatBRL(order.remainingAmount)})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium">
                          <span
                            className={
                              order.paymentStatus === 'pago'
                                ? 'text-emerald-700'
                                : order.paymentStatus === 'parcial'
                                  ? 'text-amber-700'
                                  : order.status === 'cancelado'
                                    ? 'text-red-700'
                                    : 'text-zinc-700'
                            }
                          >
                            {ORDER_STATUS_LABELS[order.status] || order.status}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-right font-mono tabular-nums font-medium text-zinc-950">
                          {formatBRL(order.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </FadeInItem>
        </>
      )}
    </div>
  );
}
