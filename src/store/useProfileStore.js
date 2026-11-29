import { create } from 'zustand';

/**
 * Business profile completion state and responsive form visibility.
 * Starts incomplete so users are never forced to fill it before using the AI Assistant.
 */
export const useProfileStore = create((set) => ({
  businessProfile: null,
  isBusinessProfileComplete: false,
  isBusinessProfileOpen: false,

  openBusinessProfile: () => set({ isBusinessProfileOpen: true }),
  closeBusinessProfile: () => set({ isBusinessProfileOpen: false }),

  saveBusinessProfile: (profileData) =>
    set({
      businessProfile: profileData,
      isBusinessProfileComplete: true,
      isBusinessProfileOpen: false,
    }),

  syncBusinessContactIfLinked: (mobileDigits) =>
    set((state) => {
      if (!state.businessProfile?.sameAsRegisteredMobile) return state;
      return {
        businessProfile: {
          ...state.businessProfile,
          businessContact: mobileDigits,
        },
      };
    }),

  resetProfile: () =>
    set({
      businessProfile: null,
      isBusinessProfileComplete: false,
      isBusinessProfileOpen: false,
    }),
}));
