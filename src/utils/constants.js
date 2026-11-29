export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'hi', label: 'हिन्दी', shortLabel: 'हिं' },
  { code: 'gu', label: 'ગુજરાતી', shortLabel: 'ગુ' },
];

export const ROUTES = {
  LANDING: '/',
  LOGIN: '/login',
  VERIFY_OTP: '/verify-otp',
  APP_ROOT: '/app',
  ASSISTANT: '/app/assistant',
  DASHBOARD: '/app/dashboard',
  KHATA: '/app/khata',
  CUSTOMERS: '/app/customers',
  SUPPLIERS: '/app/suppliers',
  TRANSACTIONS: '/app/transactions',
  PRODUCTS: '/app/products',
  INSIGHTS: '/app/insights',
  IMPORTS: '/app/imports',
  INVOICES: '/app/invoices',
  SCHEMES: '/app/schemes',
  SETTINGS: '/app/settings',
  PROFILE: '/app/profile',
};

export const AUTH_STATUS = {
  LOGGED_OUT: 'logged_out',
  GUEST: 'guest',
  REGISTERED: 'registered',
};

export const INDIA_COUNTRY_CODE = '+91';
export const OTP_LENGTH = 6;
export const OTP_RESEND_SECONDS = 30;

export const BUSINESS_CATEGORIES = [
  'grocery_kirana',
  'retail',
  'clothing',
  'electronics',
  'mobile_computer',
  'pharmacy',
  'restaurant_food',
  'agriculture',
  'hardware',
  'wholesale',
  'distribution',
  'manufacturing',
  'services',
  'beauty_salon',
  'construction',
  'transport_logistics',
  'other',
];

export const BUSINESS_TYPES = [
  'retailer',
  'wholesaler',
  'distributor',
  'manufacturer',
  'service_business',
  'other',
];

export const BUSINESS_SIZES = ['small', 'medium', 'large'];
