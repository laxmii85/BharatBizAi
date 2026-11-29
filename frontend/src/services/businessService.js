import apiClient from './apiClient';

/**
 * Isolated business profile service for FastAPI integration.
 */
export const businessService = {
  async getBusinessProfile() {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.get('/business-profile');
      return response.data || null;
    }
    return null;
  },

  async saveBusinessProfile(profileData) {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.put('/business-profile', profileData);
      return response.data || profileData;
    }
    return profileData;
  },
};
