import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';
import { ERROR_CODES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

const formatZodDetails = (error) =>
  error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));

const handlePrismaError = (error) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return new AppError(
          'A record with this value already exists',
          409,
          ERROR_CODES.CONFLICT,
          { fields: error.meta?.target ?? null },
        );
      case 'P2025':
        return new AppError('Record not found', 404, ERROR_CODES.NOT_FOUND);
      case 'P2003':
        return new AppError('Related record not found', 400, ERROR_CODES.VALIDATION_ERROR);
      default:
        return new AppError('Database operation failed', 500, ERROR_CODES.INTERNAL_ERROR);
    }
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return new AppError('Invalid database query', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  return null;
};

const isHtmlRequest = (req) => {
  if (req.originalUrl.startsWith('/api')) {
    return false;
  }

  const accept = req.headers.accept ?? '';
  return accept.includes('text/html') || req.method === 'GET';
};

const renderHtmlError = (res, statusCode, message) => {
  return res.status(statusCode).render('errors/page', {
    title: 'Error',
    message,
    statusCode,
  });
};

export const errorHandler = (error, req, res, _next) => {
  let appError = error;

  if (error instanceof ZodError) {
    appError = new AppError(
      'Invalid input',
      400,
      ERROR_CODES.VALIDATION_ERROR,
      formatZodDetails(error),
    );
  } else if (!(error instanceof AppError)) {
    const prismaError = handlePrismaError(error);
    appError =
      prismaError ??
      new AppError(
        env.NODE_ENV === 'production' ? 'Internal server error' : error.message,
        500,
        ERROR_CODES.INTERNAL_ERROR,
      );
  }

  const logPayload = {
    code: appError.code,
    statusCode: appError.statusCode,
    path: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user?.id ?? null,
    stack: appError.stack,
  };

  if (appError.statusCode >= 500) {
    logger.error(appError.message, logPayload);
  } else {
    logger.warn(appError.message, logPayload);
  }

  if (isHtmlRequest(req)) {
    if (appError.statusCode === 401) {
      const redirect = encodeURIComponent(req.originalUrl);
      return res.redirect(`/login?redirect=${redirect}`);
    }

    if (appError.statusCode === 404) {
      return renderHtmlError(res, 404, appError.message);
    }

    return renderHtmlError(res, appError.statusCode >= 500 ? 500 : appError.statusCode, appError.message);
  }

  return sendError(
    res,
    {
      code: appError.code,
      message: appError.message,
      details: appError.details,
    },
    appError.statusCode,
  );
};
