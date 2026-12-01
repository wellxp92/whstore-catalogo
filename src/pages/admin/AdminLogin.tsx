import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SkeletonBlock, TopProgressBar } from '../../components/admin/MotionPrimitives.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  clearCustomApiBaseUrl,
  getApiBaseUrl,
  getCustomApiBaseUrl,
  setCustomApiBaseUrl,
} from '../../lib/apiUrl.ts';

interface AdminLoginProps {
  onBackToCatalog: () => void;
}

export function AdminLogin({ onBackToCatalog }: AdminLoginProps) {
  const {
    adminStatus,
    backendAvailable,
    loading,
    authError,
    deviceLimitSlots,
    pendingReplaceAuth,
    clearDeviceLimitPrompt,
    loginWithPassword,
    bootstrapPassword,
    loginWithBiometric,
    loginWithGoogle,
    refreshAdminStatus,
  } = useAuth();
  const reduced = useReducedMotion();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [connectingServer, setConnectingServer] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBaseUrl());
  const [hasCustomServer, setHasCustomServer] = useState(() => Boolean(getCustomApiBaseUrl()));
  const [localError, setLocalError] = useState<string | null>(null);

  const isConfigured = adminStatus?.hasPasswordConfigured ?? true;
  const maxDevices = adminStatus?.maxDevices ?? 3;
  const deviceCount = adminStatus?.deviceCount ?? 0;
  const canUseBiometric = Boolean(
    adminStatus?.currentDeviceAuthorized && adminStatus?.currentDeviceHasBiometric
  );

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!password.trim()) {
      setLocalError('Informe a senha de acesso.');
      return;
    }

    if (!isConfigured) {
      if (password.trim().length < 4) {
        setLocalError('Defina uma senha com pelo menos 4 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('As senhas digitadas não coincidem.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isConfigured) {
        await loginWithPassword(password);
      } else {
        await bootstrapPassword(password);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBiometric = async () => {
    setLocalError(null);
    setSubmitting(true);
    try {
      await loginWithBiometric();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Biometria não reconhecida.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplaceDeviceSlot = async (slotNumber: number) => {
    setLocalError(null);
    setSubmitting(true);
    try {
      if (pendingReplaceAuth === 'google') {
        await loginWithGoogle(slotNumber);
      } else {
        await loginWithPassword(password, slotNumber);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erro ao substituir dispositivo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnectServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setConnectingServer(true);
    try {
      const saved = setCustomApiBaseUrl(serverUrlInput);
      setServerUrlInput(saved);
      setHasCustomServer(true);
      const ok = await refreshAdminStatus();
      if (!ok) {
        setLocalError(
          'Não foi possível conectar ao servidor neste endereço. Verifique se a URL do app publicado está correta e online.'
        );
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Endereço do servidor inválido.');
    } finally {
      setConnectingServer(false);
    }
  };

  const handleResetServer = async () => {
    setLocalError(null);
    clearCustomApiBaseUrl();
    setServerUrlInput(getApiBaseUrl());
    setHasCustomServer(false);
    setConnectingServer(true);
    await refreshAdminStatus();
    setConnectingServer(false);
  };

  const displayError = localError || authError;
  const isOfflineStatic = backendAvailable === false;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between pb-14 sm:pb-0">
      <div className="fixed top-0 left-0 right-0 z-30">
        <TopProgressBar active={loading || submitting || connectingServer} />
      </div>

      <div className="flex items-center justify-between max-w-6xl w-full mx-auto p-4 sm:p-6 md:px-10">
        <span className="font-display text-xl sm:text-2xl font-semibold tracking-wide text-white whitespace-nowrap shrink-0">
          WH Store
        </span>
        <button
          type="button"
          onClick={onBackToCatalog}
          className="inline-flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-zinc-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Catálogo
        </button>
      </div>

      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0.1 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-md w-full mx-auto px-3 sm:px-4"
      >
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 sm:p-8 space-y-5 sm:space-y-6 shadow-2xl">
          <div className="space-y-1.5 sm:space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-400/90">
              <Lock className="h-3.5 w-3.5" />
              <span>Acesso Restrito Administrativo</span>
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-semibold text-white tracking-tight">
              Painel Comercial WH Store
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {isOfflineStatic
                ? 'Este endereço exibe apenas a vitrine pública para os clientes. Conecte ao servidor da loja para abrir o Painel Admin no celular.'
                : !adminStatus
                  ? 'Verificando segurança do aparelho e configurações de acesso...'
                  : isConfigured
                    ? 'Digite a senha do lojista ou use sua biometria neste aparelho para gerenciar vendas, estoque e financeiro.'
                    : 'Primeiro acesso detectado: defina a senha única do lojista. Ela funcionará em qualquer link oficial da loja.'}
            </p>
          </div>

          {!adminStatus && loading && !isOfflineStatic ? (
            <div className="space-y-3 py-2">
              <SkeletonBlock className="h-11 w-full bg-zinc-800" />
              <SkeletonBlock className="h-11 w-full bg-zinc-800" />
            </div>
          ) : isOfflineStatic ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-amber-950/50 border border-amber-700/60 text-xs text-amber-100 leading-relaxed space-y-2">
                <p className="font-semibold text-amber-300">
                  Servidor administrativo não conectado neste endereço
                </p>
                <p>
                  No Netlify fica apenas a <strong>vitrine pública</strong> dos clientes. Para usar o
                  Painel Admin pelo celular, abra o link oficial do app publicado ou conecte o
                  endereço do servidor da loja abaixo:
                </p>
              </div>

              {displayError && (
                <div className="p-3.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200 leading-relaxed">
                  {displayError}
                </div>
              )}

              <form onSubmit={handleConnectServer} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Endereço do Servidor Admin (HTTPS)
                  </label>
                  <div className="relative">
                    <Globe className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="url"
                      required
                      value={serverUrlInput}
                      onChange={(e) => setServerUrlInput(e.target.value)}
                      placeholder="https://seu-servidor-whstore.run.app"
                      className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={connectingServer}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-white text-zinc-950 font-semibold text-xs sm:text-sm hover:bg-zinc-100 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${connectingServer ? 'animate-spin' : ''}`} />
                    <span>{connectingServer ? 'Conectando...' : 'Conectar Servidor'}</span>
                  </button>

                  {hasCustomServer && (
                    <button
                      type="button"
                      onClick={handleResetServer}
                      disabled={connectingServer}
                      className="py-2.5 px-3 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </form>
            </div>
          ) : (
            <>
              {displayError && (
                <div className="p-3.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200 leading-relaxed">
                  {displayError}
                </div>
              )}

              {deviceLimitSlots && deviceLimitSlots.length > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-950/40 border border-amber-700/60 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-amber-300">
                      Substituir 1 dos 3 aparelhos vinculados
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        clearDeviceLimitPrompt();
                      }}
                      className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="space-y-2">
                    {deviceLimitSlots.map((slot) => (
                      <div
                        key={slot.slotNumber}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            Slot {slot.slotNumber}: {slot.deviceName || 'Dispositivo'}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            Último acesso:{' '}
                            {new Date(slot.lastUsedAt).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleReplaceDeviceSlot(slot.slotNumber)}
                          className="px-3 py-1.5 rounded-md bg-amber-400 text-zinc-950 text-[11px] font-semibold hover:bg-amber-300 shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? 'Entrando...' : 'Substituir'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {canUseBiometric && (
                <button
                  type="button"
                  onClick={handleBiometric}
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-lg bg-amber-400/10 border border-amber-400/50 text-amber-200 font-semibold text-sm hover:bg-amber-400/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  <ScanFace className="h-4 w-4 text-amber-400" />
                  <span>
                    {submitting
                      ? 'Validando biometria...'
                      : `Entrar com Face ID / Biometria (Slot ${adminStatus?.currentDeviceSlot})`}
                  </span>
                </button>
              )}

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    {isConfigured ? 'Senha de Acesso do Lojista' : 'Nova Senha do Lojista'}
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        isConfigured ? 'Digite a senha de acesso' : 'Mínimo 4 caracteres'
                      }
                      autoComplete={isConfigured ? 'current-password' : 'new-password'}
                      className="w-full pl-10 pr-11 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!isConfigured && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      Confirmar Nova Senha
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha definida"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || loading}
                  className="w-full py-3 px-4 rounded-lg bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-100 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Lock className="h-4 w-4 text-zinc-950" />
                  <span>
                    {submitting
                      ? 'Validando acesso...'
                      : isConfigured
                        ? 'Entrar no Painel'
                        : 'Definir Senha e Entrar'}
                  </span>
                </button>
              </form>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-zinc-800 w-full" />
                <span className="bg-zinc-900 px-3 text-[11px] text-zinc-500 uppercase tracking-wider shrink-0">
                  ou
                </span>
                <div className="border-t border-zinc-800 w-full" />
              </div>

              <button
                type="button"
                onClick={() => loginWithGoogle()}
                disabled={loading || submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200 font-medium text-xs hover:bg-zinc-800/80 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4 text-amber-400" />
                <span>Entrar com Conta Google Autorizada</span>
              </button>
            </>
          )}

          <div className="pt-4 border-t border-zinc-800 text-xs text-zinc-400 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              {isOfflineStatic || !adminStatus
                ? 'Aguardando conexão segura'
                : adminStatus.currentDeviceAuthorized
                  ? `Aparelho reconhecido (Slot ${adminStatus.currentDeviceSlot} de ${maxDevices})`
                  : `${deviceCount} de ${maxDevices} aparelhos vinculados`}
            </span>
            {!isOfflineStatic && (
              <span className="text-zinc-500">Mesma senha em qualquer link</span>
            )}
          </div>
        </div>
      </motion.div>

      <div className="max-w-6xl w-full mx-auto text-center text-xs text-zinc-600 p-6 pb-8">
        WH Store · Prata 925, Banho Ouro 18k &amp; Relógios
      </div>
    </div>
  );
}

