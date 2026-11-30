import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Plus, RotateCcw, Search, Trash2, UserCheck, X } from 'lucide-react';
import {
  ModalTransition,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  CREDIT_CARD_INSTALLMENT_RATES,
  calculateCardFee,
  formatCreditCardMethod,
  isCreditCardPaymentMethod,
  parseCardFeePercent,
  parseCardInstallments,
} from '../../lib/pricing.ts';
import type {
  CustomerSummaryRecord,
  OrderRecord,
  OrderStatus,
  ProductRecord,
} from '../../types/wh.ts';
import {
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  formatPhoneBR,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../utils/format.ts';

interface OrdersViewProps {
  initialStatusFilter?: string;
}

const STATUS_TABS = [
  { id: 'all', label: 'Todos' },
  { id: 'pendentes_receber', label: 'A Receber' },
  { id: 'pago', label: 'Pagos' },
  { id: 'cancelado', label: 'Cancelados' },
];

const MONTH_OPTIONS = [
  { id: 'all', label: 'Todos os Meses' },
  { id: '2026-11', label: 'Novembro 2026' },
  { id: '2026-10', label: 'Outubro 2026' },
  { id: '2026-09', label: 'Setembro 2026' },
  { id: '2026-08', label: 'Agosto 2026' },
];

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function parsePercentValue(raw: string): number {
  const cleaned = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(100, num);
}

function parseFeePercentInput(raw: string, installments: number): number {
  const cleaned = raw.trim().replace(',', '.').replace(/[^0-9.]/g, '');
  if (!cleaned) {
    return CREDIT_CARD_INSTALLMENT_RATES[installments] ?? CREDIT_CARD_INSTALLMENT_RATES[1];
  }
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return CREDIT_CARD_INSTALLMENT_RATES[installments] ?? CREDIT_CARD_INSTALLMENT_RATES[1];
  }
  return Math.min(99.99, Number(num.toFixed(2)));
}

