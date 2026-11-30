import { Link, useLocation } from 'react-router-dom';
import { Building2, Menu, Smartphone, Sparkles } from 'lucide-react';
import { ALL_NAV_ITEMS } from '../../app/navConfig';
import { LanguageToggle } from '../common/LanguageToggle';
import { ProfileDropdown } from './ProfileDropdown';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useProfileStore } from '../../store/useProfileStore';
import { useTranslation } from '../../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../../utils/constants';

/**
 * Responsive top header displaying active screen title, business name (when set),
 * language selector, and Guest sign-up CTA or Registered ProfileDropdown.
 */
export function TopHeader() {
  const location = useLocation();
  const { t } = useTranslation();
  const toggleMobileMenu = useAppStore((state) => state.toggleMobileMenu);
  const authStatus = useAuthStore((state) => state.authStatus);
  const user = useAuthStore((state) => state.user);
  const businessProfile = useProfileStore((state) => state.businessProfile);
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );

  const isGuest = authStatus === AUTH_STATUS.GUEST;
  const isDemoAccount =
    user?.mobileDigits === '9900112233' ||
    user?.phone === '+919900112233' ||
    businessProfile?.businessName?.includes('[DEMO]');
  const activeItem = ALL_NAV_ITEMS.find((item) =>
    location.pathname.startsWith(item.path)
  );
  const pageTitle = activeItem
    ? t(activeItem.labelKey)
    : location.pathname.startsWith(ROUTES.PROFILE)
      ? t('profileDropdown.manageProfile')
      : t('brandName');

  const businessName =
    !isGuest && isBusinessProfileComplete && businessProfile?.businessName
      ? businessProfile.businessName
      : null;

  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-border-light bg-surface px-3 py-2.5 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        {!isGuest && (
          <button
            type="button"
            onClick={toggleMobileMenu}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-border-light bg-surface px-2.5 py-2 text-sm font-semibold text-text-primary hover:bg-warm-white cursor-pointer sm:px-3 lg:hidden"
            aria-label={t('nav.menu')}
          >
            <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t('nav.menu')}</span>
          </button>
        )}

        <Link
          to={ROUTES.ASSISTANT}
          className="flex min-w-0 items-center gap-2 lg:hidden"
        >
          <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white sm:flex">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-deep-teal sm:text-base">
              {pageTitle}
            </p>
            {businessName && (
              <p className="truncate text-xs font-medium text-text-secondary">
                {businessName}
              </p>
            )}
          </div>
        </Link>

        <div className="hidden min-w-0 items-center gap-3 lg:flex">
          <h1 className="truncate text-xl font-bold text-text-primary">
            {pageTitle}
          </h1>
          {businessName && (
            <span className="inline-flex max-w-60 items-center gap-1.5 rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-deep-teal">
              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{businessName}</span>
            </span>
          )}
          {isDemoAccount && (
            <span className="inline-flex items-center rounded-full border border-warning/30 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-warning uppercase">
              {t('extra.demoData')}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        <LanguageToggle />

        {isGuest ? (
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-2.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover sm:gap-2 sm:px-3.5 sm:text-sm"
          >
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t('header.loginButton')}</span>
            <span className="sm:hidden">{t('header.guestBadge')}</span>
          </Link>
        ) : (
          <ProfileDropdown />
        )}
      </div>
    </header>
  );
}
