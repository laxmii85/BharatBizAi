import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes';

/**
 * Root application component providing routing context.
 */
export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
