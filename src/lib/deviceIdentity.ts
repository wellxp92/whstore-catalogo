const DEVICE_ID_STORAGE_KEY = 'wh_store_device_id_v1';

export interface DeviceDescriptor {
  deviceId: string;
  deviceName: string;
  platform: string;
}

export function getOrCreateDeviceDescriptor(): DeviceDescriptor {
  let deviceId = '';
  if (typeof window !== 'undefined') {
    try {
      const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '';
      if (/^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
        deviceId = existing;
      } else {
        deviceId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `dev_${crypto.randomUUID().replace(/-/g, '')}`
            : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
      }
    } catch {
      deviceId = `dev_mem_${Date.now().toString(36)}`;
    }
  } else {
    deviceId = 'dev_ssr_default';
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform =
    typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web';

  let osLabel = 'Dispositivo';
  if (/iPhone/i.test(ua)) osLabel = 'iPhone';
  else if (/iPad/i.test(ua)) osLabel = 'iPad';
  else if (/Android/i.test(ua)) osLabel = 'Android';
  else if (/Windows/i.test(ua)) osLabel = 'Windows';
  else if (/Mac OS/i.test(ua)) osLabel = 'Mac';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  let browserLabel = 'Navegador';
  if (/Edg\//i.test(ua)) browserLabel = 'Edge';
  else if (/Chrome\//i.test(ua)) browserLabel = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browserLabel = 'Safari';
  else if (/Firefox\//i.test(ua)) browserLabel = 'Firefox';

  return {
    deviceId,
    deviceName: `${osLabel} (${browserLabel})`,
    platform,
  };
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export async function registerDeviceBiometricCredential(
  userEmail: string,
  deviceId: string
): Promise<{ credentialId: string; publicKey: string }> {
  if (!isWebAuthnSupported()) {
    throw new Error('Face ID / Biometria WebAuthn não está disponível neste navegador.');
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const userIdBytes = new TextEncoder().encode(deviceId);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'WH Store Admin' },
      user: {
        id: userIdBytes,
        name: userEmail || 'lojista@whstore.com.br',
        displayName: 'Lojista WH Store',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Cadastro biométrico cancelado.');
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const pubKeyBuf =
    typeof response.getPublicKey === 'function' ? response.getPublicKey() : null;

  return {
    credentialId: arrayBufferToBase64Url(credential.rawId),
    publicKey: pubKeyBuf ? arrayBufferToBase64Url(pubKeyBuf) : '',
  };
}

export async function authenticateWithDeviceBiometric(
  challengeBase64Url: string,
  credentialIdBase64Url: string
): Promise<{ credentialId: string; clientDataJSON: string }> {
  if (!isWebAuthnSupported()) {
    throw new Error('Biometria não disponível neste navegador.');
  }

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToUint8Array(challengeBase64Url) as BufferSource,
      allowCredentials: [
        {
          id: base64UrlToUint8Array(credentialIdBase64Url) as BufferSource,
          type: 'public-key',
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Autenticação biométrica cancelada.');
  }

  return {
    credentialId: arrayBufferToBase64Url(assertion.rawId),
    clientDataJSON: arrayBufferToBase64Url(assertion.response.clientDataJSON),
  };
}
