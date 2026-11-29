import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Button, Card, ErrorState } from '../components/common';
import { importService } from '../services/importService';
import { useToast } from '../hooks/useToast';
import { useTranslation } from '../i18n/useTranslation';

/**
 * CSV / Excel file import flow:
 * File selection -> Upload progress -> Preview & column mapping ->
 * Validation errors -> Explicit Confirm Import -> Success/Error state.
 */
export function ImportsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [previewData, setPreviewData] = useState(null);
  const [columnMapping, setColumnMapping] = useState({});
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [importResult, setImportResult] = useState(null);

  const handleReset = () => {
    setSelectedFile(null);
    setUploadProgress(0);
    setIsUploading(false);
    setUploadError('');
    setPreviewData(null);
    setColumnMapping({});
    setIsConfirming(false);
    setConfirmError('');
    setImportResult(null);
  };

  const handleFilePicked = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setSelectedFile(file);
    setUploadProgress(0);
    setUploadError('');
    setConfirmError('');
    setImportResult(null);
    setPreviewData(null);
    setIsUploading(true);

    try {
      const data = await importService.uploadFile({
        file,
        onProgress: (pct) => setUploadProgress(pct),
      });
      setPreviewData(data);
      setColumnMapping(data.suggested_mapping || {});
    } catch {
      setUploadError(t('imports.uploadError'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleMappingChange = (columnName, targetField) => {
    setColumnMapping((prev) => ({ ...prev, [columnName]: targetField }));
    if (confirmError) setConfirmError('');
  };

  const handleConfirmImport = async () => {
    if (!previewData?.import_id || isConfirming) return;
    setIsConfirming(true);
    setConfirmError('');

    try {
      const result = await importService.confirmImport({
        importId: previewData.import_id,
        mapping: columnMapping,
      });
      setImportResult(result);
      showToast({
        type: 'success',
        title: t('imports.successTitle'),
        message: t('imports.successDesc'),
      });
    } catch {
      setConfirmError(t('imports.confirmError'));
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-text-primary">
              {t('imports.title')}
            </h2>
            <p className="text-base text-text-secondary">
              {t('imports.subtitle')}
            </p>
          </div>
        </div>
      </Card>

      {/* File Selection & Upload Progress */}
      {!importResult && (
        <Card title={t('imports.selectTitle')} subtitle={t('imports.selectHint')}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={handleFilePicked}
          />

          <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border-light bg-warm-white px-6 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-soft-mint text-deep-teal">
              <FileSpreadsheet className="h-7 w-7" aria-hidden="true" />
            </div>

            {selectedFile && (
              <p className="text-sm font-semibold text-text-primary">
                {t('imports.selectedFile')}: {selectedFile.name}
              </p>
            )}

            <Button
              size="lg"
              leftIcon={Upload}
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || isConfirming}
            >
              {t('imports.chooseFile')}
            </Button>

            {isUploading && (
              <div className="w-full max-w-md space-y-2">
                <p className="text-sm font-medium text-deep-teal">
                  {t('imports.uploading')} ({uploadProgress}%)
                </p>
                <div className="h-3 w-full overflow-hidden rounded-full bg-border-light">
                  <div
                    className="h-full bg-primary transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {uploadError && (
            <div className="mt-4">
              <ErrorState
                title={t('imports.uploadError')}
                onRetry={() => fileInputRef.current?.click()}
                retryLabel={t('common.retry')}
              />
            </div>
          )}
        </Card>
      )}

      {/* Preview, Column Mapping, and Validation Errors */}
      {previewData && !importResult && (
        <Card
          title={t('imports.previewTitle')}
          subtitle={t('imports.mappingSubtitle')}
        >
          <div className="space-y-6">
            {/* Column Mapping Grid */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {previewData.columns.map((col) => (
                <div
                  key={col}
                  className="flex flex-col gap-1.5 rounded-xl border border-border-light bg-warm-white p-3.5"
                >
                  <span className="text-xs font-bold text-text-secondary uppercase">
                    {t('imports.fileColumn')}: {col}
                  </span>
                  <select
                    aria-label={`${t('imports.mapToField')} ${col}`}
                    value={columnMapping[col] || 'ignore'}
                    onChange={(e) => handleMappingChange(col, e.target.value)}
                    className="min-h-11 rounded-xl border border-border-light bg-surface px-3 py-2 text-sm font-semibold text-text-primary"
                  >
                    {importService.targetFields.map((fieldKey) => (
                      <option key={fieldKey} value={fieldKey}>
                        {t(`imports.targets.${fieldKey}`)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {/* Preview Table */}
            {Array.isArray(previewData.preview_rows) &&
              previewData.preview_rows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-text-primary">
                    {t('imports.sampleRowsTitle')}
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-border-light">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border-light bg-warm-white text-xs font-semibold text-text-secondary">
                          {previewData.columns.map((col) => (
                            <th key={col} className="px-3.5 py-2.5">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-light bg-surface">
                        {previewData.preview_rows.map((row, idx) => (
                          <tr key={idx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3.5 py-2.5 text-text-primary"
                              >
                                {cell || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            {/* Backend Validation Errors */}
            {Array.isArray(previewData.validation_errors) &&
              previewData.validation_errors.length > 0 && (
                <div className="rounded-xl border border-warning/30 bg-amber-50 p-4 space-y-2">
                  <p className="text-sm font-bold text-warning">
                    {t('imports.validationTitle')}
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-text-primary">
                    {previewData.validation_errors.map((errItem, idx) => (
                      <li key={idx}>
                        <span className="font-semibold">
                          {t('imports.rowLabel')} {errItem.row} ({errItem.field}):
                        </span>{' '}
                        {errItem.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {confirmError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-error/30 bg-red-50 px-3.5 py-3 text-sm font-medium text-error"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{confirmError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={handleReset}
                disabled={isConfirming}
              >
                {t('common.cancel')}
              </Button>
              <Button
                size="lg"
                onClick={handleConfirmImport}
                loading={isConfirming}
              >
                {isConfirming
                  ? t('imports.confirming')
                  : t('imports.confirmButton')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Confirmed Success State */}
      {importResult && (
        <Card variant="mint" padding="lg">
          <div className="flex flex-col items-center gap-4 text-center">
            <CheckCircle2 className="h-12 w-12 text-success" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-text-primary">
                {t('imports.successTitle')}
              </h3>
              <p className="text-base text-text-secondary">
                {t('imports.successDesc')}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-4 text-sm font-semibold">
              <span className="rounded-xl bg-surface px-4 py-2 border border-border-light text-success">
                {t('imports.importedCountLabel')}: {importResult.imported_count}
              </span>
              <span className="rounded-xl bg-surface px-4 py-2 border border-border-light text-text-secondary">
                {t('imports.skippedCountLabel')}: {importResult.skipped_count}
              </span>
            </div>
            <Button
              variant="outline"
              leftIcon={RefreshCw}
              onClick={handleReset}
            >
              {t('imports.uploadAnother')}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
