import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { env } from './config.js';
import { cleanEmail, HttpError, id, requireDatabase, send } from './http.js';
import { RevokedSession, User, type Role } from './models.js';

interface SessionUser { id: string; name: string; email: string; role: Role; jti: string; expiresAt: Date }

declare global {
  namespace Express {
    interface Request { actor?: SessionUser }
  }
}

export const invalidLogin = () => new HttpError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
const sessionExpired = () => new HttpError(401, 'AUTH_REQUIRED', 'Sign in to continue.');
const issuer = 'solar-lead-engine';
const fallbackHash = bcrypt.hashSync(randomUUID(), 12);

export function bearer(handler: string | undefined) {
  const match = /^Bearer ([\w.-]+)$/i.exec(handler ?? '');
  if (!match || match[1].length > 4096) throw sessionExpired();
  return match[1];
}

export const authenticated: RequestHandler = async (req, _res, next) => {
  const token = bearer(req.get('authorization'));
  let claims;
  try {
    claims = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'], issuer, audience: 'staff' });
  } catch {
    throw sessionExpired();
  }
  if (typeof claims === 'string' || !id.safeParse(claims.sub).success || !claims.jti || !claims.exp) throw sessionExpired();
  requireDatabase();
  const [user, revoked] = await Promise.all([
    User.findOne({ _id: claims.sub, isActive: true }).lean(),
    RevokedSession.exists({ _id: claims.jti }),
  ]);
  if (!user || revoked) throw sessionExpired();
  req.actor = { id: String(user._id), name: user.name, email: user.email, role: user.role, jti: claims.jti, expiresAt: new Date(claims.exp * 1000) };
  next();
};

export const adminOnly: RequestHandler = (req, _res, next) => {
  if (req.actor?.role !== 'ADMIN') throw new HttpError(403, 'FORBIDDEN', 'Administrator access is required.');
  next();
};

export const authRouter = Router();
authRouter.post('/login', rateLimit({
  windowMs: 15 * 60_000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (_req, _res, next) => next(new HttpError(429, 'RATE_LIMITED', 'Too many sign-in attempts. Try again later.')),
}), async (req, res) => {
  const input = z.object({ email: cleanEmail, password: z.string().min(1).max(72) }).strict().parse(req.body);
  if (Buffer.byteLength(input.password, 'utf8') > 72) throw invalidLogin();
  requireDatabase();
  const user = await User.findOne({ email: input.email }).select('+passwordHash').lean();
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? fallbackHash);
  if (!user?.isActive || !valid) throw invalidLogin();
  const token = jwt.sign({}, env.jwtSecret, { algorithm: 'HS256', issuer, audience: 'staff', subject: String(user._id), jwtid: randomUUID(), expiresIn: '8h' });
  send(res, { token, user: { id: String(user._id), name: user.name, email: user.email, role: user.role } });
});

authRouter.get('/me', authenticated, (req, res) => {
  const { id, name, email, role } = req.actor!;
  send(res, { id, name, email, role });
});

authRouter.post('/logout', authenticated, async (req, res) => {
  await RevokedSession.updateOne({ _id: req.actor!.jti }, { $setOnInsert: { expiresAt: req.actor!.expiresAt } }, { upsert: true });
  send(res, { loggedOut: true });
});

export function publicToken(leadId: string, purpose: 'booking' | 'report', snapshotId?: string) {
  return jwt.sign({ snapshotId }, env.reportSecret, { algorithm: 'HS256', issuer, audience: purpose, subject: leadId, expiresIn: '48h' });
}

export function readPublicToken(token: string, purpose: 'booking' | 'report') {
  try {
    const claims = jwt.verify(token, env.reportSecret, { algorithms: ['HS256'], issuer, audience: purpose });
    if (typeof claims !== 'string') {
      return { leadId: id.parse(claims.sub), snapshotId: id.optional().parse(claims.snapshotId) };
    }
  } catch {
    // Use the same response for expiry, invalid signatures and wrong token scopes.
  }
  throw new HttpError(401, 'INVALID_LINK', 'This link is invalid or has expired.');
}