export function OrdersView({ initialStatusFilter = 'all' }: OrdersViewProps) {
  const { apiFetch } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [customersList, setCustomersList] = useState<CustomerSummaryRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState(
    STATUS_TABS.some((t) => t.id === initialStatusFilter) ? initialStatusFilter : 'all'
  );
  const [monthFilter, setMonthFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Order detail / edit modal
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [editItems, setEditItems] = useState<Array<{ productId: number; quantity: number }>>([]);
  const [editDiscountMode, setEditDiscountMode] = useState<'fixed' | 'percent'>('fixed');
  const [discountInput, setDiscountInput] = useState('0');
  const [shippingInput, setShippingInput] = useState('0');
  const [paymentMethodInput, setPaymentMethodInput] = useState('Pix');
  const [editCardInstallments, setEditCardInstallments] = useState<number>(1);
  const [editCardFeeInput, setEditCardFeeInput] = useState<string>(
    CREDIT_CARD_INSTALLMENT_RATES[1].toFixed(2).replace('.', ',')
  );
  const [receiveAmountInput, setReceiveAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [changeNoteInput, setChangeNoteInput] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState(false);
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState(false);
  const [deletingOrder, setDeletingOrder] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // New Manual Order modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [customerSuggestOpen, setCustomerSuggestOpen] = useState(false);
  const [newDiscountMode, setNewDiscountMode] = useState<'fixed' | 'percent'>('fixed');
  const [newDiscount, setNewDiscount] = useState('0');
  const [newShipping, setNewShipping] = useState('0');
  const [newPaymentMethod, setNewPaymentMethod] = useState('Pix');
  const [newCardInstallments, setNewCardInstallments] = useState<number>(1);
  const [newCardFeeInput, setNewCardFeeInput] = useState<string>(
    CREDIT_CARD_INSTALLMENT_RATES[1].toFixed(2).replace('.', ',')
  );
  const [newSaleDate, setNewSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPaidAmount, setNewPaidAmount] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [confirmPaymentNow, setConfirmPaymentNow] = useState(true);
  const [newItems, setNewItems] = useState<Array<{ productId: number; quantity: number }>>([]);
  const [creatingOrder, setCreatingOrder] = useState(false);

  const availableProducts = useMemo(() => products.filter((p) => p.stockQty > 0), [products]);

  useEffect(() => {
    setStatusFilter(
      STATUS_TABS.some((t) => t.id === initialStatusFilter) ? initialStatusFilter : 'all'
    );
  }, [initialStatusFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ordersData, productsData, customersData] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>(
          `/api/admin/orders?status=${statusFilter}&month=${monthFilter}&search=${encodeURIComponent(search)}`
        ),
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products'),
        apiFetch<{ customers: CustomerSummaryRecord[] }>('/api/admin/customers').catch(() => ({
          customers: [],
        })),
      ]);
      setOrders(ordersData.orders);
      setProducts(productsData.products);
      setCustomersList(customersData.customers || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar pedidos.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, statusFilter, monthFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const customerSuggestions = useMemo(() => {
    const q = newCustomerName.trim().toLowerCase();
    const digits = newCustomerName.replace(/\D/g, '');
    if (!q) return [];
    return customersList
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (digits.length >= 2 && c.phone.replace(/\D/g, '').includes(digits))
      )
      .slice(0, 6);
  }, [customersList, newCustomerName]);

  const openOrderModal = (order: OrderRecord) => {
    setSelectedOrder(order);
    setEditItems(order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
    setEditDiscountMode('fixed');
    setDiscountInput(String(order.discount));
    setShippingInput(String(order.shippingCost));
    const isCard = isCreditCardPaymentMethod(order.paymentMethod);
    const inst = isCard ? parseCardInstallments(order.paymentMethod) : 1;
    const savedFee = isCard ? parseCardFeePercent(order.paymentMethod) : null;
    const initialFee =
      savedFee ?? CREDIT_CARD_INSTALLMENT_RATES[inst] ?? CREDIT_CARD_INSTALLMENT_RATES[1];
    setPaymentMethodInput(isCard ? 'Cartão de Crédito' : order.paymentMethod || 'Pix');
    setEditCardInstallments(inst);
    setEditCardFeeInput(initialFee.toFixed(2).replace('.', ','));
    setReceiveAmountInput(order.remainingAmount > 0 ? String(order.remainingAmount) : '');
    setNotesInput(order.notes || '');
    setChangeNoteInput('');
    setConfirmDeleteOrder(false);
    setModalError(null);
  };

  const canEditOrderItems = Boolean(
    selectedOrder && selectedOrder.status !== 'cancelado' && !selectedOrder.stockDeducted
  );

  const editSubtotal = useMemo(() => {
    if (!selectedOrder) return 0;
    if (canEditOrderItems && editItems.length > 0) {
      return Number(
        editItems
          .reduce((sum, item) => {
            const prod = products.find((p) => p.id === item.productId);
            const fallbackUnit =
              selectedOrder.items.find((i) => i.productId === item.productId)?.unitPrice ?? 0;
            return sum + (prod ? prod.salePrice : fallbackUnit) * item.quantity;
          }, 0)
          .toFixed(2)
      );
    }
    return selectedOrder.subtotal;
  }, [selectedOrder, canEditOrderItems, editItems, products]);

  const editDiscountComputed = useMemo(() => {
    if (!selectedOrder) return { amount: 0, couponLabel: '' };
    if (editDiscountMode === 'percent') {
      const pct = parsePercentValue(discountInput);
      const amount = Number(((editSubtotal * pct) / 100).toFixed(2));
      return {
        amount,
        couponLabel: pct > 0 ? `${pct}% OFF` : '',
      };
    }
    const fixed = Math.max(0, Number(discountInput || 0));
    return {
      amount: Number.isFinite(fixed) ? Number(fixed.toFixed(2)) : 0,
      couponLabel: '',
    };
  }, [selectedOrder, editSubtotal, editDiscountMode, discountInput]);

  const editGrossTotal = useMemo(() => {
    if (!selectedOrder) return 0;
    return Math.max(
      0,
      Number((editSubtotal - editDiscountComputed.amount + Number(shippingInput || 0)).toFixed(2))
    );
  }, [selectedOrder, editSubtotal, editDiscountComputed.amount, shippingInput]);

  const editCardFeePercent = useMemo(
    () => parseFeePercentInput(editCardFeeInput, editCardInstallments),
    [editCardFeeInput, editCardInstallments]
  );

  const editCardBreakdown = useMemo(() => {
    if (paymentMethodInput !== 'Cartão de Crédito') return null;
    return calculateCardFee(editGrossTotal, editCardInstallments, editCardFeePercent);
  }, [paymentMethodInput, editGrossTotal, editCardInstallments, editCardFeePercent]);

  const applyOrderUpdate = async (
    nextStatus: OrderStatus,
    nextPaymentStatus?: 'pendente' | 'parcial' | 'pago' | 'cancelado',
    registerPaymentAmount?: number,
    overrideChangeNote?: string
  ) => {
    if (!selectedOrder) return;
    setUpdatingOrder(true);
    setModalError(null);
    try {
      const resolvedMethod =
        paymentMethodInput === 'Cartão de Crédito'
          ? formatCreditCardMethod(editCardInstallments, editCardFeePercent)
          : paymentMethodInput;

      const data = await apiFetch<{ order: OrderRecord }>(
        `/api/admin/orders/${selectedOrder.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            paymentStatus: nextPaymentStatus ?? selectedOrder.paymentStatus,
            ...(canEditOrderItems && nextStatus !== 'cancelado' && editItems.length > 0
              ? { items: editItems }
              : {}),
            discount: editDiscountComputed.amount,
            ...(editDiscountMode === 'percent'
              ? { couponDiscount: editDiscountComputed.couponLabel }
              : {}),
            shippingCost: Number(shippingInput || 0),
            paymentMethod: resolvedMethod,
            ...(paymentMethodInput === 'Cartão de Crédito'
              ? {
                  cardInstallments: editCardInstallments,
                  cardFeePercent: editCardFeePercent,
                }
              : {}),
            ...(registerPaymentAmount && registerPaymentAmount > 0
              ? { registerPaymentAmount }
              : {}),
            notes: notesInput,
            changeNote: overrideChangeNote ?? changeNoteInput,
          }),
        }
      );
      if (data.order.stockDeducted !== selectedOrder.stockDeducted) {
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products')
          .then((p) => setProducts(p.products))
          .catch(() => undefined);
      }
      setSelectedOrder(data.order);
      setEditItems(data.order.items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
      setReceiveAmountInput(
        data.order.remainingAmount > 0 ? String(data.order.remainingAmount) : ''
      );
      setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
      setChangeNoteInput('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao atualizar pedido.');
    } finally {
      setUpdatingOrder(false);
    }
  };

  const handleDeleteOrder = async () => {
    if (!selectedOrder) return;
    setDeletingOrder(true);
    setModalError(null);
    try {
      await apiFetch(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'DELETE',
      });
      const deletedId = selectedOrder.id;
      const hadStockDeducted = selectedOrder.stockDeducted;
      setOrders((prev) => prev.filter((o) => o.id !== deletedId));
      setSelectedOrder(null);
      setConfirmDeleteOrder(false);
      if (hadStockDeducted) {
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products')
          .then((p) => setProducts(p.products))
          .catch(() => undefined);
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao excluir venda.');
    } finally {
      setDeletingOrder(false);
    }
  };

  const openCreateModal = () => {
    setNewCustomerName('');
    setNewCustomerPhone('');
    setCustomerSuggestOpen(false);
    setNewDiscountMode('fixed');
    setNewDiscount('0');
    setNewShipping('0');
    setNewPaymentMethod('Pix');
    setNewCardInstallments(1);
    setNewCardFeeInput(CREDIT_CARD_INSTALLMENT_RATES[1].toFixed(2).replace('.', ','));
    setNewSaleDate(new Date().toISOString().slice(0, 10));
    setNewPaidAmount('');
    setNewNotes('');
    setConfirmPaymentNow(true);
    setNewItems(availableProducts[0] ? [{ productId: availableProducts[0].id, quantity: 1 }] : []);
    setModalError(null);
    setNewModalOpen(true);
  };

  const newOrderSubtotal = useMemo(
    () =>
      newItems.reduce((acc, item) => {
        const prod = products.find((p) => p.id === item.productId);
        return acc + (prod ? prod.salePrice * item.quantity : 0);
      }, 0),
    [newItems, products]
  );

  const newDiscountComputed = useMemo(() => {
    if (newDiscountMode === 'percent') {
      const pct = parsePercentValue(newDiscount);
      const amount = Number(((newOrderSubtotal * pct) / 100).toFixed(2));
      return {
        amount: Math.min(newOrderSubtotal, amount),
        pct,
        couponLabel: pct > 0 ? `${pct}% OFF` : '',
      };
    }
    const fixed = Math.max(0, Number(newDiscount || 0));
    return {
      amount: Number.isFinite(fixed) ? Number(fixed.toFixed(2)) : 0,
      pct: 0,
      couponLabel: '',
    };
  }, [newDiscountMode, newDiscount, newOrderSubtotal]);

  const newOrderGrossTotal = useMemo(
    () =>
      Math.max(
        0,
        Number((newOrderSubtotal - newDiscountComputed.amount + Number(newShipping || 0)).toFixed(2))
      ),
    [newOrderSubtotal, newDiscountComputed.amount, newShipping]
  );

  const newCardFeePercent = useMemo(
    () => parseFeePercentInput(newCardFeeInput, newCardInstallments),
    [newCardFeeInput, newCardInstallments]
  );

  const newCardBreakdown = useMemo(() => {
    if (newPaymentMethod !== 'Cartão de Crédito') return null;
    const baseAmount = confirmPaymentNow
      ? newOrderGrossTotal
      : Math.min(newOrderGrossTotal, Math.max(0, Number(newPaidAmount || 0)));
    return calculateCardFee(baseAmount, newCardInstallments, newCardFeePercent);
  }, [
    newPaymentMethod,
    newOrderGrossTotal,
    newCardInstallments,
    newCardFeePercent,
    confirmPaymentNow,
    newPaidAmount,
  ]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (newItems.length === 0) {
      setModalError('Adicione pelo menos um produto com estoque disponível.');
      return;
    }
    setCreatingOrder(true);
    try {
      const resolvedMethod =
        newPaymentMethod === 'Cartão de Crédito'
          ? formatCreditCardMethod(newCardInstallments, newCardFeePercent)
          : newPaymentMethod;

      await apiFetch('/api/admin/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: newCustomerName,
          customerPhone: newCustomerPhone,
          items: newItems,
          discount: newDiscountComputed.amount,
          couponDiscount: newDiscountComputed.couponLabel,
          shippingCost: Number(newShipping || 0),
          paymentMethod: resolvedMethod,
          ...(newPaymentMethod === 'Cartão de Crédito'
            ? {
                cardInstallments: newCardInstallments,
                cardFeePercent: newCardFeePercent,
              }
            : {}),
          saleDate: newSaleDate,
          paidAmountInput: confirmPaymentNow ? undefined : Number(newPaidAmount || 0),
          confirmPaymentNow,
          notes: newNotes,
        }),
      });
      setNewModalOpen(false);
      await loadData();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao cadastrar pedido.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const filteredTotals = orders.reduce(
    (acc, o) => {
      if (o.status !== 'cancelado' && o.status !== 'aguardando_confirmacao') {
        acc.count += 1;
        acc.total += o.totalAmount;
        acc.paid += o.paidAmount;
        acc.remaining += o.remainingAmount;
      }
      return acc;
    },
    { count: 0, total: 0, paid: 0, remaining: 0 }
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || updatingOrder || creatingOrder || deletingOrder} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Vendas &amp; Gestão de Pedidos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Histórico completo por mês, garantias e controle de recebimentos, cupons e taxas de cartão.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4 text-amber-400" />
          Nova Venda / Pedido
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2.5 sm:gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto scrollbar-none max-w-full">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 sm:px-3 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg font-medium text-zinc-800"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-64">
              <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar cliente, peça ou garantia..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>
          </div>
        </div>

        {/* Filter Totals Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-zinc-500 block truncate">
              Vendas Listadas
            </span>
            <p className="text-xs sm:text-sm font-mono font-semibold text-zinc-950 tabular-nums truncate">
              {filteredTotals.count} ({orders.length} reg.)
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-zinc-500 block truncate">
              Valor Total (Bruto)
            </span>
            <p className="text-xs sm:text-sm font-mono font-semibold text-zinc-950 tabular-nums truncate">
              {formatBRL(filteredTotals.total)}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-zinc-500 block truncate">
              Líquido Recebido
            </span>
            <p className="text-xs sm:text-sm font-mono font-semibold text-emerald-700 tabular-nums truncate">
              {formatBRL(filteredTotals.paid)}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-zinc-500 block truncate">
              Saldo Pendente
            </span>
            <p className="text-xs sm:text-sm font-mono font-semibold text-amber-700 tabular-nums truncate">
              {formatBRL(filteredTotals.remaining)}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={7} />
        ) : orders.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum pedido encontrado para este filtro
            </p>
            <p className="text-xs text-zinc-500">
              Ajuste o filtro de mês/status ou cadastre uma nova venda.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Compact Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {orders.map((order) => {
                const isPaid = order.paymentStatus === 'pago' && order.status !== 'cancelado';
                const hasNetCardDiff =
                  order.paymentStatus === 'pago' &&
                  order.remainingAmount === 0 &&
                  order.paidAmount > 0 &&
                  order.paidAmount < order.totalAmount;
                return (
                  <div
                    key={`ord-mob-${order.id}`}
                    onClick={() => openOrderModal(order)}
                    className={
                      isPaid
                        ? 'p-3.5 space-y-1.5 bg-emerald-50/70 border-l-4 border-l-emerald-500 active:bg-emerald-50 cursor-pointer'
                        : 'p-3.5 space-y-1.5 active:bg-zinc-50 cursor-pointer'
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 truncate">
                          {order.customerName}
                        </p>
                        <p className="text-[10px] font-mono text-zinc-400">
                          {formatDateBR(order.saleDate || order.createdAt)} · #{order.orderCode}
                          {order.warrantyCodes ? ` · Gar: ${order.warrantyCodes}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap block">
                          {formatBRL(order.totalAmount)}
                        </span>
                        {hasNetCardDiff && (
                          <span className="text-[10px] font-mono text-emerald-700 whitespace-nowrap block">
                            Líq. {formatBRL(order.paidAmount)}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-zinc-700 line-clamp-1">
                      {order.itemsSummary || `${order.items.length} item(ns)`}
                    </p>

                    <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                      <span
                        className={
                          order.paymentStatus === 'pago'
                            ? 'text-emerald-700 font-medium truncate'
                            : order.paymentStatus === 'parcial'
                              ? 'text-amber-700 font-medium truncate'
                              : order.paymentStatus === 'cancelado'
                                ? 'text-red-700 truncate'
                                : 'text-zinc-600 truncate'
                        }
                      >
                        {PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus} ·{' '}
                        {order.paymentMethod}
                        {order.remainingAmount > 0 && (
                          <span className="ml-1 font-mono">
                            (Resta {formatBRL(order.remainingAmount)})
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-medium shrink-0 ${
                          order.status === 'cancelado'
                            ? 'text-red-700'
                            : order.status === 'pago' || order.status === 'concluido'
                              ? 'text-emerald-700'
                              : 'text-zinc-800'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[order.status] || order.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-5">Data / Cód.</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4">Peças</th>
                    <th className="py-3 px-4">Garantia / Cupom</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Pagamento</th>
                    <th className="py-3 px-5 text-right">Total / Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {orders.map((order) => {
                    const isPaid = order.paymentStatus === 'pago' && order.status !== 'cancelado';
                    const hasNetCardDiff =
                      order.paymentStatus === 'pago' &&
                      order.remainingAmount === 0 &&
                      order.paidAmount > 0 &&
                      order.paidAmount < order.totalAmount;
                    return (
                      <tr
                        key={order.id}
                        onClick={() => openOrderModal(order)}
                        className={
                          isPaid
                            ? 'bg-emerald-50/60 hover:bg-emerald-50 border-l-4 border-l-emerald-500 cursor-pointer transition-colors'
                            : 'hover:bg-zinc-50 cursor-pointer transition-colors'
                        }
                      >
                        <td className="py-3.5 px-5 font-mono text-xs text-zinc-900">
                          <p className="font-semibold">{formatDateBR(order.saleDate || order.createdAt)}</p>
                          <p className="text-[11px] text-zinc-400">#{order.orderCode}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-zinc-950">{order.customerName}</p>
                          {order.customerPhone && (
                            <p className="text-xs text-zinc-500 font-mono">
                              {formatPhoneBR(order.customerPhone)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-700 max-w-xs">
                          <p className="truncate font-medium">
                            {order.itemsSummary || `${order.items.length} item(ns)`}
                          </p>
                          {order.notes && (
                            <p className="text-[11px] text-zinc-400 truncate">{order.notes}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-600 font-mono">
                          <p>{order.warrantyCodes || '—'}</p>
                          {order.couponDiscount && (
                            <p className="text-[11px] text-amber-700">{order.couponDiscount}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium">
                          <span
                            className={
                              order.status === 'cancelado'
                                ? 'text-red-700'
                                : order.status === 'pago' || order.status === 'concluido'
                                  ? 'text-emerald-700'
                                  : 'text-zinc-800'
                            }
                          >
                            {ORDER_STATUS_LABELS[order.status] || order.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span
                            className={
                              order.paymentStatus === 'pago'
                                ? 'text-emerald-700 font-medium'
                                : order.paymentStatus === 'parcial'
                                  ? 'text-amber-700 font-medium'
                                  : order.paymentStatus === 'cancelado'
                                    ? 'text-red-700'
                                    : 'text-zinc-600'
                            }
                          >
                            {PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus} ·{' '}
                            {order.paymentMethod}
                          </span>
                          {order.remainingAmount > 0 && (
                            <p className="text-[11px] font-mono text-amber-700">
                              Resta {formatBRL(order.remainingAmount)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                          <p className="font-semibold text-zinc-950">
                            {formatBRL(order.totalAmount)}
                          </p>
                          {hasNetCardDiff && (
                            <p className="text-[11px] text-emerald-700 font-medium">
                              Líq: {formatBRL(order.paidAmount)}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Order Detail & Confirmation Modal */}
      <ModalTransition
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        maxWidthClass="max-w-3xl"
      >
        {selectedOrder && (
          <div className="bg-white rounded-xl w-full max-h-[90vh] overflow-y-auto border border-zinc-200 p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-3 sm:pb-4">
              <div>
                <p className="text-[11px] sm:text-xs text-zinc-500">
                  {selectedOrder.source === 'import_pdf'
                    ? 'Venda registrada (Planilha Histórica)'
                    : 'Pedido registrado no painel'}{' '}
                  · {formatDateBR(selectedOrder.saleDate || selectedOrder.createdAt)}
                </p>
                <h2 className="text-base sm:text-xl font-semibold text-zinc-950 font-mono mt-0.5 sm:mt-1">
                  Pedido #{selectedOrder.orderCode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-zinc-400 hover:text-zinc-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {modalError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-zinc-50 border border-zinc-200 text-xs">
              <div>
                <span className="text-zinc-500">Cliente</span>
                <p className="font-semibold text-zinc-950 text-sm mt-0.5">
                  {selectedOrder.customerName}
                </p>
                <p className="text-zinc-600 font-mono">
                  {selectedOrder.customerPhone ? formatPhoneBR(selectedOrder.customerPhone) : '—'}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Pagamento</span>
                <p className="font-semibold text-zinc-950 text-sm mt-0.5">
                  {PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus] || selectedOrder.paymentStatus}{' '}
                  <span className="text-xs font-normal text-zinc-500">
                    ({selectedOrder.paymentMethod})
                  </span>
                </p>
                <p className="text-zinc-600 font-mono">
                  {selectedOrder.remainingAmount === 0 &&
                  selectedOrder.paidAmount < selectedOrder.totalAmount
                    ? `Total: ${formatBRL(selectedOrder.totalAmount)} · Líquido: ${formatBRL(selectedOrder.paidAmount)}`
                    : `Pago: ${formatBRL(selectedOrder.paidAmount)} · Resta: ${formatBRL(selectedOrder.remainingAmount)}`}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Garantias &amp; Estoque</span>
                <p className="font-semibold text-zinc-950 text-sm mt-0.5 font-mono">
                  {selectedOrder.warrantyCodes || 'Sem código'}
                </p>
                <p className="text-zinc-600">
                  {selectedOrder.stockDeducted ? 'Estoque baixado' : 'Aguardando quitação'}
                </p>
              </div>
            </div>

            {selectedOrder.status === 'cancelado' && (
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-amber-950">Pedido cancelado</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Retire o status de cancelamento para voltar a editar peças, valores e pagamentos desta compra.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={updatingOrder}
                  onClick={() =>
                    applyOrderUpdate(
                      'confirmado',
                      'pendente',
                      undefined,
                      'Cancelamento retirado — pedido reaberto para edição.'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                  Retirar Cancelamento e Editar
                </button>
              </div>
            )}

            {/* Items Summary / Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-700">Produtos / Peças</h3>
                {canEditOrderItems && availableProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditItems((prev) => [
                        ...prev,
                        { productId: availableProducts[0].id, quantity: 1 },
                      ])
                    }
                    className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
                  >
                    + Adicionar produto
                  </button>
                )}
              </div>

              {canEditOrderItems && editItems.length > 0 ? (
                <div className="space-y-2">
                  {editItems.map((item, idx) => {
                    const prod = products.find((p) => p.id === item.productId);
                    const fallbackItem = selectedOrder.items.find((i) => i.productId === item.productId);
                    const unitPrice = prod ? prod.salePrice : fallbackItem?.unitPrice ?? 0;
                    const isSelectedOut = !availableProducts.some((p) => p.id === item.productId);
                    return (
                      <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <select
                          value={item.productId}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, productId: Number(e.target.value) } : it
                              )
                            )
                          }
                          className="flex-1 min-w-[180px] px-3 py-2 text-xs sm:text-sm border border-zinc-200 rounded-lg bg-white"
                        >
                          {isSelectedOut && (prod || fallbackItem) && (
                            <option value={item.productId}>
                              {prod
                                ? `${prod.name} (${formatBRL(prod.salePrice)} · est: ${prod.stockQty})`
                                : `${fallbackItem?.productName} (${formatBRL(fallbackItem?.unitPrice ?? 0)})`}
                            </option>
                          )}
                          {availableProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatBRL(p.salePrice)} · est: {p.stockQty})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) =>
                            setEditItems((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? { ...it, quantity: Math.max(1, Number(e.target.value)) }
                                  : it
                              )
                            )
                          }
                          className="w-20 px-2.5 py-2 text-xs sm:text-sm font-mono border border-zinc-200 rounded-lg"
                        />
                        <span className="w-24 text-right font-mono tabular-nums text-xs font-semibold text-zinc-900">
                          {formatBRL(unitPrice * item.quantity)}
                        </span>
                        {editItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Remover peça"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between pt-1 text-xs text-zinc-500">
                    <span>Subtotal das peças: {formatBRL(editSubtotal)}</span>
                    <span className="font-mono font-semibold text-zinc-900">
                      Total atualizado: {formatBRL(editGrossTotal)}
                    </span>
                  </div>
                </div>
              ) : selectedOrder.items.length > 0 ? (
                <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-medium text-zinc-950">{item.productName}</p>
                        <p className="text-zinc-500">
                          {item.category} · {item.quantity}x {formatBRL(item.unitPrice)}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-zinc-950">
                        {formatBRL(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-3 rounded-lg border border-zinc-200 text-xs text-zinc-800 bg-zinc-50">
                  {selectedOrder.itemsSummary}
                </div>
              )}
            </div>

            {/* Receive / Partial Payment Box */}
            {selectedOrder.remainingAmount > 0 && selectedOrder.status !== 'cancelado' && (
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-950">
                    Registrar Recebimento (Saldo em aberto: {formatBRL(selectedOrder.remainingAmount)})
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={selectedOrder.remainingAmount}
                    value={receiveAmountInput}
                    onChange={(e) => setReceiveAmountInput(e.target.value)}
                    placeholder="Valor recebido (R$)"
                    className="flex-1 px-3 py-2 text-sm font-mono bg-white border border-amber-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={updatingOrder || Number(receiveAmountInput || 0) <= 0}
                    onClick={() =>
                      applyOrderUpdate(
                        selectedOrder.status,
                        undefined,
                        Number(receiveAmountInput || 0)
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" />
                    Lançar Recebimento
                  </button>
                </div>
              </div>
            )}

            {/* Financial Adjustments */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-zinc-700">
                    Desconto / Cupom
                  </label>
                  <div className="inline-flex rounded-md border border-zinc-200 overflow-hidden text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditDiscountMode('fixed');
                        setDiscountInput(String(editDiscountComputed.amount));
                      }}
                      className={`px-1.5 py-0.5 cursor-pointer ${
                        editDiscountMode === 'fixed'
                          ? 'bg-zinc-950 text-white font-semibold'
                          : 'bg-white text-zinc-600'
                      }`}
                    >
                      R$
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditDiscountMode('percent');
                        setDiscountInput('0');
                      }}
                      className={`px-1.5 py-0.5 cursor-pointer ${
                        editDiscountMode === 'percent'
                          ? 'bg-zinc-950 text-white font-semibold'
                          : 'bg-white text-zinc-600'
                      }`}
                    >
                      % Off
                    </button>
                  </div>
                </div>
                {editDiscountMode === 'fixed' ? (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                  />
                ) : (
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="Ex: 5% off ou 10"
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                    />
                    <div className="flex items-center justify-between text-[10px]">
                      <div className="flex gap-1">
                        {[5, 10, 15].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setDiscountInput(`${pct}% off`)}
                            className="px-1.5 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-mono cursor-pointer"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <span className="font-mono text-emerald-700 font-medium">
                        -{formatBRL(editDiscountComputed.amount)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Frete (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={shippingInput}
                  onChange={(e) => setShippingInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Forma de Pagamento
                </label>
                <select
                  value={paymentMethodInput}
                  onChange={(e) => setPaymentMethodInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
                >
                  <option value="Pix">Pix</option>
                  <option value="Cartão de Crédito">Cartão de Crédito</option>
                  <option value="Cartão de Débito">Cartão de Débito</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Crediário">Crediário</option>
                </select>
              </div>
            </div>

            {paymentMethodInput === 'Cartão de Crédito' && (
              <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="h-4 w-4 text-amber-600 shrink-0" />
                    <div>
                      <label className="block text-xs font-semibold text-zinc-900">
                        Parcelamento e Taxa do Cartão
                      </label>
                      <p className="text-[11px] text-zinc-500">
                        Padrão Visa/Mastercard. Altere a taxa (%) caso seja outra bandeira.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={editCardInstallments}
                      onChange={(e) => {
                        const inst = Number(e.target.value);
                        setEditCardInstallments(inst);
                        setEditCardFeeInput(
                          (CREDIT_CARD_INSTALLMENT_RATES[inst] ?? CREDIT_CARD_INSTALLMENT_RATES[1])
                            .toFixed(2)
                            .replace('.', ',')
                        );
                      }}
                      className="px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg bg-white font-semibold"
                    >
                      {INSTALLMENT_OPTIONS.map((inst) => (
                        <option key={inst} value={inst}>
                          {inst}x (padrão {CREDIT_CARD_INSTALLMENT_RATES[inst].toFixed(2).replace('.', ',')}%)
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <label className="text-[11px] text-zinc-600 font-medium">Taxa %</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editCardFeeInput}
                        onChange={(e) => setEditCardFeeInput(e.target.value)}
                        className="w-20 px-2.5 py-2 text-xs font-mono border border-zinc-200 rounded-lg bg-white text-right font-semibold"
                      />
                    </div>
                    {editCardBreakdown && (
                      <div className="text-right font-mono ml-auto sm:ml-0">
                        <span className="text-[10px] text-zinc-500 block">
                          Taxa ({editCardBreakdown.feePercent.toFixed(2).replace('.', ',')}%): -
                          {formatBRL(editCardBreakdown.feeAmount)}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700">
                          Líquido: {formatBRL(editCardBreakdown.netReceived)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                {Math.abs(
                  editCardFeePercent -
                    (CREDIT_CARD_INSTALLMENT_RATES[editCardInstallments] ??
                      CREDIT_CARD_INSTALLMENT_RATES[1])
                ) >= 0.01 && (
                  <div className="flex items-center justify-between text-[11px] text-amber-700">
                    <span>Taxa personalizada aplicada (outra bandeira).</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditCardFeeInput(
                          (
                            CREDIT_CARD_INSTALLMENT_RATES[editCardInstallments] ??
                            CREDIT_CARD_INSTALLMENT_RATES[1]
                          )
                            .toFixed(2)
                            .replace('.', ',')
                        )
                      }
                      className="font-semibold underline hover:text-amber-900 cursor-pointer"
                    >
                      Restaurar padrão Visa/Master
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Observações internas do pedido
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Motivo / Nota no histórico
                </label>
                <input
                  type="text"
                  value={changeNoteInput}
                  onChange={(e) => setChangeNoteInput(e.target.value)}
                  placeholder="Ex: Comprovante Pix conferido"
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
            </div>

            {/* Workflow Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {selectedOrder.status === 'cancelado' ? (
                <>
                  <button
                    type="button"
                    disabled={updatingOrder || deletingOrder}
                    onClick={() =>
                      applyOrderUpdate(
                        'confirmado',
                        'pendente',
                        undefined,
                        'Cancelamento retirado — pedido reaberto para edição.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                    Retirar Cancelamento e Voltar a Editar
                  </button>
                  <button
                    type="button"
                    disabled={updatingOrder || deletingOrder}
                    onClick={() => setConfirmDeleteOrder((v) => !v)}
                    className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer ml-auto"
                    title="Excluir venda totalmente"
                    aria-label="Excluir venda totalmente"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={updatingOrder || deletingOrder}
                    onClick={() =>
                      applyOrderUpdate(selectedOrder.status, selectedOrder.paymentStatus)
                    }
                    className="px-4 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
                  >
                    Salvar Alterações
                  </button>

                  {selectedOrder.paymentStatus !== 'pago' && (
                    <button
                      type="button"
                      disabled={updatingOrder || deletingOrder}
                      onClick={() => applyOrderUpdate('pago', 'pago')}
                      className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                    >
                      Quitar Tudo e Baixar Estoque
                    </button>
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      disabled={updatingOrder || deletingOrder}
                      onClick={() => applyOrderUpdate('cancelado', 'cancelado')}
                      className="px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      Cancelar Pedido
                    </button>
                    <button
                      type="button"
                      disabled={updatingOrder || deletingOrder}
                      onClick={() => setConfirmDeleteOrder((v) => !v)}
                      className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      title="Excluir venda totalmente"
                      aria-label="Excluir venda totalmente"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}
            </div>

            {confirmDeleteOrder && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-red-800 font-medium">
                  Excluir totalmente a venda #{selectedOrder.orderCode}? O pedido e seus lançamentos financeiros serão apagados
                  {selectedOrder.stockDeducted ? ' e o estoque será estornado' : ''}.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={deletingOrder}
                    onClick={() => setConfirmDeleteOrder(false)}
                    className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-zinc-700 text-xs font-medium hover:bg-zinc-50 cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    disabled={deletingOrder}
                    onClick={handleDeleteOrder}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingOrder ? 'Excluindo...' : 'Excluir Totalmente'}
                  </button>
                </div>
              </div>
            )}

            {/* History Log */}
            {selectedOrder.history.length > 0 && (
              <div className="space-y-2 pt-4 border-t border-zinc-200">
                <h3 className="text-xs font-semibold text-zinc-700">Histórico de Alterações</h3>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {selectedOrder.history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-lg bg-zinc-50 border border-zinc-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <div>
                        <p className="font-medium text-zinc-900">{h.note}</p>
                        <p className="text-zinc-500">Por {h.changedByEmail}</p>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                        {formatDateTimeBR(h.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalTransition>

      {/* Create Manual Order Modal */}
      <ModalTransition
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={handleCreateOrder}
          className="bg-white rounded-xl w-full max-h-[90vh] overflow-y-auto border border-zinc-200 p-4 sm:p-6 space-y-4 sm:space-y-5"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3 sm:pb-4">
            <h2 className="text-base sm:text-lg font-semibold text-zinc-950">Cadastrar Nova Venda</h2>
            <button
              type="button"
              onClick={() => setNewModalOpen(false)}
              className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {modalError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1 relative">
              <label className="block text-xs font-medium text-zinc-700">Cliente *</label>
              <input
                type="text"
                required
                autoComplete="off"
                value={newCustomerName}
                onFocus={() => setCustomerSuggestOpen(true)}
                onBlur={() => {
                  setTimeout(() => setCustomerSuggestOpen(false), 120);
                }}
                onChange={(e) => {
                  setNewCustomerName(e.target.value);
                  setCustomerSuggestOpen(true);
                }}
                placeholder="Digite as primeiras letras..."
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
              {customerSuggestOpen && customerSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-zinc-200 rounded-lg shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                  {customerSuggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setNewCustomerName(c.name);
                        if (c.phone) {
                          setNewCustomerPhone(formatPhoneBR(c.phone));
                        }
                        setCustomerSuggestOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-zinc-50 border-b border-zinc-100 last:border-b-0 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 truncate flex items-center gap-1.5">
                          <UserCheck className="h-3 w-3 text-amber-600 shrink-0" />
                          {c.name}
                        </p>
                        {c.phone && (
                          <p className="text-[10px] font-mono text-zinc-500">
                            {formatPhoneBR(c.phone)}
                          </p>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {c.ordersCount} comp.
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">WhatsApp</label>
              <input
                type="tel"
                value={newCustomerPhone}
                onChange={(e) => setNewCustomerPhone(e.target.value)}
                placeholder="(81) 99999-9999"
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Data da Venda</label>
              <input
                type="date"
                value={newSaleDate}
                onChange={(e) => setNewSaleDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-700">Peças do Pedido</label>
              <button
                type="button"
                disabled={availableProducts.length === 0}
                onClick={() =>
                  availableProducts[0] &&
                  setNewItems((prev) => [
                    ...prev,
                    { productId: availableProducts[0].id, quantity: 1 },
                  ])
                }
                className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                + Adicionar produto
              </button>
            </div>
            {availableProducts.length === 0 ? (
              <div className="px-3 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                Nenhuma peça com estoque disponível no momento.
              </div>
            ) : (
              <div className="space-y-2">
                {newItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={item.productId}
                      onChange={(e) =>
                        setNewItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, productId: Number(e.target.value) } : it
                          )
                        )
                      }
                      className="flex-1 px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
                    >
                      {availableProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatBRL(p.salePrice)} · est: {p.stockQty})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) =>
                        setNewItems((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? { ...it, quantity: Math.max(1, Number(e.target.value)) }
                              : it
                          )
                        )
                      }
                      className="w-20 px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-zinc-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-700">Desconto / Cupom</label>
                <div className="inline-flex rounded-md border border-zinc-200 overflow-hidden text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      setNewDiscountMode('fixed');
                      setNewDiscount(String(newDiscountComputed.amount));
                    }}
                    className={`px-1.5 py-0.5 cursor-pointer ${
                      newDiscountMode === 'fixed'
                        ? 'bg-zinc-950 text-white font-semibold'
                        : 'bg-white text-zinc-600'
                    }`}
                  >
                    R$
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewDiscountMode('percent');
                      setNewDiscount('0');
                    }}
                    className={`px-1.5 py-0.5 cursor-pointer ${
                      newDiscountMode === 'percent'
                        ? 'bg-zinc-950 text-white font-semibold'
                        : 'bg-white text-zinc-600'
                    }`}
                  >
                    % Cupom
                  </button>
                </div>
              </div>

              {newDiscountMode === 'fixed' ? (
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newDiscount}
                  onChange={(e) => setNewDiscount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              ) : (
                <div className="space-y-1">
                  <input
                    type="text"
                    value={newDiscount}
                    onChange={(e) => setNewDiscount(e.target.value)}
                    placeholder="Ex: 5% off, 10% off"
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                  />
                  <div className="flex items-center justify-between text-[10px]">
                    <div className="flex gap-1">
                      {[5, 10, 15].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setNewDiscount(`${pct}% off`)}
                          className="px-1.5 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-mono cursor-pointer"
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-emerald-700 font-medium">
                      -{formatBRL(newDiscountComputed.amount)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Frete (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newShipping}
                onChange={(e) => setNewShipping(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                Forma de Pagamento
              </label>
              <select
                value={newPaymentMethod}
                onChange={(e) => setNewPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                <option value="Pix">Pix</option>
                <option value="Cartão de Crédito">Cartão de Crédito</option>
                <option value="Cartão de Débito">Cartão de Débito</option>
                <option value="Dinheiro">Dinheiro</option>
              </select>
            </div>
          </div>

          {newPaymentMethod === 'Cartão de Crédito' && (
            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CreditCard className="h-4 w-4 text-amber-600 shrink-0" />
                  <div>
                    <label className="block text-xs font-semibold text-zinc-900">
                      Parcelas e Taxa no Cartão de Crédito
                    </label>
                    <p className="text-[11px] text-zinc-500">
                      Padrão Visa/Mastercard. Altere a taxa (%) se for outra bandeira.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={newCardInstallments}
                    onChange={(e) => {
                      const inst = Number(e.target.value);
                      setNewCardInstallments(inst);
                      setNewCardFeeInput(
                        (CREDIT_CARD_INSTALLMENT_RATES[inst] ?? CREDIT_CARD_INSTALLMENT_RATES[1])
                          .toFixed(2)
                          .replace('.', ',')
                      );
                    }}
                    className="px-3 py-2 text-xs font-mono border border-zinc-200 rounded-lg bg-white font-semibold"
                  >
                    {INSTALLMENT_OPTIONS.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}x ({CREDIT_CARD_INSTALLMENT_RATES[inst].toFixed(2).replace('.', ',')}%)
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] text-zinc-600 font-medium">Taxa %</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={newCardFeeInput}
                      onChange={(e) => setNewCardFeeInput(e.target.value)}
                      className="w-20 px-2.5 py-2 text-xs font-mono border border-zinc-200 rounded-lg bg-white text-right font-semibold"
                    />
                  </div>
                  {newCardBreakdown && newCardBreakdown.grossAmount > 0 && (
                    <div className="text-right font-mono ml-auto sm:ml-0">
                      <span className="text-[10px] text-red-600 block">
                        Taxa {newCardBreakdown.feePercent.toFixed(2).replace('.', ',')}%: -
                        {formatBRL(newCardBreakdown.feeAmount)}
                      </span>
                      <span className="text-xs font-semibold text-emerald-700">
                        Recebe: {formatBRL(newCardBreakdown.netReceived)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              {Math.abs(
                newCardFeePercent -
                  (CREDIT_CARD_INSTALLMENT_RATES[newCardInstallments] ??
                    CREDIT_CARD_INSTALLMENT_RATES[1])
              ) >= 0.01 && (
                <div className="flex items-center justify-between text-[11px] text-amber-700">
                  <span>Taxa personalizada aplicada (outra bandeira).</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewCardFeeInput(
                        (
                          CREDIT_CARD_INSTALLMENT_RATES[newCardInstallments] ??
                          CREDIT_CARD_INSTALLMENT_RATES[1]
                        )
                          .toFixed(2)
                          .replace('.', ',')
                      )
                    }
                    className="font-semibold underline hover:text-amber-900 cursor-pointer"
                  >
                    Restaurar padrão Visa/Master
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">Observações</label>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmPaymentNow}
                onChange={(e) => setConfirmPaymentNow(e.target.checked)}
              />
              Pagamento integral confirmado (baixa automática de estoque e receita agora)
            </label>

            {!confirmPaymentNow && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Entrada / Valor já pago (R$) — deixe 0 se totalmente fiado
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newPaidAmount}
                  onChange={(e) => setNewPaidAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full sm:w-48 px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-zinc-200 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-xs text-zinc-500">
                {newCardBreakdown && newCardBreakdown.grossAmount > 0
                  ? `Total venda: ${formatBRL(newOrderGrossTotal)} · Líquido em conta (${newCardBreakdown.installments}x)`
                  : 'Total final'}
              </span>
              <p className="text-lg font-semibold font-mono tabular-nums text-zinc-950">
                {newCardBreakdown && newCardBreakdown.grossAmount > 0
                  ? formatBRL(newCardBreakdown.netReceived)
                  : formatBRL(newOrderGrossTotal)}
              </p>
            </div>
            <button
              type="submit"
              disabled={creatingOrder}
              className="px-5 py-2.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
            >
              {creatingOrder ? 'Salvando...' : 'Salvar Venda'}
            </button>
          </div>
        </form>
      </ModalTransition>
    </div>
  );
}
