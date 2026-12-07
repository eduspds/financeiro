export interface DetectedInstallment {
  installmentNumber: number | null;
  totalInstallments: number | null;
  projectRemainingInstallments: boolean;
}

const MAX_INSTALLMENTS = 48;

const EXPLICIT_PATTERNS: RegExp[] = [
  /\bPARC(?:ELA)?\.?\s*(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})\b/i,
  /\((\d{1,2})\/(\d{1,2})\)\s*$/i,
  /\s(\d{1,2})\/(\d{1,2})(?:\s|$)/,
];

export function detectInstallmentFromDescription(
  description: string,
  isCreditCard: boolean,
): DetectedInstallment {
  const normalized = description.trim();

  for (const pattern of EXPLICIT_PATTERNS) {
    const match = normalized.match(pattern);
    if (!match) {
      continue;
    }

    const installmentNumber = Number.parseInt(match[1], 10);
    const totalInstallments = Number.parseInt(match[2], 10);

    if (
      Number.isInteger(installmentNumber) &&
      Number.isInteger(totalInstallments) &&
      installmentNumber >= 1 &&
      totalInstallments >= 2 &&
      totalInstallments <= MAX_INSTALLMENTS &&
      installmentNumber <= totalInstallments
    ) {
      return {
        installmentNumber,
        totalInstallments,
        projectRemainingInstallments:
          isCreditCard && installmentNumber < totalInstallments,
      };
    }
  }

  return {
    installmentNumber: null,
    totalInstallments: null,
    projectRemainingInstallments: false,
  };
}
