import { useState, useEffect, useCallback, useRef } from 'react';
import { AuthProvider } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { AdminLayout } from './pages/admin/AdminLayout.tsx';
import { Product, StoreSettings, CartItem, SyncState } from './types.ts';
import {
  getLocalStoreSettings,
  saveLocalStoreSettings,
  loadStoreSettingsFromIndexedDB,
  INITIAL_STORE_SETTINGS,
} from './services/storage.ts';
import {
  isSupabaseConfigured,
  testSupabaseConnection,
  getSupabaseClient,
  initSupabaseGlobalConfig,
} from './services/supabase.ts';
import { fetchProductsFromSupabase } from './services/products.ts';
import { fetchBannerFromSupabase } from './services/banners.ts';
import { fetchStoreSettingsFromSupabase } from './services/settings.ts';
import { fetchCategoriesFromSupabase } from './services/categories.ts';
import { Header } from './components/Header.tsx';
import { HeroBanner } from './components/HeroBanner.tsx';
import { ProductCatalog } from './components/ProductCatalog.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { Footer } from './components/Footer.tsx';
import { resolveApiUrl } from './lib/apiUrl.ts';
import {
  CHRISTMAS_GIFT_SKU,
  isChristmasGiftProductName,
  isDecemberPromotionActive,
} from './lib/christmasGift.ts';

const CART_STORAGE_KEY = 'wh_store_cart_v1';
const FAVORITES_STORAGE_KEY = 'wh_store_favorites_v1';
const CHRISTMAS_KIT_DISMISSED_KEY = 'wh_store_christmas_kit_dismissed_v1';

function getInitialRoute(): 'catalog' | 'admin' {
  if (typeof window === 'undefined') return 'catalog';
  return window.location.hash.startsWith('#admin') || window.location.pathname.startsWith('/admin')
    ? 'admin'
    : 'catalog';
}

