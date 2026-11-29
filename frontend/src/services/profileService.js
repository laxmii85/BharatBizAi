import apiClient from './apiClient';
import { businessService } from './businessService';

/**
 * Isolated user profile service for FastAPI integration with prototype fallback.
 */
export const profileService = {
  saveBusinessProfile: businessService.saveBusinessProfile,
  getBusinessProfile: businessService.getBusinessProfile,

  async updateUserName(fullName) {
    if (import.meta.env.VITE_ENABLE_BACKEND_PROFILE === 'true') {
      const response = await apiClient.patch('/user/profile', {
        full_name: fullName,
      });
      return response.data?.full_name || fullName;
    }
    return fullName;
  },
};
