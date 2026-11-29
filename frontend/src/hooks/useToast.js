import { useCallback } from 'react';
import { useAppStore } from '../store/useAppStore';

/**
 * Convenience hook for triggering toast notifications across pages and components.
 */
export function useToast() {
  const addToast = useAppStore((state) => state.addToast);
  const removeToast = useAppStore((state) => state.removeToast);

  const showToast = useCallback(
    (options) => addToast(options),
    [addToast]
  );

  return { showToast, removeToast };
}
