import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Search, Trash2, X } from 'lucide-react';
import {
  ModalTransition,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { OrderRecord, OrderStatus, ProductRecord } from '../../types/wh.ts';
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

export function OrdersView({ initialStatusFilter = 'all' }: OrdersViewProps) {
  const { apiFetch } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState(
    STATUS_TABS.some((t) => t.id === initialStatusFilter) ? initialStatusFilter : 'all'
  );
  const [monthFilter, setMonthFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [discountInput, setDiscountInput] = useState('0');
  const [shippingInput, setShippingInput] = useState('0');
  const [paymentMethodInput, setPaymentMethodInput] = useState('Pix');
  const [receiveAmountInput, setReceiveAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [changeNoteInput, setChangeNoteInput] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // New Manual Order modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newDiscount, setNewDiscount] = useState('0');
  const [newShipping, setNewShipping] = useState('0');
  const [newPaymentMethod, setNewPaymentMethod] = useState('Pix');
  const [newSaleDate, setNewSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPaidAmount, setNewPaidAmount] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [confirmPaymentNow, setConfirmPaymentNow] = useState(true);
  const [newItems, setNewItems] = useState<Array<{ productId: number; quantity: number }>>([]);
  const [creatingOrder, setCreatingOrder] = useState(false);

  useEffect(() => {
    setStatusFilter(
      STATUS_TABS.some((t) => t.id === initialStatusFilter) ? initialStatusFilter : 'all'
    );
  }, [initialStatusFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ordersData, productsData] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>(
          `/api/admin/orders?status=${statusFilter}&month=${monthFilter}&search=${encodeURIComponent(search)}`
        ),
        apiFetch<{ products: ProductRecord[] }>('/api/admin/products'),
      ]);
      setOrders(ordersData.orders);
      setProducts(productsData.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar pedidos.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, statusFilter, monthFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openOrderModal = (order: OrderRecord) => {
    setSelectedOrder(order);
    setDiscountInput(String(order.discount));
    setShippingInput(String(order.shippingCost));
    setPaymentMethodInput(order.paymentMethod || 'Pix');
    setReceiveAmountInput(order.remainingAmount > 0 ? String(order.remainingAmount) : '');
    setNotesInput(order.notes || '');
    setChangeNoteInput('');
    setModalError(null);
  };

  const applyOrderUpdate = async (
    nextStatus: OrderStatus,
    nextPaymentStatus?: 'pendente' | 'parcial' | 'pago' | 'cancelado',
    registerPaymentAmount?: number
  ) => {
    if (!selectedOrder) return;
    setUpdatingOrder(true);
    setModalError(null);
    try {
      const data = await apiFetch<{ order: OrderRecord }>(
        `/api/admin/orders/${selectedOrder.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            paymentStatus: nextPaymentStatus ?? selectedOrder.paymentStatus,
            discount: Number(discountInput || 0),
            shippingCost: Number(shippingInput || 0),
            paymentMethod: paymentMethodInput,
            ...(registerPaymentAmount && registerPaymentAmount > 0
              ? { registerPaymentAmount }
              : {}),
            notes: notesInput,
            changeNote: changeNoteInput,
          }),
        }
      );
      setSelectedOrder(data.order);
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

  const openCreateModal = () => {
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewDiscount('0');
    setNewShipping('0');
    setNewPaymentMethod('Pix');
    setNewSaleDate(new Date().toISOString().slice(0, 10));
    setNewPaidAmount('');
    setNewNotes('');
    setConfirmPaymentNow(true);
    setNewItems(products[0] ? [{ productId: products[0].id, quantity: 1 }] : []);
    setModalError(null);
    setNewModalOpen(true);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (newItems.length === 0) {
      setModalError('Adicione pelo menos um produto.');
      return;
    }
    setCreatingOrder(true);
    try {
      await apiFetch('/api/admin/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: newCustomerName,
          customerPhone: newCustomerPhone,
          items: newItems,
          discount: Number(newDiscount || 0),
          shippingCost: Number(newShipping || 0),
          paymentMethod: newPaymentMethod,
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

  const newOrderSubtotal = newItems.reduce((acc, item) => {
    const prod = products.find((p) => p.id === item.productId);
    return acc + (prod ? prod.salePrice * item.quantity : 0);
  }, 0);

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
      <TopProgressBar active={loading || updatingOrder || creatingOrder} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Vendas &amp; Gestão de Pedidos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Histórico completo por mês, garantias e controle de recebimentos e parcelas em aberto.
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
              Valor Total
            </span>
            <p className="text-xs sm:text-sm font-mono font-semibold text-zinc-950 tabular-nums truncate">
              {formatBRL(filteredTotals.total)}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-zinc-500 block truncate">
              Recebido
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
              {orders.map((order) => (
                <div
                  key={`ord-mob-${order.id}`}
                  onClick={() => openOrderModal(order)}
                  className="p-3.5 space-y-1.5 active:bg-zinc-50 cursor-pointer"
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
                    <span className="text-xs font-mono font-semibold text-zinc-950 tabular-nums shrink-0 whitespace-nowrap">
                      {formatBRL(order.totalAmount)}
                    </span>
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
              ))}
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
                    <th className="py-3 px-5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {orders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => openOrderModal(order)}
                      className="hover:bg-zinc-50 cursor-pointer transition-colors"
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
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-zinc-950">
                        {formatBRL(order.totalAmount)}
                      </td>
                    </tr>
                  ))}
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
                  {PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus] || selectedOrder.paymentStatus}
                </p>
                <p className="text-zinc-600 font-mono">
                  Pago: {formatBRL(selectedOrder.paidAmount)} · Resta:{' '}
                  {formatBRL(selectedOrder.remainingAmount)}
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

            {/* Items Summary */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-zinc-700">Produtos / Peças</h3>
              {selectedOrder.items.length > 0 ? (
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
                <label className="block text-xs font-medium text-zinc-700">Desconto (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
                />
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
              {selectedOrder.paymentStatus !== 'pago' && selectedOrder.status !== 'cancelado' && (
                <button
                  type="button"
                  disabled={updatingOrder}
                  onClick={() => applyOrderUpdate('pago', 'pago')}
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  Quitar Tudo e Baixar Estoque
                </button>
              )}

              {selectedOrder.status !== 'cancelado' && (
                <button
                  type="button"
                  disabled={updatingOrder}
                  onClick={() => applyOrderUpdate('cancelado', 'cancelado')}
                  className="px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer ml-auto"
                >
                  Cancelar Pedido
                </button>
              )}
            </div>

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
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Cliente *</label>
              <input
                type="text"
                required
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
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
                onClick={() =>
                  products[0] &&
                  setNewItems((prev) => [...prev, { productId: products[0].id, quantity: 1 }])
                }
                className="text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
              >
                + Adicionar produto
              </button>
            </div>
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
                    {products.map((p) => (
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Desconto (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newDiscount}
                onChange={(e) => setNewDiscount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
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

          <div className="pt-4 border-t border-zinc-200 flex items-center justify-between">
            <div>
              <span className="text-xs text-zinc-500">Total final</span>
              <p className="text-lg font-semibold font-mono tabular-nums text-zinc-950">
                {formatBRL(
                  Math.max(
                    0,
                    newOrderSubtotal - Number(newDiscount || 0) + Number(newShipping || 0)
                  )
                )}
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
