import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

let inMemoryAuthToken = null;

/**
 * Stores or clears the active bearer token in memory only (never in localStorage).
 */
export function setApiAuthToken(token) {
  inMemoryAuthToken = token || null;
}

/**
 * Normalizes Axios/HTTP errors into safe UI-friendly error objects
 * without exposing raw backend stack traces.
 */
export function normalizeApiError(error) {
  const status = error?.response?.status ?? null;
  let code = 'SERVER_ERROR';
  let safeMessage = 'Something went wrong. Please try again.';

  if (!error?.response) {
    code = 'NETWORK_ERROR';
    safeMessage = 'Unable to reach the server. Please check your connection.';
  } else if (status === 401 || status === 403) {
    code = 'UNAUTHORIZED';
    safeMessage = 'Your session has expired. Please sign in again.';
  } else if (status === 404) {
    code = 'NOT_FOUND';
    safeMessage = 'The requested record could not be found.';
  } else if (status === 400 || status === 422) {
    code = 'VALIDATION_ERROR';
    const detail = error.response?.data?.detail;
    safeMessage =
      typeof detail === 'string' && detail.length < 180
        ? detail
        : 'Please check the entered details and try again.';
  }

  const normalized = new Error(safeMessage);
  normalized.status = status;
  normalized.code = code;
  normalized.response = error?.response;
  return normalized;
}

/**
 * Shared Axios HTTP client pre-configured for FastAPI backend integration.
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    if (inMemoryAuthToken) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${inMemoryAuthToken}`;
    }
    return config;
  },
  (error) => Promise.reject(normalizeApiError(error))
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeApiError(error))
);

export default apiClient;
