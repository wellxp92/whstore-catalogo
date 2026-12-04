import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Calendar, Check, Landmark, Pencil, Plus, Store, Trash2, X } from 'lucide-react';
import {
  ModalTransition,
  TableSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  INVESTMENT_PAYMENT_METHODS,
  getDefaultCreditFirstBillMonth,
  getInvestmentDisplayPeriod,
  isCashPaymentMethod,
  isInvestmentCreditMethod,
  isPixPaymentMethod,
  resolveInvestmentInstallments,
} from '../../lib/pricing.ts';
import type { FinancialEntryRecord, InvestmentRecord } from '../../types/wh.ts';
import { formatBRL, formatDateBR } from '../../utils/format.ts';

interface FinancialSummary {
  revenues: number;
  expenses: number;
  productCosts: number;
  grossProfit: number;
  netProfit: number;
  accountsReceivable: number;
  bankBalance: number;
  cashBalance: number;
}

interface SupplierTotalSummary {
  supplier: string;
  count: number;
  totalAmount: number;
  lastDate: string;
}

interface InvestmentsResponse {
  totalInvested: number;
  count: number;
  supplierTotals?: SupplierTotalSummary[];
  monthlyInstallments: Array<{ month?: string; monthLabel: string; label?: string; amount: number }>;
  investments: InvestmentRecord[];
}

