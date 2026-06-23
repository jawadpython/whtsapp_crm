import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/constants.js';

export const notFoundHandler = (req, _res, next) => {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, ERROR_CODES.NOT_FOUND));
};
