/**
 * Shared HTTP client for Cozykin Stays Backend REST APIs.
 * Automatically sends HTTP-only JWT cookies (credentials: 'include') when VITE_API_URL is set.
 */

export const API_BASE_URL = import.meta.env?.VITE_API_URL || '';

export function isApiEnabled() {
  return Boolean(API_BASE_URL);
}

export async function apiRequest(path, { method = 'GET', body = null, isFormData = false } = {}) {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_URL is not configured.');
  }

  const headers = {};
  if (!isFormData && body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: body === null ? undefined : isFormData ? body : JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || `Request failed with status ${response.status}`);
    err.status = response.status;
    err.details = payload.details || null;
    throw err;
  }

  return payload.data;
}
