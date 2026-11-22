import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { ProductImage } from '../../components/ProductImage.tsx';
import {
  ModalTransition,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { calculateSuggestedPrice } from '../../lib/pricing.ts';
import { fetchCategoriesFromSupabase } from '../../services/categories.ts';
import { DEFAULT_STORE_CATEGORIES } from '../../services/storage.ts';
import type { ProductRecord } from '../../types/wh.ts';
import { formatBRL } from '../../utils/format.ts';

const PRESET_IMAGES = [
  {
    label: 'Prata 925 (Corrente & Sinete)',
    url: '/src/assets/images/product_prata_925_1795140075389.jpg',
  },
  {
    label: 'Prata 925 (Alianças & Solitário)',
    url: '/src/assets/images/product_alianca_prata_1795140073735.jpg',
  },
  {
    label: 'Banho Ouro 18k (Pulseira & Argolas)',
    url: '/src/assets/images/product_ouro_18k_1795140074737.jpg',
  },
  {
    label: 'Relógio Cronógrafo Obsidian',
    url: '/src/assets/images/product_relogio_classico_1795140075491.jpg',
  },
];

export function ProductsView() {
  const { apiFetch } = useAuth();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [supabaseCategories, setSupabaseCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Prata 925');
  const [customVitrineCategoryMode, setCustomVitrineCategoryMode] = useState(false);
  const [stockCategory, setStockCategory] = useState('Colares');
  const [customStockCategoryMode, setCustomStockCategoryMode] = useState(false);
  const [warrantyCode, setWarrantyCode] = useState('');
  const [imageUrl, setImageUrl] = useState(PRESET_IMAGES[0].url);
  const [costPrice, setCostPrice] = useState('');
  const [suggestedPrice, setSuggestedPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [stockQty, setStockQty] = useState('1');
  const [minStock, setMinStock] = useState('1');
  const [inCatalog, setInCatalog] = useState(true);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, sbCats] = await Promise.all([
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products'),
        fetchCategoriesFromSupabase().catch(() => null),
      ]);
      setProducts(data.products);
      if (sbCats) {
        setSupabaseCategories(sbCats);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar produtos.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleSyncCatalog = async () => {
    setSyncing(true);
    setError(null);
    try {
      const res = await apiFetch<{ products: ProductRecord[] }>(
        '/api/admin/products/sync-catalog',
        { method: 'POST' }
      );
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar catálogo.');
    } finally {
      setSyncing(false);
    }
  };

  const vitrineCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of DEFAULT_STORE_CATEGORIES) {
      map.set(c.toLowerCase(), c);
    }
    for (const c of supabaseCategories) {
      const trimmed = c.trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) map.set(trimmed.toLowerCase(), trimmed);
    }
    for (const p of products) {
      const trimmed = (p.category || '').trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) map.set(trimmed.toLowerCase(), trimmed);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [products, supabaseCategories]);

  const stockCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      const s = (p.stockCategory || p.category || '').trim();
      if (s && !map.has(s.toLowerCase())) map.set(s.toLowerCase(), s);
    }
    for (const v of vitrineCategories) {
      if (!map.has(v.toLowerCase())) map.set(v.toLowerCase(), v);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [products, vitrineCategories]);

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
      const sCat = (p.stockCategory || p.category).trim();
      if (categoryFilter === '__catalog__' && !p.inCatalog) return false;
      if (categoryFilter !== 'Todas' && categoryFilter !== '__catalog__' && sCat !== categoryFilter) {
        return false;
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          sCat.toLowerCase().includes(q) ||
          p.warrantyCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, search, categoryFilter]);

  const openNew = () => {
    setEditing(null);
    setSku('');
    setName('');
    setDescription('');
    setCategory(vitrineCategories[0] || 'Prata 925');
    setCustomVitrineCategoryMode(false);
    setStockCategory(stockCategories[0] || 'Prata 925');
    setCustomStockCategoryMode(false);
    setWarrantyCode('');
    setImageUrl(PRESET_IMAGES[0].url);
    setCostPrice('');
    setSuggestedPrice('');
    setSalePrice('');
    setStockQty('1');
    setMinStock('1');
    setInCatalog(true);
    setActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: ProductRecord) => {
    setEditing(p);
    setSku(p.sku);
    setName(p.name);
    setDescription(p.description);
    const catVal = p.category || vitrineCategories[0] || 'Prata 925';
    const sCatVal = p.stockCategory || p.category || stockCategories[0] || 'Prata 925';
    setCategory(catVal);
    setCustomVitrineCategoryMode(
      !vitrineCategories.some((c) => c.toLowerCase() === catVal.trim().toLowerCase())
    );
    setStockCategory(sCatVal);
    setCustomStockCategoryMode(
      !stockCategories.some((c) => c.toLowerCase() === sCatVal.trim().toLowerCase())
    );
    setWarrantyCode(p.warrantyCode || '');
    setImageUrl(p.imageUrl);
    setCostPrice(String(p.costPrice));
    const breakdown = calculateSuggestedPrice(p.costPrice);
    setSuggestedPrice(
      String(p.suggestedPrice > 0 ? p.suggestedPrice : breakdown.suggestedPrice)
    );
    setSalePrice(String(p.salePrice));
    setStockQty(String(p.stockQty));
    setMinStock(String(p.minStock));
    setInCatalog(p.inCatalog);
    setActive(p.active);
    setFormError(null);
    setModalOpen(true);
  };

  const pricingBreakdown = useMemo(
    () => calculateSuggestedPrice(Number(costPrice || 0)),
    [costPrice]
  );

  const handleCostChange = (rawCost: string) => {
    setCostPrice(rawCost);
    const numCost = Number(rawCost);
    if (Number.isFinite(numCost) && numCost > 0) {
      const calc = calculateSuggestedPrice(numCost);
      setSuggestedPrice(calc.suggestedPrice.toFixed(2));
      if (!editing && !salePrice) {
        setSalePrice(calc.suggestedPrice.toFixed(2));
      }
    } else {
      setSuggestedPrice('');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const numericCost = Number(costPrice);
      const calcSuggested = calculateSuggestedPrice(numericCost).suggestedPrice;
      const payload = {
        sku,
        name,
        description,
        category: category.trim(),
        stockCategory: stockCategory.trim() || category.trim(),
        warrantyCode,
        imageUrl,
        costPrice: numericCost,
        suggestedPrice: suggestedPrice ? Number(suggestedPrice) : calcSuggested,
        salePrice: Number(salePrice),
        minStock: Number(minStock),
        inCatalog,
        active,
      };
      if (editing) {
        await apiFetch(`/api/admin/products/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify({ ...payload, stockQty: Number(stockQty) }),
        });
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setSaving(true);
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      setModalOpen(false);
      await loadProducts();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao excluir produto.');
    } finally {
      setSaving(false);
    }
  };

  const previewCost = Number(costPrice || 0);
  const previewSale = Number(salePrice || 0);
  const previewMargin =
    previewSale > 0 ? (((previewSale - previewCost) / previewSale) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || syncing || saving} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Produtos, Custos &amp; Margens
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Tabela gerencial completa com preço sugerido automático (35% lucro + R$ 10,00 operacional + 5,1% taxa), preço final editável e categorias integradas.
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
            Sincronizar Supabase
          </button>

          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-lg bg-zinc-950 text-white text-[11px] sm:text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
            Novo Produto
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3">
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
          <option value="Todas">Todas Categorias ({products.length})</option>
          <option value="__catalog__">
            Vitrine Pública ({products.filter((p) => p.inCatalog).length})
          </option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={7} />
        ) : (
          <>
            {/* Mobile Compact Product Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {filteredProducts.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Nenhum produto encontrado para o filtro aplicado.
                </p>
              ) : (
                filteredProducts.map((p) => (
                  <div key={`mob-prod-${p.id}`} className="p-3.5 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <div className="w-11 h-11 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
                        <ProductImage
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-semibold text-zinc-950 leading-tight">
                                {p.name}
                              </p>
                              {p.inCatalog && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-400 text-[9px] font-semibold shrink-0">
                                  Vitrine
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                              {p.stockCategory || p.category} · {p.sku}
                            </p>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`text-[10px] font-mono font-semibold ${
                                p.stockQty <= 0 ? 'text-red-600' : 'text-zinc-700'
                              }`}
                            >
                              {p.stockQty} un.
                            </span>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-900 underline cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              Editar
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 bg-zinc-50 rounded-lg p-2 text-center">
                      <div>
                        <span className="block text-[9px] text-zinc-400">Custo</span>
                        <span className="text-[11px] font-mono tabular-nums text-zinc-600 truncate block">
                          {formatBRL(p.costPrice)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-zinc-400">Sugerido</span>
                        <span className="text-[11px] font-mono tabular-nums text-zinc-500 truncate block">
                          {formatBRL(p.suggestedPrice)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-zinc-400">Final</span>
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-zinc-950 truncate block">
                          {formatBRL(p.salePrice)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-zinc-400">Margem</span>
                        <span className="text-[11px] font-mono tabular-nums font-medium text-emerald-700 truncate block">
                          {p.marginPercent.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-6">Produto</th>
                    <th className="py-3 px-4">Categoria</th>
                    <th className="py-3 px-4 text-right">Custo</th>
                    <th className="py-3 px-4 text-right">Sugerido</th>
                    <th className="py-3 px-4 text-right">Final</th>
                    <th className="py-3 px-4 text-right">Lucro / Margem</th>
                    <th className="py-3 px-4 text-right">Est.</th>
                    <th className="py-3 px-6 text-right">Editar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50 transition-colors">
                      <td className="py-3 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
                            <ProductImage
                              src={p.imageUrl}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium text-zinc-950 truncate">{p.name}</p>
                              {p.inCatalog && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-400 text-[10px] font-semibold">
                                  Vitrine
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-zinc-500">
                              {p.sku}
                              {p.warrantyCode ? ` · ${p.warrantyCode}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-600">
                        <p className="font-medium text-zinc-800">{p.stockCategory || p.category}</p>
                        {p.category !== p.stockCategory && (
                          <p className="text-[11px] text-zinc-400">{p.category}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600">
                        {formatBRL(p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-500">
                        {formatBRL(p.suggestedPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-zinc-950">
                        {formatBRL(p.salePrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        <span>{formatBRL(p.unitProfit)}</span>
                        <span className="block text-[11px]">{p.marginPercent.toFixed(1)}%</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span className={p.stockQty <= 0 ? 'text-red-600 font-semibold' : ''}>
                          {p.stockQty} un.
                        </span>
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Product Form Modal */}
      <ModalTransition
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={handleSave}
          className="bg-white rounded-xl w-full max-h-[90vh] overflow-y-auto border border-zinc-200 p-4 sm:p-6 space-y-4 sm:space-y-5"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
            <h2 className="text-base sm:text-lg font-semibold text-zinc-950">
              {editing ? 'Editar Produto' : 'Cadastrar Novo Produto'}
            </h2>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Nome da Peça *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Cód. Garantia</label>
              <input
                type="text"
                value={warrantyCode}
                onChange={(e) => setWarrantyCode(e.target.value)}
                placeholder="Ex: C-925-01"
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-700">
                  Categoria Vitrine *
                </label>
                {customVitrineCategoryMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomVitrineCategoryMode(false);
                      setCategory(vitrineCategories[0] || 'Prata 925');
                    }}
                    className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                  >
                    Usar lista
                  </button>
                )}
              </div>
              {!customVitrineCategoryMode ? (
                <select
                  required
                  value={
                    vitrineCategories.find(
                      (c) => c.toLowerCase() === category.trim().toLowerCase()
                    ) || category
                  }
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomVitrineCategoryMode(true);
                      setCategory('');
                    } else {
                      setCategory(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
                >
                  {vitrineCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Outra categoria...</option>
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Nova categoria Vitrine"
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-700">
                  Categoria Estoque *
                </label>
                {customStockCategoryMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomStockCategoryMode(false);
                      setStockCategory(stockCategories[0] || 'Prata 925');
                    }}
                    className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                  >
                    Usar lista
                  </button>
                )}
              </div>
              {!customStockCategoryMode ? (
                <select
                  required
                  value={
                    stockCategories.find(
                      (c) => c.toLowerCase() === stockCategory.trim().toLowerCase()
                    ) || stockCategory
                  }
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomStockCategoryMode(true);
                      setStockCategory('');
                    } else {
                      setStockCategory(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
                >
                  {stockCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Outra categoria...</option>
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={stockCategory}
                  onChange={(e) => setStockCategory(e.target.value)}
                  placeholder="Nova categoria Estoque"
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">SKU</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">URL da Imagem</label>
            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">Descrição</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Preço Custo (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={costPrice}
                onChange={(e) => handleCostChange(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-700">Sugerido (R$)</label>
                {pricingBreakdown.suggestedPrice > 0 && (
                  <button
                    type="button"
                    onClick={() => setSalePrice(pricingBreakdown.suggestedPrice.toFixed(2))}
                    className="text-[10px] font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    Usar no final
                  </button>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                readOnly
                value={suggestedPrice}
                placeholder="Automático"
                className="w-full px-3 py-2 text-sm font-mono bg-zinc-50 text-zinc-700 border border-zinc-200 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Preço Final (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg focus:border-zinc-950"
              />
            </div>

            {!editing ? (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Estoque Inicial</label>
                <input
                  type="number"
                  min="0"
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Estoque Mínimo</label>
                <input
                  type="number"
                  min="0"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              </div>
            )}
          </div>

          {pricingBreakdown.suggestedPrice > 0 && (
            <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 text-[11px] text-zinc-700 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900">
                <Calculator className="h-3.5 w-3.5 text-amber-700" />
                Regra Sugerida: (Custo {formatBRL(pricingBreakdown.costPrice)} + R$ 10,00 op.) × 1,35 ÷ (1 - 5,1% taxa)
              </span>
              <span className="font-mono font-semibold text-zinc-950">
                Sugerido: {formatBRL(pricingBreakdown.suggestedPrice)} (taxa est. {formatBRL(pricingBreakdown.feeAmount)})
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs">
            <span className="text-zinc-600">
              Margem bruta:{' '}
              <strong className="font-mono text-emerald-700">{previewMargin}%</strong> (
              {formatBRL(previewSale - previewCost)})
            </span>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 font-medium text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inCatalog}
                  onChange={(e) => setInCatalog(e.target.checked)}
                />
                Sincronizado Vitrine
              </label>
              <label className="flex items-center gap-2 font-medium text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                Ativo
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {editing ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleDelete(editing.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Salvando...' : 'Salvar Produto'}
              </button>
            </div>
          </div>
        </form>
      </ModalTransition>
    </div>
  );
}
