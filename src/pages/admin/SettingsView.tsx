import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  Plus,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  FadeInItem,
  SettingsSkeleton,
  TopProgressBar,
} from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { registerDeviceBiometricCredential } from '../../lib/deviceIdentity.ts';
import type {
  AdminSecurityState,
  AdminUserRecord,
  StoreSettingsRecord,
  UserRole,
} from '../../types/wh.ts';
import { formatDateBR } from '../../utils/format.ts';

export function SettingsView() {
  const { apiFetch, dbUser, deviceId, refreshAdminStatus } = useAuth();

  const [storeName, setStoreName] = useState('WH Store');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);

  const [security, setSecurity] = useState<AdminSecurityState | null>(null);
  const [emailsDraft, setEmailsDraft] = useState<string[]>([]);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingEmails, setSavingEmails] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, sec] = await Promise.all([
        apiFetch<{ settings: StoreSettingsRecord }>('/api/admin/settings'),
        apiFetch<AdminSecurityState>('/api/admin/security'),
      ]);
      if (s.settings) {
        setStoreName(s.settings.storeName);
        setWhatsappNumber(s.settings.whatsappNumber);
      }
      setSecurity(sec);
      setEmailsDraft(sec.authorizedEmails);

      if (dbUser?.role === 'admin') {
        const u = await apiFetch<{ users: AdminUserRecord[] }>('/api/admin/users');
        setUsers(u.users);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar configurações.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, dbUser?.role]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ storeName, whatsappNumber }),
      });
      setMessage('Configurações da loja atualizadas com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddEmailDraft = () => {
    const clean = newEmailInput.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setError('Digite um e-mail válido.');
      return;
    }
    if (!emailsDraft.includes(clean)) {
      setEmailsDraft((prev) => [...prev, clean]);
    }
    setNewEmailInput('');
    setError(null);
  };

  const handleRemoveEmailDraft = (emailToRemove: string) => {
    if (security && emailToRemove.toLowerCase() === security.ownerEmail.toLowerCase()) {
      return;
    }
    setEmailsDraft((prev) => prev.filter((em) => em !== emailToRemove));
  };

  const handleSaveEmails = async () => {
    setSavingEmails(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ authorizedEmails: string[] }>('/api/admin/security/emails', {
        method: 'PATCH',
        body: JSON.stringify({ authorizedEmails: emailsDraft }),
      });
      setEmailsDraft(res.authorizedEmails);
      setSecurity((prev) => (prev ? { ...prev, authorizedEmails: res.authorizedEmails } : prev));
      setMessage('Lista de e-mails autorizados atualizada com segurança.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar e-mails autorizados.');
    } finally {
      setSavingEmails(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.trim().length < 4) {
      setError('A nova senha deve ter pelo menos 4 caracteres.');
      return;
    }
    setSavingPassword(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/api/admin/security/password', {
        method: 'PATCH',
        body: JSON.stringify({ newPassword: newPasswordInput }),
      });
      setNewPasswordInput('');
      setMessage(
        'Nova senha do lojista salva com criptografia. Ela passa a valer em todos os links.'
      );
      await refreshAdminStatus();
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar senha de acesso.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRegisterBiometric = async () => {
    setDeviceBusy(true);
    setMessage(null);
    setError(null);
    try {
      const { credentialId, publicKey } = await registerDeviceBiometricCredential(
        dbUser?.email || security?.ownerEmail || 'lojista@whstore.com.br',
        deviceId
      );
      await apiFetch('/api/admin/devices/webauthn', {
        method: 'POST',
        body: JSON.stringify({ credentialId, publicKey }),
      });
      await refreshAdminStatus();
      await loadSettings();
      setMessage('Face ID / Biometria ativado para este aparelho com sucesso!');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível cadastrar biometria neste aparelho.'
      );
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleRemoveDevice = async (slotNumber: number) => {
    setDeviceBusy(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/api/admin/devices/${slotNumber}`, { method: 'DELETE' });
      await refreshAdminStatus();
      await loadSettings();
      setMessage(`Slot ${slotNumber} liberado para cadastrar um novo aparelho.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao liberar slot do dispositivo.');
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleUpdateUser = async (id: number, role: UserRole, active: boolean) => {
    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, active }),
      });
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    }
  };

  const slotDescriptors: Record<number, { emptyTitle: string; emptyHint: string }> = {
    1: {
      emptyTitle: 'Slot 1: Computador Principal',
      emptyHint: 'Entre com a senha do lojista neste aparelho para ocupar o Slot 1.',
    },
    2: {
      emptyTitle: 'Slot 2: Celular do Lojista',
      emptyHint: 'Acesso móvel rápido com Face ID ou biometria.',
    },
    3: {
      emptyTitle: 'Slot 3: Celular da Esposa',
      emptyHint: 'Abra o link no celular dela e entre com a senha do lojista para ativar o Face ID.',
    },
  };

  return (
    <div className="space-y-4 sm:space-y-6 max-w-4xl">
      <TopProgressBar
        active={loading || saving || savingEmails || savingPassword || deviceBusy}
      />

      <div>
        <h1 className="text-lg sm:text-2xl font-semibold text-zinc-950 tracking-tight">
          Configurações, Segurança &amp; Dispositivos
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500">
          Gerencie e-mails permitidos, senha única do lojista, limite de 3 aparelhos autorizados e integração WhatsApp.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && !security ? (
        <SettingsSkeleton />
      ) : (
        <>
          {/* 1. Lista de E-mails com Permissão */}
          <FadeInItem delay={0.02}>
            <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                  Lista de E-mails com Permissão ({emailsDraft.length})
                </h2>
                <span className="text-[11px] sm:text-xs text-zinc-400">
                  Tentativas com outros e-mails são bloqueadas
                </span>
              </div>

              <div className="space-y-2">
                {emailsDraft.map((em) => {
                  const isOwner =
                    security && em.toLowerCase() === security.ownerEmail.toLowerCase();
                  return (
                    <div
                      key={em}
                      className="flex items-center justify-between px-3 py-2.5 sm:px-4 sm:py-3 rounded-lg bg-zinc-50 border border-zinc-200/80 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <Mail className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span className="font-medium text-zinc-900 truncate">{em}</span>
                        {isOwner && (
                          <span className="px-2 py-0.5 rounded bg-zinc-200/80 text-zinc-700 text-[10px] sm:text-[11px] font-semibold shrink-0">
                            Proprietário
                          </span>
                        )}
                      </div>
                      {!isOwner && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEmailDraft(em)}
                          title="Remover e-mail"
                          className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddEmailDraft();
                    }
                  }}
                  placeholder="Adicionar novo e-mail (ex: seuemail@gmail.com)"
                  className="flex-1 px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                />
                <button
                  type="button"
                  onClick={handleAddEmailDraft}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-900 cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveEmails}
                disabled={savingEmails}
                className="w-full py-3 px-4 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4 text-white" />
                <span>
                  {savingEmails ? 'Salvando lista...' : 'Salvar Lista de E-mails Autorizados'}
                </span>
              </button>
            </div>
          </FadeInItem>

          {/* 2. Alterar Senha de Acesso do Lojista */}
          <FadeInItem delay={0.06}>
            <form
              onSubmit={handleSavePassword}
              className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                    Alterar Senha de Acesso do Lojista
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Esta senha bloqueia o acesso ao painel contra visitantes e é idêntica em todos os links do sistema.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-100 border border-zinc-200 text-[11px] sm:text-xs font-mono text-zinc-800 shrink-0 w-fit">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  {security?.hasEnvOverride
                    ? 'Senha ativa: Definida via Env'
                    : security?.hasPasswordConfigured
                      ? 'Senha ativa: Protegida (Hash)'
                      : 'Senha não definida'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Digite a nova senha desejada"
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-6 py-2.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {savingPassword ? 'Salvando...' : 'Salvar Nova Senha'}
                </button>
              </div>
            </form>
          </FadeInItem>

          {/* 3. Dispositivos Reconhecidos (Limite de 3 Aparelhos) */}
          <FadeInItem delay={0.1}>
            <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                <div className="space-y-1">
                  <h2 className="text-sm sm:text-base font-semibold text-zinc-950 flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-amber-600 shrink-0" />
                    Dispositivos Reconhecidos (Limite de {security?.maxDevices ?? 3} Aparelhos)
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Apenas os 3 aparelhos autorizados (Computador Principal, Celular do Lojista e Celular da Esposa) podem acessar o painel com Face ID / Biometria ou senha.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold shrink-0 w-fit">
                  {security?.devices.length ?? 0} de {security?.maxDevices ?? 3} aparelhos
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                {[1, 2, 3].map((slotNum) => {
                  const device = security?.devices.find((d) => d.slotNumber === slotNum);
                  const emptyInfo = slotDescriptors[slotNum];

                  if (!device) {
                    return (
                      <div
                        key={`slot-empty-${slotNum}`}
                        className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/50 p-4 sm:p-5 flex flex-col items-center justify-center text-center space-y-2 min-h-[140px] sm:min-h-[170px]"
                      >
                        <Smartphone className="h-5 w-5 text-zinc-400" />
                        <p className="text-xs font-semibold text-zinc-800">{emptyInfo.emptyTitle}</p>
                        <p className="text-[11px] text-zinc-500 leading-relaxed">
                          {emptyInfo.emptyHint}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`slot-active-${slotNum}`}
                      className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4 flex flex-col justify-between space-y-3 min-h-[140px] sm:min-h-[170px]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950 truncate">
                            <Smartphone className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                            <span className="truncate">{device.deviceName}</span>
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold shrink-0">
                            Slot {device.slotNumber} Ativo
                          </span>
                        </div>

                        <div className="text-[11px] font-mono text-zinc-500 space-y-0.5">
                          <p>Plataforma: {device.platform}</p>
                          <p>Cadastrado: {formatDateBR(device.createdAt)}</p>
                        </div>

                        <p className="text-xs font-medium text-emerald-700">
                          {device.hasBiometric ? 'Face ID / Biometria Ativa' : 'Senha Autorizada'}
                        </p>

                        {device.isCurrentDevice && (
                          <span className="inline-block px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[11px] font-semibold text-zinc-800">
                            Este aparelho atual
                          </span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-zinc-100 text-center">
                        <button
                          type="button"
                          disabled={deviceBusy}
                          onClick={() => handleRemoveDevice(device.slotNumber)}
                          className="text-xs font-medium text-zinc-500 hover:text-red-700 cursor-pointer disabled:opacity-50"
                        >
                          Remover / Substituir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleRegisterBiometric}
                disabled={deviceBusy}
                className="w-full py-3 px-4 rounded-lg bg-amber-50/70 hover:bg-amber-100/70 border border-amber-400 text-zinc-950 text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <ScanFace className="h-4 w-4 text-amber-700" />
                <span>
                  {deviceBusy
                    ? 'Aguardando leitura biométrica...'
                    : 'Cadastrar Face ID / Biometria neste Aparelho'}
                </span>
              </button>
            </div>
          </FadeInItem>

          {/* 4. Integração WhatsApp & Vitrine */}
          <FadeInItem delay={0.14}>
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4"
            >
              <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                Integração WhatsApp &amp; Vitrine
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">Nome da Loja</label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700">
                    WhatsApp Oficial (DDI + DDD + Número)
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
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Salvando...' : 'Salvar Configurações'}
              </button>
            </form>
          </FadeInItem>

          {/* 5. Equipe e Perfis de Acesso */}
          {dbUser?.role === 'admin' && (
            <FadeInItem delay={0.18}>
              <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-200">
                  <h2 className="text-sm sm:text-base font-semibold text-zinc-950">
                    Equipe e Perfis de Acesso
                  </h2>
                </div>

                {/* Mobile Team Cards */}
                <div className="md:hidden divide-y divide-zinc-100">
                  {users.map((u) => (
                    <div key={`mob-usr-${u.id}`} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-950 truncate">{u.name}</p>
                          <p className="text-[11px] text-zinc-500 truncate">{u.email}</p>
                        </div>
                        <button
                          type="button"
                          disabled={u.id === dbUser.id}
                          onClick={() => handleUpdateUser(u.id, u.role, !u.active)}
                          className="text-xs font-medium text-zinc-700 underline disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          {u.active ? 'Ativo' : 'Suspenso'}
                        </button>
                      </div>
                      <select
                        value={u.role}
                        disabled={u.id === dbUser.id}
                        onChange={(e) =>
                          handleUpdateUser(u.id, e.target.value as UserRole, u.active)
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-zinc-200 rounded-md bg-white disabled:opacity-60"
                      >
                        <option value="admin">Administrador</option>
                        <option value="gerente">Gerente</option>
                        <option value="operador">Operador</option>
                      </select>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                        <th className="py-3 px-6">Usuário</th>
                        <th className="py-3 px-4">E-mail</th>
                        <th className="py-3 px-4">Perfil</th>
                        <th className="py-3 px-6 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-sm">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-6 font-medium text-zinc-950">{u.name}</td>
                          <td className="py-3 px-4 text-xs text-zinc-600">{u.email}</td>
                          <td className="py-3 px-4">
                            <select
                              value={u.role}
                              disabled={u.id === dbUser.id}
                              onChange={(e) =>
                                handleUpdateUser(u.id, e.target.value as UserRole, u.active)
                              }
                              className="px-2.5 py-1 text-xs border border-zinc-200 rounded-md bg-white disabled:opacity-60"
                            >
                              <option value="admin">Administrador</option>
                              <option value="gerente">Gerente</option>
                              <option value="operador">Operador</option>
                            </select>
                          </td>
                          <td className="py-3 px-6 text-right">
                            <button
                              type="button"
                              disabled={u.id === dbUser.id}
                              onClick={() => handleUpdateUser(u.id, u.role, !u.active)}
                              className="text-xs font-medium text-zinc-700 hover:underline disabled:opacity-40 cursor-pointer"
                            >
                              {u.active ? 'Ativo' : 'Suspenso'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </FadeInItem>
          )}

          {/* 6. Compact Observability Summary */}
          {security?.telemetrySummary && (
            <FadeInItem delay={0.22}>
              <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4 text-xs">
                <div className="flex items-center gap-2 text-zinc-800 font-semibold">
                  <Activity className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Observabilidade &amp; Telemetria Ativa (OpenTelemetry, Sentry, Datadog, NewRelic)</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono text-zinc-600">
                  <span>Req: {security.telemetrySummary.recentRequestsCount}</span>
                  <span>Latência média: {security.telemetrySummary.avgLatencyMs}ms</span>
                  <span>Erros 5xx: {security.telemetrySummary.serverErrorsCount}</span>
                </div>
              </div>
            </FadeInItem>
          )}
        </>
      )}
    </div>
  );
}
