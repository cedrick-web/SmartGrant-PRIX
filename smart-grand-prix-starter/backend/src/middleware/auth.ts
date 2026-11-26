import type { NextFunction, Request, Response } from "express";
import {
  db,
  isPersistentSessionRevoked,
  type PublicUser,
  sanitizeUser,
} from "../data/store.js";
import type { RoleName } from "../lib/domain.js";
import {
  parseCookies,
  SESSION_COOKIE_NAME,
  verifyCookieMutationCsrf,
  verifySessionToken,
} from "../lib/security.js";

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  authTokenJti?: string;
  authViaCookie?: boolean;
}

export function extractAuthToken(req: Request): { token: string | null; viaCookie: boolean } {
  const header = req.header("authorization");
  if (header) {
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (match?.[1]) {
      return { token: match[1], viaCookie: false };
    }
  }

  const cookies = parseCookies(req.header("cookie"));
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }

  return { token: null, viaCookie: false };
}

export function authenticateOptional(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractAuthToken(req);
  if (!token) {
    return next();
  }
  const payload = verifySessionToken(token);
  if (!payload || isPersistentSessionRevoked(payload.jti)) {
    return next();
  }
  const user = db.users.find((u) => u.id === payload.sub && u.status === "ACTIVE");
  if (user) {
    req.authUser = sanitizeUser(user);
    req.authTokenJti = payload.jti;
    req.authViaCookie = viaCookie;
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractAuthToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  if (viaCookie) {
    const csrfOk = verifyCookieMutationCsrf({
      method: req.method,
      originHeader: req.header("origin"),
      hostHeader: req.header("host"),
      forwardedHostHeader: req.header("x-forwarded-host"),
      xRequestedWith: req.header("x-requested-with"),
    });
    if (!csrfOk) {
      res.status(403).json({ error: "CSRF origin validation failed for cookie session" });
      return;
    }
  }

  const payload = verifySessionToken(token);
  if (!payload || isPersistentSessionRevoked(payload.jti)) {
    res.status(401).json({ error: "Invalid, expired, or revoked session token" });
    return;
  }
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user || user.status !== "ACTIVE") {
    res.status(403).json({ error: "Account is inactive or suspended" });
    return;
  }
  req.authUser = sanitizeUser(user);
  req.authTokenJti = payload.jti;
  req.authViaCookie = viaCookie;
  next();
}

export function requireRole(...allowedRoles: RoleName[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const hasRole = req.authUser.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      res.status(403).json({ error: "Insufficient permissions for this action" });
      return;
    }
    next();
  };
}
