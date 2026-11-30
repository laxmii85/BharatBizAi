import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { MobileNav } from './MobileNav';
import { GlobalVoiceButton } from './GlobalVoiceButton';
import { ToastContainer } from '../common/Toast';
import { BusinessProfileModal } from '../profile';

/**
 * Main responsive application shell wrapping all /app routes.
 */
export function AppShell() {
  return (
    <div className="flex min-h-screen bg-warm-white text-text-primary">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-6 lg:pb-8">
          <Outlet />
        </main>
      </div>

      <MobileNav />
      <GlobalVoiceButton />
      <BusinessProfileModal />
      <ToastContainer />
    </div>
  );
}