function PublicStorefront({ onOpenAdmin }: { onOpenAdmin: () => void }) {
  const [settings, setSettings] = useState<StoreSettings>(() => getLocalStoreSettings());
  const [syncState, setSyncState] = useState<SyncState>('supabase_syncing');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const stored = localStorage.getItem(CART_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [christmasKit, setChristmasKit] = useState<Product | null>(null);
  const [christmasKitDismissed, setChristmasKitDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHRISTMAS_KIT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch (err) {
      console.warn('Erro ao salvar favoritos no LocalStorage:', err);
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (err) {
      console.warn('Erro ao salvar sacola no LocalStorage:', err);
    }
  }, [cart]);

  useEffect(() => {
    try {
      if (christmasKitDismissed) {
        localStorage.setItem(CHRISTMAS_KIT_DISMISSED_KEY, '1');
      } else {
        localStorage.removeItem(CHRISTMAS_KIT_DISMISSED_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, [christmasKitDismissed]);

  const syncChristmasKit = useCallback(async () => {
    if (!isDecemberPromotionActive()) {
      setChristmasKit(null);
      return;
    }
    try {
      const res = await fetch(resolveApiUrl('/api/public/christmas-kit'));
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        const fallbackKit = (settingsRef.current.products || []).find(
          (p) => p.inStock !== false && isChristmasGiftProductName(p.name)
        );
        if (fallbackKit) setChristmasKit(fallbackKit);
        return;
      }
      const data = (await res.json()) as {
        active?: boolean;
        product?: {
          id: string;
          name: string;
          category?: string;
          price: number;
          image?: string;
          description?: string;
          inStock?: boolean;
        } | null;
      };
      if (data.active && data.product && data.product.inStock !== false) {
        const kitProduct: Product = {
          id: String(data.product.id || CHRISTMAS_GIFT_SKU),
          name: String(data.product.name),
          category: String(data.product.category || 'Kits para presentear'),
          price: Number(data.product.price || 0),
          image: String(data.product.image || ''),
          description: String(data.product.description || ''),
          inStock: true,
        };
        setChristmasKit(kitProduct);
        setCart((prev) => {
          let changed = false;
          const updated = prev.map((item) => {
            if (
              item.product.id === kitProduct.id ||
              isChristmasGiftProductName(item.product.name)
            ) {
              if (
                item.product.price !== kitProduct.price ||
                item.product.name !== kitProduct.name ||
                item.product.image !== kitProduct.image ||
                item.product.category !== kitProduct.category
              ) {
                changed = true;
                return { ...item, product: kitProduct };
              }
            }
            return item;
          });
          return changed ? updated : prev;
        });
      } else {
        setChristmasKit(null);
      }
    } catch {
      const fallbackKit = (settingsRef.current.products || []).find(
        (p) => p.inStock !== false && isChristmasGiftProductName(p.name)
      );
      if (fallbackKit) setChristmasKit(fallbackKit);
    }
  }, []);

  useEffect(() => {
    syncChristmasKit();
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        syncChristmasKit();
      }
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('focus', onFocusOrVisible);
    return () => {
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('focus', onFocusOrVisible);
    };
  }, [syncChristmasKit]);

  useEffect(() => {
    let isMounted = true;
    let cleanupListeners: (() => void) | null = null;

    loadStoreSettingsFromIndexedDB().then((idbSettings) => {
      if (!isMounted || !idbSettings) return;
      setSettings((prev) => {
        const hasIdbProducts =
          Array.isArray(idbSettings.products) && idbSettings.products.length > 0;
        if (!hasIdbProducts) return prev;
        const prevMissingImages = prev.products.some(
          (p) => !p.image && idbSettings.products.some((ip) => ip.id === p.id && ip.image)
        );
        const isIdbNewer = idbSettings.updatedAt
          ? !prev.updatedAt || idbSettings.updatedAt >= prev.updatedAt
          : false;
        if (prevMissingImages || isIdbNewer) {
          return idbSettings;
        }
        return prev;
      });
    });

    async function initCloudSync() {
      try {
        await initSupabaseGlobalConfig();
      } catch (cfgErr) {
        console.warn('[CloudSync] Não foi possível verificar credenciais no servidor:', cfgErr);
      }

      if (!isSupabaseConfigured()) {
        if (isMounted) setSyncState('local_fallback');
        return;
      }

      if (isMounted) setSyncState('supabase_syncing');
      const testRes = await testSupabaseConnection();
      if (!isMounted) return;

      if (!testRes.ok) {
        setSyncState('local_fallback');
        return;
      }

      try {
        const [sbProducts, sbBanner, sbSettings, sbCategories] = await Promise.all([
          fetchProductsFromSupabase(),
          fetchBannerFromSupabase(),
          fetchStoreSettingsFromSupabase(),
          fetchCategoriesFromSupabase(),
        ]);

        if (!isMounted) return;

        setSettings((prev) => {
          const hasSbProducts = Array.isArray(sbProducts) && sbProducts.length > 0;
          const updated: StoreSettings = {
            ...prev,
            ...(hasSbProducts ? { products: sbProducts } : {}),
            ...(sbBanner ? { banner: sbBanner } : {}),
            ...(sbSettings?.whatsappNumber ? { whatsappNumber: sbSettings.whatsappNumber } : {}),
            ...(sbCategories && sbCategories.length > 0 ? { categories: sbCategories } : {}),
            updatedAt: new Date().toISOString(),
          };
          saveLocalStoreSettings(updated);
          return updated;
        });
        setSyncState('supabase_connected');

        let lastSyncCheckAt = Date.now();
        const syncProductsQuietly = async () => {
          if (!isMounted) return;
          lastSyncCheckAt = Date.now();
          try {
            const freshProducts = await fetchProductsFromSupabase();
            if (!freshProducts || freshProducts.length === 0 || !isMounted) return;

            const prevProducts = settingsRef.current.products || [];
            const buildFingerprint = (list: Product[]) =>
              list
                .map(
                  (p) =>
                    `${p.id}:${p.inStock !== false ? 1 : 0}:${p.price}:${p.name}:${p.category}`
                )
                .join('|');

            if (buildFingerprint(prevProducts) === buildFingerprint(freshProducts)) {
              return;
            }

            setSettings((prev) => {
              const next: StoreSettings = {
                ...prev,
                products: freshProducts,
                updatedAt: new Date().toISOString(),
              };
              saveLocalStoreSettings(next);
              return next;
            });
          } catch {
            // Silent background sync
          }
        };

        const handleVisibilityOrFocus = () => {
          if (document.visibilityState === 'visible' && Date.now() - lastSyncCheckAt >= 5000) {
            syncProductsQuietly();
          }
        };

        document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        window.addEventListener('focus', handleVisibilityOrFocus);

        const stockPollInterval = window.setInterval(() => {
          if (document.visibilityState === 'visible') {
            syncProductsQuietly();
          }
        }, 20000);

        const client = getSupabaseClient();
        const channel = client
          ? client
              .channel('public:wh_store_sync')
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'products' },
                async () => {
                  await syncProductsQuietly();
                }
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'banners' },
                async () => {
                  const freshBanner = await fetchBannerFromSupabase();
                  if (freshBanner && isMounted) {
                    setSettings((prev) => {
                      const next: StoreSettings = {
                        ...prev,
                        banner: freshBanner,
                        updatedAt: new Date().toISOString(),
                      };
                      saveLocalStoreSettings(next);
                      return next;
                    });
                  }
                }
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'store_settings' },
                async () => {
                  const freshSettings = await fetchStoreSettingsFromSupabase();
                  if (freshSettings && isMounted) {
                    setSettings((prev) => {
                      const next: StoreSettings = {
                        ...prev,
                        ...(freshSettings.whatsappNumber
                          ? { whatsappNumber: freshSettings.whatsappNumber }
                          : {}),
                        updatedAt: new Date().toISOString(),
                      };
                      saveLocalStoreSettings(next);
                      return next;
                    });
                  }
                }
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'categories' },
                async () => {
                  const freshCategories = await fetchCategoriesFromSupabase();
                  if (freshCategories && freshCategories.length > 0 && isMounted) {
                    setSettings((prev) => {
                      const next: StoreSettings = {
                        ...prev,
                        categories: freshCategories,
                        updatedAt: new Date().toISOString(),
                      };
                      saveLocalStoreSettings(next);
                      return next;
                    });
                  }
                }
              )
              .subscribe()
          : null;

        cleanupListeners = () => {
          document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
          window.removeEventListener('focus', handleVisibilityOrFocus);
          window.clearInterval(stockPollInterval);
          if (client && channel) {
            client.removeChannel(channel);
          }
        };
      } catch (sbErr) {
        console.warn('[Supabase Sync Error]:', sbErr);
        if (isMounted) setSyncState('local_fallback');
      }
    }

    initCloudSync();

    return () => {
      isMounted = false;
      if (cleanupListeners) {
        cleanupListeners();
      }
    };
  }, []);

  const handleForceSync = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setSyncState('local_fallback');
      return;
    }
    setSyncState('supabase_syncing');
    try {
      const testRes = await testSupabaseConnection();
      if (testRes.ok) {
        const [sbProducts, sbBanner, sbSettings, sbCategories] = await Promise.all([
          fetchProductsFromSupabase(),
          fetchBannerFromSupabase(),
          fetchStoreSettingsFromSupabase(),
          fetchCategoriesFromSupabase(),
        ]);
        setSettings((prev) => {
          const hasSbProducts = Array.isArray(sbProducts) && sbProducts.length > 0;
          const updated: StoreSettings = {
            ...prev,
            ...(hasSbProducts ? { products: sbProducts } : {}),
            ...(sbBanner ? { banner: sbBanner } : {}),
            ...(sbSettings?.whatsappNumber ? { whatsappNumber: sbSettings.whatsappNumber } : {}),
            ...(sbCategories && sbCategories.length > 0 ? { categories: sbCategories } : {}),
            updatedAt: new Date().toISOString(),
          };
          saveLocalStoreSettings(updated);
          return updated;
        });
        setSyncState('supabase_connected');
        return;
      }
      setSyncState('local_fallback');
    } catch {
      setSyncState('local_fallback');
    }
  }, []);

  const handleAddToCart = useCallback(
    (product: Product) => {
      setCart((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        let next = existing
          ? prev.map((item) =>
              item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
            )
          : [...prev, { product, quantity: 1 }];

        const shouldAutoAttachKit =
          isDecemberPromotionActive() &&
          christmasKit &&
          christmasKit.inStock !== false &&
          !christmasKitDismissed &&
          !isChristmasGiftProductName(product.name);

        if (shouldAutoAttachKit) {
          const alreadyInCart = next.some(
            (item) =>
              item.product.id === christmasKit.id ||
              isChristmasGiftProductName(item.product.name)
          );
          if (!alreadyInCart) {
            next = [...next, { product: christmasKit, quantity: 1 }];
          }
        }

        return next;
      });
    },
    [christmasKit, christmasKitDismissed]
  );

  const handleUpdateQuantity = useCallback(
    (productId: string, quantity: number) => {
      const currentCart = cartRef.current;
      const target = currentCart.find((item) => item.product.id === productId);
      const nextCart =
        quantity <= 0
          ? currentCart.filter((item) => item.product.id !== productId)
          : currentCart.map((item) =>
              item.product.id === productId ? { ...item, quantity } : item
            );

      if (quantity <= 0 && target) {
        const removedIsKit =
          (christmasKit && target.product.id === christmasKit.id) ||
          isChristmasGiftProductName(target.product.name);
        if (nextCart.length === 0) {
          setChristmasKitDismissed(false);
        } else if (removedIsKit) {
          setChristmasKitDismissed(true);
        }
      }

      setCart(nextCart);
    },
    [christmasKit]
  );

  const handleClearCart = useCallback(() => {
    setCart([]);
    setChristmasKitDismissed(false);
  }, []);

  const handleToggleFavorite = useCallback((productId: string) => {
    setFavorites((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }, []);

  const totalCartCount = cart.reduce((acc, curr) => acc + curr.quantity, 0);

  const handleScrollToCatalog = () => {
    const el = document.getElementById('catalogo');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenFavorites = () => {
    setShowOnlyFavorites(true);
    handleScrollToCatalog();
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-black selection:bg-neutral-200 selection:text-black">
      {/* Sticky Header */}
      <Header
        cartCount={totalCartCount}
        favoritesCount={favorites.length}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenFavorites={handleOpenFavorites}
        whatsappNumber={settings.whatsappNumber}
      />

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero Banner */}
        <HeroBanner
          banner={settings.banner || INITIAL_STORE_SETTINGS.banner}
          onExploreClick={handleScrollToCatalog}
        />

        {/* Product Catalog */}
        <ProductCatalog
          products={settings.products || []}
          onAddToCart={handleAddToCart}
          whatsappNumber={settings.whatsappNumber}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
          showOnlyFavorites={showOnlyFavorites}
          onClearFavoritesFilter={() => setShowOnlyFavorites(false)}
        />
      </main>

      {/* Shopping Bag Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onClearCart={handleClearCart}
        whatsappNumber={settings.whatsappNumber}
      />

      {/* Footer */}
      <Footer
        onOpenAdmin={onOpenAdmin}
        syncState={syncState}
        whatsappNumber={settings.whatsappNumber}
        onTriggerSync={handleForceSync}
      />
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<'catalog' | 'admin'>(getInitialRoute);

  useEffect(() => {
    const onRouteChange = () => {
      setRoute(getInitialRoute());
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  const navigate = (target: 'catalog' | 'admin') => {
    if (window.location.pathname.toLowerCase().startsWith('/produto/')) {
      window.history.replaceState({}, '', target === 'admin' ? '/#admin' : '/#catalogo');
    } else {
      window.location.hash = target === 'admin' ? '#admin' : '#catalogo';
    }
    setRoute(target);
  };

  return (
    <ThemeProvider>
      <AuthProvider>
        {route === 'admin' ? (
          <AdminLayout onBackToCatalog={() => navigate('catalog')} />
        ) : (
          <PublicStorefront onOpenAdmin={() => navigate('admin')} />
        )}
      </AuthProvider>
    </ThemeProvider>
  );
}
