import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Mic,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { NAV_GROUPS } from '../../app/navConfig';
import { Button } from '../common/Button';
import { ConversationHistory } from '../assistant/ConversationHistory';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/useAppStore';
import { useAssistantStore } from '../../store/useAssistantStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useProfileStore } from '../../store/useProfileStore';
import { useTranslation } from '../../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../../utils/constants';
import { cn } from '../../utils/cn';

/**
 * AI Assistant workspace sidebar: Go to Dashboard (for registered users),
 * New Chat, and independently scrollable Chat History.
 */
function AssistantSidebarContent({ onItemClick }) {
  const { t, language } = useTranslation();
  const { showToast } = useToast();
  const authStatus = useAuthStore((state) => state.authStatus);
  const isGuest = authStatus === AUTH_STATUS.GUEST;

  const conversations = useAssistantStore((state) => state.conversations);
  const activeConversationId = useAssistantStore(
    (state) => state.activeConversationId
  );
  const isHistoryLoading = useAssistantStore((state) => state.isHistoryLoading);
  const historyError = useAssistantStore((state) => state.historyError);
  const startNewConversation = useAssistantStore(
    (state) => state.startNewConversation
  );
  const selectConversation = useAssistantStore(
    (state) => state.selectConversation
  );
  const loadConversations = useAssistantStore(
    (state) => state.loadConversations
  );
  const loadConversationMessages = useAssistantStore(
    (state) => state.loadConversationMessages
  );
  const createRemoteConversation = useAssistantStore(
    (state) => state.createRemoteConversation
  );
  const deleteRemoteConversation = useAssistantStore(
    (state) => state.deleteRemoteConversation
  );

  const handleNewChat = async () => {
    if (!isGuest) {
      try {
        await createRemoteConversation({ language });
      } catch {
        startNewConversation();
      }
    } else {
      startNewConversation();
    }
    onItemClick?.();
  };

  const handleSelectHistory = async (convId) => {
    selectConversation(convId);
    onItemClick?.();
    if (!isGuest) {
      const target = conversations.find((c) => c.id === convId);
      if (target?.isRemote && !target.messagesLoaded) {
        await loadConversationMessages(convId);
      }
    }
  };

  const handleDeleteConversation = async (convId) => {
    try {
      await deleteRemoteConversation(convId);
    } catch {
      showToast({
        type: 'error',
        title: t('assistant.errorTitle'),
        message: 'Could not delete conversation.',
      });
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!isGuest && (
        <div className="shrink-0 border-b border-border-light px-3 py-3">
          <Link
            to={ROUTES.DASHBOARD}
            onClick={onItemClick}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-primary"
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('nav.goToDashboard')}</span>
          </Link>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-3">
        <div className="min-h-0 flex-1">
          <ConversationHistory
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={handleSelectHistory}
            onNewChat={handleNewChat}
            onDeleteConversation={!isGuest ? handleDeleteConversation : null}
            isLoading={isHistoryLoading}
            error={historyError}
            onRetry={loadConversations}
          />
        </div>

        {isGuest && (
          <div className="mt-3 shrink-0 rounded-2xl border border-border-light bg-warm-white p-4 space-y-3">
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
        )}
      </div>
    </div>
  );
}

/**
 * Shared workspace sidebar content used by both Desktop Sidebar and Mobile Navigation Drawer.
 * Switches between AI Assistant workspace sidebar and Business Dashboard workspace sidebar.
 */
export function SidebarNavList({ onItemClick }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const authStatus = useAuthStore((state) => state.authStatus);
  const isGuest = authStatus === AUTH_STATUS.GUEST;
  const isAssistantWorkspace =
    pathname === ROUTES.ASSISTANT || pathname.startsWith(`${ROUTES.ASSISTANT}/`);

  if (isAssistantWorkspace) {
    return <AssistantSidebarContent onItemClick={onItemClick} />;
  }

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

  const businessGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.id !== 'assistant'),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-border-light px-3 py-3">
        <Link
          to={ROUTES.ASSISTANT}
          onClick={onItemClick}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-soft-mint px-3.5 py-2.5 text-sm font-semibold text-deep-teal transition-colors hover:bg-ai-accent focus-visible:outline-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{t('dashboard.backToAssistant')}</span>
        </Link>
      </div>

      <nav
        aria-label="Main navigation"
        className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {businessGroups.map((group) => (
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
    </div>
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
  const isSidebarCollapsed = useAppStore((state) => state.isSidebarCollapsed);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);

  const toggleLabel = isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <div className="relative hidden lg:sticky lg:top-0 lg:z-40 lg:flex lg:h-screen lg:shrink-0">
      <aside
        aria-hidden={isSidebarCollapsed}
        className={cn(
          'flex h-full flex-col overflow-hidden bg-surface transition-all duration-200 ease-in-out',
          isSidebarCollapsed
            ? 'w-0 border-r-0 opacity-0 pointer-events-none'
            : 'w-72 border-r border-border-light opacity-100'
        )}
      >
        <div className="flex min-h-16 w-72 shrink-0 items-center gap-3 border-b border-border-light px-5 py-3">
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

        <div className="flex min-h-0 w-72 flex-1 flex-col">
          <SidebarNavList />
        </div>
      </aside>

      <button
        type="button"
        onClick={toggleSidebar}
        aria-label={toggleLabel}
        aria-expanded={!isSidebarCollapsed}
        title={toggleLabel}
        className={cn(
          'fixed lg:absolute z-40 flex h-8 w-7 items-center justify-center border border-border-light bg-surface text-deep-teal shadow-sm transition-all duration-200 hover:border-primary/50 hover:bg-soft-mint hover:text-primary focus-visible:outline-2 focus-visible:outline-primary cursor-pointer',
          isSidebarCollapsed
            ? 'top-20 left-0 rounded-r-full border-l-0'
            : 'top-4 -right-3.5 rounded-full'
        )}
      >
        {isSidebarCollapsed ? (
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
