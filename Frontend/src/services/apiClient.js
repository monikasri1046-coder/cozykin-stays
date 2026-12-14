/**
 * Shared HTTP client for Cozykin Stays Backend REST APIs.
 * Automatically sends HTTP-only JWT cookies (credentials: 'include') when VITE_API_URL is set.
 */

export const API_BASE_URL =
  import.meta.env?.VITE_DEMO_MODE === 'true'
    ? ''
    : (
        import.meta.env?.VITE_API_URL ||
        (import.meta.env?.DEV ? 'http://localhost:5000' : window.location.origin)
      ).replace(/\/+$/, '');

export function isApiEnabled() {
  return Boolean(API_BASE_URL);
}

let refresh;
export async function apiRequest(path, options = {}, retry = true) {
  const {
    method = 'GET',
    body = null,
    isFormData = body instanceof FormData,
    signal,
    binary,
  } = options;
  if (!API_BASE_URL) {
    throw new Error('VITE_API_URL is not configured.');
  }

  const headers = {};
  if (!isFormData && body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    signal,
    credentials: 'include',
    headers,
    body: body === null ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (
    response.status === 401 &&
    retry &&
    !/^\/api\/auth\/(login|register|refresh|forgot-password|reset-password)/.test(path)
  ) {
    refresh ??= apiRequest('/api/auth/refresh', { method: 'POST' }, false).finally(() => {
      refresh = null;
    });
    try {
      await refresh;
    } catch (error) {
      if (error.status === 401) window.dispatchEvent(new Event('session-expired'));
      throw error;
    }
    return apiRequest(path, options, false);
  }
  if (binary && response.ok) return response.blob();
  const payload = await response
    .json()
    .catch(() => ({ success: false, message: 'Invalid API response. Check the API URL.' }));
  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || `Request failed with status ${response.status}`);
    err.status = response.status;
    err.details = payload.details || null;
    throw err;
  }

  return payload.data;
}
