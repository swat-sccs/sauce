import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { RequestHandler } from 'express';

// Minimal synchronizer-token CSRF protection, replacing the archived `csurf` package with the same
// interface: `req.csrfToken()` returns a token for forms/headers, and unsafe requests without a
// valid token fail with an error whose `code` is 'EBADCSRFTOKEN'.
//
// A random secret is kept in the session. Each token is `<salt>-<HMAC(secret, salt)>` with a fresh
// salt, so tokens differ on every page (like csurf, to avoid BREACH-style leaks) but any of them
// verifies for the session.

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const sign = (secret: string, salt: string): string =>
  createHmac('sha256', secret).update(salt).digest('hex');

const createToken = (secret: string): string => {
  const salt = randomBytes(12).toString('hex');
  return `${salt}-${sign(secret, salt)}`;
};

const verifyToken = (secret: string, token: unknown): boolean => {
  if (typeof token !== 'string') {
    return false;
  }

  const sep = token.indexOf('-');
  if (sep <= 0) {
    return false;
  }

  const expected = Buffer.from(sign(secret, token.slice(0, sep)));
  const provided = Buffer.from(token.slice(sep + 1));
  return expected.length === provided.length && timingSafeEqual(expected, provided);
};

const getRequestToken = (req: any): unknown =>
  req.body?._csrf ||
  req.query?._csrf ||
  req.headers['csrf-token'] ||
  req.headers['xsrf-token'] ||
  req.headers['x-csrf-token'] ||
  req.headers['x-xsrf-token'];

export const csrfProtection: RequestHandler = (req: any, res, next) => {
  if (!req.session) {
    return next(new Error('CSRF protection requires a session'));
  }

  if (!req.session.csrfSecret) {
    req.session.csrfSecret = randomBytes(32).toString('hex');
  }
  const secret: string = req.session.csrfSecret;

  req.csrfToken = () => createToken(secret);

  if (SAFE_METHODS.includes(req.method) || verifyToken(secret, getRequestToken(req))) {
    return next();
  }

  const err: any = new Error('invalid csrf token');
  err.code = 'EBADCSRFTOKEN';
  err.status = 403;
  return next(err);
};
