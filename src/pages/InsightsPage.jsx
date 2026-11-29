import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Lightbulb,
  Mic,
  TrendingUp,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/common';
import { insightsService } from '../services/insightsService';
import { useProfileStore } from '../store/useProfileStore';
import { useTranslation } from '../i18n/useTranslation';
import { ROUTES } from '../utils/constants';

/**
 * Business Insights & Recommendations page.
 * Renders backend-supplied recommendations without inventing insights on the frontend.
 */
export function InsightsPage() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );
  const openBusinessProfile = useProfileStore(
    (state) => state.openBusinessProfile
  );

  const [recommendations, setRecommendations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorType, setErrorType] = useState(null); // null | 'generic' | 'unauthorized'

  const loadInsights = useCallback(async () => {
    setIsLoading(true);
    setErrorType(null);
    try {
      const data = await insightsService.getInsights({ language });
      setRecommendations(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      const status = err?.response?.status;
      setErrorType(
        status === 401 || status === 403 ? 'unauthorized' : 'generic'
      );
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const handleAskAdvisor = (promptText) => {
    navigate(ROUTES.ASSISTANT, {
      state: promptText ? { initialPrompt: promptText } : undefined,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <TrendingUp className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary">
                {t('insights.title')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('insights.subtitle')}
              </p>
            </div>
          </div>

          <Button
            size="md"
            leftIcon={Mic}
            onClick={() => handleAskAdvisor()}
            className="shrink-0"
          >
            {t('insights.askAdvisor')}
          </Button>
        </div>
      </Card>

      {/* Non-blocking Profile Incomplete Tip */}
      {!isBusinessProfileComplete && (
        <Card variant="mint" padding="sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-deep-teal">
                {t('advisor.missingProfileTitle')}
              </p>
              <p className="text-xs text-text-secondary">
                {t('advisor.missingProfileDesc')}
              </p>
            </div>
            <Button
              size="sm"
              leftIcon={Building2}
              onClick={openBusinessProfile}
              className="shrink-0"
            >
              {t('assistant.completeProfileAction')}
            </Button>
          </div>
        </Card>
      )}

      {/* Recommendations List */}
      {isLoading ? (
        <LoadingState message={t('common.loading')} />
      ) : errorType === 'unauthorized' ? (
        <ErrorState
          title={t('insights.unauthorizedTitle')}
          description={t('insights.unauthorizedDesc')}
          onRetry={() => navigate(ROUTES.LOGIN)}
          retryLabel={t('advisor.signInAgain')}
        />
      ) : errorType === 'generic' ? (
        <ErrorState
          title={t('insights.loadError')}
          onRetry={loadInsights}
          retryLabel={t('common.retry')}
        />
      ) : recommendations.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title={t('insights.emptyTitle')}
          description={t('insights.emptyDesc')}
          action={
            <Button leftIcon={Mic} onClick={() => handleAskAdvisor()}>
              {t('insights.askAdvisor')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {recommendations.map((rec) => (
            <Card key={rec.id} padding="md">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ai-accent text-deep-teal">
                    <Lightbulb className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-text-primary">
                      {rec.title}
                    </h3>
                    <p className="text-base text-text-secondary">
                      {rec.description}
                    </p>
                  </div>
                </div>

                {/* Supporting Data */}
                {Array.isArray(rec.supporting_data) &&
                  rec.supporting_data.length > 0 && (
                    <div className="rounded-xl border border-border-light bg-warm-white p-3.5">
                      <p className="mb-2 text-xs font-bold tracking-wide text-text-secondary uppercase">
                        {t('insights.supportingDataTitle')}
                      </p>
                      <dl className="grid gap-2.5 sm:grid-cols-3">
                        {rec.supporting_data.map((datum, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg bg-surface px-3 py-2 border border-border-light"
                          >
                            <dt className="text-xs text-text-secondary">
                              {datum.label}
                            </dt>
                            <dd className="text-sm font-bold text-deep-teal">
                              {datum.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                {/* Why It Matters & Suggested Action */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {rec.why_it_matters && (
                    <div className="rounded-xl bg-warm-white p-3.5">
                      <p className="text-xs font-bold text-deep-teal uppercase">
                        {t('insights.whyMattersTitle')}
                      </p>
                      <p className="mt-1 text-sm text-text-primary">
                        {rec.why_it_matters}
                      </p>
                    </div>
                  )}

                  {rec.suggested_action && (
                    <div className="rounded-xl bg-soft-mint/50 p-3.5">
                      <p className="text-xs font-bold text-deep-teal uppercase">
                        {t('insights.suggestedActionTitle')}
                      </p>
                      <p className="mt-1 text-sm text-text-primary">
                        {rec.suggested_action}
                      </p>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {rec.action_route && rec.action_route !== ROUTES.ASSISTANT && (
                    <Link to={rec.action_route}>
                      <Button
                        variant="secondary"
                        size="sm"
                        rightIcon={ArrowRight}
                      >
                        {t('insights.openRelated')}
                      </Button>
                    </Link>
                  )}

                  {rec.action_prompt && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={Mic}
                      onClick={() => handleAskAdvisor(rec.action_prompt)}
                    >
                      {t('insights.askAboutThis')}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
