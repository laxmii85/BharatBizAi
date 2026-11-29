import { useCallback, useEffect, useState } from 'react';
import { khataService } from '../services/khataService';

/**
 * Shared hook to load parties and summary from khataService with debounced search.
 */
export function useParties({ type, search }) {
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [parties, setParties] = useState([]);
  const [summary, setSummary] = useState({
    total_customer_receivable: 0,
    total_supplier_payable: 0,
    customer_count: 0,
    supplier_count: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const loadParties = useCallback(async () => {
    setIsLoading(true);
    setError(false);
    try {
      const data = await khataService.getParties({
        type,
        search: debouncedSearch,
      });
      setParties(data.items || []);
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, [type, debouncedSearch]);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  return { parties, summary, isLoading, error, reload: loadParties };
}
