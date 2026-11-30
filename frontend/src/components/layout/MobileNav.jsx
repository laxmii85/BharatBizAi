import { useEffect } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { LayoutGrid, Mic, Smartphone, Sparkles, X } from 'lucide-react';
import { ALL_NAV_ITEMS, MOBILE_PRIMARY_NAV_IDS } from '../../app/navConfig';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useTranslation } from '../../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../../utils/constants';
import { cn } from '../../utils/cn';
import { SidebarNavList } from './Sidebar';

/**
 * Mobile bottom navigation bar + slide-over drawer.
 * - Registered users: Assistant, Dashboard, Khata, More (opens full 11-item drawer).
 * - Guest users: Assistant + Login / Register only.
 */
export function MobileNav() {
  const { t } = useTranslation();
  const isMobileMenuOpen = useAppStore((state) => state.isMobileMenuOpen);
  const openMobileMenu = useAppStore((state) => state.openMobileMenu);
  const closeMobileMenu = useAppStore((state) => state.closeMobileMenu);
  const authStatus = useAuthStore((state) => state.authStatus);
  const isGuest = authStatus === AUTH_STATUS.GUEST;

  const primaryMobileItems = MOBILE_PRIMARY_NAV_IDS.map((id) =>
    ALL_NAV_ITEMS.find((item) => item.id === id)
  ).filter(Boolean);

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeMobileMenu();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen, closeMobileMenu]);

  if (isGuest) {
    return (
      <nav
        aria-label="Guest mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-2 gap-2 border-t border-border-light bg-surface px-3 py-2 lg:hidden"
      >
        <NavLink
          to={ROUTES.ASSISTANT}
          className={({ isActive }) =>
            cn(
              'flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-3 sm:text-sm',
              isActive
                ? 'bg-soft-mint text-deep-teal'
                : 'text-text-secondary hover:text-text-primary'
            )
          }
        >
          <Mic className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
          <span className="truncate">{t('nav.assistant')}</span>
        </NavLink>

        <Link
          to={ROUTES.LOGIN}
          className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-primary px-2 py-2 text-xs font-semibold text-white hover:bg-primary-hover sm:gap-2 sm:px-3 sm:text-sm"
        >
          <Smartphone className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('header.loginButton')}</span>
        </Link>
      </nav>
    );
  }

  return (
    <>
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.menu')}
        >
          <div
            className="fixed inset-0 bg-text-primary/45"
            onClick={closeMobileMenu}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-surface shadow-xl">
            <div className="flex min-h-16 shrink-0 items-center justify-between border-b border-border-light px-4 py-3">
              <Link
                to={ROUTES.ASSISTANT}
                onClick={closeMobileMenu}
                className="flex items-center gap-2.5"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-base font-bold leading-tight text-deep-teal">
                    {t('brandName')}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {t('brandTagline')}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={closeMobileMenu}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border-light px-3 py-2 text-sm font-semibold text-text-primary hover:bg-warm-white cursor-pointer"
                aria-label={t('nav.closeMenu')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>{t('common.close')}</span>
              </button>
            </div>

            <SidebarNavList onItemClick={closeMobileMenu} />
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile quick navigation"
        className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-4 border-t border-border-light bg-surface px-1 py-1.5 lg:hidden"
      >
        {primaryMobileItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.id}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-xs font-semibold transition-colors',
                  isActive
                    ? 'bg-soft-mint text-deep-teal'
                    : 'text-text-secondary hover:text-text-primary'
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={openMobileMenu}
          className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
        >
          <LayoutGrid className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t('nav.more')}</span>
        </button>
      </nav>
    </>
  );
}
