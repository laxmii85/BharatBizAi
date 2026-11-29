import { Link } from 'react-router-dom';
import { Home, Mic } from 'lucide-react';
import { Button, EmptyState } from '../components/common';
import { useTranslation } from '../i18n/useTranslation';
import { ROUTES } from '../utils/constants';

/**
 * Friendly 404 screen with clear navigation back to the app or landing page.
 */
export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen items-center justify-center bg-warm-white px-4 py-12">
      <div className="w-full max-w-lg">
        <EmptyState
          title={t('common.pageNotFoundTitle')}
          description={t('common.pageNotFoundDesc')}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link to={ROUTES.ASSISTANT}>
                <Button leftIcon={Mic}>{t('common.openAssistant')}</Button>
              </Link>
              <Link to={ROUTES.LANDING}>
                <Button variant="outline" leftIcon={Home}>
                  {t('brandName')}
                </Button>
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}
