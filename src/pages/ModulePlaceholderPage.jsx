import { Link } from 'react-router-dom';
import { Mic } from 'lucide-react';
import { Button, Card, EmptyState } from '../components/common';
import { useTranslation } from '../i18n/useTranslation';
import { ROUTES } from '../utils/constants';

/**
 * Reusable placeholder page for upcoming BharatBiz AI modules.
 * Each route can be replaced with its dedicated module page in later phases.
 */
export function ModulePlaceholderPage({ labelKey, icon: Icon }) {
  const { t } = useTranslation();
  const title = t(labelKey);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            {Icon && (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </div>
            )}
            <div>
              <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                {t('common.placeholderLabel')}
              </p>
              <h2 className="text-2xl font-bold text-text-primary">{title}</h2>
            </div>
          </div>

          <Link to={ROUTES.ASSISTANT} className="shrink-0">
            <Button variant="outline" leftIcon={Mic}>
              {t('common.openAssistant')}
            </Button>
          </Link>
        </div>
      </Card>

      <EmptyState
        icon={Icon}
        title={title}
        description={t('common.placeholderInfo')}
        action={
          <Link to={ROUTES.ASSISTANT}>
            <Button leftIcon={Mic}>{t('common.openAssistant')}</Button>
          </Link>
        }
      />
    </div>
  );
}
