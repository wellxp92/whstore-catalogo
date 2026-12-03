import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Calculator,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { ProductImage } from '../../components/ProductImage.tsx';
import {
  ModalTransition,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { calculateSuggestedPrice } from '../../lib/pricing.ts';
import { fetchCategoriesFromSupabase } from '../../services/categories.ts';
import { prepareOptimizedImageUrl, validateImageFile } from '../../services/mediaTools.ts';
import { DEFAULT_STORE_CATEGORIES } from '../../services/storage.ts';
import type { ProductRecord, StockMovementRecord } from '../../types/wh.ts';
import { formatBRL, formatDateTimeBR } from '../../utils/format.ts';

const MOVEMENT_LABELS: Record<string, string> = {
  entrada: 'Entrada Manual',
  saida: 'Saída Manual',
  esgotado: 'Marcado como Esgotado',
  venda_confirmada: 'Baixa por Venda',
  estorno: 'Estorno de Cancelamento',
};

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

export function StockView() {
  const { apiFetch } = useAuth();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [supabaseCategories, setSupabaseCategories] = useState<string[]>([]);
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
  const [type, setType] = useState<'entrada' | 'saida' | 'esgotar'>('entrada');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [markAsSold, setMarkAsSold] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Image Lightbox modal
  const [previewProduct, setPreviewProduct] = useState<ProductRecord | null>(null);

  // Product Form Modal (Novo / Editar Produto)
  const [productModalOpen, setProductModalOpen] = useState(false);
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
  const [uploadingImage, setUploadingImage] = useState(false);
  const [costPrice, setCostPrice] = useState('');
  const [suggestedPrice, setSuggestedPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [stockQty, setStockQty] = useState('1');
  const [minStock, setMinStock] = useState('1');
  const [inCatalog, setInCatalog] = useState(true);
  const [active, setActive] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productFormError, setProductFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, movRes, sbCats] = await Promise.all([
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products'),
        apiFetch<{ movements: StockMovementRecord[] }>('/api/admin/stock/movements'),
        fetchCategoriesFromSupabase().catch(() => null),
      ]);
      setProducts(prodRes.products);
      setMovements(movRes.movements);
      if (sbCats) {
        setSupabaseCategories(sbCats);
      }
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
        supabaseOutOfStockSynced?: number;
        products: ProductRecord[];
      }>('/api/admin/products/sync-catalog', { method: 'POST' });
      setProducts(res.products);
      const outSyncNote =
        res.supabaseOutOfStockSynced && res.supabaseOutOfStockSynced > 0
          ? ` · ${res.supabaseOutOfStockSynced} marcado(s) como Esgotado na vitrine.`
          : '';
      setSyncMessage(
        `${res.importedFromSupabase} peças da vitrine Supabase sincronizadas no estoque${outSyncNote}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar catálogo.');
    } finally {
      setSyncing(false);
    }
  };

  const selectedAdjustProduct = useMemo(
    () => products.find((p) => p.id === productId) || null,
    [products, productId]
  );

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSyncMessage(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        product: ProductRecord;
        vitrineSynced?: boolean;
      }>('/api/admin/stock/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          type,
          quantity: type === 'esgotar' ? selectedAdjustProduct?.stockQty ?? 0 : Number(quantity),
          reason,
          markAsSold: type === 'esgotar' ? markAsSold : undefined,
        }),
      });
      setAdjustOpen(false);
      setReason('');
      setQuantity('1');
      setMarkAsSold(true);
      if (type === 'esgotar') {
        setSyncMessage(
          res.vitrineSynced
            ? `"${res.product.name}" colocado como Esgotado e atualizado automaticamente na Vitrine.`
            : `"${res.product.name}" colocado como Esgotado (0 un.) no estoque.`
        );
      } else if (res.vitrineSynced) {
        setSyncMessage(
          `Estoque de "${res.product.name}" atualizado para ${res.product.stockQty} un. (Vitrine sincronizada automaticamente).`
        );
      }
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao registrar movimentação.');
    } finally {
      setSubmitting(false);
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

  const openNewProduct = () => {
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
    setProductFormError(null);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: ProductRecord) => {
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
    setProductFormError(null);
    setProductModalOpen(true);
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

  const handleLocalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setProductFormError(validation.error || 'Arquivo de imagem inválido.');
      return;
    }

    setUploadingImage(true);
    setProductFormError(null);
    try {
      const prefix = `stock_${editing?.sku || sku || 'novo'}`;
      const res = await prepareOptimizedImageUrl(file, prefix, 1400, 0.86);
      setImageUrl(res.imageUrl);
    } catch (err) {
      setProductFormError(
        err instanceof Error ? err.message : 'Não foi possível processar a imagem selecionada.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFormError(null);
    setSavingProduct(true);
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
      setProductModalOpen(false);
      await loadData();
    } catch (err) {
      setProductFormError(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    setSavingProduct(true);
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      setProductModalOpen(false);
      await loadData();
    } catch (err) {
      setProductFormError(err instanceof Error ? err.message : 'Erro ao excluir produto.');
    } finally {
      setSavingProduct(false);
    }
  };

  const previewCost = Number(costPrice || 0);
  const previewSale = Number(salePrice || 0);
  const previewMargin =
    previewSale > 0 ? (((previewSale - previewCost) / previewSale) * 100).toFixed(1) : '0.0';

  const totalUnits = products.reduce((acc, p) => acc + p.stockQty, 0);
  const totalCostValuation = products.reduce((acc, p) => acc + p.stockQty * p.costPrice, 0);
  const lastOneCount = products.filter((p) => p.stockQty === 1).length;
  const outCount = products.filter((p) => p.stockQty <= 0).length;

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || syncing || submitting || savingProduct} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Estoque &amp; Produtos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Todas as peças do catálogo Supabase e do inventário físico com preço final, lucro/margem, fotos e saldo em estoque.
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
            onClick={openNewProduct}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-lg bg-zinc-950 text-white text-[11px] sm:text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
            Novo Produto
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              if (products[0] && !productId) setProductId(products[0].id);
              setAdjustOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-[11px] sm:text-xs font-semibold hover:bg-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-amber-600" />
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
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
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
                    <div key={`mob-stock-${p.id}`} className="p-3.5 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewProduct(p)}
                          className="relative group w-12 h-12 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0 cursor-zoom-in"
                          title="Clique para ampliar a imagem"
                        >
                          <ProductImage
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition-colors">
                            <ZoomIn className="h-3.5 w-3.5 text-white opacity-0 group-hover:opacity-100" />
                          </span>
                        </button>

                        <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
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
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-zinc-700 underline cursor-pointer"
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                Editar
                              </button>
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
                        </div>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5 bg-zinc-50 rounded-lg p-2 text-center">
                        <div>
                          <span className="block text-[9px] text-zinc-400">Final</span>
                          <span className="text-[11px] font-mono tabular-nums font-semibold text-zinc-950 truncate block">
                            {formatBRL(p.salePrice)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] text-zinc-400">Lucro</span>
                          <span className="text-[11px] font-mono tabular-nums font-medium text-emerald-700 truncate block">
                            {p.marginPercent.toFixed(0)}%
                          </span>
                        </div>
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
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table (scroll natural estilo planilha sem setinhas ou barra fixa extra) */}
            <div className="hidden md:block max-h-[72vh] overflow-auto wh-h-scroll">
              <table className="w-full min-w-[960px] text-left border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-4">Produto / Garantia</th>
                    <th className="py-3 px-3">Categoria</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Preço Final</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Lucro / Margem</th>
                    <th className="py-3 px-2.5 text-right">Comp.</th>
                    <th className="py-3 px-2.5 text-right">Vend.</th>
                    <th className="py-3 px-2.5 text-right">Disp.</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Custo Est.</th>
                    <th className="py-3 px-3">Situação</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-xs text-zinc-500">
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
                        <tr key={p.id} className="hover:bg-zinc-50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setPreviewProduct(p)}
                                className="relative group w-10 h-10 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0 cursor-zoom-in"
                                title="Clique para ampliar a foto"
                              >
                                <ProductImage
                                  src={p.imageUrl}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center transition-colors">
                                  <ZoomIn className="h-3.5 w-3.5 text-white opacity-0 group-hover:opacity-100" />
                                </span>
                              </button>

                              <div className="min-w-0 max-w-[230px]">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium text-zinc-950 truncate">{p.name}</span>
                                  {p.inCatalog && (
                                    <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-amber-400 text-[10px] font-semibold shrink-0">
                                      Vitrine
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-mono text-zinc-400 truncate">
                                  {p.sku}
                                  {p.warrantyCode ? ` · Garantia ${p.warrantyCode}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-zinc-600">
                            {p.stockCategory || p.category}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-zinc-950 whitespace-nowrap">
                            {formatBRL(p.salePrice)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium whitespace-nowrap">
                            <span>{formatBRL(p.unitProfit)}</span>
                            <span className="block text-[11px]">{p.marginPercent.toFixed(1)}%</span>
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono tabular-nums text-zinc-500">
                            {p.purchasedQty}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono tabular-nums text-zinc-600">
                            {p.soldQty}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-zinc-950">
                            {p.stockQty}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                            {formatBRL(p.stockQty * p.costPrice)}
                          </td>
                          <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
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
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </button>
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
                            </div>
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
              const isOut = m.type === 'esgotado';
              return (
                <div key={`mob-mov-${m.id}`} className="p-3.5 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-950 leading-tight">
                      {m.productName}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold shrink-0">
                      {isAdd ? `+${m.quantity}` : isOut && m.quantity === 0 ? '0 un.' : `-${m.quantity}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={
                        isAdd
                          ? 'text-emerald-700 font-medium'
                          : isOut
                            ? 'text-red-700 font-medium'
                            : 'text-amber-700 font-medium'
                      }
                    >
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
                  const isOut = m.type === 'esgotado';
                  return (
                    <tr key={m.id} className="hover:bg-zinc-50">
                      <td className="py-3 px-6 font-mono text-xs text-zinc-500 tabular-nums">
                        {formatDateTimeBR(m.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-medium text-zinc-950">{m.productName}</td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            isAdd
                              ? 'text-emerald-700'
                              : isOut
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {MOVEMENT_LABELS[m.type] || m.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {isAdd ? `+${m.quantity}` : isOut && m.quantity === 0 ? '0 un.' : `-${m.quantity}`}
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

      {/* Product Image Preview / Zoom Modal */}
      <ModalTransition
        open={Boolean(previewProduct)}
        onClose={() => setPreviewProduct(null)}
        maxWidthClass="max-w-lg"
      >
        {previewProduct && (
          <div className="bg-white rounded-xl w-full border border-zinc-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200">
              <div className="min-w-0 pr-3">
                <h3 className="text-sm font-semibold text-zinc-950 truncate">
                  {previewProduct.name}
                </h3>
                <p className="text-[11px] font-mono text-zinc-500 truncate">
                  SKU: {previewProduct.sku}
                  {previewProduct.warrantyCode ? ` · Garantia ${previewProduct.warrantyCode}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="p-1.5 text-zinc-400 hover:text-zinc-950 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="bg-zinc-100 flex items-center justify-center max-h-[60vh] overflow-hidden p-3">
              <ProductImage
                src={previewProduct.imageUrl}
                alt={previewProduct.name}
                className="max-h-[55vh] w-auto object-contain rounded-lg"
              />
            </div>

            <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs">
              <div className="flex items-center gap-4">
                <div>
                  <span className="text-zinc-500 block text-[10px]">Preço Final</span>
                  <span className="font-mono font-semibold text-zinc-950">
                    {formatBRL(previewProduct.salePrice)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block text-[10px]">Lucro / Margem</span>
                  <span className="font-mono font-medium text-emerald-700">
                    {formatBRL(previewProduct.unitProfit)} ({previewProduct.marginPercent.toFixed(1)}%)
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block text-[10px]">Disponível</span>
                  <span className="font-mono font-semibold text-zinc-950">
                    {previewProduct.stockQty} un.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const prod = previewProduct;
                  setPreviewProduct(null);
                  openEditProduct(prod);
                }}
                className="px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                Editar Produto
              </button>
            </div>
          </div>
        )}
      </ModalTransition>

      {/* Product Form Modal (Novo / Editar Produto — estrutura original preservada) */}
      <ModalTransition
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={handleSaveProduct}
          className="bg-white rounded-xl w-full max-h-[90vh] overflow-y-auto border border-zinc-200 p-4 sm:p-6 space-y-4 sm:space-y-5"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
            <h2 className="text-base sm:text-lg font-semibold text-zinc-950">
              {editing ? 'Editar Produto' : 'Cadastrar Novo Produto'}
            </h2>
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {productFormError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {productFormError}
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
                placeholder="Ex: WH-PRA-001"
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
              <p className="text-[10px] text-zinc-400">
                Código único da peça; deixe vazio para gerar automático.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-700">Foto do Produto (URL ou Computador)</label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                <ProductImage src={imageUrl} alt={name || 'Prévia'} className="w-full h-full object-cover" />
              </div>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Cole a URL da imagem ou envie do computador"
                className="flex-1 px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-800 cursor-pointer shrink-0">
                {uploadingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-amber-600" />
                )}
                {uploadingImage ? 'Enviando...' : 'Escolher do PC'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLocalImageUpload}
                  className="hidden"
                />
              </label>
            </div>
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
                disabled={savingProduct}
                onClick={() => handleDeleteProduct(editing.id)}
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
                onClick={() => setProductModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProduct || uploadingImage}
                className="px-5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
              >
                {savingProduct ? 'Salvando...' : 'Salvar Produto'}
              </button>
            </div>
          </div>
        </form>
      </ModalTransition>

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Tipo</label>
              <select
                value={type}
                onChange={(e) => {
                  const nextType = e.target.value as 'entrada' | 'saida' | 'esgotar';
                  setType(nextType);
                  if (nextType === 'esgotar' && !reason.trim()) {
                    setReason('Marcado como esgotado (peça já vendida)');
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                <option value="entrada">Entrada (+)</option>
                <option value="saida">Saída (-)</option>
                <option value="esgotar">Colocar como Esgotado (0 un.)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                {type === 'esgotar' ? 'Unidades a zerar' : 'Quantidade'}
              </label>
              {type === 'esgotar' ? (
                <div className="w-full px-3 py-2 text-sm font-mono border border-red-200 bg-red-50/70 text-red-800 rounded-lg">
                  {selectedAdjustProduct?.stockQty ?? 0} → 0 un.
                </div>
              ) : (
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              )}
            </div>
          </div>

          {type === 'esgotar' && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200/80 space-y-2 text-xs text-red-900">
              <p className="font-medium leading-snug">
                O estoque será zerado e, se este produto estiver na Vitrine, ela será atualizada automaticamente para <strong>Esgotado</strong>.
              </p>
              <label className="flex items-center gap-2 text-[11px] font-medium text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markAsSold}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setMarkAsSold(checked);
                    if (
                      reason === 'Marcado como esgotado (peça já vendida)' ||
                      reason === 'Marcado como esgotado manualmente'
                    ) {
                      setReason(
                        checked
                          ? 'Marcado como esgotado (peça já vendida)'
                          : 'Marcado como esgotado manualmente'
                      );
                    }
                  }}
                />
                Contabilizar unidades restantes como já vendidas
              </label>
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">
              Motivo {type === 'esgotar' ? '(opcional)' : '*'}
            </label>
            <input
              type="text"
              required={type !== 'esgotar'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                type === 'esgotar'
                  ? 'Ex: Já vendido anteriormente / Sincronizar vitrine'
                  : 'Ex: Reposição de fornecedor / Ajuste de inventário'
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-2.5 px-4 rounded-lg text-white text-xs font-semibold cursor-pointer disabled:opacity-60 ${
              type === 'esgotar'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-zinc-950 hover:bg-zinc-800'
            }`}
          >
            {submitting
              ? 'Registrando...'
              : type === 'esgotar'
                ? 'Confirmar e Marcar como Esgotado'
                : 'Confirmar Movimentação'}
          </button>
        </form>
      </ModalTransition>
    </div>
  );
}
