import { env } from '../config/env.js';
import { authService } from '../services/authService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseExpiresInMs } from '../utils/jwtUtils.js';

const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: parseExpiresInMs(env.JWT_EXPIRES_IN),
};

export const authController = {
  async login(req, res, next) {
    try {
      const { token, user } = await authService.login(req.body.email, req.body.password);

      res.cookie(env.JWT_COOKIE_NAME, token, cookieOptions);

      return sendSuccess(res, { user });
    } catch (error) {
      return next(error);
    }
  },

  async logout(_req, res) {
    res.clearCookie(env.JWT_COOKIE_NAME, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'strict',
    });

    return sendSuccess(res, { loggedOut: true });
  },

  async me(req, res, next) {
    try {
      return sendSuccess(res, { user: req.user });
    } catch (error) {
      return next(error);
    }
  },

  async changePassword(req, res, next) {
    try {
      const result = await authService.changePassword(
        req.user.id,
        req.body.currentPassword,
        req.body.newPassword,
      );

      return sendSuccess(res, result);
    } catch (error) {
      return next(error);
    }
  },
};
