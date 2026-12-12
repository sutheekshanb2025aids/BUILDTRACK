import { env } from '../config/env.js';
import { authService } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { durationToMilliseconds } from '../utils/duration.js';
import { successResponse } from '../utils/responses.js';

const refreshCookiePath = '/api/v1/auth';

function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: refreshCookiePath,
  };
}

function setRefreshCookie(response, token) {
  response.cookie(env.COOKIE_NAME, token, {
    ...refreshCookieOptions(),
    maxAge: durationToMilliseconds(env.JWT_REFRESH_EXPIRES_IN),
  });
}

function clearRefreshCookie(response) {
  response.clearCookie(env.COOKIE_NAME, refreshCookieOptions());
}

function getCookie(request, cookieName) {
  const cookieHeader = request.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [name, ...valueParts] = part.trim().split('=');
    if (name === cookieName) {
      try {
        return decodeURIComponent(valueParts.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function tokenResponse(result) {
  return {
    user: result.user,
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.accessTokenExpiresAt,
  };
}

export const authController = {
  register: asyncHandler(async (request, response) => {
    const result = await authService.register(request.validated.body, request);
    setRefreshCookie(response, result.refreshToken);
    return successResponse(response, {
      status: 201,
      message: 'Registration successful',
      data: tokenResponse(result),
    });
  }),

  login: asyncHandler(async (request, response) => {
    const result = await authService.login(request.validated.body, request);
    setRefreshCookie(response, result.refreshToken);
    return successResponse(response, {
      message: 'Login successful',
      data: tokenResponse(result),
    });
  }),

  refresh: asyncHandler(async (request, response) => {
    const token = getCookie(request, env.COOKIE_NAME);
    try {
      const result = await authService.refresh(token, request);
      setRefreshCookie(response, result.refreshToken);
      return successResponse(response, {
        message: 'Session refreshed',
        data: tokenResponse(result),
      });
    } catch (error) {
      clearRefreshCookie(response);
      throw error;
    }
  }),

  logout: asyncHandler(async (request, response) => {
    await authService.logout(getCookie(request, env.COOKIE_NAME), request);
    clearRefreshCookie(response);
    return successResponse(response, { message: 'Logout successful', data: null });
  }),

  logoutAll: asyncHandler(async (request, response) => {
    await authService.logoutAll(request);
    clearRefreshCookie(response);
    return successResponse(response, { message: 'Logged out from all devices', data: null });
  }),

  me: asyncHandler(async (request, response) => {
    const user = await authService.getCurrentUser(request.auth.userId);
    return successResponse(response, { message: 'Authenticated user retrieved', data: { user } });
  }),

  changePassword: asyncHandler(async (request, response) => {
    await authService.changePassword(request.validated.body, request);
    clearRefreshCookie(response);
    return successResponse(response, {
      message: 'Password changed; please sign in again',
      data: null,
    });
  }),

  forgotPassword: asyncHandler(async (request, response) => {
    const message = await authService.forgotPassword(request.validated.body.email, request);
    return successResponse(response, { message, data: null });
  }),

  resetPassword: asyncHandler(async (request, response) => {
    await authService.resetPassword(request.validated.body, request);
    clearRefreshCookie(response);
    return successResponse(response, {
      message: 'Password reset successful; please sign in',
      data: null,
    });
  }),
};
