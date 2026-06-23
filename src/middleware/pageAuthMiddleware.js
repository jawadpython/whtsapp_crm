import { env } from '../config/env.js';
import { extractToken, resolveUserFromToken } from '../utils/authHelpers.js';

const clearAuthCookie = (res) => {
  res.clearCookie(env.JWT_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
  });
};

export const redirectIfAuthenticated = async (req, res, next) => {
  const token = extractToken(req);

  if (!token) {
    return next();
  }

  try {
    const user = await resolveUserFromToken(token);

    if (user) {
      return res.redirect('/');
    }

    clearAuthCookie(res);
    return next();
  } catch {
    clearAuthCookie(res);
    return next();
  }
};

export const requirePageAuth = async (req, res, next) => {
  const token = extractToken(req);

  if (!token) {
    const redirect = encodeURIComponent(req.originalUrl);
    return res.redirect(`/login?redirect=${redirect}`);
  }

  try {
    const user = await resolveUserFromToken(token);

    if (!user) {
      clearAuthCookie(res);
      return res.redirect('/login');
    }

    req.user = user;
    return next();
  } catch {
    clearAuthCookie(res);
    return res.redirect('/login');
  }
};

export const requirePageAdmin = (req, res, next) => {
  if (req.user?.role !== 'ADMIN') {
    return res.redirect('/');
  }

  return next();
};

export const validatePageLeadId = (req, res, next) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.redirect('/leads');
  }

  req.params.id = String(id);
  return next();
};
