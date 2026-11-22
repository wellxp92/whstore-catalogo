import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, RefreshCw, Search, X } from 'lucide-react';
import {
  ModalTransition,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { ProductRecord, StockMovementRecord } from '../../types/wh.ts';
import { formatBRL, formatDateTimeBR } from '../../utils/format.ts';

const MOVEMENT_LABELS: Record<string, string> = {
  entrada: 'Entrada Manual',
  saida: 'Saída Manual',
  venda_confirmada: 'Baixa por Venda',
  estorno: 'Estorno de Cancelamento',
};

export function StockView() {
  const { apiFetch } = useAuth();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'last_one' | 'out'>('all');

  // Movement modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [productId, setProductId] = useState<number>(0);
  const [type, setType] = useState<'entrada' | 'saida'>('entrada');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, movRes] = await Promise.all([
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products'),
        apiFetch<{ movements: StockMovementRecord[] }>('/api/admin/stock/movements'),
      ]);
      setProducts(prodRes.products);
      setMovements(movRes.movements);
      if (prodRes.products[0] && productId === 0) {
        setProductId(prodRes.products[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar estoque.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, productId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSyncCatalog = async () => {
    setSyncing(true);
    setSyncMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{
        importedFromSupabase: number;
        products: ProductRecord[];
      }>('/api/admin/products/sync-catalog', { method: 'POST' });
      setProducts(res.products);
      setSyncMessage(
        `${res.importedFromSupabase} peças da vitrine Supabase sincronizadas no estoque.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar catálogo.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/admin/stock/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          type,
          quantity: Number(quantity),
          reason,
        }),
      });
      setAdjustOpen(false);
      setReason('');
      setQuantity('1');
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao registrar movimentação.');
    } finally {
      setSubmitting(false);
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      set.add((p.stockCategory || p.category).trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const cat = (p.stockCategory || p.category).trim();
      if (categoryFilter === '__catalog__' && !p.inCatalog) return false;
      if (categoryFilter !== 'Todas' && categoryFilter !== '__catalog__' && cat !== categoryFilter) {
        return false;
      }
      if (stockFilter === 'available' && p.stockQty <= 1) return false;
      if (stockFilter === 'last_one' && p.stockQty !== 1) return false;
      if (stockFilter === 'out' && p.stockQty > 0) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          p.warrantyCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, search, categoryFilter, stockFilter]);

  const totalUnits = products.reduce((acc, p) => acc + p.stockQty, 0);
  const totalCostValuation = products.reduce((acc, p) => acc + p.stockQty * p.costPrice, 0);
  const lastOneCount = products.filter((p) => p.stockQty === 1).length;
  const outCount = products.filter((p) => p.stockQty <= 0).length;

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || syncing || submitting} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Controle de Estoque por Categoria
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Todas as peças do catálogo Supabase e do inventário físico organizadas com custo, vendas e saldo em estoque.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncCatalog}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-[11px] sm:text-xs font-semibold hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-amber-600 ${syncing ? 'animate-spin' : ''}`} />
            Sincronizar Vitrine
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              if (products[0] && !productId) setProductId(products[0].id);
              setAdjustOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-lg bg-zinc-950 text-white text-[11px] sm:text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowDownUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
            Movimentar Estoque
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-0.5 sm:space-y-1">
          <p className="text-[11px] sm:text-xs text-zinc-500">Peças em Estoque</p>
          <p className="text-base sm:text-2xl font-semibold text-zinc-950 font-mono tabular-nums truncate">
            {totalUnits} un.
          </p>
          <p className="text-[10px] sm:text-[11px] text-zinc-400">{products.length} SKUs cadastrados</p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-0.5 sm:space-y-1">
          <p className="text-[11px] sm:text-xs text-zinc-500">Capital em Estoque</p>
          <p className="text-base sm:text-2xl font-semibold text-zinc-950 font-mono tabular-nums truncate">
            {formatBRL(totalCostValuation)}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-0.5 sm:space-y-1">
          <p className="text-[11px] sm:text-xs text-zinc-500">Última Unidade (1 un.)</p>
          <p className="text-base sm:text-2xl font-semibold text-amber-700 font-mono tabular-nums truncate">
            {lastOneCount} item(ns)
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-0.5 sm:space-y-1">
          <p className="text-[11px] sm:text-xs text-zinc-500">Esgotados (0 un.)</p>
          <p className="text-base sm:text-2xl font-semibold text-red-700 font-mono tabular-nums truncate">
            {outCount} item(ns)
          </p>
        </div>
      </div>

      {syncMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
          {syncMessage}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar produto, código SKU ou garantia..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg font-medium"
        >
          <option value="Todas">Todas as Categorias ({products.length})</option>
          <option value="__catalog__">Somente Vitrine Pública Supabase</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={stockFilter}
          onChange={(e) =>
            setStockFilter(e.target.value as 'all' | 'available' | 'last_one' | 'out')
          }
          className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg font-medium"
        >
          <option value="all">Todas Situações</option>
          <option value="available">Em Estoque (&gt; 1 un.)</option>
          <option value="last_one">Última Unidade (1 un.)</option>
          <option value="out">Esgotados (0 un.)</option>
        </select>
      </div>

      {/* Current Stock Table */}
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
            Posição Atual ({filteredProducts.length} itens)
          </h2>
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : (
          <>
            {/* Mobile Compact Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {filteredProducts.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Nenhum item encontrado para os filtros aplicados.
                </p>
              ) : (
                filteredProducts.map((p) => {
                  const statusLabel =
                    p.stockQty <= 0
                      ? 'Esgotado'
                      : p.stockQty === 1
                        ? 'Última un.'
                        : 'Em estoque';
                  return (
                    <div key={`mob-stock-${p.id}`} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-zinc-950 leading-tight">
                              {p.name}
                            </span>
                            {p.inCatalog && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-400 text-[9px] font-semibold shrink-0">
                                Vitrine
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">
                            {p.stockCategory || p.category} · {p.sku}
                            {p.warrantyCode ? ` · ${p.warrantyCode}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`text-[10px] font-semibold ${
                              p.stockQty <= 0
                                ? 'text-red-700'
                                : p.stockQty === 1
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {statusLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setProductId(p.id);
                              setType('entrada');
                              setFormError(null);
                              setAdjustOpen(true);
                            }}
                            className="text-[11px] font-semibold text-zinc-900 underline cursor-pointer"
                          >
                            Ajustar
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 bg-zinc-50 rounded-lg p-2 text-center">
                        <div>
                          <span className="block text-[9px] text-zinc-400">Comp.</span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-600">
                            {p.purchasedQty}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] text-zinc-400">Vend.</span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-600">
                            {p.soldQty}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] text-zinc-400">Disp.</span>
                          <span className="text-[11px] font-mono tabular-nums font-semibold text-zinc-950">
                            {p.stockQty}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] text-zinc-400">Custo Est.</span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-700 truncate block">
                            {formatBRL(p.stockQty * p.costPrice)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-6">Produto / Garantia</th>
                    <th className="py-3 px-4">Categoria</th>
                    <th className="py-3 px-4 text-right">Comprado</th>
                    <th className="py-3 px-4 text-right">Vendido</th>
                    <th className="py-3 px-4 text-right">Disponível</th>
                    <th className="py-3 px-4 text-right">Custo Est.</th>
                    <th className="py-3 px-4">Situação</th>
                    <th className="py-3 px-6 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-zinc-500">
                        Nenhum item encontrado para os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const statusLabel =
                        p.stockQty <= 0
                          ? 'Esgotado'
                          : p.stockQty === 1
                            ? 'Última un.'
                            : 'Em estoque';
                      return (
                        <tr key={p.id} className="hover:bg-zinc-50">
                          <td className="py-3 px-6">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-zinc-950">{p.name}</span>
                              {p.inCatalog && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-400 text-[10px] font-semibold">
                                  Vitrine
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-zinc-400">
                              {p.sku}
                              {p.warrantyCode ? ` · Garantia ${p.warrantyCode}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-zinc-600">
                            {p.stockCategory || p.category}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-500">
                            {p.purchasedQty}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600">
                            {p.soldQty}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-zinc-950">
                            {p.stockQty}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700">
                            {formatBRL(p.stockQty * p.costPrice)}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium">
                            <span
                              className={
                                p.stockQty <= 0
                                  ? 'text-red-700'
                                  : p.stockQty === 1
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                              }
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-3 px-6 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setProductId(p.id);
                                setType('entrada');
                                setFormError(null);
                                setAdjustOpen(true);
                              }}
                              className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
                            >
                              Ajustar
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Movements History */}
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200">
          <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
            Histórico de Movimentações
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-zinc-100">
          {movements.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              Nenhuma movimentação registrada.
            </p>
          ) : (
            movements.map((m) => {
              const isAdd = m.type === 'entrada' || m.type === 'estorno';
              return (
                <div key={`mob-mov-${m.id}`} className="p-3.5 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-950 leading-tight">
                      {m.productName}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold shrink-0">
                      {isAdd ? `+${m.quantity}` : `-${m.quantity}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={isAdd ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                      {MOVEMENT_LABELS[m.type] || m.type}
                    </span>
                    <span className="font-mono text-zinc-500 tabular-nums">
                      {m.previousStock} → {m.newStock}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span className="truncate pr-2">{m.reason}</span>
                    <span className="font-mono shrink-0">{formatDateTimeBR(m.createdAt)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                <th className="py-3 px-6">Data</th>
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4 text-right">Qtd</th>
                <th className="py-3 px-4 text-right">Saldo (Ant → Novo)</th>
                <th className="py-3 px-4">Motivo</th>
                <th className="py-3 px-6">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-sm">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-zinc-500">
                    Nenhuma movimentação registrada.
                  </td>
                </tr>
              ) : (
                movements.map((m) => {
                  const isAdd = m.type === 'entrada' || m.type === 'estorno';
                  return (
                    <tr key={m.id} className="hover:bg-zinc-50">
                      <td className="py-3 px-6 font-mono text-xs text-zinc-500 tabular-nums">
                        {formatDateTimeBR(m.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-medium text-zinc-950">{m.productName}</td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span className={isAdd ? 'text-emerald-700' : 'text-amber-700'}>
                          {MOVEMENT_LABELS[m.type] || m.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {isAdd ? `+${m.quantity}` : `-${m.quantity}`}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-zinc-600 tabular-nums">
                        {m.previousStock} → {m.newStock}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-600">{m.reason}</td>
                      <td className="py-3 px-6 text-xs text-zinc-500">{m.createdByEmail}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock Modal */}
      <ModalTransition
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={handleAdjust}
          className="bg-white rounded-xl w-full border border-zinc-200 p-4 sm:p-6 space-y-4 sm:space-y-5"
        >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
              <h2 className="text-base font-semibold text-zinc-950">Registrar Movimentação</h2>
              <button
                type="button"
                onClick={() => setAdjustOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Produto</label>
              <select
                value={productId}
                onChange={(e) => setProductId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Atual: {p.stockQty})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Tipo</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as 'entrada' | 'saida')}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
                >
                  <option value="entrada">Entrada (+)</option>
                  <option value="saida">Saída (-)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Quantidade</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Motivo *</label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex: Reposição de fornecedor / Ajuste de inventário"
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Registrando...' : 'Confirmar Movimentação'}
            </button>
          </form>
      </ModalTransition>
    </div>
  );
}
