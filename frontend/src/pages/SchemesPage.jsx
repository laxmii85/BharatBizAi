import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Landmark,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
} from '../components/common';
import { schemesService } from '../services/schemesService';
import { useTranslation } from '../i18n/useTranslation';
import { cn } from '../utils/cn';

/**
 * Government Schemes listing & details interface.
 * Renders backend-supplied eligibility, documents, official links, verification dates,
 * and preliminary match status without claiming guaranteed eligibility.
 */
export function SchemesPage() {
  const { t, language } = useTranslation();

  const [schemes, setSchemes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedScheme, setSelectedScheme] = useState(null);

  const loadSchemes = useCallback(async () => {
    setIsLoading(true);
    setError(false);
    try {
      const data = await schemesService.listSchemes({ language });
      setSchemes(Array.isArray(data?.items) ? data.items : []);
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  useEffect(() => {
    loadSchemes();
  }, [loadSchemes]);

  const getMatchBadgeClass = (status) => {
    if (status === 'potential_match') {
      return 'bg-soft-mint text-deep-teal';
    }
    if (status === 'review_needed') {
      return 'bg-amber-50 text-warning border border-warning/30';
    }
    return 'bg-warm-white text-text-secondary border border-border-light';
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
            <Landmark className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-text-primary">
              {t('schemes.title')}
            </h2>
            <p className="text-base text-text-secondary">
              {t('schemes.subtitle')}
            </p>
          </div>
        </div>
      </Card>

      {/* Non-guarantee Preliminary Disclaimer */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-amber-50 px-4 py-3 text-sm text-text-primary"
      >
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-warning"
          aria-hidden="true"
        />
        <p className="font-medium">{t('schemes.disclaimer')}</p>
      </div>

      {isLoading ? (
        <LoadingState message={t('common.loading')} />
      ) : error ? (
        <ErrorState
          title={t('schemes.loadError')}
          onRetry={loadSchemes}
          retryLabel={t('common.retry')}
        />
      ) : schemes.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title={t('schemes.emptyTitle')}
          description={t('schemes.emptyDesc')}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {schemes.map((scheme) => (
            <Card key={scheme.id} padding="md">
              <div className="flex h-full flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold',
                        getMatchBadgeClass(scheme.preliminary_match_status)
                      )}
                    >
                      {t(
                        `schemes.matchStatuses.${
                          scheme.preliminary_match_status || 'info_only'
                        }`
                      )}
                    </span>

                    {scheme.last_verified_at && (
                      <span className="inline-flex items-center gap-1 text-xs text-text-secondary">
                        <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {t('schemes.lastVerified')}: {scheme.last_verified_at}
                        </span>
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-text-primary">
                    {scheme.name}
                  </h3>
                  <p className="text-sm leading-relaxed text-text-secondary">
                    {scheme.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 border-t border-border-light pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedScheme(scheme)}
                  >
                    {t('schemes.viewDetails')}
                  </Button>

                  {scheme.official_url && (
                    <a
                      href={scheme.official_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        rightIcon={ExternalLink}
                      >
                        {t('schemes.officialLink')}
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Scheme Details Modal */}
      <Modal
        isOpen={Boolean(selectedScheme)}
        onClose={() => setSelectedScheme(null)}
        title={selectedScheme?.name}
        closeLabel={t('common.close')}
        className="max-w-xl"
        footer={
          <div className="flex flex-wrap gap-2">
            {selectedScheme?.official_url && (
              <a
                href={selectedScheme.official_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button rightIcon={ExternalLink}>
                  {t('schemes.officialLink')}
                </Button>
              </a>
            )}
            <Button variant="outline" onClick={() => setSelectedScheme(null)}>
              {t('common.close')}
            </Button>
          </div>
        }
      >
        {selectedScheme && (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1 text-sm">
            <p className="text-base text-text-secondary">
              {selectedScheme.description}
            </p>

            {selectedScheme.preliminary_match_note && (
              <div className="rounded-xl border border-border-light bg-warm-white p-3.5">
                <p className="text-xs font-bold text-deep-teal uppercase">
                  {t('schemes.matchNoteTitle')}
                </p>
                <p className="mt-1 text-text-primary">
                  {selectedScheme.preliminary_match_note}
                </p>
              </div>
            )}

            <div className="rounded-xl bg-warm-white p-3.5">
              <p className="text-xs font-bold text-deep-teal uppercase">
                {t('schemes.eligibilityTitle')}
              </p>
              <p className="mt-1 text-text-primary">
                {selectedScheme.eligibility}
              </p>
            </div>

            {Array.isArray(selectedScheme.required_documents) &&
              selectedScheme.required_documents.length > 0 && (
                <div className="rounded-xl border border-border-light p-3.5 space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-deep-teal uppercase">
                    <FileCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{t('schemes.documentsTitle')}</span>
                  </p>
                  <ul className="space-y-1.5">
                    {selectedScheme.required_documents.map((doc) => (
                      <li
                        key={doc}
                        className="flex items-start gap-2 text-text-primary"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{doc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {selectedScheme.last_verified_at && (
              <p className="text-xs text-text-secondary">
                {t('schemes.lastVerified')}: {selectedScheme.last_verified_at}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
