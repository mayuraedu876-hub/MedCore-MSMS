import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { Permission, StaffMember, StaffRole } from '../src/shared/types.ts';
import { ALLOWED_LAUNCH_CITY_ID, db, TenantContext } from './db.ts';
import { hasPermission, ROLE_PERMISSIONS } from './rbac.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface TokenClaims {
  sub: string;
  tenantId: string;
  storeId: string;
  role: StaffRole;
  exp: number;
  jti: string;
}

const revokedTokens = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 8;
}

export function clearLoginRateLimit(key: string): void {
  loginAttempts.delete(key);
}

export function issueSessionToken(user: StaffMember, storeId: string, timeoutMinutes = 15): { token: string; expiresAt: string } {
  const exp = Date.now() + Math.max(5, timeoutMinutes) * 60_000;
  const claims: TokenClaims = {
    sub: user.id,
    tenantId: user.tenantId,
    storeId,
    role: user.role,
    exp,
    jti: crypto.randomUUID(),
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function revokeToken(token: string): void {
  const claims = verifyToken(token);
  if (claims) revokedTokens.add(claims.jti);
}

export function verifyToken(token: string): TokenClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as TokenClaims;
    if (Date.now() > claims.exp) return null;
    if (revokedTokens.has(claims.jti)) return null;
    return claims;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends Request {
  tenantContext?: TenantContext;
  authToken?: string;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = match[1].trim();
  const claims = verifyToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db.findUserById(claims.sub);
  if (!user || user.status !== 'Active') {
    res.status(401).json({ error: 'Staff account is deactivated or unavailable.' });
    return;
  }

  const tenant = db.getTenant(claims.tenantId);
  if (!tenant || tenant.status !== 'Active' || tenant.cityId !== ALLOWED_LAUNCH_CITY_ID) {
    res.status(403).json({ error: 'Tenant workspace is outside active service boundary.' });
    return;
  }

  // Allow switching store only within user's permitted storeIds
  const requestedStoreId = (req.headers['x-store-id'] as string | undefined) || claims.storeId;
  const activeStoreId = user.storeIds.includes(requestedStoreId) ? requestedStoreId : claims.storeId;
  const store = db.getStore(tenant.id, activeStoreId);
  if (!store || store.status !== 'Active') {
    res.status(403).json({ error: 'Selected store branch is not accessible.' });
    return;
  }

  req.authToken = token;
  req.tenantContext = {
    tenantId: tenant.id,
    storeId: store.id,
    userId: user.id,
    userName: user.name,
    role: user.role,
    correlationId: (req.headers['x-correlation-id'] as string) || `req-${crypto.randomBytes(4).toString('hex')}`,
  };
  next();
}

export function requirePermission(permission: Permission) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const ctx = req.tenantContext;
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasPermission(ctx.role, permission)) {
      db.appendAudit(ctx, {
        action: 'permission_denied',
        objectType: 'Endpoint',
        objectRef: req.path,
        reason: `Missing permission: ${permission}`,
        outcome: 'Denied',
      });
      res.status(403).json({ error: `Access denied. Role ${ctx.role} lacks ${permission}.` });
      return;
    }
    next();
  };
}

export function buildSessionResponse(user: StaffMember, storeId: string) {
  const tenant = db.getTenant(user.tenantId)!;
  const availableStores = db.getStoresForUser(user.tenantId, user.storeIds);
  const store = availableStores.find((s) => s.id === storeId) || availableStores[0];
  const { token, expiresAt } = issueSessionToken(user, store.id, store.sessionTimeoutMinutes);
  return {
    token,
    user,
    tenant,
    store,
    availableStores,
    permissions: ROLE_PERMISSIONS[user.role],
    expiresAt,
  };
}