export function FinancialView() {
  const { apiFetch } = useAuth();
  const [subTab, setSubTab] = useState<'cashflow' | 'investments'>('cashflow');
  const [period, setPeriod] = useState('all');
  const [summary, setSummary] = useState<FinancialSummary>({
    revenues: 0,
    expenses: 0,
    productCosts: 0,
    grossProfit: 0,
    netProfit: 0,
    accountsReceivable: 0,
    bankBalance: 0,
    cashBalance: 0,
  });
  const [entries, setEntries] = useState<FinancialEntryRecord[]>([]);
  const [investmentsData, setInvestmentsData] = useState<InvestmentsResponse>({
    totalInvested: 0,
    count: 0,
    supplierTotals: [],
    monthlyInstallments: [],
    investments: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Bank Balance ("Valor em Conta" Pix) & Cash Balance ("Dinheiro em Espécie") inline edits
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState('0');
  const [savingBalance, setSavingBalance] = useState(false);

  const [editingCashBalance, setEditingCashBalance] = useState(false);
  const [cashBalanceInput, setCashBalanceInput] = useState('0');
  const [savingCashBalance, setSavingCashBalance] = useState(false);

  // New Entry Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<'despesa' | 'receita' | 'a_receber'>('despesa');
  const [category, setCategory] = useState('Embalagens');
  const [paymentMethod, setPaymentMethod] = useState('Pix');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [balanceNotice, setBalanceNotice] = useState<string | null>(null);

  // New Investment Modal
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invDate, setInvDate] = useState(new Date().toISOString().slice(0, 10));
  const [invSupplier, setInvSupplier] = useState('');
  const [invDesc, setInvDesc] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invPaymentInfo, setInvPaymentInfo] = useState<string>('Pix');
  const [invInstallmentsCount, setInvInstallmentsCount] = useState('1');
  const [invStartMonth, setInvStartMonth] = useState(() =>
    getDefaultCreditFirstBillMonth(new Date().toISOString().slice(0, 10))
  );
  const [invStartMonthTouched, setInvStartMonthTouched] = useState(false);
  const [entryToDelete, setEntryToDelete] = useState<FinancialEntryRecord | null>(null);

  const isInvCredit = isInvestmentCreditMethod(invPaymentInfo);
  const invCreditPreview = useMemo(() => {
    if (!isInvCredit) return null;
    const numericVal = Number(String(invAmount || '').replace(',', '.'));
    return resolveInvestmentInstallments({
      investmentDate: invDate,
      totalAmount: Number.isFinite(numericVal) && numericVal > 0 ? numericVal : 0,
      paymentMethod: invPaymentInfo,
      installmentsCount: Number(invInstallmentsCount || 1),
      startMonth: invStartMonth,
    });
  }, [isInvCredit, invAmount, invDate, invPaymentInfo, invInstallmentsCount, invStartMonth]);

  const loadFinancial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [finData, invData] = await Promise.all([
        apiFetch<{ summary: FinancialSummary; entries: FinancialEntryRecord[] }>(
          `/api/admin/financial?period=${period}`
        ),
        apiFetch<InvestmentsResponse>('/api/admin/investments'),
      ]);
      setSummary({
        ...finData.summary,
        bankBalance: finData.summary.bankBalance ?? 0,
        cashBalance: finData.summary.cashBalance ?? 0,
      });
      setBalanceInput(String(finData.summary.bankBalance ?? 0));
      setCashBalanceInput(String(finData.summary.cashBalance ?? 0));
      setEntries(finData.entries);
      setInvestmentsData(invData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar módulo financeiro.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, period]);

  useEffect(() => {
    loadFinancial();
  }, [loadFinancial]);

  const supplierTotals = useMemo<SupplierTotalSummary[]>(() => {
    if (investmentsData.supplierTotals && investmentsData.supplierTotals.length > 0) {
      return investmentsData.supplierTotals;
    }
    const map = new Map<string, SupplierTotalSummary>();
    for (const inv of investmentsData.investments) {
      const label = (inv.supplier || 'Sem fornecedor').trim();
      const key = label.toLowerCase();
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          supplier: label,
          count: 1,
          totalAmount: inv.totalAmount,
          lastDate: inv.investmentDate,
        });
      } else {
        prev.count += 1;
        prev.totalAmount = Number((prev.totalAmount + inv.totalAmount).toFixed(2));
        if (inv.investmentDate > prev.lastDate) prev.lastDate = inv.investmentDate;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [investmentsData]);

  const buildCombinedBalanceNotice = (
    bankUpdate?: { previousBalance: number; newBalance: number; delta: number } | null,
    cashUpdate?: { previousBalance: number; newBalance: number; delta: number } | null
  ): string | null => {
    const parts: string[] = [];
    if (bankUpdate) {
      const sign = bankUpdate.delta >= 0 ? '+' : '-';
      parts.push(
        `Pix em Conta (${sign}${formatBRL(Math.abs(bankUpdate.delta))} → ${formatBRL(bankUpdate.newBalance)})`
      );
    }
    if (cashUpdate) {
      const sign = cashUpdate.delta >= 0 ? '+' : '-';
      parts.push(
        `Dinheiro em Espécie (${sign}${formatBRL(Math.abs(cashUpdate.delta))} → ${formatBRL(cashUpdate.newBalance)})`
      );
    }
    return parts.length > 0 ? `Saldo atualizado automaticamente: ${parts.join(' · ')}.` : null;
  };

  const handleSaveBankBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(balanceInput.replace(',', '.'));
    if (!Number.isFinite(numericVal)) {
      setError('Informe um valor válido para o saldo em conta.');
      return;
    }
    setSavingBalance(true);
    setError(null);
    try {
      const res = await apiFetch<{ bankBalance: number; cashBalance?: number }>(
        '/api/admin/financial/bank-balance',
        {
          method: 'PATCH',
          body: JSON.stringify({ bankBalance: numericVal }),
        }
      );
      setSummary((prev) => ({
        ...prev,
        bankBalance: res.bankBalance,
        ...(res.cashBalance !== undefined ? { cashBalance: res.cashBalance } : {}),
      }));
      setBalanceInput(String(res.bankBalance));
      setEditingBalance(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar valor em conta.');
    } finally {
      setSavingBalance(false);
    }
  };

  const handleSaveCashBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(cashBalanceInput.replace(',', '.'));
    if (!Number.isFinite(numericVal)) {
      setError('Informe um valor válido para o dinheiro em espécie.');
      return;
    }
    setSavingCashBalance(true);
    setError(null);
    try {
      const res = await apiFetch<{ bankBalance: number; cashBalance: number }>(
        '/api/admin/financial/bank-balance',
        {
          method: 'PATCH',
          body: JSON.stringify({ cashBalance: numericVal }),
        }
      );
      setSummary((prev) => ({
        ...prev,
        bankBalance: res.bankBalance,
        cashBalance: res.cashBalance,
      }));
      setCashBalanceInput(String(res.cashBalance));
      setEditingCashBalance(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar dinheiro em espécie.');
    } finally {
      setSavingCashBalance(false);
    }
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBalanceNotice(null);
    try {
      const res = await apiFetch<{
        entry: FinancialEntryRecord;
        bankBalanceUpdate?: { previousBalance: number; newBalance: number; delta: number } | null;
        cashBalanceUpdate?: { previousBalance: number; newBalance: number; delta: number } | null;
      }>('/api/admin/financial', {
        method: 'POST',
        body: JSON.stringify({
          type,
          category,
          paymentMethod,
          description,
          amount: Number(amount),
          dueDate,
        }),
      });
      setModalOpen(false);
      setDescription('');
      setAmount('');
      const notice = buildCombinedBalanceNotice(res.bankBalanceUpdate, res.cashBalanceUpdate);
      if (notice) setBalanceNotice(notice);
      await loadFinancial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar lançamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvestment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const creditSelected = isInvestmentCreditMethod(invPaymentInfo);
      await apiFetch('/api/admin/investments', {
        method: 'POST',
        body: JSON.stringify({
          investmentDate: invDate,
          supplier: invSupplier,
          description: invDesc,
          totalAmount: Number(String(invAmount).replace(',', '.')),
          paymentInfo: invPaymentInfo,
          installmentsCount: creditSelected ? Number(invInstallmentsCount || 1) : 1,
          startMonth: creditSelected ? invStartMonth : undefined,
        }),
      });
      setInvModalOpen(false);
      setInvSupplier('');
      setInvDesc('');
      setInvAmount('');
      setInvPaymentInfo('Pix');
      setInvInstallmentsCount('1');
      setInvStartMonth(getDefaultCreditFirstBillMonth(invDate));
      setInvStartMonthTouched(false);
      await loadFinancial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar investimento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvestment = async (id: number) => {
    try {
      await apiFetch(`/api/admin/investments/${id}`, { method: 'DELETE' });
      await loadFinancial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover investimento.');
    }
  };

  const handleSettle = async (id: number, status: 'liquidado' | 'cancelado') => {
    try {
      const res = await apiFetch<{
        bankBalanceUpdate?: { previousBalance: number; newBalance: number; delta: number } | null;
        cashBalanceUpdate?: { previousBalance: number; newBalance: number; delta: number } | null;
      }>(`/api/admin/financial/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const notice = buildCombinedBalanceNotice(res.bankBalanceUpdate, res.cashBalanceUpdate);
      if (notice) setBalanceNotice(notice);
      await loadFinancial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar lançamento.');
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!entryToDelete) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/financial/${entryToDelete.id}`, { method: 'DELETE' });
      setEntryToDelete(null);
      await loadFinancial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir lançamento do extrato.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <TopProgressBar active={loading || saving || savingBalance || savingCashBalance} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
            Financeiro &amp; Investimentos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500">
            Fluxo de caixa, saldo Pix em conta, dinheiro em espécie, recebíveis e compras por fornecedor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'cashflow' && (
            <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg">
              {[
                { id: 'all', label: 'Tudo' },
                { id: '90d', label: '90 dias' },
                { id: '30d', label: '30 dias' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    period === p.id ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => (subTab === 'cashflow' ? setModalOpen(true) : setInvModalOpen(true))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-lg bg-zinc-950 text-white text-[11px] sm:text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
            {subTab === 'cashflow' ? 'Novo Lançamento' : 'Novo Investimento'}
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-full sm:w-fit overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setSubTab('cashflow')}
          className={`px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'cashflow' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
          }`}
        >
          Fluxo de Caixa &amp; Recebíveis
        </button>
        <button
          type="button"
          onClick={() => setSubTab('investments')}
          className={`px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'investments' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
          }`}
        >
          Investimentos ({investmentsData.count})
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {subTab === 'cashflow' ? (
        <div className="space-y-4 sm:space-y-6">
          {/* Cashflow KPI Grid (com Valor em Conta Pix, Dinheiro em Espécie e Saldo Total) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Receitas Recebidas</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-0.5 sm:mt-1 truncate">
                {formatBRL(summary.revenues)}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Custos (CMV)</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {formatBRL(summary.productCosts)}
              </p>
            </div>
            <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-3 sm:p-5 text-white">
              <p className="text-[11px] sm:text-xs text-amber-400">Lucro Líquido Apurado</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums mt-0.5 sm:mt-1 truncate">
                {formatBRL(summary.netProfit)}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Contas a Receber</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-0.5 sm:mt-1 truncate">
                {formatBRL(summary.accountsReceivable)}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Despesas Operacionais</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-red-700 mt-0.5 sm:mt-1 truncate">
                {formatBRL(summary.expenses)}
              </p>
            </div>

            {/* Valor em Conta (Pix) */}
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs text-zinc-500 flex items-center gap-1.5">
                  <Landmark className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  Valor em Conta (Pix)
                </p>
                {!editingBalance && (
                  <button
                    type="button"
                    onClick={() => {
                      setBalanceInput(String(summary.bankBalance ?? 0));
                      setEditingBalance(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    Atualizar
                  </button>
                )}
              </div>

              {!editingBalance ? (
                <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 truncate">
                  {formatBRL(summary.bankBalance)}
                </p>
              ) : (
                <form onSubmit={handleSaveBankBalance} className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="number"
                    step="0.01"
                    autoFocus
                    value={balanceInput}
                    onChange={(e) => setBalanceInput(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-1.5 text-sm font-mono border border-zinc-300 rounded-lg bg-white"
                    placeholder="0.00"
                  />
                  <button
                    type="submit"
                    disabled={savingBalance}
                    title="Salvar saldo Pix"
                    className="p-2 rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Check className="h-3.5 w-3.5 text-amber-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBalance(false)}
                    title="Cancelar"
                    className="p-2 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              )}
            </div>

            {/* Dinheiro em Espécie */}
            <div className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs text-zinc-500 flex items-center gap-1.5">
                  <Banknote className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  Dinheiro em Espécie
                </p>
                {!editingCashBalance && (
                  <button
                    type="button"
                    onClick={() => {
                      setCashBalanceInput(String(summary.cashBalance ?? 0));
                      setEditingCashBalance(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    Atualizar
                  </button>
                )}
              </div>

              {!editingCashBalance ? (
                <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-emerald-700 truncate">
                  {formatBRL(summary.cashBalance)}
                </p>
              ) : (
                <form onSubmit={handleSaveCashBalance} className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="number"
                    step="0.01"
                    autoFocus
                    value={cashBalanceInput}
                    onChange={(e) => setCashBalanceInput(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-1.5 text-sm font-mono border border-zinc-300 rounded-lg bg-white"
                    placeholder="0.00"
                  />
                  <button
                    type="submit"
                    disabled={savingCashBalance}
                    title="Salvar saldo em espécie"
                    className="p-2 rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Check className="h-3.5 w-3.5 text-amber-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCashBalance(false)}
                    title="Cancelar"
                    className="p-2 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              )}
            </div>

            {/* Saldo Combinado Pix + Espécie */}
            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Saldo Total (Pix + Espécie)</p>
              <p className="text-base sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {formatBRL((summary.bankBalance ?? 0) + (summary.cashBalance ?? 0))}
              </p>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                Extrato de Movimentações ({entries.length})
              </h2>
              {balanceNotice && (
                <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                  {balanceNotice}
                </span>
              )}
            </div>

            {loading ? (
              <TableSkeleton rows={6} />
            ) : (
              <>
                {/* Mobile Cashflow Cards */}
                <div className="md:hidden divide-y divide-zinc-100">
                  {entries.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-500">
                      Nenhum lançamento financeiro no período selecionado.
                    </p>
                  ) : (
                    entries.slice(0, 120).map((entry) => (
                      <div key={`mob-fin-${entry.id}`} className="p-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-zinc-950 leading-tight">
                              {entry.description}
                            </p>
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              {entry.category}
                              {entry.paymentMethod ? ` · ${entry.paymentMethod}` : ''} ·{' '}
                              <span className="font-mono">
                                {entry.dueDate ? formatDateBR(entry.dueDate) : formatDateBR(entry.createdAt)}
                              </span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-mono font-semibold tabular-nums text-zinc-950">
                              {entry.type === 'despesa' ? '-' : ''}
                              {formatBRL(entry.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEntryToDelete(entry)}
                              className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                              title="Excluir lançamento"
                              aria-label={`Excluir ${entry.description}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-medium ${
                                entry.type === 'receita'
                                  ? 'text-emerald-700'
                                  : entry.type === 'despesa'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {entry.type === 'receita'
                                ? 'Receita'
                                : entry.type === 'despesa'
                                  ? 'Despesa'
                                  : 'A Receber'}
                            </span>
                            <span className="text-zinc-300">·</span>
                            <span
                              className={
                                entry.status === 'liquidado'
                                  ? 'text-emerald-700'
                                  : entry.status === 'cancelado'
                                    ? 'text-zinc-400'
                                    : 'text-amber-700'
                              }
                            >
                              {entry.status === 'liquidado'
                                ? 'Liquidado'
                                : entry.status === 'cancelado'
                                  ? 'Cancelado'
                                  : 'Pendente'}
                            </span>
                          </div>
                          {entry.status === 'pendente' && !entry.orderId && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleSettle(entry.id, 'liquidado')}
                                className="font-semibold text-zinc-900 underline cursor-pointer"
                              >
                                Liquidar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSettle(entry.id, 'cancelado')}
                                className="text-red-600 underline cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          )}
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
                        <th className="py-3 px-6">Data / Venc.</th>
                        <th className="py-3 px-4">Tipo</th>
                        <th className="py-3 px-4">Categoria</th>
                        <th className="py-3 px-4">Descrição</th>
                        <th className="py-3 px-4">Situação</th>
                        <th className="py-3 px-4 text-right">Valor</th>
                        <th className="py-3 px-6 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-sm">
                      {entries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-xs text-zinc-500">
                            Nenhum lançamento financeiro no período selecionado.
                          </td>
                        </tr>
                      ) : (
                        entries.slice(0, 120).map((entry) => (
                          <tr key={entry.id} className="hover:bg-zinc-50">
                            <td className="py-3 px-6 font-mono text-xs text-zinc-500 tabular-nums">
                              {entry.dueDate ? formatDateBR(entry.dueDate) : formatDateBR(entry.createdAt)}
                            </td>
                            <td className="py-3 px-4 text-xs font-medium">
                              <span
                                className={
                                  entry.type === 'receita'
                                    ? 'text-emerald-700'
                                    : entry.type === 'despesa'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }
                              >
                                {entry.type === 'receita'
                                  ? 'Receita'
                                  : entry.type === 'despesa'
                                    ? 'Despesa'
                                    : 'A Receber'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-zinc-600">
                              <span>{entry.category}</span>
                              {entry.paymentMethod && (
                                <span className="block text-[10px] text-zinc-400">
                                  {entry.paymentMethod}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-zinc-950 font-medium">{entry.description}</td>
                            <td className="py-3 px-4 text-xs">
                              <span
                                className={
                                  entry.status === 'liquidado'
                                    ? 'text-emerald-700'
                                    : entry.status === 'cancelado'
                                      ? 'text-zinc-400'
                                      : 'text-amber-700'
                                }
                              >
                                {entry.status === 'liquidado'
                                  ? 'Liquidado'
                                  : entry.status === 'cancelado'
                                    ? 'Cancelado'
                                    : 'Pendente'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-zinc-950">
                              {entry.type === 'despesa' ? '-' : ''}
                              {formatBRL(entry.amount)}
                            </td>
                            <td className="py-3 px-6 text-right text-xs">
                              <div className="inline-flex items-center justify-end gap-3">
                                {entry.status === 'pendente' && !entry.orderId && (
                                  <button
                                    type="button"
                                    onClick={() => handleSettle(entry.id, 'liquidado')}
                                    className="font-semibold text-zinc-900 hover:underline cursor-pointer"
                                  >
                                    Liquidar
                                  </button>
                                )}
                                {entry.status === 'pendente' && !entry.orderId && (
                                  <button
                                    type="button"
                                    onClick={() => handleSettle(entry.id, 'cancelado')}
                                    className="text-red-600 hover:underline cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEntryToDelete(entry)}
                                  className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                                  title="Excluir lançamento"
                                  aria-label={`Excluir ${entry.description}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          {/* Investments KPI Cards ONLY (sem Receitas Recebidas, Custos CMV, Contas a Receber, Despesas Operacionais e Lucro Líquido) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-3.5 sm:p-5 text-white">
              <p className="text-[11px] sm:text-xs text-amber-400">Total Investido</p>
              <p className="text-lg sm:text-2xl font-semibold font-mono tabular-nums mt-0.5 sm:mt-1 truncate">
                {formatBRL(investmentsData.totalInvested)}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Compras / Registros</p>
              <p className="text-lg sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {investmentsData.count} compra(s)
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5">
              <p className="text-[11px] sm:text-xs text-zinc-500">Fornecedores Cadastrados</p>
              <p className="text-lg sm:text-2xl font-semibold font-mono tabular-nums text-zinc-950 mt-0.5 sm:mt-1 truncate">
                {supplierTotals.length} fornecedor(es)
              </p>
            </div>
          </div>

          {/* Total Gasto por Fornecedor / Compra */}
          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-semibold text-zinc-950 flex items-center gap-1.5">
                <Store className="h-4 w-4 text-amber-600 shrink-0" />
                Total Gasto por Fornecedor
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">
                {supplierTotals.length} fornecedor(es)
              </span>
            </div>

            {supplierTotals.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                Nenhum investimento registrado até o momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {supplierTotals.map((sup) => {
                  const sharePct =
                    investmentsData.totalInvested > 0
                      ? ((sup.totalAmount / investmentsData.totalInvested) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={sup.supplier}
                      className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 truncate">
                          {sup.supplier}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono">
                          {sup.count} compra{sup.count > 1 ? 's' : ''} · {sharePct}% do total
                        </p>
                      </div>
                      <span className="text-xs sm:text-sm font-mono font-semibold text-zinc-950 tabular-nums shrink-0">
                        {formatBRL(sup.totalAmount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Parcelas Futuras Cartão */}
          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-3">
            <h2 className="text-xs sm:text-sm font-semibold text-zinc-950 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-amber-600 shrink-0" />
              Previsão de Parcelas de Investimento por Mês
            </h2>
            <div className="grid grid-cols-2 min-[400px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-3">
              {investmentsData.monthlyInstallments.map((m, idx) => {
                const label = m.monthLabel || m.label || m.month || `Mês ${idx + 1}`;
                return (
                  <div
                    key={`fin-inst-${m.month || label}-${idx}`}
                    className="p-2 sm:p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-center min-w-0"
                  >
                    <p className="text-[11px] sm:text-xs font-medium text-zinc-500">{label}</p>
                    <p className="text-[11px] sm:text-sm font-mono font-semibold text-zinc-950 mt-0.5 sm:mt-1 tabular-nums whitespace-nowrap">
                      {formatBRL(m.amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Investments Table */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200 flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-950 truncate">
                Histórico de Compras &amp; Fornecedores ({investmentsData.count})
              </h2>
              <span className="text-[11px] sm:text-xs font-mono font-semibold text-zinc-950 whitespace-nowrap shrink-0">
                Total: {formatBRL(investmentsData.totalInvested)}
              </span>
            </div>

            {/* Mobile Investments Cards */}
            <div className="md:hidden divide-y divide-zinc-100">
              {investmentsData.investments.map((inv) => {
                const period = getInvestmentDisplayPeriod(inv);
                return (
                  <div key={`mob-inv-${inv.id}`} className="p-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950">{inv.supplier}</p>
                        <p className="text-[11px] text-zinc-600 leading-snug">{inv.description}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-semibold text-zinc-950 tabular-nums">
                          {formatBRL(inv.totalAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteInvestment(inv.id)}
                          className="p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-zinc-500">
                      <span>{formatDateBR(inv.investmentDate)}</span>
                      <span>
                        {inv.paymentInfo || 'À vista'}
                        {period ? ` · ${period}` : ''}
                        {inv.installmentsCount > 1
                          ? ` (${formatBRL(inv.installmentAmount)}/mês)`
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <th className="py-3 px-6">Data</th>
                    <th className="py-3 px-4">Fornecedor</th>
                    <th className="py-3 px-4">Descrição</th>
                    <th className="py-3 px-4">Pagamento / Parcelas</th>
                    <th className="py-3 px-4 text-right">Parcela</th>
                    <th className="py-3 px-4 text-right">Total da Compra</th>
                    <th className="py-3 px-6 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {investmentsData.investments.map((inv) => {
                    const period = getInvestmentDisplayPeriod(inv);
                    return (
                      <tr key={inv.id} className="hover:bg-zinc-50">
                        <td className="py-3 px-6 font-mono text-xs text-zinc-500 tabular-nums">
                          {formatDateBR(inv.investmentDate)}
                        </td>
                        <td className="py-3 px-4 font-medium text-zinc-950">{inv.supplier}</td>
                        <td className="py-3 px-4 text-xs text-zinc-700">{inv.description}</td>
                        <td className="py-3 px-4 text-xs text-zinc-600">
                          <p className="font-medium text-zinc-700">
                            {inv.paymentInfo || 'À vista'}
                            {period ? ` · ${period}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-zinc-600 tabular-nums">
                          {inv.installmentsCount > 1 ? formatBRL(inv.installmentAmount) : 'À vista'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-950 tabular-nums">
                          {formatBRL(inv.totalAmount)}
                        </td>
                        <td className="py-3 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteInvestment(inv.id)}
                            className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* New Financial Entry Modal */}
      <ModalTransition
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={handleCreateEntry}
          className="bg-white rounded-xl w-full border border-zinc-200 p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
            <h2 className="text-base font-semibold text-zinc-950">Novo Lançamento</h2>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'despesa' | 'receita' | 'a_receber')}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                <option value="despesa">Despesa</option>
                <option value="receita">Receita Avulsa</option>
                <option value="a_receber">Conta a Receber</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                <option value="Embalagens">Embalagens</option>
                <option value="Compra de Estoque">Compra de Estoque</option>
                <option value="Marketing">Marketing</option>
                <option value="Frete">Frete</option>
                <option value="Taxas">Taxas</option>
                <option value="Outros">Outros</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">Descrição *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Caixas personalizadas veludo"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Forma de Pagamento</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão de Crédito">Cartão de Crédito</option>
                <option value="Cartão de Débito">Cartão de Débito</option>
                <option value="Transferência / Boleto">Transferência / Boleto</option>
                <option value="Outros">Outros</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Data</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">Valor (R$) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
            />
          </div>

          {type !== 'a_receber' && (isPixPaymentMethod(paymentMethod) || isCashPaymentMethod(paymentMethod)) && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-800">
              {isPixPaymentMethod(paymentMethod)
                ? type === 'receita'
                  ? 'Receitas em Pix somam automaticamente ao Valor em Conta (Pix).'
                  : 'Despesas em Pix subtraem automaticamente do Valor em Conta (Pix).'
                : type === 'receita'
                  ? 'Receitas em Dinheiro somam automaticamente ao saldo de Dinheiro em Espécie.'
                  : 'Despesas em Dinheiro subtraem automaticamente do saldo de Dinheiro em Espécie.'}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Registrar Lançamento'}
          </button>
        </form>
      </ModalTransition>

      {/* New Investment Modal */}
      <ModalTransition
        open={invModalOpen}
        onClose={() => setInvModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={handleCreateInvestment}
          className="bg-white rounded-xl w-full border border-zinc-200 p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
            <h2 className="text-base font-semibold text-zinc-950">Novo Investimento / Compra</h2>
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Data *</label>
              <input
                type="date"
                required
                value={invDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setInvDate(nextDate);
                  if (!invStartMonthTouched) {
                    setInvStartMonth(getDefaultCreditFirstBillMonth(nextDate));
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Fornecedor *</label>
              <input
                type="text"
                required
                value={invSupplier}
                onChange={(e) => setInvSupplier(e.target.value)}
                placeholder="Ex: Nagai Joias"
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">Descrição *</label>
            <input
              type="text"
              required
              value={invDesc}
              onChange={(e) => setInvDesc(e.target.value)}
              placeholder="Ex: Reposição colares prata 925"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Total (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={invAmount}
                onChange={(e) => setInvAmount(e.target.value)}
                placeholder="0,00"
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Forma de Pagamento *</label>
              <select
                value={invPaymentInfo}
                onChange={(e) => {
                  const method = e.target.value;
                  setInvPaymentInfo(method);
                  if (!isInvestmentCreditMethod(method)) {
                    setInvInstallmentsCount('1');
                  } else if (!invStartMonthTouched) {
                    setInvStartMonth(getDefaultCreditFirstBillMonth(invDate));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                {INVESTMENT_PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isInvCredit && (
            <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">
                    Quantas parcelas?
                  </label>
                  <select
                    value={invInstallmentsCount}
                    onChange={(e) => setInvInstallmentsCount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg bg-white"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={String(n)}>
                        {n}x {n === 1 ? '(à vista no crédito)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">
                    1ª Fatura (Mês)
                  </label>
                  <input
                    type="month"
                    value={invStartMonth}
                    onChange={(e) => {
                      setInvStartMonth(e.target.value);
                      setInvStartMonthTouched(true);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-200 rounded-lg bg-white"
                  />
                </div>
              </div>

              {invCreditPreview && (
                <div className="text-xs space-y-0.5 pt-1 border-t border-zinc-200/80">
                  <p className="font-semibold text-zinc-950">
                    {invCreditPreview.paymentInfo}
                    {invCreditPreview.installmentsPeriod
                      ? ` · ${invCreditPreview.installmentsPeriod}`
                      : ''}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    {invCreditPreview.installmentsCount > 1
                      ? `${invCreditPreview.installmentsCount}x de ${formatBRL(invCreditPreview.installmentAmount)}/mês na previsão`
                      : `Fatura única de ${formatBRL(invCreditPreview.installmentAmount)} em ${invCreditPreview.installmentsPeriod}`}
                  </p>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Salvar Investimento'}
          </button>
        </form>
      </ModalTransition>

      {/* Delete Financial Entry Confirmation Modal */}
      <ModalTransition
        open={Boolean(entryToDelete)}
        onClose={() => !saving && setEntryToDelete(null)}
        maxWidthClass="max-w-sm"
      >
        <div className="bg-white rounded-xl w-full border border-zinc-200 p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
            <h2 className="text-base font-semibold text-zinc-950">Excluir Lançamento</h2>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEntryToDelete(null)}
              className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {entryToDelete && (
            <div className="space-y-2 text-xs text-zinc-600">
              <p>Tem certeza que deseja excluir este lançamento do extrato?</p>
              <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
                <p className="font-semibold text-zinc-950">{entryToDelete.description}</p>
                <p className="text-[11px] text-zinc-500">
                  {entryToDelete.category} ·{' '}
                  <span className="font-mono font-semibold text-zinc-950">
                    {entryToDelete.type === 'despesa' ? '-' : ''}
                    {formatBRL(entryToDelete.amount)}
                  </span>
                </p>
              </div>
              {entryToDelete.orderId && (
                <p className="text-[11px] text-amber-700">
                  Este extrato está vinculado a um pedido; a exclusão remove apenas o lançamento financeiro.
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEntryToDelete(null)}
              className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmDeleteEntry}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Excluindo...' : 'Excluir Extrato'}
            </button>
          </div>
        </div>
      </ModalTransition>
    </div>
  );
}
