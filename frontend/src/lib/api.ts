import { getFirebaseAuth } from '@/lib/firebase';
import type {
  AcceptInviteResult,
  AccountBalanceItem,
  AccountItem,
  AuthMeResponse,
  CategoryItem,
  CreditCardSummary,
  MonthlyScheduleItem,
  PaymentManual,
  ScheduleOccurrenceRecord,
  ScheduleOccurrenceStatus,
  SpaceBalanceSummary,
  SpaceInvite,
  SpaceRole,
  SpaceSummary,
  SpaceType,
  TransactionType,
} from '@/types/finance';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:3000'
).replace(/\/+$/, '');

const DEV_USER_STORAGE_KEY = 'financeiro_dev_user';

export interface DevSessionUser {
  email: string;
  name?: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredDevUser(): DevSessionUser | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const raw = window.localStorage.getItem(DEV_USER_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DevSessionUser>;
    if (typeof parsed.email === 'string' && parsed.email.trim().length > 0) {
      return {
        email: parsed.email.trim().toLowerCase(),
        name:
          typeof parsed.name === 'string' && parsed.name.trim().length > 0
            ? parsed.name.trim()
            : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredDevUser(user: DevSessionUser | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (!user) {
    window.localStorage.removeItem(DEV_USER_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(
    DEV_USER_STORAGE_KEY,
    JSON.stringify({
      email: user.email.trim().toLowerCase(),
      name: user.name?.trim() || undefined,
    }),
  );
}

function toLatin1Header(value: string): string {
  return value.replace(/[^\x20-\xff]/g, '').trim();
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const auth = getFirebaseAuth();

  if (auth?.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  const devUser = getStoredDevUser();
  if (devUser) {
    headers['x-dev-user-email'] = devUser.email;
    if (devUser.name) {
      const safeName = toLatin1Header(devUser.name);
      if (safeName) {
        headers['x-dev-user-name'] = safeName;
      }
    }
  }

  return headers;
}

function extractErrorMessage(payload: unknown, fallbackStatus: number): string {
  if (typeof payload === 'object' && payload !== null && 'message' in payload) {
    const msg = (payload as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
    if (Array.isArray(msg) && msg.length > 0) {
      return msg.map((item) => String(item)).join(' • ');
    }
  }
  return `Erro na requisição (HTTP ${fallbackStatus}).`;
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<T> {
  const headers = await buildAuthHeaders();
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(payload, response.status),
      response.status,
    );
  }

  return payload as T;
}

export const authApi = {
  getMe: () => apiRequest<AuthMeResponse>('/auth/me'),
};

export const spacesApi = {
  list: () => apiRequest<SpaceSummary[]>('/spaces'),
  create: (data: { name: string; type: SpaceType }) =>
    apiRequest<SpaceSummary>('/spaces', { method: 'POST', body: data }),
  createInvite: (
    spaceId: string,
    data: { role?: 'MEMBER' | 'VIEWER'; expiresInDays?: number },
  ) =>
    apiRequest<SpaceInvite>(`/spaces/${spaceId}/invites`, {
      method: 'POST',
      body: data,
    }),
  listInvites: (spaceId: string) =>
    apiRequest<SpaceInvite[]>(`/spaces/${spaceId}/invites`),
  revokeInvite: (spaceId: string, inviteId: string) =>
    apiRequest<SpaceInvite>(`/spaces/${spaceId}/invites/${inviteId}`, {
      method: 'DELETE',
    }),
  acceptInvite: (code: string) =>
    apiRequest<AcceptInviteResult>(
      `/spaces/invites/${encodeURIComponent(code.trim())}/accept`,
      { method: 'POST' },
    ),
};

export const balancesApi = {
  getSpaceSummary: (spaceId: string, startDate: string, endDate: string) => {
    const params = new URLSearchParams({ startDate, endDate });
    return apiRequest<SpaceBalanceSummary>(
      `/balances/spaces/${spaceId}?${params.toString()}`,
    );
  },
  getAccounts: (spaceId: string) => {
    const params = new URLSearchParams({ spaceId });
    return apiRequest<AccountBalanceItem[]>(
      `/balances/accounts?${params.toString()}`,
    );
  },
};

export const accountsApi = {
  list: (spaceId: string) => {
    const params = new URLSearchParams({ spaceId });
    return apiRequest<AccountItem[]>(`/accounts?${params.toString()}`);
  },
};

export const categoriesApi = {
  list: (spaceId: string, type?: TransactionType) => {
    const params = new URLSearchParams({ spaceId });
    if (type) {
      params.set('type', type);
    }
    return apiRequest<CategoryItem[]>(`/categories?${params.toString()}`);
  },
};

export const creditCardsApi = {
  getSummary: (accountId: string) =>
    apiRequest<CreditCardSummary>(`/credit-cards/${accountId}`),
};

export interface CreateManualPayload {
  spaceId: string;
  accountId?: string;
  title: string;
  accessUrl?: string;
  instructions: string;
}

export interface UpdateManualPayload {
  accountId?: string | null;
  title?: string;
  accessUrl?: string | null;
  instructions?: string;
}

export const manualsApi = {
  list: (spaceId: string) => {
    const params = new URLSearchParams({ spaceId });
    return apiRequest<PaymentManual[]>(`/manuals?${params.toString()}`);
  },
  create: (data: CreateManualPayload) =>
    apiRequest<PaymentManual>('/manuals', { method: 'POST', body: data }),
  update: (id: string, data: UpdateManualPayload) =>
    apiRequest<PaymentManual>(`/manuals/${id}`, {
      method: 'PATCH',
      body: data,
    }),
  remove: (id: string) =>
    apiRequest<PaymentManual>(`/manuals/${id}`, { method: 'DELETE' }),
};

export interface CreateSchedulePayload {
  spaceId: string;
  accountId?: string;
  categoryId?: string;
  manualId?: string;
  title: string;
  estimatedAmount?: string;
  dueDay: number;
  adjustToNextBusinessDay?: boolean;
  notes?: string;
}

export interface UpdateSchedulePayload {
  accountId?: string | null;
  categoryId?: string | null;
  manualId?: string | null;
  title?: string;
  estimatedAmount?: string | null;
  dueDay?: number;
  adjustToNextBusinessDay?: boolean;
  isActive?: boolean;
  notes?: string | null;
}

export const schedulesApi = {
  listMonthly: (spaceId: string, year: number, month: number) => {
    const params = new URLSearchParams({
      spaceId,
      year: String(year),
      month: String(month),
    });
    return apiRequest<MonthlyScheduleItem[]>(
      `/schedules/monthly?${params.toString()}`,
    );
  },
  create: (data: CreateSchedulePayload) =>
    apiRequest<{ id: string }>('/schedules', { method: 'POST', body: data }),
  update: (id: string, data: UpdateSchedulePayload) =>
    apiRequest<{ id: string }>(`/schedules/${id}`, {
      method: 'PATCH',
      body: data,
    }),
  remove: (id: string) =>
    apiRequest<{ id: string }>(`/schedules/${id}`, { method: 'DELETE' }),
  upsertOccurrence: (
    scheduleId: string,
    data: {
      referenceYear: number;
      referenceMonth: number;
      status: ScheduleOccurrenceStatus;
      paidAt?: string | null;
      paidAmount?: string | null;
    },
  ) =>
    apiRequest<ScheduleOccurrenceRecord>(
      `/schedules/${scheduleId}/occurrences`,
      { method: 'POST', body: data },
    ),
};

export function canEditSpaceRole(role: SpaceRole | null | undefined): boolean {
  return role === 'OWNER' || role === 'MEMBER';
}
