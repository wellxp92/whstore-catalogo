import { useCallback, useEffect, useState } from 'react';
import { Database, Download } from 'lucide-react';
import {
  ReportsSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type {
  FinancialEntryRecord,
  InvestmentRecord,
  OrderRecord,
  ProductRecord,
  StockMovementRecord,
} from '../../types/wh.ts';
import {
  downloadCSV,
  downloadExcelWorkbook,
  downloadJSON,
  formatBRL,
  formatDateBR,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../utils/format.ts';

interface ReportsResponse {
  periodSummary: {
    paidOrdersCount: number;
    totalIntentsCount: number;
    totalRevenue: number;
    totalCost: number;
    grossProfit: number;
    averageTicket: number;
  };
  topProducts: Array<{
    productId: number;
    productName: string;
    category: string;
    unitsSold: number;
    revenue: number;
    cost: number;
  }>;
  productMargins: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    costPrice: number;
    salePrice: number;
    unitProfit: number;
    marginPercent: number;
    unitsSold: number;
    totalRevenue: number;
  }>;
  categoryPerformance: Array<{
    category: string;
    unitsSold: number;
    revenue: number;
    cost: number;
    profit: number;
  }>;
  paidOrders: OrderRecord[];
}

interface FullExportResponse {
  exportedAt: string;
  storeSettings: {
    storeName: string;
    whatsappNumber: string;
    bankBalance: number;
    cashBalance: number;
  };
  summary: {
    productsCount: number;
    totalUnitsInStock: number;
    stockCostTotal: number;
    stockSaleTotal: number;
    registeredSalesCount: number;
    totalRevenue: number;
    totalProfit: number;
    openReceivables: number;
    customersCount: number;
    totalInvested: number;
  };
  products: ProductRecord[];
  stockMovements: StockMovementRecord[];
  orders: OrderRecord[];
  customers: Array<{
    id: number;
    name: string;
    phone: string;
    preferences: string;
    notes: string;
    ordersCount: number;
    paidOrdersCount: number;
    totalSpent: number;
    pendingBalance: number;
    lastPurchaseAt: string | null;
    createdAt: string;
  }>;
  financialEntries: FinancialEntryRecord[];
  investments: InvestmentRecord[];
}

const PRESET_RANGES = [
  { label: 'Tudo 2026', start: '2026-08-01', end: '2026-12-31' },
  { label: 'Dez/26', start: '2026-12-01', end: '2026-12-31' },
  { label: 'Nov/26', start: '2026-11-01', end: '2026-11-30' },
  { label: 'Out/26', start: '2026-10-01', end: '2026-10-31' },
  { label: 'Set/26', start: '2026-09-01', end: '2026-09-30' },
  { label: 'Ago/26', start: '2026-08-01', end: '2026-08-31' },
];

export function ReportsView() {
  const { apiFetch } = useAuth();
  const [startDate, setStartDate] = useState('2026-08-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingFull, setExportingFull] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ReportsResponse>(
        `/api/admin/reports?start=${startDate}&end=${endDate}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar relatórios.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, startDate, endDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportSalesCSV = () => {
    if (!data) return;
    downloadCSV(
      `wh-store-vendas-${startDate}-a-${endDate}.csv`,
      ['Data', 'Código', 'Cliente', 'Peças', 'Garantia', 'Pagamento', 'Total', 'Custo', 'Lucro Est.'],
      data.paidOrders.map((o) => [
        formatDateBR(o.saleDate || o.createdAt),
        o.orderCode,
        o.customerName,
        o.itemsSummary,
        o.warrantyCodes,
        o.paymentMethod,
        o.totalAmount.toFixed(2),
        o.totalCost.toFixed(2),
        o.estimatedProfit.toFixed(2),
      ])
    );
  };

  const handleExportMarginsCSV = () => {
    if (!data) return;
    downloadCSV(
      `wh-store-margens-${startDate}-a-${endDate}.csv`,
      ['SKU', 'Produto', 'Categoria', 'Custo', 'Venda', 'Lucro Unitário', 'Margem %', 'Unidades Vendidas', 'Receita'],
      data.productMargins.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.costPrice.toFixed(2),
        p.salePrice.toFixed(2),
        p.unitProfit.toFixed(2),
        `${p.marginPercent}%`,
        p.unitsSold,
        p.totalRevenue.toFixed(2),
      ])
    );
  };

  const handleExportFullSystem = async (format: 'excel' | 'json') => {
    setExportingFull(true);
    setError(null);
    try {
      const full = await apiFetch<FullExportResponse>('/api/admin/reports/full-export');
      const stamp = new Date().toISOString().slice(0, 10);

      if (format === 'json') {
        downloadJSON(`wh-store-backup-completo-${stamp}.json`, full);
        return;
      }

      downloadExcelWorkbook(`wh-store-sistema-completo-${stamp}.xls`, [
        {
          name: 'Resumo Geral',
          headers: ['Indicador', 'Valor'],
          rows: [
            ['Loja', full.storeSettings.storeName],
            ['Data da Exportação', formatDateBR(full.exportedAt)],
            ['Valor em Conta (Pix)', Number(full.storeSettings.bankBalance.toFixed(2))],
            ['Dinheiro em Espécie', Number(full.storeSettings.cashBalance.toFixed(2))],
            [
              'Saldo Total (Pix + Espécie)',
              Number((full.storeSettings.bankBalance + full.storeSettings.cashBalance).toFixed(2)),
            ],
            ['Contas a Receber (Fiado/Aberto)', Number(full.summary.openReceivables.toFixed(2))],
            ['Vendas Registradas', full.summary.registeredSalesCount],
            ['Faturamento Total', Number(full.summary.totalRevenue.toFixed(2))],
            ['Lucro Estimado Total', Number(full.summary.totalProfit.toFixed(2))],
            ['SKUs Cadastrados', full.summary.productsCount],
            ['Unidades em Estoque', full.summary.totalUnitsInStock],
            ['Capital em Estoque (Custo)', Number(full.summary.stockCostTotal.toFixed(2))],
            ['Potencial em Estoque (Venda)', Number(full.summary.stockSaleTotal.toFixed(2))],
            ['Clientes Cadastrados', full.summary.customersCount],
            ['Total Investido', Number(full.summary.totalInvested.toFixed(2))],
          ],
        },
        {
          name: 'Vendas e Pedidos',
          headers: [
            'Código',
            'Data',
            'Cliente',
            'Telefone',
            'Peças',
            'Status Pedido',
            'Status Pagamento',
            'Forma Pagamento',
            'Subtotal',
            'Desconto',
            'Frete',
            'Total',
            'Pago Líquido',
            'Restante Fiado',
            'Custo',
            'Lucro Est.',
            'Estoque Baixado',
          ],
          rows: full.orders.map((o) => [
            o.orderCode,
            formatDateBR(o.saleDate || o.createdAt),
            o.customerName,
            o.customerPhone,
            o.itemsSummary,
            ORDER_STATUS_LABELS[o.status] || o.status,
            PAYMENT_STATUS_LABELS[o.paymentStatus] || o.paymentStatus,
            o.paymentMethod,
            Number(o.subtotal.toFixed(2)),
            Number(o.discount.toFixed(2)),
            Number(o.shippingCost.toFixed(2)),
            Number(o.totalAmount.toFixed(2)),
            Number(o.paidAmount.toFixed(2)),
            Number(o.remainingAmount.toFixed(2)),
            Number(o.totalCost.toFixed(2)),
            Number(o.estimatedProfit.toFixed(2)),
            o.stockDeducted ? 'Sim' : 'Não',
          ]),
        },
        {
          name: 'Estoque e Produtos',
          headers: [
            'SKU',
            'Nome',
            'Categoria Vitrine',
            'Categoria Estoque',
            'Garantia',
            'Custo',
            'Preço Sugerido',
            'Preço Venda',
            'Lucro Unitário',
            'Margem %',
            'Comprados',
            'Vendidos',
            'Disponível',
            'Na Vitrine',
            'Ativo',
          ],
          rows: full.products.map((p) => [
            p.sku,
            p.name,
            p.category,
            p.stockCategory || p.category,
            p.warrantyCode,
            Number(p.costPrice.toFixed(2)),
            Number(p.suggestedPrice.toFixed(2)),
            Number(p.salePrice.toFixed(2)),
            Number(p.unitProfit.toFixed(2)),
            Number(p.marginPercent.toFixed(1)),
            p.purchasedQty,
            p.soldQty,
            p.stockQty,
            p.inCatalog ? 'Sim' : 'Não',
            p.active ? 'Sim' : 'Não',
          ]),
        },
        {
          name: 'Clientes',
          headers: [
            'Nome',
            'WhatsApp',
            'Compras',
            'Compras Pagas',
            'Total Gasto',
            'Saldo Fiado em Aberto',
            'Última Compra',
            'Preferências',
            'Observações',
          ],
          rows: full.customers.map((c) => [
            c.name,
            c.phone,
            c.ordersCount,
            c.paidOrdersCount,
            Number(c.totalSpent.toFixed(2)),
            Number(c.pendingBalance.toFixed(2)),
            c.lastPurchaseAt ? formatDateBR(c.lastPurchaseAt) : '—',
            c.preferences,
            c.notes,
          ]),
        },
        {
          name: 'Financeiro',
          headers: ['Data / Venc.', 'Tipo', 'Categoria', 'Descrição', 'Pagamento', 'Situação', 'Valor', 'Custo CMV'],
          rows: full.financialEntries.map((f) => [
            formatDateBR(f.dueDate || f.createdAt),
            f.type,
            f.category,
            f.description,
            f.paymentMethod,
            f.status,
            Number(f.amount.toFixed(2)),
            Number(f.costAmount.toFixed(2)),
          ]),
        },
        {
          name: 'Investimentos e Mov.',
          headers: [
            'Origem',
            'Data',
            'Fornecedor / Produto',
            'Descrição / Motivo',
            'Pagamento / Tipo',
            'Parcelas / Saldo',
            'Valor / Qtd',
          ],
          rows: [
            ...full.investments.map((inv) => [
              'Investimento',
              formatDateBR(inv.investmentDate),
              inv.supplier,
              inv.description,
              inv.paymentInfo,
              inv.installmentsPeriod || `${inv.installmentsCount}x`,
              Number(inv.totalAmount.toFixed(2)),
            ]),
            ...full.stockMovements.map((m) => [
              'Mov. Estoque',
              formatDateBR(m.createdAt),
              m.productName,
              m.reason,
              m.type,
              `${m.previousStock} -> ${m.newStock}`,
              m.quantity,
            ]),
          ],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar backup completo.');
    } finally {
      setExportingFull(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || exportingFull} />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Relatórios Gerenciais
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Vendas por período, desempenho por categoria de joias, margem por peça e exportação CSV.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto scrollbar-none max-w-full">
            {PRESET_RANGES.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  setStartDate(r.start);
                  setEndDate(r.end);
                }}
                className={`px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                  startDate === r.start && endDate === r.end
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 sm:py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
            />
            <span className="text-xs text-zinc-400">até</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 sm:py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportSalesCSV}
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-zinc-950 text-white text-[11px] sm:text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-amber-400" />
              Vendas CSV
            </button>
            <button
              type="button"
              onClick={handleExportMarginsCSV}
              disabled={!data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-[11px] sm:text-xs font-semibold hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Margens CSV
            </button>
            <button
              type="button"
              onClick={() => handleExportFullSystem('excel')}
              disabled={exportingFull}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-emerald-700 text-white text-[11px] sm:text-xs font-semibold hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" />
              {exportingFull ? 'Exportando...' : 'Sistema Completo Excel'}
            </button>
            <button
              type="button"
              onClick={() => handleExportFullSystem('json')}
              disabled={exportingFull}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-[11px] sm:text-xs font-semibold hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-zinc-700" />
              Backup JSON
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Row */}
      {loading && !data ? (
        <ReportsSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Vendas no Período</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {loading ? '—' : data?.periodSummary.paidOrdersCount ?? 0}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Faturamento</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {loading ? '—' : formatBRL(data?.periodSummary.totalRevenue ?? 0)}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Lucro Estimado</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-0.5 sm:mt-1 truncate">
                {loading ? '—' : formatBRL(data?.periodSummary.grossProfit ?? 0)}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Ticket Médio</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {loading ? '—' : formatBRL(data?.periodSummary.averageTicket ?? 0)}
              </p>
            </div>
          </div>

          {/* Category Performance */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                Desempenho por Categoria
              </h2>
            </div>

            {/* Mobile Category Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {!data || data.categoryPerformance.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Nenhuma venda no intervalo selecionado.
                </p>
              ) : (
                data.categoryPerformance.map((cat) => (
                  <div key={`mob-cat-${cat.category}`} className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-950">{cat.category}</span>
                      <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                        +{formatBRL(cat.profit)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] bg-zinc-50 rounded-lg p-2 text-center">
                      <div>
                        <span className="block text-[9px] text-zinc-400">Vendidos</span>
                        <span className="font-mono text-zinc-700 tabular-nums">{cat.unitsSold}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-zinc-400">Receita</span>
                        <span className="font-mono text-zinc-900 tabular-nums truncate block">
                          {formatBRL(cat.revenue)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-zinc-400">Custo</span>
                        <span className="font-mono text-zinc-500 tabular-nums truncate block">
                          {formatBRL(cat.cost)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-6">Categoria</th>
                    <th className="py-3 px-4 text-right">Unidades Vendidas</th>
                    <th className="py-3 px-4 text-right">Receita</th>
                    <th className="py-3 px-4 text-right">Custo</th>
                    <th className="py-3 px-6 text-right">Lucro Bruto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {!data || data.categoryPerformance.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-zinc-500">
                        Nenhuma venda no intervalo selecionado.
                      </td>
                    </tr>
                  ) : (
                    data.categoryPerformance.map((cat) => (
                      <tr key={cat.category} className="hover:bg-zinc-50">
                        <td className="py-3 px-6 font-medium text-zinc-950">{cat.category}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {cat.unitsSold}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatBRL(cat.revenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-500">
                          {formatBRL(cat.cost)}
                        </td>
                        <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {formatBRL(cat.profit)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Product Margin Table */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                Margem e Giro por Produto
              </h2>
            </div>

            {/* Mobile Margin Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {(data?.productMargins ?? []).map((p) => (
                <div key={`mob-margin-${p.id}`} className="p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-950 leading-tight">{p.name}</p>
                      <p className="text-[10px] text-zinc-400">{p.category}</p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-zinc-950 tabular-nums shrink-0">
                      {formatBRL(p.totalRevenue)}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 bg-zinc-50 rounded-lg p-2 text-center text-[11px]">
                    <div>
                      <span className="block text-[9px] text-zinc-400">Custo</span>
                      <span className="font-mono text-zinc-500 truncate block">
                        {formatBRL(p.costPrice)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-zinc-400">Venda</span>
                      <span className="font-mono text-zinc-900 truncate block">
                        {formatBRL(p.salePrice)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-zinc-400">Margem</span>
                      <span className="font-mono font-medium text-emerald-700">
                        {p.marginPercent.toFixed(0)}%
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-zinc-400">Vendidos</span>
                      <span className="font-mono text-zinc-700">{p.unitsSold}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-6">Produto</th>
                    <th className="py-3 px-4">Categoria</th>
                    <th className="py-3 px-4 text-right">Custo</th>
                    <th className="py-3 px-4 text-right">Venda</th>
                    <th className="py-3 px-4 text-right">Margem</th>
                    <th className="py-3 px-4 text-right">Vendidos</th>
                    <th className="py-3 px-6 text-right">Receita Estimada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {(data?.productMargins ?? []).map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50">
                      <td className="py-3 px-6 font-medium text-zinc-950">{p.name}</td>
                      <td className="py-3 px-4 text-xs text-zinc-500">{p.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-500">
                        {formatBRL(p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatBRL(p.salePrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                        {p.marginPercent.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{p.unitsSold}</td>
                      <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-zinc-950">
                        {formatBRL(p.totalRevenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
