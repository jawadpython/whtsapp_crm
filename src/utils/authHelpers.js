import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from './prisma.js';

export const extractToken = (req) => {
  const cookieToken = req.cookies?.[env.JWT_COOKIE_NAME];

  if (cookieToken) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;

  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
};

export const verifyToken = (token) => {
  return jwt.verify(token, env.JWT_SECRET);
};

export const loadActiveUser = async (userId) => {
  return prisma.user.findFirst({
    where: {
      id: userId,
      isActive: true,
      deletedAt: null,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
};

export const resolveUserFromToken = async (token) => {
  const decoded = verifyToken(token);

  if (!decoded?.sub) {
    return null;
  }

  const userId = Number(decoded.sub);

  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  return loadActiveUser(userId);
};
