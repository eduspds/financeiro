export type SpaceType = 'PERSONAL' | 'SHARED';
export type SpaceRole = 'OWNER' | 'MEMBER' | 'VIEWER';
export type AccountType =
  | 'CHECKING'
  | 'CASH'
  | 'SAVINGS'
  | 'VAULT'
  | 'CREDIT_CARD';
export type TransactionType = 'INCOME' | 'EXPENSE';
export type InvoiceStatus = 'OPEN' | 'CLOSED' | 'PAID';
export type ScheduleOccurrenceStatus = 'PENDING' | 'PAID' | 'SKIPPED';
export type SpaceInviteStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';

export interface AuthSpaceMembership {
  spaceId: string;
  name: string;
  type: SpaceType;
  role: SpaceRole;
}

export interface AuthMeResponse {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
  spaces: AuthSpaceMembership[];
}

export interface SpaceSummary {
  id: string;
  name: string;
  type: SpaceType;
  createdAt: string;
  updatedAt: string;
  myRole: SpaceRole;
  memberCount: number;
}

export interface SpaceInvite {
  id: string;
  spaceId: string;
  code: string;
  role: SpaceRole;
  status: SpaceInviteStatus;
  expiresAt: string;
  createdAt: string;
}

export interface AcceptInviteResult {
  space: {
    id: string;
    name: string;
    type: SpaceType;
  };
  membership: {
    id: string;
    spaceId: string;
    userId: string;
    role: SpaceRole;
  };
  invite: SpaceInvite;
}

export interface AccountItem {
  id: string;
  spaceId: string;
  name: string;
  institution: string | null;
  type: AccountType;
  initialBalance: string;
  isActive: boolean;
  creditCard: {
    id: string;
    accountId: string;
    creditLimit: string;
    closingDay: number;
    dueDay: number;
  } | null;
}

export interface CategoryItem {
  id: string;
  spaceId: string;
  name: string;
  type: TransactionType;
}

export interface AccountBalanceItem {
  accountId: string;
  name: string;
  type: AccountType;
  isActive: boolean;
  initialBalance: string;
  totalIncome: string;
  totalExpense: string;
  totalTransfersIn: string;
  totalTransfersOut: string;
  currentBalance: string;
}

export interface SpaceBalanceSummary {
  spaceId: string;
  name: string;
  type: SpaceType;
  totalIncome: string;
  totalExpense: string;
  netResult: string;
  accountsTotalBalance: string;
  withoutAccount: {
    totalIncome: string;
    totalExpense: string;
    netResult: string;
  };
  crossSpaceMovements: {
    usedFromOtherSpaces: string;
    usedByOtherSpaces: string;
  };
}

export interface CreditCardInvoiceSummary {
  id: string;
  creditCardId: string;
  referenceYear: number;
  referenceMonth: number;
  status: InvoiceStatus;
  totalAmount: string;
  paidAt: string | null;
  paidFromAccountId: string | null;
  transferId: string | null;
}

export interface CreditCardSummary {
  id: string;
  accountId: string;
  accountName: string;
  institution: string | null;
  creditLimit: string;
  usedLimit: string;
  availableLimit: string;
  closingDay: number;
  dueDay: number;
  invoices: CreditCardInvoiceSummary[];
}

export interface PaymentManual {
  id: string;
  spaceId: string;
  accountId: string | null;
  title: string;
  accessUrl: string | null;
  instructions: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyScheduleItem {
  id: string;
  spaceId: string;
  title: string;
  estimatedAmount: string | null;
  dueDay: number;
  adjustToNextBusinessDay: boolean;
  nominalDueDate: string;
  effectiveDueDate: string;
  wasAdjusted: boolean;
  notes: string | null;
  referenceYear: number;
  referenceMonth: number;
  status: ScheduleOccurrenceStatus;
  paidAt: string | null;
  paidAmount: string | null;
  account: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
  manual: {
    id: string;
    title: string;
    accessUrl: string | null;
    instructions: string;
  } | null;
}

export interface ScheduleOccurrenceRecord {
  id: string;
  scheduleId: string;
  referenceYear: number;
  referenceMonth: number;
  status: ScheduleOccurrenceStatus;
  paidAt: string | null;
  paidAmount: string | null;
}
