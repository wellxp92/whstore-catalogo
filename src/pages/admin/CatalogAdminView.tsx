import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Edit2,
  Film,
  Image as ImageIcon,
  Loader2,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ProductImage } from '../../components/ProductImage.tsx';
import {
  CatalogGridSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import type { BannerConfig, Product } from '../../types.ts';
import { fetchBannerFromSupabase, saveBannerToSupabase } from '../../services/banners.ts';
import {
  calculateInstallments,
  generateSmartDescription,
  prepareOptimizedImageUrl,
  uploadVideoToSupabaseStorage,
  validateImageFile,
  validateVideoFile,
} from '../../services/mediaTools.ts';
import {
  deleteProductFromSupabase,
  fetchProductsFromSupabase,
  saveProductToSupabase,
} from '../../services/products.ts';
import {
  fetchStoreSettingsFromSupabase,
  saveStoreSettingsToSupabase,
  syncCategoriesToSupabase,
} from '../../services/settings.ts';
import {
  DEFAULT_STORE_CATEGORIES,
  getLocalStoreSettings,
  saveLocalStoreSettings,
} from '../../services/storage.ts';
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  initSupabaseGlobalConfig,
  isSupabaseConfigured,
  setSupabaseCredentials,
  testSupabaseConnection,
} from '../../services/supabase.ts';
import { formatBRL } from '../../utils/format.ts';

type SubTab = 'produtos' | 'whatsapp' | 'banner' | 'supabase';

