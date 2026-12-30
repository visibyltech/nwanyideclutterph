import { auth } from './firebase';
import type { PaymentPurpose } from '../types';

export interface PaystackConfigStatus {
  configured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
  publicKey: string | null;
  minimumDailyInstallmentNgn: number;
}

export interface PaystackInitResponse {
  reference: string;
  authorizationUrl: string;
  accessCode: string;
  amountNgn: number;
  amountKobo: number;
  currency: string;
}

export interface PaystackVerifyResponse {
  reference: string;
  status: 'pending' | 'success' | 'failed' | 'abandoned';
  amountKobo: number;
  amountNgn: number;
  currency: string;
  channel: string;
  paidAt: string | null;
  gatewayResponse: string;
  customerEmail: string;
  metadata: Record<string, unknown>;
  verifiedByServer: boolean;
}

export interface WebhookEventLogItem {
  id: string;
  event: string;
  reference: string;
  status: string;
  amountNgn: number;
  customerEmail: string;
  receivedAt: string;
  signatureValid: boolean;
  metadata: Record<string, unknown>;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first to continue.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPaystackConfig(): Promise<PaystackConfigStatus> {
  const res = await fetch('/api/paystack/config');
  if (!res.ok) {
    return { configured: false, mode: 'unconfigured', publicKey: null, minimumDailyInstallmentNgn: 5000 };
  }
  return (await res.json()) as PaystackConfigStatus;
}

export async function initializePaystackPayment(input: {
  email: string;
  amountNgn: number;
  purpose: PaymentPurpose;
  targetId: string;
  targetLabel: string;
  reference?: string;
  callbackUrl?: string;
  metadata?: Record<string, unknown>;
}): Promise<PaystackInitResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/paystack/initialize', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as PaystackInitResponse & { error?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Could not start Paystack payment.');
  }
  return data;
}

export async function verifyPaystackPayment(reference: string): Promise<PaystackVerifyResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/paystack/verify/${encodeURIComponent(reference)}`, {
    method: 'GET',
    headers,
  });
  const data = (await res.json()) as PaystackVerifyResponse & { error?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Could not verify Paystack transaction.');
  }
  return data;
}

export async function fetchWebhookEvents(): Promise<WebhookEventLogItem[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/paystack/webhook-events', {
    method: 'GET',
    headers,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { events?: WebhookEventLogItem[] };
  return data.events || [];
}

export function generatePaymentReference(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `NDG_${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function generateReceiptNumber(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `RCP-${ts}-${rand}`;
}
