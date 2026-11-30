import { create } from 'zustand';
import { businessService } from '../services/businessService';
import { getActiveBusinessId, setActiveBusinessId } from '../services/apiClient';

/**
 * Business profile completion state, multi-business context, and responsive form visibility.
 */
export const useProfileStore = create((set, get) => ({
  businessProfile: null,
  businesses: [],
  activeBusinessId: getActiveBusinessId(),
  isBusinessProfileComplete: false,
  isBusinessProfileOpen: false,

  openBusinessProfile: () => set({ isBusinessProfileOpen: true }),
  closeBusinessProfile: () => set({ isBusinessProfileOpen: false }),

  hydrateFromBackend: async () => {
    try {
      const businesses = await businessService.listBusinesses().catch(() => []);
      const storedId = getActiveBusinessId();
      const isStoredValid =
        storedId && businesses.some((b) => b.businessId === storedId);
      const resolvedId = isStoredValid
        ? storedId
        : businesses[0]?.businessId || null;

      setActiveBusinessId(resolvedId);
      const profile = resolvedId
        ? await businessService.getBusinessProfile().catch(() => null)
        : null;

      set({
        businesses,
        activeBusinessId: resolvedId,
        businessProfile: profile,
        isBusinessProfileComplete: Boolean(profile?.businessName),
      });
      return profile;
    } catch {
      return null;
    }
  },

  switchBusiness: async (businessId) => {
    if (!businessId) return null;
    setActiveBusinessId(businessId);
    set({ activeBusinessId: businessId });
    const profile = await businessService.getBusinessProfile().catch(() => null);
    if (profile) {
      set({
        businessProfile: profile,
        isBusinessProfileComplete: Boolean(profile.businessName),
      });
    }
    return profile;
  },

  saveBusinessProfile: (profileData) =>
    set((state) => {
      const nextId = profileData?.businessId || state.activeBusinessId;
      if (nextId) {
        setActiveBusinessId(nextId);
      }
      const nextBusinesses = state.businesses.some((b) => b.businessId === nextId)
        ? state.businesses.map((b) =>
            b.businessId === nextId ? { ...b, ...profileData } : b
          )
        : state.businesses;
      return {
        businessProfile: profileData,
        businesses: nextBusinesses,
        activeBusinessId: nextId,
        isBusinessProfileComplete: true,
        isBusinessProfileOpen: false,
      };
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

  resetProfile: () => {
    setActiveBusinessId(null);
    set({
      businessProfile: null,
      businesses: [],
      activeBusinessId: null,
      isBusinessProfileComplete: false,
      isBusinessProfileOpen: false,
    });
  },
}));
