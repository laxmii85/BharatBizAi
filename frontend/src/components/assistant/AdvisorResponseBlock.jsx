import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Download, ExternalLink, Info, Smartphone } from 'lucide-react';
import { Button } from '../common';
import { useTranslation } from '../../i18n/useTranslation';
import { API_BASE_URL, ROUTES } from '../../utils/constants';
import { getApiAuthToken } from '../../services/apiClient';

/**
 * Renders structured backend-supplied AI advisor extras inside an assistant bubble:
 * KPI cards, simple tables, optional Recharts chart, evidence/sources,
 * guest registration CTA, and clickable follow-up questions.
 */
export function AdvisorResponseBlock({
  advisorData,
  onSelectFollowUp,
  onCreateGstInvoice,
  disabled = false,
}) {
  const { t } = useTranslation();

  if (!advisorData) return null;

  const {
    status,
    kpis,
    table,
    chart,
    evidence,
    action_route: actionRoute,
    action_label: actionLabel,
    sources,
    invoice_preview: invoicePreview,
    report_download_url: reportDownloadUrl,
    pdf_download_url: pdfDownloadUrl,
    follow_up_questions: followUpQuestions,
    follow_ups: legacyFollowUps,
    requires_registration: requiresRegistration,
  } = advisorData;

  const triggerProtectedDownload = async (targetPath, filename) => {
    if (!targetPath) return;
    const base = API_BASE_URL.replace(/\/api\/?$/, '');
    const fullUrl = targetPath.startsWith('http')
      ? targetPath
      : `${base}${targetPath}`;
    const token = getApiAuthToken();
    try {
      const res = await fetch(fullUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failure
    }
  };

  const followUps = (
    Array.isArray(followUpQuestions) && followUpQuestions.length > 0
      ? followUpQuestions
      : Array.isArray(legacyFollowUps)
        ? legacyFollowUps
        : []
  )
    .map((q) => String(q || '').trim())
    .filter(Boolean)
    .slice(0, 3);

  return (
    <div className="mt-3 space-y-3">
      {/* Status advisories (unclear question or no data) */}
      {status === 'no_data' && (
        <p className="rounded-xl border border-border-light bg-warm-white px-3 py-2 text-xs font-medium text-text-secondary">
          {t('advisor.noDataNotice')}
        </p>
      )}
      {status === 'unclear_question' && (
        <p className="rounded-xl border border-warning/30 bg-amber-50 px-3 py-2 text-xs font-medium text-warning">
          {t('advisor.unclearNotice')}
        </p>
      )}

      {/* Optional KPI Cards */}
      {Array.isArray(kpis) && kpis.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-border-light bg-warm-white p-3"
            >
              <p className="text-xs font-semibold text-text-secondary">
                {kpi.label}
              </p>
              <p className="mt-0.5 text-lg font-bold text-deep-teal">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Optional Simple Table */}
      {table?.columns && Array.isArray(table.rows) && table.rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border-light bg-warm-white">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border-light bg-surface text-text-secondary">
                {table.columns.map((col) => (
                  <th key={col} className="px-3 py-2 font-semibold">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light">
              {table.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 font-medium text-text-primary"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Optional Chart Data */}
      {chart?.data && Array.isArray(chart.data) && chart.data.length > 0 && (
        <div className="rounded-xl border border-border-light bg-warm-white p-3">
          {chart.title && (
            <p className="mb-2 text-xs font-bold text-deep-teal">
              {chart.title}
            </p>
          )}
          <div className="h-44 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chart.data}
                margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E2E8F0"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={(val) => `₹${Number(val || 0).toLocaleString('en-IN')}`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="value"
                  fill="#0F766E"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Optional Evidence / Sources */}
      {Array.isArray(evidence) && evidence.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-warm-white px-3 py-2 text-xs text-text-secondary">
          <Info className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="font-semibold text-deep-teal">{t('advisor.evidenceTitle')}:</span>
          {evidence.map((item, idx) => (
            <span
              key={idx}
              className="rounded-md border border-border-light bg-surface px-2 py-0.5 text-[11px] font-medium text-text-secondary"
            >
              {typeof item === 'string'
                ? item
                : `${item.label ? `${item.label}: ` : ''}${item.detail}`}
            </span>
          ))}
        </div>
      )}

      {/* Invoice Draft Preview Card */}
      {invoicePreview && (
        <div className="rounded-xl border border-primary/25 bg-soft-mint/35 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between font-bold text-deep-teal">
            <span>{invoicePreview.invoice_number} — {invoicePreview.customer_name}</span>
            <span>₹{Number(invoicePreview.total || 0).toLocaleString('en-IN')}</span>
          </div>
          <p className="text-text-secondary">
            Subtotal: ₹{invoicePreview.subtotal} · Tax: ₹{invoicePreview.tax_amount} · Status: {invoicePreview.status}
          </p>
        </div>
      )}

      {/* Official Government / Verified Sources */}
      {Array.isArray(sources) && sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-light bg-warm-white px-3 py-2 text-xs">
          <span className="font-semibold text-deep-teal">{t('extra.verifiedSources')}</span>
          {sources.map((src, idx) => (
            <a
              key={idx}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary underline hover:text-deep-teal"
            >
              <span>{src.label}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ))}
        </div>
      )}

      {/* Module Navigation & Report Export Actions */}
      {(actionRoute || reportDownloadUrl || pdfDownloadUrl || invoicePreview?.id) && (
        <div className="flex flex-wrap items-center gap-2">
          {actionRoute &&
            (actionRoute === ROUTES.INVOICES && onCreateGstInvoice ? (
              <Button
                size="sm"
                variant="outline"
                rightIcon={ArrowRight}
                onClick={() => onCreateGstInvoice(advisorData)}
              >
                {actionLabel || t('extra.createGstInvoice')}
              </Button>
            ) : (
              <Link to={actionRoute} className="inline-block">
                <Button size="sm" variant="outline" rightIcon={ArrowRight}>
                  {actionLabel || t('extra.openModule')}
                </Button>
              </Link>
            ))}
          {reportDownloadUrl && (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={Download}
              onClick={() => triggerProtectedDownload(reportDownloadUrl, 'bharatbiz_report.csv')}
            >
              {t('extra.downloadCsv')}
            </Button>
          )}
          {pdfDownloadUrl && (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={Download}
              onClick={() => triggerProtectedDownload(pdfDownloadUrl, 'bharatbiz_report.pdf')}
            >
              {t('extra.downloadPdf')}
            </Button>
          )}
          {invoicePreview?.id && (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={Download}
              onClick={() =>
                triggerProtectedDownload(
                  `/api/invoices/${invoicePreview.id}/pdf`,
                  `${invoicePreview.invoice_number || 'invoice'}.pdf`
                )
              }
            >
              {t('extra.downloadInvoicePdf')}
            </Button>
          )}
        </div>
      )}

      {/* Guest Registration CTA when private shop data is requested */}
      {requiresRegistration && (
        <div>
          <Link to={ROUTES.LOGIN} className="inline-block">
            <Button size="sm" leftIcon={Smartphone}>
              {t('guest.registerButton')}
            </Button>
          </Link>
        </div>
      )}

      {/* Clickable Suggested Follow-up Questions */}
      {Array.isArray(followUps) && followUps.length > 0 && (
        <div className="space-y-1.5 border-t border-border-light pt-2.5">
          <p className="text-xs font-semibold text-text-secondary">
            {t('advisor.followUpsTitle')}
          </p>
          <div className="flex flex-wrap gap-2">
            {followUps.map((question) => (
              <button
                key={question}
                type="button"
                disabled={disabled}
                onClick={() => onSelectFollowUp?.(question)}
                className="min-h-9 rounded-xl border border-border-light bg-warm-white px-3 py-1.5 text-xs font-semibold text-deep-teal transition-colors hover:border-primary/40 hover:bg-soft-mint/60 disabled:opacity-60 cursor-pointer"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
