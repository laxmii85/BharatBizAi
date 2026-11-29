import { NavLink, Link } from 'react-router-dom';
import { Mic, Smartphone, Sparkles } from 'lucide-react';
import { NAV_GROUPS } from '../../app/navConfig';
import { Button } from '../common/Button';
import { useAuthStore } from '../../store/useAuthStore';
import { useProfileStore } from '../../store/useProfileStore';
import { useTranslation } from '../../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../../utils/constants';
import { cn } from '../../utils/cn';

/**
 * Shared navigation list used by both Desktop Sidebar and Mobile Navigation Drawer.
 * Guests only see Assistant and a sign-up/login action; registered users see all 11 modules.
 */
export function SidebarNavList({ onItemClick }) {
  const { t } = useTranslation();
  const authStatus = useAuthStore((state) => state.authStatus);
  const isGuest = authStatus === AUTH_STATUS.GUEST;

  if (isGuest) {
    return (
      <nav
        aria-label="Guest navigation"
        className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto px-3 py-4"
      >
        <ul className="space-y-1">
          <li>
            <NavLink
              to={ROUTES.ASSISTANT}
              onClick={onItemClick}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2.5 text-base font-semibold transition-colors',
                  isActive
                    ? 'bg-primary text-white'
                    : 'bg-ai-accent/70 text-deep-teal hover:bg-ai-accent'
                )
              }
            >
              <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('nav.assistant')}</span>
            </NavLink>
          </li>
        </ul>

        <div className="rounded-2xl border border-border-light bg-warm-white p-4 space-y-3">
          <p className="text-sm font-bold text-text-primary">
            {t('guest.bannerTitle')}
          </p>
          <p className="text-xs leading-relaxed text-text-secondary">
            {t('guest.bannerDesc')}
          </p>
          <Link to={ROUTES.LOGIN} onClick={onItemClick} className="block">
            <Button size="md" leftIcon={Smartphone} fullWidth>
              {t('guest.registerButton')}
            </Button>
          </Link>
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Main navigation"
      className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
    >
      {NAV_GROUPS.map((group) => (
        <div key={group.id}>
          <p className="mb-1.5 px-3 text-xs font-semibold tracking-wider text-text-secondary uppercase">
            {t(group.labelKey)}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <NavLink
                    to={item.path}
                    onClick={onItemClick}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2 text-base transition-colors',
                        isActive
                          ? 'bg-primary text-white font-semibold'
                          : item.isPrimaryDestination
                            ? 'bg-soft-mint/70 text-deep-teal font-semibold hover:bg-soft-mint'
                            : 'font-medium text-text-primary hover:bg-warm-white'
                      )
                    }
                  >
                    <Icon
                      className="h-5 w-5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * Persistent desktop sidebar with clear labels and icons.
 */
export function Sidebar() {
  const { t } = useTranslation();
  const businessProfile = useProfileStore((state) => state.businessProfile);
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );

  return (
    <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-border-light lg:bg-surface">
      <div className="flex min-h-16 items-center gap-3 border-b border-border-light px-5 py-3">
        <Link
          to={ROUTES.ASSISTANT}
          className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-primary"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold leading-tight text-deep-teal">
              {t('brandName')}
            </p>
            <p className="truncate text-xs text-text-secondary">
              {isBusinessProfileComplete && businessProfile?.businessName
                ? businessProfile.businessName
                : t('brandTagline')}
            </p>
          </div>
        </Link>
      </div>

      <SidebarNavList />
    </aside>
  );
}
