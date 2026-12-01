import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  authenticateWithDeviceBiometric,
  getOrCreateDeviceDescriptor,
} from '../lib/deviceIdentity.ts';
import { resolveApiUrl } from '../lib/apiUrl.ts';
import { trackClientEvent } from '../lib/observability.ts';
import type {
  AdminStatusResponse,
  AdminUserRecord,
  OccupiedDeviceSlotSummary,
} from '../types/wh.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  dbUser: AdminUserRecord | null;
  deviceSlot: number | null;
  deviceId: string;
  adminStatus: AdminStatusResponse | null;
  backendAvailable: boolean | null;
  loading: boolean;
  authError: string | null;
  deviceLimitSlots: OccupiedDeviceSlotSummary[] | null;
  pendingReplaceAuth: 'password' | 'google' | null;
  clearDeviceLimitPrompt: () => void;
  loginWithPassword: (password: string, replaceSlot?: number) => Promise<void>;
  bootstrapPassword: (password: string) => Promise<void>;
  loginWithBiometric: () => Promise<void>;
  loginWithGoogle: (replaceSlot?: number) => Promise<void>;
  refreshAdminStatus: () => Promise<boolean>;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<AdminUserRecord | null>(null);
  const [deviceSlot, setDeviceSlot] = useState<number | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [deviceLimitSlots, setDeviceLimitSlots] = useState<OccupiedDeviceSlotSummary[] | null>(null);
  const [pendingReplaceAuth, setPendingReplaceAuth] = useState<'password' | 'google' | null>(null);

  const clearDeviceLimitPrompt = useCallback(() => {
    setDeviceLimitSlots(null);
    setPendingReplaceAuth(null);
    setAuthError(null);
  }, []);

  // Server-signed admin session token held strictly in JS memory (never localStorage/sessionStorage)
  const memorySessionTokenRef = useRef<string | null>(null);
  const deviceDesc = useRef(getOrCreateDeviceDescriptor());

  const getDeviceHeaders = useCallback(() => {
    const d = deviceDesc.current;
    return {
      'X-Device-Id': d.deviceId,
      'X-Device-Name': d.deviceName,
      'X-Device-Platform': d.platform,
    };
  }, []);

  const refreshAdminStatus = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(resolveApiUrl('/api/auth/admin-status'), {
        headers: {
          'X-Device-Id': deviceDesc.current.deviceId,
        },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setAdminStatus(null);
        setBackendAvailable(false);
        return false;
      }
      const data = (await res.json()) as AdminStatusResponse;
      setAdminStatus(data);
      setBackendAvailable(true);
      setAuthError(null);
      return true;
    } catch {
      setAdminStatus(null);
      setBackendAvailable(false);
      return false;
    }
  }, []);

  const parseAuthJsonResponse = async (res: Response) => {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      setBackendAvailable(false);
      throw new Error(
        'Servidor administrativo (/api) indisponível neste endereço estático. Acesse pelo link do servidor Node.js completo ou configure VITE_API_BASE_URL.'
      );
    }
    setBackendAvailable(true);
    return res.json().catch(() => ({}));
  };

  const syncUserProfile = useCallback(
    async (user: User, replaceSlot?: number) => {
      try {
        const token = await user.getIdToken();
        const res = await fetch(resolveApiUrl('/api/admin/me'), {
          headers: {
            Authorization: `Bearer ${token}`,
            ...getDeviceHeaders(),
            ...(replaceSlot ? { 'X-Replace-Slot': String(replaceSlot) } : {}),
          },
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          setBackendAvailable(false);
          throw new Error(
            'Servidor administrativo (/api) indisponível neste endereço estático.'
          );
        }
        setBackendAvailable(true);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (body.code === 'DEVICE_LIMIT_REACHED' && Array.isArray(body.slots)) {
            setDeviceLimitSlots(body.slots as OccupiedDeviceSlotSummary[]);
            setPendingReplaceAuth('google');
          } else if (res.status === 403) {
            await signOut(auth).catch(() => {});
          }
          throw new Error(body.error || 'Falha ao validar acesso administrativo.');
        }
        setDbUser(body.user);
        setDeviceSlot(body.deviceSlot ?? null);
        setDeviceLimitSlots(null);
        setPendingReplaceAuth(null);
        setAuthError(null);
      } catch (err) {
        setDbUser(null);
        setDeviceSlot(null);
        setAuthError(err instanceof Error ? err.message : 'Erro de autenticação.');
      }
    },
    [getDeviceHeaders]
  );

  useEffect(() => {
    refreshAdminStatus();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncUserProfile(user);
      } else if (!memorySessionTokenRef.current) {
        setDbUser(null);
        setDeviceSlot(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [syncUserProfile, refreshAdminStatus]);

  const loginWithPassword = async (password: string, replaceSlot?: number) => {
    setAuthError(null);
    const d = deviceDesc.current;
    const res = await fetch(resolveApiUrl('/api/auth/login-password'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getDeviceHeaders(),
      },
      body: JSON.stringify({
        password,
        deviceId: d.deviceId,
        deviceName: d.deviceName,
        platform: d.platform,
        ...(replaceSlot ? { replaceSlot } : {}),
      }),
    });
    const data = await parseAuthJsonResponse(res);
    if (!res.ok) {
      if (data.code === 'DEVICE_LIMIT_REACHED' && Array.isArray(data.slots)) {
        setDeviceLimitSlots(data.slots as OccupiedDeviceSlotSummary[]);
        setPendingReplaceAuth('password');
      }
      const msg = data.error || 'Não foi possível validar a senha.';
      setAuthError(msg);
      throw new Error(msg);
    }
    if (!data.token || !data.user) {
      throw new Error('Resposta inválida do servidor ao autenticar.');
    }
    memorySessionTokenRef.current = data.token;
    setDbUser(data.user);
    setDeviceSlot(data.slotNumber ?? null);
    setDeviceLimitSlots(null);
    setPendingReplaceAuth(null);
    setAuthError(null);
    await refreshAdminStatus();
  };

  const bootstrapPassword = async (password: string) => {
    setAuthError(null);
    const d = deviceDesc.current;
    const res = await fetch(resolveApiUrl('/api/auth/bootstrap-password'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getDeviceHeaders(),
      },
      body: JSON.stringify({
        password,
        deviceId: d.deviceId,
        deviceName: d.deviceName,
        platform: d.platform,
      }),
    });
    const data = await parseAuthJsonResponse(res);
    if (!res.ok) {
      const msg = data.error || 'Erro ao configurar senha inicial.';
      setAuthError(msg);
      throw new Error(msg);
    }
    if (!data.token || !data.user) {
      throw new Error('Resposta inválida do servidor ao configurar senha.');
    }
    memorySessionTokenRef.current = data.token;
    setDbUser(data.user);
    setDeviceSlot(data.slotNumber ?? null);
    setAuthError(null);
    await refreshAdminStatus();
  };

  const loginWithBiometric = async () => {
    setAuthError(null);
    const d = deviceDesc.current;
    try {
      const chRes = await fetch(resolveApiUrl('/api/auth/webauthn/challenge'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: d.deviceId }),
      });
      const chData = await parseAuthJsonResponse(chRes);
      if (!chRes.ok || !chData.challenge || !chData.credentialId) {
        throw new Error(chData.error || 'Biometria não configurada neste aparelho.');
      }

      const assertion = await authenticateWithDeviceBiometric(
        chData.challenge,
        chData.credentialId
      );

      const verRes = await fetch(resolveApiUrl('/api/auth/webauthn/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: d.deviceId,
          credentialId: assertion.credentialId,
          clientDataJSON: assertion.clientDataJSON,
        }),
      });
      const verData = await parseAuthJsonResponse(verRes);
      if (!verRes.ok) {
        throw new Error(verData.error || 'Autenticação biométrica recusada.');
      }
      if (!verData.token || !verData.user) {
        throw new Error('Resposta inválida do servidor na biometria.');
      }
      memorySessionTokenRef.current = verData.token;
      setDbUser(verData.user);
      setDeviceSlot(verData.slotNumber ?? null);
      setAuthError(null);
      await refreshAdminStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao entrar com biometria.';
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginWithGoogle = async (replaceSlot?: number) => {
    setAuthError(null);
    try {
      if (replaceSlot && auth.currentUser) {
        await syncUserProfile(auth.currentUser, replaceSlot);
        await refreshAdminStatus();
        return;
      }
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (cred.user) {
        await syncUserProfile(cred.user, replaceSlot);
        await refreshAdminStatus();
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'O navegador do celular bloqueou a janela do Google. Permita pop-ups ou entre usando a Senha de Acesso do Lojista.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Login com Google cancelado antes da conclusão.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'Este domínio ainda não está autorizado no login Google do Firebase. Entre usando a Senha de Acesso do Lojista ou Biometria.'
        );
      } else {
        const message =
          err instanceof Error ? err.message : 'Não foi possível entrar com Google.';
        setAuthError(message);
      }
    }
  };

  const logout = async () => {
    memorySessionTokenRef.current = null;
    await signOut(auth).catch(() => {});
    setDbUser(null);
    setDeviceSlot(null);
    setAuthError(null);
    await refreshAdminStatus();
  };

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const started = performance.now();
      let bearer = memorySessionTokenRef.current;

      if (!bearer) {
        const currentUser = auth.currentUser;
        if (currentUser) {
          bearer = await currentUser.getIdToken();
        }
      }

      if (!bearer) {
        throw new Error('Sessão encerrada. Faça login novamente.');
      }

      const headers = new Headers(options.headers || {});
      headers.set('Authorization', `Bearer ${bearer}`);
      headers.set('X-Device-Id', deviceDesc.current.deviceId);
      headers.set('X-Device-Name', deviceDesc.current.deviceName);
      headers.set('X-Device-Platform', deviceDesc.current.platform);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetch(resolveApiUrl(url), { ...options, headers });
      const durationMs = Number((performance.now() - started).toFixed(1));
      trackClientEvent({
        type: 'api_timing',
        name: `${options.method || 'GET'} ${url}`,
        durationMs,
        status: response.status,
        traceId: response.headers.get('x-trace-id') || undefined,
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => ({}))
        : {};
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          if (memorySessionTokenRef.current && response.status === 401) {
            memorySessionTokenRef.current = null;
            setDbUser(null);
          }
        }
        throw new Error(data.error || 'Erro ao processar solicitação.');
      }
      if (!contentType.includes('application/json')) {
        throw new Error('Servidor indisponível ou resposta inválida para esta operação.');
      }
      return data as T;
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        dbUser,
        deviceSlot,
        deviceId: deviceDesc.current.deviceId,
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
        logout,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
