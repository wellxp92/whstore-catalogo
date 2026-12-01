import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { asc, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { authorizedDevices, storeSettings, users } from '../db/schema.ts';
import {
  parseAuthorizedEmails,
  sanitizeDeviceId,
  verifyAdminSessionToken,
} from '../lib/security.ts';

export const MAX_AUTHORIZED_DEVICES = 3;

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
  deviceSlot?: number;
  deviceId?: string;
}

export async function getStoreSecurityConfig() {
  const rows = await db.select().from(storeSettings).limit(1);
  const row = rows[0];
  const ownerEmail = (row?.ownerEmail || 'wellysondasilva92@gmail.com').trim().toLowerCase();
  const authorizedEmails = parseAuthorizedEmails(row?.authorizedEmails, ownerEmail);
  if (!authorizedEmails.includes(ownerEmail)) {
    authorizedEmails.unshift(ownerEmail);
  }
  return {
    settingsRow: row ?? null,
    ownerEmail,
    authorizedEmails,
    adminPasswordHash: row?.adminPasswordHash || '',
  };
}

export interface OccupiedDeviceSlotSummary {
  slotNumber: number;
  deviceName: string;
  platform: string;
  authMethod: string;
  lastUsedAt: string;
}

export async function ensureDeviceSlotAuthorized(params: {
  deviceIdRaw: string | undefined;
  deviceName?: string;
  platform?: string;
  authMethod?: string;
  email?: string;
  replaceSlot?: number;
}): Promise<
  | { ok: true; slotNumber: number; device: typeof authorizedDevices.$inferSelect }
  | {
      ok: false;
      status: number;
      error: string;
      code?: 'DEVICE_LIMIT_REACHED';
      slots?: OccupiedDeviceSlotSummary[];
    }
> {
  const deviceId = sanitizeDeviceId(params.deviceIdRaw);
  if (!deviceId) {
    return {
      ok: false,
      status: 400,
      error: 'Identificador do aparelho inválido ou ausente. Recarregue a página e tente novamente.',
    };
  }

  const cleanName = (params.deviceName || 'Dispositivo WH Store').trim().slice(0, 80);
  const cleanPlatform = (params.platform || '').trim().slice(0, 40);
  const cleanEmail = (params.email || '').trim().toLowerCase();

  const allDevices = await db
    .select()
    .from(authorizedDevices)
    .orderBy(asc(authorizedDevices.slotNumber));

  const existing = allDevices.find((d) => d.deviceId === deviceId);
  if (existing) {
    const [updated] = await db
      .update(authorizedDevices)
      .set({
        lastUsedAt: new Date(),
        ...(cleanName ? { deviceName: cleanName } : {}),
        ...(cleanPlatform ? { platform: cleanPlatform } : {}),
      })
      .where(eq(authorizedDevices.id, existing.id))
      .returning();
    return { ok: true, slotNumber: updated.slotNumber, device: updated };
  }

  const usedSlots = new Set(allDevices.map((d) => d.slotNumber));
  let freeSlot: number | null = null;
  for (let s = 1; s <= MAX_AUTHORIZED_DEVICES; s++) {
    if (!usedSlots.has(s)) {
      freeSlot = s;
      break;
    }
  }

  if (freeSlot === null) {
    const requestedReplace = Number(params.replaceSlot);
    if ([1, 2, 3].includes(requestedReplace)) {
      const targetRow = allDevices.find((d) => d.slotNumber === requestedReplace);
      if (targetRow) {
        const [replaced] = await db
          .update(authorizedDevices)
          .set({
            deviceId,
            deviceName: cleanName,
            platform: cleanPlatform,
            authMethod: params.authMethod || 'password',
            registeredByEmail: cleanEmail,
            webauthnCredentialId: '',
            webauthnPublicKey: '',
            lastUsedAt: new Date(),
          })
          .where(eq(authorizedDevices.id, targetRow.id))
          .returning();
        return { ok: true, slotNumber: replaced.slotNumber, device: replaced };
      }
      freeSlot = requestedReplace;
    } else {
      return {
        ok: false,
        status: 409,
        code: 'DEVICE_LIMIT_REACHED',
        error:
          'Limite de 3 aparelhos autorizados atingido. Escolha abaixo qual aparelho antigo deseja substituir para entrar neste dispositivo.',
        slots: allDevices.map((d) => ({
          slotNumber: d.slotNumber,
          deviceName: d.deviceName,
          platform: d.platform,
          authMethod: d.authMethod,
          lastUsedAt: d.lastUsedAt.toISOString(),
        })),
      };
    }
  }

  const [created] = await db
    .insert(authorizedDevices)
    .values({
      slotNumber: freeSlot,
      deviceId,
      deviceName: cleanName,
      platform: cleanPlatform,
      authMethod: params.authMethod || 'password',
      registeredByEmail: cleanEmail,
    })
    .returning();

  return { ok: true, slotNumber: created.slotNumber, device: created };
}