export function CatalogAdminView() {
  const { apiFetch } = useAuth();
  const [subTab, setSubTab] = useState<SubTab>('produtos');

  const [products, setProducts] = useState<Product[]>(() => getLocalStoreSettings().products);
  const [whatsappNumber, setWhatsappNumber] = useState(
    () => getLocalStoreSettings().whatsappNumber
  );
  const [bannerForm, setBannerForm] = useState<BannerConfig>(
    () => getLocalStoreSettings().banner
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingSql, setSyncingSql] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Filters & search
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');

  // Form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    id: '',
    name: '',
    category: '',
    price: '',
    installments: '',
    image: '',
    image2: '',
    image3: '',
    image4: '',
    video: '',
    description: '',
    inStock: true,
  });

  // Category manager
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryKey, setEditingCategoryKey] = useState<string | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState('');

  // Media / modals
  const [imageOptimizing, setImageOptimizing] = useState(false);
  const [isVideoUploading, setIsVideoUploading] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    title: string;
    subtitle?: string;
    images: string[];
    currentIndex: number;
  } | null>(null);

  // Supabase connection tab
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(getSupabaseUrl());
  const [supabaseAnonKeyInput, setSupabaseAnonKeyInput] = useState(getSupabaseAnonKey());
  const [testingSupabase, setTestingSupabase] = useState(false);
  const [supabaseResult, setSupabaseResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const showStatus = (type: 'success' | 'error' | 'info', text: string) => {
    setStatusMessage({ type, text });
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  const loadFromSupabase = useCallback(async () => {
    setLoading(true);
    try {
      await initSupabaseGlobalConfig();
      setSupabaseUrlInput(getSupabaseUrl());
      setSupabaseAnonKeyInput(getSupabaseAnonKey());

      const [sbProducts, sbBanner, sbSettings] = await Promise.all([
        fetchProductsFromSupabase(),
        fetchBannerFromSupabase(),
        fetchStoreSettingsFromSupabase(),
      ]);

      const currentLocal = getLocalStoreSettings();
      const nextProducts =
        sbProducts && sbProducts.length > 0 ? sbProducts : currentLocal.products;
      const nextBanner = sbBanner || currentLocal.banner;
      const nextWhatsapp = sbSettings?.whatsappNumber || currentLocal.whatsappNumber;

      setProducts(nextProducts);
      setBannerForm(nextBanner);
      setWhatsappNumber(nextWhatsapp);

      saveLocalStoreSettings({
        ...currentLocal,
        products: nextProducts,
        banner: nextBanner,
        whatsappNumber: nextWhatsapp,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      showStatus('info', 'Carregado cache local da vitrine.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFromSupabase();
  }, [loadFromSupabase]);

  // Escape & arrows in lightbox
  useEffect(() => {
    if (!previewModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewModal(null);
      else if (e.key === 'ArrowLeft' && previewModal.images.length > 1) {
        setPreviewModal((prev) =>
          prev
            ? {
                ...prev,
                currentIndex: (prev.currentIndex - 1 + prev.images.length) % prev.images.length,
              }
            : null
        );
      } else if (e.key === 'ArrowRight' && previewModal.images.length > 1) {
        setPreviewModal((prev) =>
          prev ? { ...prev, currentIndex: (prev.currentIndex + 1) % prev.images.length } : null
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewModal]);

  const dropdownCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      const c = p.category?.trim();
      if (c && !map.has(c.toLowerCase())) map.set(c.toLowerCase(), c);
    }
    for (const c of customCategories) {
      const t = c.trim();
      if (t && !map.has(t.toLowerCase())) map.set(t.toLowerCase(), t);
    }
    if (productForm.category.trim()) {
      const t = productForm.category.trim();
      if (!map.has(t.toLowerCase())) map.set(t.toLowerCase(), t);
    }
    const list = Array.from(map.values());
    if (list.length === 0) return [...DEFAULT_STORE_CATEGORIES].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return list.sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
  }, [products, customCategories, productForm.category]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (categoryFilter !== 'Todas' && p.category.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (stockFilter === 'in_stock' && p.inStock === false) return false;
      if (stockFilter === 'out_of_stock' && p.inStock !== false) return false;
      return true;
    });
  }, [products, searchTerm, categoryFilter, stockFilter]);

  const persistLocalCatalog = (nextProducts: Product[]) => {
    const cur = getLocalStoreSettings();
    saveLocalStoreSettings({
      ...cur,
      products: nextProducts,
      categories: dropdownCategories,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSyncCatalogToCloudSql = async () => {
    setSyncingSql(true);
    try {
      const res = await apiFetch<{ importedFromSupabase: number; upsertedTotal: number }>(
        '/api/admin/products/sync-catalog',
        { method: 'POST' }
      );
      showStatus(
        'success',
        `Sincronizado! ${res.importedFromSupabase} itens da vitrine Supabase atualizados no Estoque Cloud SQL.`
      );
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error ? err.message : 'Falha ao sincronizar catálogo para o estoque.'
      );
    } finally {
      setSyncingSql(false);
    }
  };

  const handleOpenNew = () => {
    setEditingProduct(null);
    setCatManagerOpen(false);
    setProductForm({
      id: `prod-${Date.now()}`,
      name: '',
      category: dropdownCategories[0] || DEFAULT_STORE_CATEGORIES[0],
      price: '',
      installments: '',
      image: '',
      image2: '',
      image3: '',
      image4: '',
      video: '',
      description: '',
      inStock: true,
    });
    setIsFormOpen(true);
  };

  const handleEdit = (prod: Product) => {
    setEditingProduct(prod);
    setCatManagerOpen(false);
    const imgs = prod.images && prod.images.length > 0 ? prod.images : [prod.image];
    setProductForm({
      id: prod.id,
      name: prod.name,
      category: prod.category || dropdownCategories[0] || 'Prata 925',
      price: String(prod.price),
      installments: prod.installments || '',
      image: imgs[0] || prod.image || '',
      image2: imgs[1] || '',
      image3: imgs[2] || '',
      image4: imgs[3] || '',
      video: prod.video || '',
      description: prod.description || '',
      inStock: prod.inStock !== false,
    });
    setIsFormOpen(true);
  };

  const handleToggleStock = async (prod: Product) => {
    const nextInStock = prod.inStock === false;
    const updatedProd: Product = { ...prod, inStock: nextInStock };
    const nextList = products.map((p) => (p.id === prod.id ? updatedProd : p));
    setProducts(nextList);
    persistLocalCatalog(nextList);

    setSaving(true);
    try {
      await Promise.allSettled([
        saveProductToSupabase(updatedProd),
        apiFetch('/api/admin/products/upsert-by-sku', {
          method: 'POST',
          body: JSON.stringify({
            sku: updatedProd.id,
            name: updatedProd.name,
            description: updatedProd.description || '',
            category: updatedProd.category,
            imageUrl: updatedProd.image,
            extraImages: updatedProd.images?.slice(1) || [],
            videoUrl: updatedProd.video || '',
            installmentsText: updatedProd.installments || '',
            salePrice: updatedProd.price,
            inStock: nextInStock,
          }),
        }),
      ]);
      showStatus(
        'success',
        nextInStock
          ? `"${prod.name}" marcado como DISPONÍVEL na vitrine e estoque!`
          : `"${prod.name}" marcado como ESGOTADO!`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!productToDelete) return;
    const target = productToDelete;
    setProductToDelete(null);

    const nextList = products.filter((p) => p.id !== target.id);
    setProducts(nextList);
    persistLocalCatalog(nextList);

    setSaving(true);
    try {
      await deleteProductFromSupabase(target.id);
      showStatus('success', `"${target.name}" removido da vitrine.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(productForm.price.replace(',', '.'));
    if (!productForm.name.trim()) {
      showStatus('error', 'Informe o nome do produto.');
      return;
    }
    if (Number.isNaN(priceNum) || priceNum <= 0) {
      showStatus('error', 'Informe um preço válido.');
      return;
    }

    const allPhotos = [
      productForm.image.trim(),
      productForm.image2.trim(),
      productForm.image3.trim(),
      productForm.image4.trim(),
    ].filter(Boolean);

    if (allPhotos.length === 0) {
      showStatus('error', 'Insira pelo menos a Foto 1 (Capa da Vitrine).');
      return;
    }

    const chosenInstallments =
      productForm.installments.trim() || calculateInstallments(priceNum);
    const finalDescription =
      productForm.description.trim() ||
      generateSmartDescription(productForm.name, productForm.category, priceNum);

    const savedProd: Product = {
      id: productForm.id || `prod-${Date.now()}`,
      name: productForm.name.trim(),
      category: productForm.category.trim() || 'Prata 925',
      price: priceNum,
      image: allPhotos[0],
      images: allPhotos,
      description: finalDescription,
      inStock: productForm.inStock,
      ...(chosenInstallments ? { installments: chosenInstallments } : {}),
      ...(productForm.video.trim() ? { video: productForm.video.trim() } : {}),
    };

    setSaving(true);
    try {
      const sbRes = await saveProductToSupabase(savedProd);
      if (!sbRes.ok) {
        showStatus('error', `Erro no Supabase: ${sbRes.error}`);
        setSaving(false);
        return;
      }

      await apiFetch('/api/admin/products/upsert-by-sku', {
        method: 'POST',
        body: JSON.stringify({
          sku: savedProd.id,
          name: savedProd.name,
          description: savedProd.description || '',
          category: savedProd.category,
          imageUrl: savedProd.image,
          extraImages: allPhotos.slice(1),
          videoUrl: savedProd.video || '',
          installmentsText: savedProd.installments || '',
          salePrice: savedProd.price,
          inStock: savedProd.inStock !== false,
        }),
      }).catch(() => {});

      const nextList = editingProduct
        ? products.map((p) => (p.id === savedProd.id ? savedProd : p))
        : [savedProd, ...products];
      setProducts(nextList);
      persistLocalCatalog(nextList);
      await syncCategoriesToSupabase([...dropdownCategories, savedProd.category]);

      setIsFormOpen(false);
      setEditingProduct(null);
      showStatus(
        'success',
        editingProduct
          ? 'Produto atualizado na vitrine e estoque!'
          : 'Novo produto publicado na vitrine e sincronizado ao estoque!'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    slotKey: 'image' | 'image2' | 'image3' | 'image4' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const check = validateImageFile(file);
    if (!check.valid) {
      showStatus('error', check.error || 'Imagem inválida.');
      return;
    }

    setImageOptimizing(true);
    try {
      const prefix =
        slotKey === 'banner'
          ? 'banner_hero'
          : `products_${productForm.id || 'novo'}_${slotKey}`;
      const res = await prepareOptimizedImageUrl(file, prefix, 1400, 0.86);
      if (slotKey === 'banner') {
        setBannerForm((prev) => ({ ...prev, image: res.imageUrl }));
      } else {
        setProductForm((prev) => ({ ...prev, [slotKey]: res.imageUrl }));
      }
      showStatus(
        'success',
        res.uploadedToCloud
          ? `Foto salva na nuvem (${res.width}x${res.height}px)!`
          : `Foto otimizada (${res.width}x${res.height}px) pronta!`
      );
    } catch {
      showStatus('error', 'Falha ao otimizar imagem.');
    } finally {
      setImageOptimizing(false);
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const check = validateVideoFile(file);
    if (!check.valid) {
      showStatus('error', check.error || 'Vídeo inválido.');
      return;
    }

    setIsVideoUploading(true);
    try {
      const res = await uploadVideoToSupabaseStorage(file, productForm.id || 'novo');
      if (!res.success || !res.url) {
        showStatus('error', res.error || 'Falha no upload de vídeo.');
      } else {
        setProductForm((prev) => ({ ...prev, video: res.url! }));
        showStatus('success', 'Vídeo enviado com sucesso!');
      }
    } finally {
      setIsVideoUploading(false);
    }
  };

  // Category actions
  const handleAddCategory = () => {
    const clean = newCategoryName.trim();
    if (!clean) return;
    if (!dropdownCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCustomCategories((prev) => [...prev, clean]);
    }
    setProductForm((prev) => ({ ...prev, category: clean }));
    setNewCategoryName('');
    showStatus('success', `Categoria "${clean}" pronta na setinha A–Z!`);
  };

  const handleRenameCategory = async (oldName: string) => {
    const cleanNew = editingCategoryValue.trim();
    if (!cleanNew || cleanNew.toLowerCase() === oldName.toLowerCase()) {
      setEditingCategoryKey(null);
      return;
    }
    const affected = products.filter(
      (p) => p.category.trim().toLowerCase() === oldName.trim().toLowerCase()
    );
    const updatedProducts = products.map((p) =>
      p.category.trim().toLowerCase() === oldName.trim().toLowerCase()
        ? { ...p, category: cleanNew }
        : p
    );
    setProducts(updatedProducts);
    persistLocalCatalog(updatedProducts);
    if (productForm.category === oldName) {
      setProductForm((prev) => ({ ...prev, category: cleanNew }));
    }
    setEditingCategoryKey(null);

    setSaving(true);
    await Promise.allSettled(affected.map((p) => saveProductToSupabase({ ...p, category: cleanNew })));
    setSaving(false);
    showStatus('success', `Categoria alterada para "${cleanNew}" (${affected.length} peças).`);
  };

  // Save WhatsApp
  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = whatsappNumber.replace(/\D/g, '');
    if (digits.length < 10) {
      showStatus('error', 'Informe o WhatsApp com DDI e DDD (ex: 5581989947016).');
      return;
    }
    setSaving(true);
    try {
      await Promise.allSettled([
        saveStoreSettingsToSupabase({ whatsappNumber: digits }),
        apiFetch('/api/admin/settings', {
          method: 'PATCH',
          body: JSON.stringify({ whatsappNumber: digits }),
        }),
      ]);
      const cur = getLocalStoreSettings();
      saveLocalStoreSettings({ ...cur, whatsappNumber: digits });
      setWhatsappNumber(digits);
      showStatus('success', 'WhatsApp comercial atualizado na vitrine e painel!');
    } finally {
      setSaving(false);
    }
  };

  // Save Banner
  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.title.trim() || !bannerForm.image.trim()) {
      showStatus('error', 'Preencha o título e a imagem do banner.');
      return;
    }
    setSaving(true);
    try {
      const res = await saveBannerToSupabase(bannerForm);
      if (!res.ok) {
        showStatus('error', res.error || 'Erro ao salvar banner.');
        return;
      }
      const cur = getLocalStoreSettings();
      saveLocalStoreSettings({ ...cur, banner: bannerForm });
      showStatus('success', 'Banner principal atualizado na vitrine!');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSupabase = async () => {
    setTestingSupabase(true);
    setSupabaseCredentials(supabaseUrlInput, supabaseAnonKeyInput);
    const res = await testSupabaseConnection();
    setSupabaseResult(res);
    setTestingSupabase(false);
    showStatus(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-24 sm:pb-8">
      <TopProgressBar active={loading || saving || syncingSql} />
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Vitrine &amp; Catálogo Online
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Gerencie as peças publicadas no catálogo público (fotos HD, vídeos, disponibilidade, banners e WhatsApp) com sincronização imediata para o estoque Cloud SQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncCatalogToCloudSql}
            disabled={syncingSql}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-[11px] sm:text-xs font-semibold hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-amber-600 ${syncingSql ? 'animate-spin' : ''}`} />
            Sincronizar Vitrine → Estoque
          </button>

          {subTab === 'produtos' && !isFormOpen && (
            <button
              type="button"
              onClick={handleOpenNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2 rounded-lg bg-zinc-950 text-white text-[11px] sm:text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
              Novo Produto Vitrine
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          className={`px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusMessage.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-zinc-100 border-zinc-200 text-zinc-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
            {statusMessage.type === 'error' && <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />}
            <span>{statusMessage.text}</span>
          </div>
          <button type="button" onClick={() => setStatusMessage(null)} className="p-1 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-xl w-full sm:w-fit max-w-full overflow-x-auto scrollbar-none">
        {[
          { id: 'produtos' as SubTab, label: `Produtos (${products.length})`, icon: Package },
          { id: 'whatsapp' as SubTab, label: 'WhatsApp', icon: Phone },
          { id: 'banner' as SubTab, label: 'Banners', icon: ImageIcon },
          { id: 'supabase' as SubTab, label: 'Supabase (Vitrine)', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setIsFormOpen(false);
              }}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === tab.id ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-amber-600" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PRODUTOS DA VITRINE */}
      {subTab === 'produtos' && (
        <>
          {isFormOpen ? (
            <form
              onSubmit={handleSaveProduct}
              className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5 max-w-4xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <h2 className="text-base font-semibold text-zinc-950">
                  {editingProduct ? `Editar "${editingProduct.name}"` : 'Cadastrar Produto na Vitrine'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingProduct(null);
                  }}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-950 underline cursor-pointer"
                >
                  Voltar à lista
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">Nome do Produto *</label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="Ex: Colar Ponto de Luz Prata 925"
                    className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-zinc-700">Categoria *</label>
                    <button
                      type="button"
                      onClick={() => setCatManagerOpen((v) => !v)}
                      className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 underline cursor-pointer"
                    >
                      {catManagerOpen ? 'Fechar categorias' : 'Editar categorias A–Z'}
                    </button>
                  </div>
                  <div className="relative">
                    <select
                      required
                      value={productForm.category}
                      onChange={(e) => {
                        if (e.target.value === '__manage__') setCatManagerOpen(true);
                        else setProductForm({ ...productForm, category: e.target.value });
                      }}
                      className="w-full appearance-none px-3 py-2 pr-9 text-sm border border-zinc-200 rounded-lg bg-white"
                    >
                      {dropdownCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      <option value="__manage__">+ Gerenciar ou adicionar categoria...</option>
                    </select>
                    <ChevronDown className="h-4 w-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {catManagerOpen && (
                    <div className="mt-2 p-3 rounded-lg bg-zinc-50 border border-amber-200 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          placeholder="Nova categoria..."
                          className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                        <button
                          type="button"
                          onClick={handleAddCategory}
                          className="px-3 py-1.5 rounded-md bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                        >
                          Adicionar
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {dropdownCategories.map((cat) => (
                          <div
                            key={cat}
                            className="flex items-center justify-between px-2 py-1 bg-white border border-zinc-200 rounded text-xs"
                          >
                            {editingCategoryKey === cat ? (
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="text"
                                  value={editingCategoryValue}
                                  onChange={(e) => setEditingCategoryValue(e.target.value)}
                                  className="flex-1 px-2 py-0.5 border border-amber-400 rounded text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRenameCategory(cat)}
                                  className="text-emerald-700 p-1 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCategoryKey(null)}
                                  className="text-zinc-400 p-1 cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="font-medium text-zinc-800">{cat}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCategoryKey(cat);
                                    setEditingCategoryValue(cat);
                                  }}
                                  className="text-zinc-500 hover:text-zinc-900 p-1 cursor-pointer"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">Preço (R$) *</label>
                  <input
                    type="text"
                    required
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                    placeholder="159.90"
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">
                    Parcelamento (opcional)
                  </label>
                  <input
                    type="text"
                    value={productForm.installments}
                    onChange={(e) =>
                      setProductForm({ ...productForm, installments: e.target.value })
                    }
                    placeholder="Automático se vazio"
                    className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              {/* 4 Photos Section */}
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900">
                    Fotos do Produto (Até 4 fotos HD)
                  </span>
                  {imageOptimizing && (
                    <span className="text-xs text-zinc-600 flex items-center gap-1">
                      <RefreshCw className="h-3 w-3 animate-spin" /> Otimizando imagem...
                    </span>
                  )}
                </div>

                {(
                  [
                    { key: 'image' as const, label: 'Foto 1 (Capa da Vitrine) *' },
                    { key: 'image2' as const, label: 'Foto 2 (Detalhe)' },
                    { key: 'image3' as const, label: 'Foto 3 (No corpo)' },
                    { key: 'image4' as const, label: 'Foto 4 (Acabamento)' },
                  ] as const
                ).map((slot, sIdx) => {
                  const val = productForm[slot.key];
                  return (
                    <div
                      key={slot.key}
                      className="p-3 rounded-lg bg-white border border-zinc-200 flex flex-col sm:flex-row sm:items-center gap-2"
                    >
                      {val ? (
                        <button
                          type="button"
                          onClick={() => {
                            const imgs = [
                              productForm.image,
                              productForm.image2,
                              productForm.image3,
                              productForm.image4,
                            ].filter(Boolean);
                            setPreviewModal({
                              title: productForm.name || 'Prévia',
                              subtitle: slot.label,
                              images: imgs,
                              currentIndex: Math.min(sIdx, Math.max(0, imgs.length - 1)),
                            });
                          }}
                          className="relative w-12 h-12 rounded-md overflow-hidden border border-zinc-200 shrink-0 cursor-zoom-in group"
                        >
                          <img src={val} alt={slot.label} className="w-full h-full object-cover" />
                          <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center">
                            <ZoomIn className="h-3.5 w-3.5 text-white" />
                          </span>
                        </button>
                      ) : null}

                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-zinc-700">
                            {slot.label}
                          </label>
                          {val && (
                            <button
                              type="button"
                              onClick={() => setProductForm((p) => ({ ...p, [slot.key]: '' }))}
                              className="text-[10px] text-red-600 hover:underline cursor-pointer"
                            >
                              Limpar
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setProductForm({ ...productForm, [slot.key]: e.target.value })
                          }
                          placeholder="URL da imagem ou faça upload"
                          className="w-full px-2.5 py-1.5 text-xs border border-zinc-200 rounded-md"
                        />
                      </div>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-zinc-200 text-xs font-medium text-zinc-800 cursor-pointer shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload(e, slot.key)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              {/* Video */}
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                <label className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5 text-amber-600" /> Vídeo Demonstrativo (Opcional)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={productForm.video}
                    onChange={(e) => setProductForm({ ...productForm, video: e.target.value })}
                    placeholder="URL do vídeo (.mp4/.webm)"
                    className="flex-1 px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-zinc-300 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer shrink-0">
                    {isVideoUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    {isVideoUploading ? 'Enviando...' : 'Upload Vídeo'}
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handleVideoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Description with Smart Generator */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-zinc-700">Descrição da Peça</label>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { tone: 'detalhado' as const, label: '✨ Completa' },
                        { tone: 'presente' as const, label: '🎁 Presente' },
                        { tone: 'luxo' as const, label: '💎 Luxo' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.tone}
                        type="button"
                        onClick={() =>
                          setProductForm((prev) => ({
                            ...prev,
                            description: generateSmartDescription(
                              prev.name,
                              prev.category,
                              parseFloat(prev.price.replace(',', '.')) || 0,
                              btn.tone
                            ),
                          }))
                        }
                        className="px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-medium text-amber-900 cursor-pointer"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm({ ...productForm, description: e.target.value })
                  }
                  className="w-full min-h-[145px] px-3 py-2.5 text-sm leading-relaxed border border-zinc-200 rounded-lg resize-y"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-zinc-200">
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.inStock}
                    onChange={(e) =>
                      setProductForm({ ...productForm, inStock: e.target.checked })
                    }
                  />
                  Peça Disponível para venda na vitrine pública
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Salvando...' : 'Salvar na Vitrine'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Filters */}
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar produto na vitrine..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                >
                  <option value="Todas">Todas Categorias ({dropdownCategories.length})</option>
                  {dropdownCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={stockFilter}
                  onChange={(e) =>
                    setStockFilter(e.target.value as 'all' | 'in_stock' | 'out_of_stock')
                  }
                  className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                >
                  <option value="all">Todos os Status</option>
                  <option value="in_stock">Disponíveis</option>
                  <option value="out_of_stock">Esgotados</option>
                </select>
              </div>

              {/* Grid */}
              {loading ? (
                <CatalogGridSkeleton cards={6} />
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center text-xs text-zinc-500">
                  Nenhum produto encontrado para o filtro aplicado.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                  {filteredProducts.map((prod) => {
                    const imgs =
                      prod.images && prod.images.length > 0 ? prod.images : [prod.image];
                    const available = prod.inStock !== false;
                    return (
                      <div
                        key={prod.id}
                        className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-4 flex gap-3 sm:gap-3.5 hover:border-zinc-300 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewModal({
                              title: prod.name,
                              subtitle: prod.category,
                              images: imgs.filter(Boolean),
                              currentIndex: 0,
                            })
                          }
                          className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0 cursor-zoom-in group"
                        >
                          <ProductImage
                            src={prod.image}
                            alt={prod.name}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center">
                            <ZoomIn className="h-4 w-4 text-white" />
                          </span>
                        </button>

                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-xs sm:text-sm font-semibold text-zinc-950 truncate">
                                {prod.name}
                              </h3>
                            </div>
                            <p className="text-[11px] text-zinc-500 truncate">{prod.category}</p>
                            <p className="text-xs sm:text-sm font-mono font-semibold text-zinc-950 mt-0.5 sm:mt-1">
                              {formatBRL(prod.price)}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleStock(prod)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                                available
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                              }`}
                            >
                              {available ? 'Disponível' : 'Esgotado'}
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEdit(prod)}
                                className="p-1.5 rounded-md text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer"
                                title="Editar"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setProductToDelete(prod)}
                                className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Excluir"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB 2: WHATSAPP */}
      {subTab === 'whatsapp' && (
        <form
          onSubmit={handleSaveWhatsApp}
          className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 max-w-xl space-y-4"
        >
          <h2 className="text-sm sm:text-base font-semibold text-zinc-950">WhatsApp da Vitrine Pública</h2>
          <p className="text-xs text-zinc-500">
            Número utilizado quando clientes clicam em &ldquo;Finalizar Pedido pelo WhatsApp&rdquo; na sacola.
          </p>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">
              WhatsApp com DDI + DDD
            </label>
            <input
              type="text"
              required
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="5581989947016"
              className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Salvar Número do WhatsApp'}
          </button>
        </form>
      )}

      {/* TAB 3: BANNERS */}
      {subTab === 'banner' && (
        <form
          onSubmit={handleSaveBanner}
          className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 max-w-3xl space-y-4"
        >
          <h2 className="text-sm sm:text-base font-semibold text-zinc-950">Banner Principal da Vitrine</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Subtítulo</label>
              <input
                type="text"
                value={bannerForm.subtitle}
                onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Título Principal *</label>
              <input
                type="text"
                required
                value={bannerForm.title}
                onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">Descrição</label>
            <textarea
              rows={2}
              value={bannerForm.description}
              onChange={(e) => setBannerForm({ ...bannerForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-700">Imagem do Banner *</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={bannerForm.image}
                onChange={(e) => setBannerForm({ ...bannerForm, image: e.target.value })}
                className="flex-1 px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg"
              />
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-800 cursor-pointer shrink-0">
                <Upload className="h-3.5 w-3.5" />
                Upload Imagem
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'banner')}
                  className="hidden"
                />
              </label>
            </div>
            {bannerForm.image && (
              <div className="rounded-xl overflow-hidden border border-zinc-200 h-44 bg-zinc-950">
                <img
                  src={bannerForm.image}
                  alt="Preview Banner"
                  className="w-full h-full object-cover opacity-85"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Atualizar Banner'}
          </button>
        </form>
      )}

      {/* TAB 4: SUPABASE CONFIG */}
      {subTab === 'supabase' && (
        <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 max-w-2xl space-y-5">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
              Conexão Supabase (Vitrine Pública)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Status atual:{' '}
              <strong className={isSupabaseConfigured() ? 'text-emerald-700' : 'text-amber-700'}>
                {isSupabaseConfigured() ? 'Conectado' : 'Não configurado'}
              </strong>
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Project URL</label>
              <input
                type="text"
                value={supabaseUrlInput}
                onChange={(e) => setSupabaseUrlInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Anon / Public Key</label>
              <input
                type="text"
                value={supabaseAnonKeyInput}
                onChange={(e) => setSupabaseAnonKeyInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          {supabaseResult && (
            <div
              className={`p-3 rounded-lg border text-xs ${
                supabaseResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {supabaseResult.message}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleTestSupabase}
              disabled={testingSupabase}
              className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              {testingSupabase ? 'Testando...' : 'Aplicar e Testar Conexão'}
            </button>
            <button
              type="button"
              onClick={loadFromSupabase}
              className="px-4 py-2 rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              Recarregar Vitrine Supabase
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {productToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setProductToDelete(null)}
        >
          <div
            className="bg-white rounded-xl max-w-sm w-full p-6 border border-zinc-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-zinc-950">Remover da Vitrine?</h3>
            <p className="text-xs text-zinc-600">
              Tem certeza que deseja excluir <strong>{productToDelete.name}</strong> do catálogo público Supabase?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProductToDelete(null)}
                className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                Excluir Produto
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Image Preview Modal */}
      {previewModal && previewModal.images.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewModal(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-zinc-950 rounded-2xl overflow-hidden border border-zinc-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between text-white">
              <div>
                <p className="text-sm font-semibold">{previewModal.title}</p>
                {previewModal.subtitle && (
                  <p className="text-xs text-zinc-400">{previewModal.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative h-[65vh] bg-black flex items-center justify-center">
              <img
                src={previewModal.images[previewModal.currentIndex]}
                alt={previewModal.title}
                className="max-h-full max-w-full object-contain"
              />
              {previewModal.images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              currentIndex:
                                (prev.currentIndex - 1 + prev.images.length) % prev.images.length,
                            }
                          : null
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewModal((prev) =>
                        prev
                          ? { ...prev, currentIndex: (prev.currentIndex + 1) % prev.images.length }
                          : null
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
