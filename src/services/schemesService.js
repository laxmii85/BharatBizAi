import apiClient from './apiClient';

/**
 * Isolated mock government schemes adapter matching GET /api/schemes contract.
 * Does not claim guaranteed eligibility.
 */
const mockSchemesAdapter = {
  async listSchemes() {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      items: [
        {
          id: 'scheme-mudra',
          name: 'Pradhan Mantri MUDRA Yojana (PMMY)',
          description:
            'Provides collateral-free micro and small business loans (Shishu, Kishore, Tarun) through banks, NBFCs, and MFIs for non-corporate small businesses.',
          eligibility:
            'Indian small business owners in manufacturing, trading, services, or allied retail activities with a viable business plan.',
          required_documents: [
            'Aadhaar Card & PAN Card',
            'Proof of business address or shop existence',
            'Recent bank statements (if applicable)',
            'Passport-size photographs',
          ],
          official_url: 'https://www.mudra.org.in/',
          last_verified_at: '2026-10-15',
          preliminary_match_status: 'potential_match',
          preliminary_match_note:
            'Preliminary check based on small retail/trading business profile. Final approval depends on bank verification.',
        },
        {
          id: 'scheme-udyam',
          name: 'Udyam Registration (MSME)',
          description:
            'Official government registration for Micro, Small, and Medium Enterprises, enabling access to MSME priority lending and support programs.',
          eligibility:
            'Micro, small, or medium enterprises operating in manufacturing or services/retail trade in India.',
          required_documents: [
            'Aadhaar number of proprietor / authorized signatory',
            'PAN number',
            'Business bank account details',
            'GSTIN (only if applicable to your business)',
          ],
          official_url: 'https://udyamregistration.gov.in/',
          last_verified_at: '2026-11-01',
          preliminary_match_status: 'potential_match',
          preliminary_match_note:
            'Preliminary match only. Complete official verification on the Udyam portal.',
        },
        {
          id: 'scheme-svanidhi',
          name: 'PM SVANidhi Scheme',
          description:
            'Working capital micro-credit facility designed specifically for urban and semi-urban street vendors to resume and grow livelihoods.',
          eligibility:
            'Street vendors carrying out vending in urban areas with a Certificate of Vending or Letter of Recommendation.',
          required_documents: [
            'Certificate of Vending / ID card / Letter of Recommendation',
            'Aadhaar Card',
            'Bank passbook / account details',
          ],
          official_url: 'https://pmsvanidhi.mohua.gov.in/',
          last_verified_at: '2026-09-20',
          preliminary_match_status: 'review_needed',
          preliminary_match_note:
            'Requires urban street vendor verification by your local municipal body.',
        },
      ],
    };
  },
};

/**
 * Government Schemes API service layer ready for GET /api/schemes.
 */
export const schemesService = {
  async listSchemes({ language = 'en' } = {}) {
    if (import.meta.env.VITE_ENABLE_BACKEND_SCHEMES === 'true') {
      const response = await apiClient.get('/schemes', {
        params: { language },
      });
      return response.data;
    }
    return mockSchemesAdapter.listSchemes();
  },
};
