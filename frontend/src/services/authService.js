import apiClient from './apiClient';
import { INDIA_COUNTRY_CODE } from '../utils/constants';

/**
 * Generates a 6-digit demo OTP for prototype verification when the backend is unavailable.
 * Clearly isolated from production authentication so FastAPI endpoints can replace it directly.
 */
function createDemoOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Mock OTP service fallback used when the FastAPI backend is not connected.
 */
const mockAuthAdapter = {
  async requestOtp({ fullName, mobileDigits }) {
    const demoOtp = createDemoOtp();
    return {
      isMock: true,
      fullName: fullName.trim(),
      mobileDigits,
      phone: `${INDIA_COUNTRY_CODE} ${mobileDigits}`,
      demoOtp,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };
  },

  async verifyOtp({ enteredOtp, expectedOtp, fullName, phone, mobileDigits }) {
    if (!expectedOtp || enteredOtp !== expectedOtp) {
      const error = new Error('OTP_MISMATCH');
      error.code = 'OTP_MISMATCH';
      throw error;
    }

    return {
      isMock: true,
      user: {
        fullName,
        phone,
        mobileDigits,
      },
    };
  },
};

/**
 * Isolated authentication service.
 * Attempts FastAPI backend first when VITE_ENABLE_BACKEND_AUTH === 'true',
 * otherwise delegates cleanly to the prototype mock OTP adapter.
 */
export const authService = {
  async requestOtp({ fullName = '', mobileDigits }) {
    const trimmedName = (fullName || '').trim();
    if (import.meta.env.VITE_ENABLE_BACKEND_AUTH === 'true') {
      try {
        const response = await apiClient.post('/auth/request-otp', {
          full_name: trimmedName,
          phone: `${INDIA_COUNTRY_CODE}${mobileDigits}`,
        });
        return {
          isMock: false,
          isExistingUser: Boolean(response.data?.is_existing_user),
          fullName: trimmedName,
          mobileDigits,
          phone: `${INDIA_COUNTRY_CODE} ${mobileDigits}`,
          demoOtp: response.data?.demo_otp || null,
          expiresAt: Date.now() + 5 * 60 * 1000,
        };
      } catch {
        // Fallback to prototype mock adapter if backend is unavailable
        return mockAuthAdapter.requestOtp({ fullName: trimmedName, mobileDigits });
      }
    }

    return mockAuthAdapter.requestOtp({ fullName: trimmedName, mobileDigits });
  },

  async verifyOtp({ enteredOtp, expectedOtp, fullName, phone, mobileDigits }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_AUTH === 'true') {
      try {
        const response = await apiClient.post('/auth/verify-otp', {
          phone: `${INDIA_COUNTRY_CODE}${mobileDigits}`,
          otp: enteredOtp,
        });
        return {
          isMock: false,
          token: response.data?.access_token || response.data?.token || null,
          user: response.data?.user || { fullName, phone, mobileDigits },
        };
      } catch (err) {
        if (err?.response?.status === 400 || err?.response?.status === 401) {
          const mismatch = new Error('OTP_MISMATCH');
          mismatch.code = 'OTP_MISMATCH';
          throw mismatch;
        }
        return mockAuthAdapter.verifyOtp({
          enteredOtp,
          expectedOtp,
          fullName,
          phone,
          mobileDigits,
        });
      }
    }

    return mockAuthAdapter.verifyOtp({
      enteredOtp,
      expectedOtp,
      fullName,
      phone,
      mobileDigits,
    });
  },
};
