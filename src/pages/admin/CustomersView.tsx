import React, { useCallback, useEffect, useState } from 'react';
import { Save, Search, X } from 'lucide-react';
import {
  ModalTransition,
  SkeletonBlock,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { CustomerSummaryRecord, OrderRecord } from '../../types/wh.ts';
import {
  formatBRL,
  formatDateBR,
  formatPhoneBR,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../utils/format.ts';

export function CustomersView() {
  const { apiFetch } = useAuth();
  const [customers, setCustomers] = useState<CustomerSummaryRecord[]>([]);
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummaryRecord | null>(null);
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPreferences, setEditPreferences] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ customers: CustomerSummaryRecord[] }>('/api/admin/customers');
      setCustomers(data.customers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar clientes.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCustomerHistory = async (cust: CustomerSummaryRecord) => {
    setSelectedCustomer(cust);
    setEditName(cust.name || '');
    setEditPhone(cust.phone || '');
    setEditPreferences(cust.preferences || '');
    setEditNotes(cust.notes || '');
    setProfileError(null);
    setLoadingOrders(true);
    try {
      const data = await apiFetch<{ orders: OrderRecord[] }>(
        `/api/admin/customers/${cust.id}/orders`
      );
      setCustomerOrders(data.orders);
    } catch {
      setCustomerOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  const handleSaveCustomerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setProfileError('Informe o nome do cliente.');
      return;
    }
    setSavingProfile(true);
    setProfileError(null);
    try {
      await apiFetch(`/api/admin/customers/${selectedCustomer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: trimmedName,
          phone: editPhone,
          preferences: editPreferences,
          notes: editNotes,
        }),
      });
      await loadCustomers();
      setSelectedCustomer((prev) =>
        prev
          ? {
              ...prev,
              name: trimmedName,
              phone: editPhone.replace(/\D/g, ''),
              preferences: editPreferences,
              notes: editNotes,
            }
          : null
      );
      setCustomerOrders((prev) => prev.map((o) => ({ ...o, customerName: trimmedName })));
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Erro ao atualizar dados do cliente.');
    } finally {
      setSavingProfile(false);
    }
  };

  const filtered = customers.filter((c) => {
    if (onlyPending && c.pendingBalance <= 0) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.pieceTypesSummary.toLowerCase().includes(q) ||
      c.preferences.toLowerCase().includes(q) ||
      (c.notes || '').toLowerCase().includes(q)
    );
  });

  const totalCustomers = customers.length;
  const totalPendingClients = customers.filter((c) => c.pendingBalance > 0).length;
  const totalPendingSum = customers.reduce((acc, c) => acc + c.pendingBalance, 0);

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || loadingOrders || savingProfile} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">Clientes</h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Carteira completa com histórico de compras, saldo em aberto, frequência e endereço de cada cliente.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setOnlyPending((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
              onlyPending
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            {onlyPending ? 'Mostrando A Receber' : `Com Pendências (${totalPendingClients})`}
          </button>

          <div className="relative flex-1 sm:flex-initial">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, peça ou endereço..."
              className="w-full sm:w-64 pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-zinc-500 truncate">Clientes Cadastrados</p>
          <p className="text-base sm:text-xl font-mono font-semibold text-zinc-950 mt-0.5 sm:mt-1 tabular-nums">
            {totalCustomers}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-zinc-500 truncate">Com Saldo Aberto</p>
          <p className="text-base sm:text-xl font-mono font-semibold text-amber-700 mt-0.5 sm:mt-1 tabular-nums">
            {totalPendingClients}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white border border-zinc-200 rounded-xl p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-zinc-500 truncate">Total a Receber na Carteira</p>
          <p className="text-base sm:text-xl font-mono font-semibold text-amber-700 mt-0.5 sm:mt-1 tabular-nums">
            {formatBRL(totalPendingSum)}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-zinc-500">Nenhum cliente encontrado.</div>
        ) : (
          <>
            {/* Mobile Compact Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {filtered.map((c) => (
                <div
                  key={`cust-mob-${c.id}`}
                  onClick={() => openCustomerHistory(c)}
                  className="p-3.5 space-y-2 active:bg-zinc-50 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-950 truncate">{c.name}</p>
                      <p className="text-[11px] font-mono text-zinc-500">
                        {c.phone ? formatPhoneBR(c.phone) : 'Sem WhatsApp'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono font-semibold text-zinc-950 tabular-nums">
                        {formatBRL(c.totalSpent)}
                      </p>
                      <p className="text-[10px] text-zinc-500">{c.ordersCount} compra(s)</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-zinc-50 border border-zinc-100 rounded-lg px-2.5 py-1.5 text-[11px]">
                    <div className="min-w-0">
                      <span className="text-zinc-400 block text-[10px]">Última compra</span>
                      <span className="font-mono text-zinc-700 tabular-nums">
                        {formatDateBR(c.lastPurchaseAt)}
                        {c.daysSinceLastPurchase !== null ? ` (${c.daysSinceLastPurchase}d)` : ''}
                      </span>
                    </div>
                    <div className="text-right min-w-0">
                      <span className="text-zinc-400 block text-[10px]">A receber</span>
                      {c.pendingBalance > 0 ? (
                        <span className="font-mono font-semibold text-amber-700 tabular-nums">
                          {formatBRL(c.pendingBalance)}
                        </span>
                      ) : (
                        <span className="font-mono text-emerald-700">Quitado</span>
                      )}
                    </div>
                  </div>

                  {(c.pieceTypesSummary || c.preferences || c.notes) && (
                    <p className="text-[11px] text-zinc-500 truncate">
                      {[c.pieceTypesSummary, c.preferences || c.notes].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-6">Cliente</th>
                    <th className="py-3 px-4 text-right">Compras</th>
                    <th className="py-3 px-4 text-right">Total Gasto</th>
                    <th className="py-3 px-4 text-right">A Receber</th>
                    <th className="py-3 px-4">Última Compra</th>
                    <th className="py-3 px-4">Tipos de Peça</th>
                    <th className="py-3 px-6">Endereço</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filtered.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => openCustomerHistory(c)}
                      className="hover:bg-zinc-50 cursor-pointer"
                    >
                      <td className="py-3.5 px-6">
                        <p className="font-medium text-zinc-950">{c.name}</p>
                        <p className="text-xs font-mono text-zinc-500">
                          {c.phone ? formatPhoneBR(c.phone) : 'Sem WhatsApp'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-700">
                        {c.ordersCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-zinc-950">
                        {formatBRL(c.totalSpent)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {c.pendingBalance > 0 ? (
                          <span className="font-semibold text-amber-700">
                            {formatBRL(c.pendingBalance)}
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 font-mono tabular-nums">
                        <p>{formatDateBR(c.lastPurchaseAt)}</p>
                        {c.daysSinceLastPurchase !== null && (
                          <p className="text-[11px] text-zinc-400">
                            há {c.daysSinceLastPurchase}d
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 max-w-[180px] truncate">
                        {c.pieceTypesSummary || '—'}
                      </td>
                      <td className="py-3.5 px-6 text-xs text-zinc-500 max-w-[200px] truncate">
                        {c.preferences || c.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Customer History & Profile Modal */}
      <ModalTransition
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        maxWidthClass="max-w-2xl"
      >
        {selectedCustomer && (
          <div className="bg-white rounded-xl w-full max-h-[88vh] overflow-y-auto border border-zinc-200 p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div className="min-w-0 pr-2">
                <h2 className="text-base sm:text-lg font-semibold text-zinc-950 truncate">
                  {selectedCustomer.name}
                </h2>
                <p className="text-[11px] sm:text-xs font-mono text-zinc-500">
                  {selectedCustomer.ordersCount} compra(s) · Total:{' '}
                  {formatBRL(selectedCustomer.totalSpent)}
                  {selectedCustomer.totalShippingPaid > 0
                    ? ` · Frete pago: ${formatBRL(selectedCustomer.totalShippingPaid)}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCustomerProfile}
              className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3"
            >
              {profileError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {profileError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-zinc-600">
                    Nome do Cliente *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-zinc-600">WhatsApp</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="(81) 99999-9999"
                    className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-zinc-600">Endereço</label>
                  <input
                    type="text"
                    value={editPreferences}
                    onChange={(e) => setEditPreferences(e.target.value)}
                    placeholder="Rua, número, bairro, cidade..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
                <div className="flex gap-2 items-end">
                  <div className="flex-1 space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-600">
                      Observações
                    </label>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer shrink-0"
                  >
                    <Save className="h-3.5 w-3.5 text-amber-400" />
                    {savingProfile ? 'Salvando...' : 'Salvar Ficha'}
                  </button>
                </div>
              </div>
            </form>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-zinc-700">Histórico de Pedidos</h3>
              {loadingOrders ? (
                <div className="space-y-2 py-2">
                  <SkeletonBlock className="h-14 w-full" />
                  <SkeletonBlock className="h-14 w-full" />
                </div>
              ) : customerOrders.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  Nenhum pedido registrado.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {customerOrders.map((o) => {
                    const isPaid = o.paymentStatus === 'pago' && o.status !== 'cancelado';
                    return (
                      <div
                        key={o.id}
                        className={
                          isPaid
                            ? 'p-3.5 rounded-lg border border-emerald-300 bg-emerald-50/70 space-y-1.5 text-xs'
                            : 'p-3.5 rounded-lg border border-zinc-200 space-y-1.5 text-xs'
                        }
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-zinc-950">
                            {formatDateBR(o.saleDate || o.createdAt)} · #{o.orderCode}
                          </span>
                          <span
                            className={
                              isPaid
                                ? 'px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold'
                                : o.status === 'cancelado'
                                  ? 'font-medium text-red-700'
                                  : 'font-medium text-zinc-700'
                            }
                          >
                            {ORDER_STATUS_LABELS[o.status] || o.status} ·{' '}
                            {PAYMENT_STATUS_LABELS[o.paymentStatus] || o.paymentStatus}
                          </span>
                        </div>
                        <p className="text-zinc-700 font-medium">
                          {o.itemsSummary ||
                            o.items.map((it) => `${it.quantity}x ${it.productName}`).join(', ')}
                        </p>
                        <div className="flex items-center justify-between pt-1.5 border-t border-zinc-100 text-zinc-500">
                          <span className="font-mono">
                            {o.paymentMethod} {o.warrantyCodes ? `· Garantia: ${o.warrantyCodes}` : ''}
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              isPaid ? 'text-emerald-700' : 'text-zinc-950'
                            }`}
                          >
                            {formatBRL(o.totalAmount)}
                            {o.remainingAmount > 0 && (
                              <span className="text-amber-700 ml-1">
                                (Resta {formatBRL(o.remainingAmount)})
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalTransition>
    </div>
  );
}
