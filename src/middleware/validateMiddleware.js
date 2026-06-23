import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';

const SOURCES = new Set(['body', 'query', 'params']);

const formatZodDetails = (error) =>
  error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));

export const validate = (schema, source = 'body') => {
  if (!SOURCES.has(source)) {
    throw new Error(`Invalid validation source: ${source}`);
  }

  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      return next(
        new AppError(
          'Invalid input',
          400,
          ERROR_CODES.VALIDATION_ERROR,
          formatZodDetails(result.error),
        ),
      );
    }

    req[source] = result.data;
    return next();
  };
};

export const validateRequest = (schemas) => {
  const entries = Object.entries(schemas).filter(([source]) => SOURCES.has(source));

  return (req, _res, next) => {
    const details = [];

    for (const [source, schema] of entries) {
      const result = schema.safeParse(req[source]);

      if (!result.success) {
        details.push(
          ...result.error.issues.map((issue) => ({
            source,
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          })),
        );
        continue;
      }

      req[source] = result.data;
    }

    if (details.length > 0) {
      return next(
        new AppError('Invalid input', 400, ERROR_CODES.VALIDATION_ERROR, details),
      );
    }

    return next();
  };
};
