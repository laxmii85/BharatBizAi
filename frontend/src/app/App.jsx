import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes';
import apiClient, { getApiAuthToken, setApiAuthToken } from '../services/apiClient';
import { useAuthStore } from '../store/useAuthStore';
import { AUTH_STATUS } from '../utils/constants';

/**
 * Root application component providing routing context and session restoration.
 */
export function App() {
  useEffect(() => {
    const token = getApiAuthToken();
    const { authStatus, setRestoringSession, completeRegisteredLogin } =
      useAuthStore.getState();
    if (!token || authStatus === AUTH_STATUS.REGISTERED) {
      setRestoringSession(false);
      return;
    }

    apiClient
      .get('/auth/me')
      .then((res) => {
        const user = res.data;
        if (user?.id) {
          completeRegisteredLogin(
            {
              id: user.id,
              userId: user.user_id || null,
              fullName: user.fullName || user.name || 'Business Owner',
              phone: user.phone || '',
              mobileDigits: user.mobileDigits || '',
            },
            token
          );
        } else {
          setApiAuthToken(null);
          setRestoringSession(false);
        }
      })
      .catch(() => {
        setApiAuthToken(null);
        setRestoringSession(false);
      });
  }, []);

  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
