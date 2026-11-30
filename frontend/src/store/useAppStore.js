import { create } from 'zustand';

let toastCounter = 0;

/**
 * Global UI shell store (language preference, mobile drawer, toast notifications).
 * Auth and guest session state lives separately in useAuthStore.
 */
export const useAppStore = create((set) => ({
  language: 'en',
  setLanguage: (language) => set({ language }),

  isMobileMenuOpen: false,
  openMobileMenu: () => set({ isMobileMenuOpen: true }),
  closeMobileMenu: () => set({ isMobileMenuOpen: false }),
  toggleMobileMenu: () =>
    set((state) => ({ isMobileMenuOpen: !state.isMobileMenuOpen })),

  isSidebarCollapsed: false,
  toggleSidebar: () =>
    set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),

  toasts: [],
  addToast: ({ title, message, type = 'info', duration = 4000 }) => {
    const id = ++toastCounter;
    set((state) => ({
      toasts: [...state.toasts, { id, title, message, type, duration }],
    }));
    return id;
  },
  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    })),
}));
