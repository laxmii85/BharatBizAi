import apiClient from './apiClient';

const TARGET_IMPORT_FIELDS = [
  'date',
  'party',
  'description',
  'amount',
  'transaction_type',
  'payment_mode',
  'ignore',
];

const mockImportsDb = {};

const mockImportAdapter = {
  async uploadAndPreview({ file, onProgress }) {
    for (const pct of [25, 60, 100]) {
      await new Promise((resolve) => setTimeout(resolve, 180));
      onProgress?.(pct);
    }

    const fileName = file?.name || 'upload.csv';
    const isValidExt = /\.(csv|xlsx|xls)$/i.test(fileName);
    if (!isValidExt) {
      const err = new Error('UNSUPPORTED_FILE_TYPE');
      err.code = 'UNSUPPORTED_FILE_TYPE';
      throw err;
    }

    const importId = `imp-${Date.now()}`;
    const columns = ['Date', 'Party Name', 'Details', 'Amount (Rs)', 'Type'];
    const previewRows = [
      ['2026-11-26', 'Ramesh Kirana', 'Grocery stock', '2000', 'credit_sale'],
      ['2026-11-27', 'Local Transport', 'Tempo delivery', '450', 'expense'],
      ['2026-11-28', '', 'Missing party example', '0', 'sale'],
    ];

    const record = {
      import_id: importId,
      file_name: fileName,
      columns,
      preview_rows: previewRows,
      suggested_mapping: {
        Date: 'date',
        'Party Name': 'party',
        Details: 'description',
        'Amount (Rs)': 'amount',
        Type: 'transaction_type',
      },
      validation_errors: [
        {
          row: 3,
          field: 'Party Name',
          message: 'Party name is empty on row 3.',
        },
        {
          row: 3,
          field: 'Amount (Rs)',
          message: 'Amount must be greater than 0 on row 3.',
        },
      ],
    };

    mockImportsDb[importId] = record;
    return { ...record };
  },

  async confirmImport({ importId, mapping }) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!importId || !mockImportsDb[importId]) {
      const err = new Error('IMPORT_NOT_FOUND');
      err.code = 'IMPORT_NOT_FOUND';
      throw err;
    }

    const mappedTargets = Object.values(mapping || {});
    if (!mappedTargets.includes('amount')) {
      const err = new Error('MISSING_AMOUNT_MAPPING');
      err.code = 'MISSING_AMOUNT_MAPPING';
      throw err;
    }

    return {
      import_id: importId,
      status: 'completed',
      imported_count: 2,
      skipped_count: 1,
    };
  },
};

/**
 * File import API service ready for POST /api/imports/upload and POST /api/imports/{id}/confirm.
 */
export const importService = {
  targetFields: TARGET_IMPORT_FIELDS,

  async uploadFile({ file, onProgress }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_IMPORTS === 'true') {
      const formData = new FormData();
      formData.append('file', file);

      const response = await apiClient.post('/imports/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const pct = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            );
            onProgress?.(pct);
          }
        },
      });
      return response.data;
    }

    return mockImportAdapter.uploadAndPreview({ file, onProgress });
  },

  async confirmImport({ importId, mapping }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_IMPORTS === 'true') {
      const response = await apiClient.post(`/imports/${importId}/confirm`, {
        mapping,
      });
      return response.data;
    }

    return mockImportAdapter.confirmImport({ importId, mapping });
  },
};
