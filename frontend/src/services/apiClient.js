import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

const AUTH_TOKEN_KEY = 'bharatbiz_auth_token';
const ACTIVE_BUSINESS_ID_KEY = 'bharatbiz_active_business_id';

function readStoredToken() {
  try {
    return typeof window !== 'undefined'
      ? window.localStorage.getItem(AUTH_TOKEN_KEY)
      : null;
  } catch {
    return null;
  }
}

function readStoredBusinessId() {
  try {
    return typeof window !== 'undefined'
      ? window.localStorage.getItem(ACTIVE_BUSINESS_ID_KEY)
      : null;
  } catch {
    return null;
  }
}

let inMemoryAuthToken = readStoredToken();
let inMemoryBusinessId = readStoredBusinessId();

export function getActiveBusinessId() {
  return inMemoryBusinessId;
}

export function setActiveBusinessId(businessId) {
  inMemoryBusinessId = businessId || null;
  try {
    if (typeof window !== 'undefined') {
      if (businessId) {
        window.localStorage.setItem(ACTIVE_BUSINESS_ID_KEY, businessId);
      } else {
        window.localStorage.removeItem(ACTIVE_BUSINESS_ID_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Returns the current bearer token (memory or persisted session token).
 */
export function getApiAuthToken() {
  return inMemoryAuthToken;
}

/**
 * Stores or clears the active bearer token in memory and localStorage
 * so authenticated sessions survive browser refreshes (cleared on logout).
 */
export function setApiAuthToken(token) {
  inMemoryAuthToken = token || null;
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      } else {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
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
    config.headers = config.headers || {};
    if (inMemoryAuthToken) {
      config.headers.Authorization = `Bearer ${inMemoryAuthToken}`;
    }
    if (inMemoryBusinessId) {
      config.headers['X-Business-Id'] = inMemoryBusinessId;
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
