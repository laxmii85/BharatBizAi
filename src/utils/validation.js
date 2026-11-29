import { INDIA_COUNTRY_CODE, OTP_LENGTH } from '../utils/constants';

/**
 * Clean validation helpers for user auth and business profile forms.
 */
export function validateFullName(name) {
  const trimmed = (name || '').trim();
  if (!trimmed) {
    return { valid: false, errorKey: 'auth.errors.nameRequired' };
  }
  if (trimmed.length < 2) {
    return { valid: false, errorKey: 'auth.errors.nameTooShort' };
  }
  return { valid: true, value: trimmed };
}

export function sanitizeIndianMobile(rawValue) {
  return (rawValue || '').replace(/\D/g, '').slice(0, 10);
}

export function validateIndianMobile(digits) {
  const cleaned = sanitizeIndianMobile(digits);
  if (!cleaned) {
    return { valid: false, errorKey: 'auth.errors.mobileRequired' };
  }
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    return { valid: false, errorKey: 'auth.errors.mobileInvalid' };
  }
  return {
    valid: true,
    digits: cleaned,
    formatted: `${INDIA_COUNTRY_CODE} ${cleaned}`,
  };
}

export function sanitizeOtp(rawValue) {
  return (rawValue || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
}

export function validateOtpFormat(otp) {
  const cleaned = sanitizeOtp(otp);
  if (!cleaned) {
    return { valid: false, errorKey: 'auth.errors.otpRequired' };
  }
  if (cleaned.length !== OTP_LENGTH) {
    return { valid: false, errorKey: 'auth.errors.otpIncomplete' };
  }
  return { valid: true, value: cleaned };
}

export function sanitizePinCode(rawValue) {
  return (rawValue || '').replace(/\D/g, '').slice(0, 6);
}

export function validatePinCode(pin) {
  const cleaned = sanitizePinCode(pin);
  if (!cleaned) return { valid: true, value: '' };
  if (!/^[1-9]\d{5}$/.test(cleaned)) {
    return { valid: false, errorKey: 'businessProfile.errors.pinInvalid' };
  }
  return { valid: true, value: cleaned };
}

export function sanitizeGstin(rawValue) {
  return (rawValue || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
}

/**
 * Validates basic 15-character Indian GSTIN format only (does not verify registration).
 */
export function validateGstinFormat(gstin) {
  const cleaned = sanitizeGstin(gstin);
  if (!cleaned) return { valid: true, value: '' };
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
  if (!gstRegex.test(cleaned)) {
    return { valid: false, errorKey: 'businessProfile.errors.gstinInvalid' };
  }
  return { valid: true, value: cleaned };
}
