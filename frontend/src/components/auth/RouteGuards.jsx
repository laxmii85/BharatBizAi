import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { AUTH_STATUS, ROUTES } from '../../utils/constants';
import { LoadingState } from '../common/LoadingState';
import { GuestRestrictedPrompt } from './GuestRestrictedPrompt';

/**
 * Prevents logged-out visitors from entering /app without choosing Guest or Mobile Login.
 */
export function RequireAppAccess() {
  const authStatus = useAuthStore((state) => state.authStatus);
  const isRestoringSession = useAuthStore((state) => state.isRestoringSession);
  const location = useLocation();

  if (isRestoringSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warm-white p-6">
        <LoadingState message="Restoring your account..." />
      </div>
    );
  }

  if (authStatus === AUTH_STATUS.LOGGED_OUT) {
    return (
      <Navigate
        to={ROUTES.LANDING}
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return <Outlet />;
}

/**
 * Restricts business modules (Dashboard, Khata, Customers, etc.) to registered users.
 * Shows a friendly registration prompt to Guest users rather than a blank screen or error.
 */
export function RequireRegisteredRoute() {
  const authStatus = useAuthStore((state) => state.authStatus);

  if (authStatus === AUTH_STATUS.GUEST) {
    return <GuestRestrictedPrompt />;
  }

  if (authStatus === AUTH_STATUS.LOGGED_OUT) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  return <Outlet />;
}

/**
 * Redirects already registered users straight to Assistant Home when visiting Login/OTP routes.
 * Guest users are allowed so they can upgrade to a registered account at any time.
 */
export function RedirectIfRegistered() {
  const authStatus = useAuthStore((state) => state.authStatus);

  if (authStatus === AUTH_STATUS.REGISTERED) {
    return <Navigate to={ROUTES.ASSISTANT} replace />;
  }

  return <Outlet />;
}
