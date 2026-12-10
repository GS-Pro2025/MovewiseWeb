import Cookies from 'js-cookie';

const BASE_URL_API = import.meta.env.VITE_URL_BASE || 'http://127.0.0.1:8000';

export type OtherTransactionsPeriod = 'weekly' | 'biweekly' | 'monthly';

export interface OtherTransactionsRequest {
  period: OtherTransactionsPeriod;
  date: string; // YYYY-MM-DD
  use_ai?: boolean;
}

export interface OtherTransactionsCategory {
  category: string;
  total: string;
  count: number;
  per_day: string | null;
  percentage: number;
}

export interface OtherTransactionItem {
  id: number | string;
  date: string;
  description: string;
  amount: string;
  category: string;
}

export interface OtherTransactionsReport {
  period: OtherTransactionsPeriod;
  start_date: string;
  end_date: string;
  worked_days: number;
  total: string;
  fixed_cost_per_day: string | null;
  ai_used: boolean;
  ai_error: string | null;
  categories: OtherTransactionsCategory[];
  transactions: OtherTransactionItem[];
}

export async function generateOtherTransactionsReport(
  request: OtherTransactionsRequest,
): Promise<OtherTransactionsReport> {
  const token = Cookies.get('authToken');
  if (!token) {
    window.location.href = '/login';
    throw new Error('No auth token');
  }

  const response = await fetch(`${BASE_URL_API}/report/other-transactions/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (response.status === 401 || response.status === 403) {
    Cookies.remove('authToken');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const firstValue = Object.values(body)[0];
    const message =
      typeof firstValue === 'string'
        ? firstValue
        : body?.error || `HTTP ${response.status}`;
    throw new Error(message);
  }

  return response.json() as Promise<OtherTransactionsReport>;
}
