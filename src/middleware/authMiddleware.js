import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';
import { extractToken, resolveUserFromToken } from '../utils/authHelpers.js';

export const authenticate = async (req, _res, next) => {
  try {
    const token = extractToken(req);

    if (!token) {
      throw new AppError('Authentication required', 401, ERROR_CODES.UNAUTHORIZED);
    }

    const user = await resolveUserFromToken(token);

    if (!user) {
      throw new AppError('Invalid or expired token', 401, ERROR_CODES.UNAUTHORIZED);
    }

    req.user = user;
    req.token = token;

    return next();
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }

    return next(new AppError('Invalid or expired token', 401, ERROR_CODES.UNAUTHORIZED));
  }
};

export const optionalAuthenticate = async (req, _res, next) => {
  const token = extractToken(req);

  if (!token) {
    return next();
  }

  return authenticate(req, _res, next);
};

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, ERROR_CODES.UNAUTHORIZED));
  }

  if (!roles.includes(req.user.role)) {
    return next(new AppError('Insufficient permissions', 403, ERROR_CODES.FORBIDDEN));
  }

  return next();
};

export const requireAdmin = requireRole('ADMIN');
