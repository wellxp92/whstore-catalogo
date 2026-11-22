import { Component, type ErrorInfo, type ReactNode, Suspense, lazy, useState } from 'react';
import {
  BarChart3,
  Boxes,
  DollarSign,
  ExternalLink,
  Gem,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AdminPageTransition,
  CatalogGridSkeleton,
  DashboardSkeleton,
  ReportsSkeleton,
  SettingsSkeleton,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { AdminLogin } from './AdminLogin.tsx';

const DashboardView = lazy(() =>
  import('./DashboardView.tsx').then((m) => ({ default: m.DashboardView }))
);
const OrdersView = lazy(() =>
  import('./OrdersView.tsx').then((m) => ({ default: m.OrdersView }))
);
const StockView = lazy(() =>
  import('./StockView.tsx').then((m) => ({ default: m.StockView }))
);
const ProductsView = lazy(() =>
  import('./ProductsView.tsx').then((m) => ({ default: m.ProductsView }))
);
const CatalogAdminView = lazy(() =>
  import('./CatalogAdminView.tsx').then((m) => ({ default: m.CatalogAdminView }))
);
const CustomersView = lazy(() =>
  import('./CustomersView.tsx').then((m) => ({ default: m.CustomersView }))
);
const FinancialView = lazy(() =>
  import('./FinancialView.tsx').then((m) => ({ default: m.FinancialView }))
);
const ReportsView = lazy(() =>
  import('./ReportsView.tsx').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazy(() =>
  import('./SettingsView.tsx').then((m) => ({ default: m.SettingsView }))
);

type AdminTab =
  | 'dashboard'
  | 'orders'
  | 'stock'
  | 'products'
  | 'catalog'
  | 'customers'
  | 'financial'
  | 'reports'
  | 'settings';

interface AdminLayoutProps {
  onBackToCatalog: () => void;
}

class AdminErrorBoundary extends Component<
  { children: ReactNode; resetKey: string; onBackToCatalog: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; resetKey: string; onBackToCatalog: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Erro inesperado ao renderizar painel.' };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Admin view error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white border border-red-200 rounded-xl p-6 max-w-lg mx-auto my-8 space-y-3 text-center">
          <h2 className="text-base font-semibold text-zinc-950">
            Não foi possível exibir esta aba agora
          </h2>
          <p className="text-xs text-zinc-600">{this.state.message}</p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-medium cursor-pointer"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={this.props.onBackToCatalog}
              className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Voltar ao Catálogo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function AdminLayout({ onBackToCatalog }: AdminLayoutProps) {
  const { dbUser, deviceSlot, loading, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [ordersFilter, setOrdersFilter] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const reduced = useReducedMotion();

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-200 flex flex-col">
        <TopProgressBar active />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-sm w-full bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3 text-center">
            <div className="h-2 w-24 bg-zinc-800 rounded mx-auto animate-pulse" />
            <p className="text-xs text-zinc-400">Verificando credenciais e aparelho...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!dbUser) {
    return <AdminLogin onBackToCatalog={onBackToCatalog} />;
  }

  const canAccessFinance = dbUser.role === 'admin' || dbUser.role === 'gerente';

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    hidden?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'Vendas & Pedidos', icon: ShoppingBag },
    { id: 'stock', label: 'Estoque', icon: Boxes },
    { id: 'products', label: 'Produtos & Custos', icon: Gem },
    { id: 'catalog', label: 'Vitrine (Catálogo)', icon: Sparkles },
    { id: 'customers', label: 'Clientes', icon: Users },
    {
      id: 'financial',
      label: 'Financeiro & Invest.',
      icon: DollarSign,
      hidden: !canAccessFinance,
    },
    {
      id: 'reports',
      label: 'Relatórios',
      icon: BarChart3,
      hidden: !canAccessFinance,
    },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  const currentLabel = navItems.find((n) => n.id === activeTab)?.label || 'Dashboard';

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const renderSkeletonForTab = (tab: AdminTab) => {
    switch (tab) {
      case 'dashboard':
        return <DashboardSkeleton />;
      case 'catalog':
        return <CatalogGridSkeleton />;
      case 'settings':
        return <SettingsSkeleton />;
      case 'reports':
        return <ReportsSkeleton />;
      default:
        return (
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <TableSkeleton rows={7} />
          </div>
        );
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-300 border-r border-zinc-800">
      <div className="px-6 h-16 flex items-center justify-between border-b border-zinc-800">
        <span className="font-display text-2xl font-semibold text-white tracking-tight whitespace-nowrap">
          WH Store
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {navItems
          .filter((item) => !item.hidden)
          .map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'orders') setOrdersFilter('all');
                  selectTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-zinc-900 text-white border border-zinc-800'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/50 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-amber-400' : 'text-zinc-500'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
      </nav>

      <div className="p-4 border-t border-zinc-800 space-y-3">
        <button
          type="button"
          onClick={onBackToCatalog}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
        >
          <span>Catálogo Público</span>
          <ExternalLink className="h-3.5 w-3.5 text-amber-400" />
        </button>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{dbUser.name}</p>
            <p className="text-[11px] text-zinc-500 truncate capitalize">
              Perfil: {dbUser.role}
              {deviceSlot ? ` · Slot ${deviceSlot}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sair"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 flex overflow-x-hidden transition-colors duration-200`}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            key="mobile-drawer-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.05 : 0.18 }}
            className="fixed inset-0 z-50 bg-black/60 lg:hidden flex"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.aside
              key="mobile-drawer-panel"
              initial={reduced ? { opacity: 0 } : { x: -260 }}
              animate={{ x: 0, opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { x: -260 }}
              transition={{ duration: reduced ? 0.08 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-64 h-full"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className={`flex-1 min-w-0 flex flex-col ${isDark ? 'wh-admin-dark' : ''}`}>
        <header className="sticky top-0 z-20 h-13 sm:h-16 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 transition-colors">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1 text-zinc-700 hover:text-zinc-950 cursor-pointer shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-zinc-500 min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">WH Store Admin</span>
              <span className="sm:hidden font-semibold text-zinc-900 whitespace-nowrap">WH Admin</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-zinc-950 truncate">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] sm:text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-zinc-700 shrink-0" />
              )}
              <span className="hidden sm:inline">{isDark ? 'Modo Claro' : 'Modo Escuro'}</span>
            </button>

            <button
              type="button"
              onClick={onBackToCatalog}
              className="px-2.5 py-1.5 sm:px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] sm:text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Ver Vitrine
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <AdminErrorBoundary resetKey={activeTab} onBackToCatalog={onBackToCatalog}>
            <Suspense fallback={renderSkeletonForTab(activeTab)}>
              <AnimatePresence mode="wait">
                <AdminPageTransition tabKey={activeTab}>
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      onNavigateOrders={(filter) => {
                        setOrdersFilter(filter || 'all');
                        setActiveTab('orders');
                      }}
                      onNavigateStock={() => setActiveTab('stock')}
                    />
                  )}
                  {activeTab === 'orders' && <OrdersView initialStatusFilter={ordersFilter} />}
                  {activeTab === 'stock' && <StockView />}
                  {activeTab === 'products' && <ProductsView />}
                  {activeTab === 'catalog' && <CatalogAdminView />}
                  {activeTab === 'customers' && <CustomersView />}
                  {activeTab === 'financial' && canAccessFinance && <FinancialView />}
                  {activeTab === 'reports' && canAccessFinance && <ReportsView />}
                  {activeTab === 'settings' && <SettingsView />}
                </AdminPageTransition>
              </AnimatePresence>
            </Suspense>
          </AdminErrorBoundary>
        </main>
      </div>
    </div>
  );
}
