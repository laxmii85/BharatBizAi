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
    const authStatus = useAuthStore.getState().authStatus;
    if (!token || authStatus === AUTH_STATUS.REGISTERED) return;

    apiClient
      .get('/auth/me')
      .then((res) => {
        const user = res.data;
        if (user?.id) {
          useAuthStore.getState().completeRegisteredLogin(
            {
              id: user.id,
              fullName: user.fullName || user.name || 'Business Owner',
              phone: user.phone || '',
              mobileDigits: user.mobileDigits || '',
            },
            token
          );
        }
      })
      .catch(() => {
        setApiAuthToken(null);
      });
  }, []);

  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
