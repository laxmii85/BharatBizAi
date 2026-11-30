import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  LogOut,
  Settings,
  UserCircle2,
  UserCog,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useProfileStore } from '../../store/useProfileStore';
import { useTranslation } from '../../i18n/useTranslation';
import { ROUTES, SUPPORTED_LANGUAGES } from '../../utils/constants';
import { cn } from '../../utils/cn';

/**
 * Registered user profile dropdown menu in TopHeader.
 * Not rendered for Guest users.
 */
export function ProfileDropdown() {
  const navigate = useNavigate();
  const { t, language, setLanguage } = useTranslation();

  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const businessProfile = useProfileStore((state) => state.businessProfile);
  const businesses = useProfileStore((state) => state.businesses);
  const activeBusinessId = useProfileStore((state) => state.activeBusinessId);
  const switchBusiness = useProfileStore((state) => state.switchBusiness);
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );
  const openBusinessProfile = useProfileStore(
    (state) => state.openBusinessProfile
  );

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleNavigate = (path) => {
    setIsOpen(false);
    navigate(path);
  };

  const handleOpenBusinessProfile = () => {
    setIsOpen(false);
    openBusinessProfile();
  };

  const handleLogout = () => {
    setIsOpen(false);
    logout();
    navigate(ROUTES.LANDING, { replace: true });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={t('header.profileMenuLabel')}
        className="inline-flex min-h-11 max-w-52 items-center gap-1 rounded-xl border border-border-light bg-surface px-2 py-2 text-sm font-semibold text-text-primary hover:bg-soft-mint/50 cursor-pointer sm:gap-2 sm:px-3"
      >
        <UserCircle2
          className="h-5 w-5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <span className="hidden truncate sm:inline">
          {businessProfile?.businessName || user?.fullName || t('header.profileButton')}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-text-secondary transition-transform',
            isOpen && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-2xl border border-border-light bg-surface p-2 shadow-lg"
        >
          {/* User & profile status summary */}
          <div className="rounded-xl bg-warm-white p-3.5">
            <p className="truncate text-base font-bold text-text-primary">
              {user?.fullName}
            </p>
            {user?.phone && (
              <p className="mt-0.5 text-sm text-text-secondary">{user.phone}</p>
            )}
            {businessProfile?.businessName && (
              <p className="mt-1 truncate text-sm font-semibold text-deep-teal">
                {businessProfile.businessName}
              </p>
            )}

            <div className="mt-2.5">
              {isBusinessProfileComplete ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-mint px-2.5 py-1 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('profileDropdown.statusComplete')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-warning border border-warning/25">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('profileDropdown.statusIncomplete')}
                </span>
              )}
            </div>

            {businesses.length > 1 && (
              <div className="mt-3 border-t border-border-light pt-2.5">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  {t('extra.switchBusiness')}
                </p>
                <div className="max-h-32 space-y-1 overflow-y-auto">
                  {businesses.map((biz) => {
                    const isSelected = biz.businessId === activeBusinessId;
                    return (
                      <button
                        key={biz.businessId}
                        type="button"
                        onClick={async () => {
                          await switchBusiness(biz.businessId);
                          setIsOpen(false);
                          window.location.reload();
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-primary text-white'
                            : 'bg-surface text-text-primary hover:bg-soft-mint/60'
                        )}
                      >
                        <span className="truncate">{biz.businessName}</span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Primary actions */}
          <div className="mt-2 space-y-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate(ROUTES.PROFILE)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-text-primary hover:bg-soft-mint/50 cursor-pointer"
            >
              <UserCog className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>{t('profileDropdown.manageProfile')}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleOpenBusinessProfile}
              className={cn(
                'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold cursor-pointer',
                isBusinessProfileComplete
                  ? 'text-text-primary hover:bg-soft-mint/50'
                  : 'bg-soft-mint/70 text-deep-teal hover:bg-soft-mint'
              )}
            >
              <Building2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                {isBusinessProfileComplete
                  ? t('profileDropdown.editBusinessProfile')
                  : t('profileDropdown.completeBusinessProfile')}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate(ROUTES.SETTINGS)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-text-primary hover:bg-soft-mint/50 cursor-pointer"
            >
              <Settings className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>{t('profileDropdown.settings')}</span>
            </button>
          </div>

          {/* Inline language preference */}
          <div className="mt-2 border-t border-border-light px-3 pt-2.5 pb-2">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('profileDropdown.languagePreference')}</span>
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={cn(
                    'min-h-9 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    language === lang.code
                      ? 'border-primary bg-primary text-white'
                      : 'border-border-light bg-warm-white text-text-primary hover:bg-soft-mint/50'
                  )}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* Logout */}
          <div className="mt-1 border-t border-border-light pt-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-error hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('profileDropdown.logout')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
