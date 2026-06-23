export const sendSuccess = (res, data = null, statusCode = 200, meta = null) => {
  const payload = { success: true, data };

  if (meta !== null) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
};

export const sendError = (res, { code, message, details = null }, statusCode = 500) => {
  const error = { code, message };

  if (details !== null) {
    error.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    error,
  });
};