async function getOrCreateAuthorizedUser(
  uid: string,
  email: string,
  name: string | undefined,
  ownerEmail: string
): Promise<DbUser> {
  const cleanEmail = email.trim().toLowerCase();
  const isOwner = cleanEmail === ownerEmail;
  const defaultRole = isOwner ? 'admin' : 'gerente';

  // 1. Check by unique uid first so switching between Google Sign-In and fast-password never triggers a unique constraint collision on users.uid
  const [existingByUid] = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existingByUid) {
    const updates: Partial<typeof users.$inferInsert> = {};
    if (cleanEmail && existingByUid.email !== cleanEmail) {
      updates.email = cleanEmail;
    }
    if (name && existingByUid.name !== name && existingByUid.name === 'Lojista WH Store') {
      updates.name = name;
    } else if (name && !existingByUid.name) {
      updates.name = name;
    }
    if (isOwner && existingByUid.role !== 'admin') {
      updates.role = 'admin';
    }
    if (Object.keys(updates).length === 0) {
      return existingByUid;
    }
    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, existingByUid.id))
      .returning();
    return updated;
  }

  // 2. Fall back to email lookup without mutating uid to avoid colliding with another auth method row
  const [existingByEmail] = await db
    .select()
    .from(users)
    .where(eq(users.email, cleanEmail))
    .limit(1);

  if (existingByEmail) {
    const updates: Partial<typeof users.$inferInsert> = {};
    if (name && !existingByEmail.name) {
      updates.name = name;
    }
    if (isOwner && existingByEmail.role !== 'admin') {
      updates.role = 'admin';
    }
    if (Object.keys(updates).length === 0) {
      return existingByEmail;
    }
    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, existingByEmail.id))
      .returning();
    return updated;
  }

  const result = await db
    .insert(users)
    .values({
      uid,
      email: cleanEmail,
      name: name || cleanEmail.split('@')[0] || 'Lojista WH Store',
      role: defaultRole,
      active: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: cleanEmail,
        ...(isOwner ? { role: 'admin' } : {}),
        ...(name ? { name } : {}),
      },
    })
    .returning();

  return result[0];
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Não autorizado: credencial ausente.' });
  }

  const token = authHeader.split('Bearer ')[1].trim();
  let securityCfg: Awaited<ReturnType<typeof getStoreSecurityConfig>>;
  try {
    securityCfg = await getStoreSecurityConfig();
  } catch (error) {
    console.error('Failed to load store security config:', error);
    return res.status(500).json({ error: 'Erro ao verificar configurações de segurança.' });
  }

  // Path A: Server-signed HMAC admin session token (Password / WebAuthn fast access)
  if (token.startsWith('whadm.')) {
    try {
      const claims = verifyAdminSessionToken(token);
      if (!claims) {
        return res.status(401).json({ error: 'Sessão expirada ou inválida. Entre novamente.' });
      }

      const [device] = await db
        .select()
        .from(authorizedDevices)
        .where(eq(authorizedDevices.deviceId, claims.deviceId))
        .limit(1);

      if (!device) {
        return res.status(403).json({
          error: 'Este aparelho foi removido ou substituído da lista de dispositivos autorizados.',
        });
      }

      const dbUser = await getOrCreateAuthorizedUser(
        `pass_${claims.email}`,
        claims.email,
        claims.name || 'Lojista WH Store',
        securityCfg.ownerEmail
      );

      if (!dbUser.active) {
        return res.status(403).json({ error: 'Acesso suspenso para este usuário.' });
      }

      req.dbUser = dbUser;
      req.deviceId = device.deviceId;
      req.deviceSlot = device.slotNumber;
      return next();
    } catch (error) {
      console.error('Error verifying admin session token:', error);
      return res.status(500).json({ error: 'Erro interno ao validar sessão administrativa.' });
    }
  }

  // Path B: Firebase ID Token (Google Sign-In) — strictly gated by authorized_emails + 3-device limit
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    const email = (decodedToken.email || '').trim().toLowerCase();
    if (!email || !securityCfg.authorizedEmails.includes(email)) {
      return res.status(403).json({
        error:
          'Acesso bloqueado: este e-mail não está na lista de permissões do painel administrativo.',
      });
    }

    const headerDeviceId =
      typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : '';
    const replaceSlotHeader =
      typeof req.headers['x-replace-slot'] === 'string'
        ? Number(req.headers['x-replace-slot'])
        : undefined;
    const deviceCheck = await ensureDeviceSlotAuthorized({
      deviceIdRaw: headerDeviceId,
      deviceName:
        typeof req.headers['x-device-name'] === 'string'
          ? req.headers['x-device-name']
          : 'Navegador Google',
      platform:
        typeof req.headers['x-device-platform'] === 'string'
          ? req.headers['x-device-platform']
          : '',
      authMethod: 'google',
      email,
      replaceSlot: replaceSlotHeader,
    });
    if (!deviceCheck.ok) {
      return res.status(deviceCheck.status).json({
        error: deviceCheck.error,
        ...(deviceCheck.code ? { code: deviceCheck.code } : {}),
        ...(deviceCheck.slots ? { slots: deviceCheck.slots } : {}),
      });
    }
    req.deviceId = deviceCheck.device.deviceId;
    req.deviceSlot = deviceCheck.slotNumber;

    req.user = decodedToken;
    const dbUser = await getOrCreateAuthorizedUser(
      decodedToken.uid,
      email,
      typeof decodedToken.name === 'string' ? decodedToken.name : undefined,
      securityCfg.ownerEmail
    );

    if (!dbUser.active) {
      return res.status(403).json({ error: 'Acesso suspenso para este usuário.' });
    }

    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error('Error verifying auth token:', error);
    return res.status(401).json({ error: 'Não autorizado: sessão inválida ou expirada.' });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'Sessão não autenticada.' });
    }
    if (!allowedRoles.includes(req.dbUser.role)) {
      return res.status(403).json({ error: 'Permissão insuficiente para esta operação.' });
    }
    next();
  };
};
