import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  authenticateWithDeviceBiometric,
  getOrCreateDeviceDescriptor,
} from '../lib/deviceIdentity.ts';
import { trackClientEvent } from '../lib/observability.ts';
import type { AdminStatusResponse, AdminUserRecord } from '../types/wh.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  dbUser: AdminUserRecord | null;
  deviceSlot: number | null;
  deviceId: string;
  adminStatus: AdminStatusResponse | null;
  loading: boolean;
  authError: string | null;
  loginWithPassword: (password: string) => Promise<void>;
  bootstrapPassword: (password: string) => Promise<void>;
  loginWithBiometric: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<AdminUserRecord | null>(null);
  const [deviceSlot, setDeviceSlot] = useState<number | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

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

  const refreshAdminStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/admin-status', {
        headers: {
          'X-Device-Id': deviceDesc.current.deviceId,
        },
      });
      if (res.ok) {
        const data = (await res.json()) as AdminStatusResponse;
        setAdminStatus(data);
      }
    } catch {
      // Ignore network hiccup
    }
  }, []);

  const syncUserProfile = useCallback(
    async (user: User) => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/me', {
          headers: {
            Authorization: `Bearer ${token}`,
            ...getDeviceHeaders(),
          },
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          if (res.status === 403) {
            await signOut(auth).catch(() => {});
          }
          throw new Error(body.error || 'Falha ao validar acesso administrativo.');
        }
        const data = await res.json();
        setDbUser(data.user);
        setDeviceSlot(data.deviceSlot ?? null);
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

  const loginWithPassword = async (password: string) => {
    setAuthError(null);
    const d = deviceDesc.current;
    const res = await fetch('/api/auth/login-password', {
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || 'Não foi possível validar a senha.';
      setAuthError(msg);
      throw new Error(msg);
    }
    memorySessionTokenRef.current = data.token;
    setDbUser(data.user);
    setDeviceSlot(data.slotNumber ?? null);
    setAuthError(null);
    await refreshAdminStatus();
  };

  const bootstrapPassword = async (password: string) => {
    setAuthError(null);
    const d = deviceDesc.current;
    const res = await fetch('/api/auth/bootstrap-password', {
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || 'Erro ao configurar senha inicial.';
      setAuthError(msg);
      throw new Error(msg);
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
      const chRes = await fetch('/api/auth/webauthn/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: d.deviceId }),
      });
      const chData = await chRes.json().catch(() => ({}));
      if (!chRes.ok || !chData.challenge || !chData.credentialId) {
        throw new Error(chData.error || 'Biometria não configurada neste aparelho.');
      }

      const assertion = await authenticateWithDeviceBiometric(
        chData.challenge,
        chData.credentialId
      );

      const verRes = await fetch('/api/auth/webauthn/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: d.deviceId,
          credentialId: assertion.credentialId,
          clientDataJSON: assertion.clientDataJSON,
        }),
      });
      const verData = await verRes.json().catch(() => ({}));
      if (!verRes.ok) {
        throw new Error(verData.error || 'Autenticação biométrica recusada.');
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

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (cred.user) {
        await syncUserProfile(cred.user);
        await refreshAdminStatus();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível entrar com Google.';
      setAuthError(message);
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

      const response = await fetch(url, { ...options, headers });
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
        loading,
        authError,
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
