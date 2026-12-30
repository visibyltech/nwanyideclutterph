import type { InstallmentFrequency } from '../types';

export const MIN_DAILY_INSTALLMENT_NGN = 5000;

export function formatNgn(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export interface InstallmentRow {
  index: number;
  dueDate: string;
  amount: number;
  cumulativePaid: number;
  remainingBalance: number;
}

export interface InstallmentCalculation {
  totalAmount: number;
  frequency: InstallmentFrequency;
  installmentAmount: number;
  totalInstallments: number;
  estimatedCompletionDate: string;
  nextDueDate: string;
  isValid: boolean;
  validationError: string | null;
  schedule: InstallmentRow[];
}

function addInterval(base: Date, frequency: InstallmentFrequency, steps: number): Date {
  const next = new Date(base.getTime());
  if (frequency === 'daily') {
    next.setDate(next.getDate() + steps);
  } else if (frequency === 'weekly') {
    next.setDate(next.getDate() + steps * 7);
  } else {
    next.setMonth(next.getMonth() + steps);
  }
  return next;
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

export function formatDisplayDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function calculateInstallmentPlan(
  totalAmount: number,
  frequency: InstallmentFrequency,
  customInstallmentAmount: number,
  alreadyPaid = 0,
  startDate = new Date()
): InstallmentCalculation {
  const balance = Math.max(0, Math.round(totalAmount - alreadyPaid));
  const minAllowed = frequency === 'daily' ? MIN_DAILY_INSTALLMENT_NGN : MIN_DAILY_INSTALLMENT_NGN;

  if (!Number.isFinite(customInstallmentAmount) || customInstallmentAmount < minAllowed) {
    return {
      totalAmount,
      frequency,
      installmentAmount: customInstallmentAmount,
      totalInstallments: 0,
      estimatedCompletionDate: formatIsoDate(startDate),
      nextDueDate: formatIsoDate(startDate),
      isValid: false,
      validationError: `Minimum installment amount is ${formatNgn(minAllowed)} (${frequency}).`,
      schedule: [],
    };
  }

  if (customInstallmentAmount > totalAmount && totalAmount > 0) {
    return {
      totalAmount,
      frequency,
      installmentAmount: totalAmount,
      totalInstallments: 1,
      estimatedCompletionDate: formatIsoDate(startDate),
      nextDueDate: formatIsoDate(startDate),
      isValid: true,
      validationError: null,
      schedule: [
        {
          index: 1,
          dueDate: formatIsoDate(startDate),
          amount: balance,
          cumulativePaid: totalAmount,
          remainingBalance: 0,
        },
      ],
    };
  }

  const installmentAmount = Math.round(customInstallmentAmount);
  const totalInstallments = Math.max(1, Math.ceil(balance / installmentAmount));
  const cappedPreviewCount = Math.min(totalInstallments, 24);
  const schedule: InstallmentRow[] = [];

  let cumulative = alreadyPaid;
  for (let i = 1; i <= cappedPreviewCount; i++) {
    const remainingBefore = Math.max(0, totalAmount - cumulative);
    const amount = i === totalInstallments ? remainingBefore : Math.min(installmentAmount, remainingBefore);
    cumulative += amount;
    const due = addInterval(startDate, frequency, i - 1);
    schedule.push({
      index: i,
      dueDate: formatIsoDate(due),
      amount,
      cumulativePaid: cumulative,
      remainingBalance: Math.max(0, totalAmount - cumulative),
    });
  }

  const completionDate = addInterval(startDate, frequency, totalInstallments - 1);
  const nextDue = addInterval(startDate, frequency, 1);

  return {
    totalAmount,
    frequency,
    installmentAmount,
    totalInstallments,
    estimatedCompletionDate: formatIsoDate(completionDate),
    nextDueDate: formatIsoDate(nextDue),
    isValid: true,
    validationError: null,
    schedule,
  };
}
