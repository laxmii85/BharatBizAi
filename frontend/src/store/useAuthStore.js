import { create } from 'zustand';
import apiClient, {
  getApiAuthToken,
  setApiAuthToken,
} from '../services/apiClient';
import { AUTH_STATUS } from '../utils/constants';
import { useProfileStore } from './useProfileStore';
import { useAssistantStore } from './useAssistantStore';

/**
 * Shared authentication & guest mode state.
 * Keeps explicit separation between logged_out, guest, and registered states.
 */
export const useAuthStore = create((set) => ({
  authStatus: AUTH_STATUS.LOGGED_OUT,
  user: null,
  pendingAuth: null,
  isRestoringSession: Boolean(getApiAuthToken()),

  setRestoringSession: (isRestoringSession) => set({ isRestoringSession }),

  setPendingAuth: (pendingAuth) => set({ pendingAuth }),

  clearPendingAuth: () => set({ pendingAuth: null }),

  enterGuestMode: () => {
    setApiAuthToken(null);
    useProfileStore.getState().resetProfile();
    useAssistantStore.getState().resetAssistant();
    set({
      authStatus: AUTH_STATUS.GUEST,
      user: null,
      pendingAuth: null,
      isRestoringSession: false,
    });
  },

  completeRegisteredLogin: (user, token = null) => {
    setApiAuthToken(token);
    useAssistantStore.getState().resetAssistant();
    set({
      authStatus: AUTH_STATUS.REGISTERED,
      user,
      pendingAuth: null,
      isRestoringSession: false,
    });
    useProfileStore.getState().hydrateFromBackend();
  },

  updateUserName: (fullName) =>
    set((state) => ({
      user: state.user ? { ...state.user, fullName } : null,
    })),

  updateUserMobile: ({ phone, mobileDigits }) => {
    useProfileStore.getState().syncBusinessContactIfLinked(mobileDigits);
    set((state) => ({
      user: state.user
        ? { ...state.user, phone, mobileDigits }
        : null,
    }));
  },

  logout: () => {
    apiClient.post('/auth/logout').catch(() => {});
    setApiAuthToken(null);
    useProfileStore.getState().resetProfile();
    useAssistantStore.getState().resetAssistant();
    set({
      authStatus: AUTH_STATUS.LOGGED_OUT,
      user: null,
      pendingAuth: null,
    });
  },
}));
