import apiClient from './apiClient';

function normalizeBusinessProfile(raw) {
  if (!raw) return null;
  return {
    id: raw.id ?? null,
    businessId: raw.business_id || raw.businessId || null,
    ownerUserId: raw.owner_user_id || raw.ownerUserId || null,
    role: raw.role || 'owner',
    businessName: raw.businessName || raw.business_name || '',
    businessType: raw.businessType || raw.business_type || '',
    category: raw.category || '',
    businessSize: raw.businessSize || raw.business_size || '',
    address: raw.address || '',
    city: raw.city || '',
    state: raw.state || 'Gujarat',
    pinCode: raw.pinCode || raw.pin_code || '',
    gstin: raw.gstin || '',
    businessContact: raw.businessContact || raw.business_contact || '',
    sameAsRegisteredMobile: Boolean(
      raw.sameAsRegisteredMobile ?? raw.same_as_registered_mobile
    ),
    preferredLanguage:
      raw.preferredLanguage || raw.preferred_language || raw.language || 'en',
    yearsInBusiness: raw.yearsInBusiness || raw.years_in_business || '',
    description: raw.description || '',
  };
}

/**
 * Isolated business profile service for FastAPI integration.
 */
export const businessService = {
  async getBusinessProfile() {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.get('/business-profile');
      return normalizeBusinessProfile(response.data);
    }
    return null;
  },

  async saveBusinessProfile(profileData) {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.put('/business-profile', profileData);
      return normalizeBusinessProfile(response.data) || profileData;
    }
    return profileData;
  },

  async listBusinesses() {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.get('/businesses');
      const items = response.data?.businesses || [];
      return items.map(normalizeBusinessProfile).filter(Boolean);
    }
    return [];
  },

  async createBusiness(profileData) {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.post('/businesses', profileData);
      return normalizeBusinessProfile(response.data);
    }
    return profileData;
  },
};
