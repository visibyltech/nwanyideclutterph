import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PAYSTACK_BASE = 'https://api.paystack.co';

const ADMIN_EMAILS = new Set([
  'usitakatelvin@gmail.com',
  'nwanyideclutterph1@gmail.com',
]);

// Load Firebase public config (apiKey only, used strictly to verify Firebase ID tokens via Identity Toolkit)
let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    firebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  }
} catch {
  firebaseApiKey = '';
}

interface WebhookEventRecord {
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

interface TrackedTransaction {
  reference: string;
  email: string;
  amountNgn: number;
  amountKobo: number;
  purpose: string;
  targetId: string;
  userId: string;
  status: 'initialized' | 'pending' | 'success' | 'failed' | 'abandoned';
  gatewayResponse?: string;
  channel?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown>;
}

// In-memory idempotent transaction and webhook audit stores on the server
const processedWebhookKeys = new Set<string>();
const webhookEventLog: WebhookEventRecord[] = [];
const transactionStore = new Map<string, TrackedTransaction>();

function getPaystackSecret(): string {
  return (process.env.PAYSTACK_SECRET_KEY || '').trim();
}

function getPaystackWebhookSecret(): string {
  return (process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY || '').trim();
}

function isValidReference(ref: string): boolean {
  return /^[a-zA-Z0-9_-]{6,120}$/.test(ref);
}

function safeCallbackOrigin(req: Request, requestedUrl?: string): string {
  const fallback = (process.env.APP_URL || process.env.PAYSTACK_CALLBACK_URL || '').trim();
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  const defaultOrigin = fallback || `${proto}://${host}`;

  if (!requestedUrl) return `${defaultOrigin}/account`;
  try {
    const parsed = new URL(requestedUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${defaultOrigin}/account`;
    }
    const allowedOrigin = new URL(defaultOrigin).origin;
    if (parsed.origin === allowedOrigin || parsed.host === host) {
      return parsed.toString();
    }
    return `${defaultOrigin}/account`;
  } catch {
    return `${defaultOrigin}/account`;
  }
}

async function verifyFirebaseUser(req: Request): Promise<{ uid: string; email: string; emailVerified: boolean; isAdmin: boolean } | null> {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseApiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json() as { users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }> };
    const user = data.users?.[0];
    if (!user?.localId || !user.email) return null;
    const emailLower = user.email.toLowerCase();
    const verified = Boolean(user.emailVerified);
    return {
      uid: user.localId,
      email: emailLower,
      emailVerified: verified,
      isAdmin: verified && ADMIN_EMAILS.has(emailLower),
    };
  } catch {
    return null;
  }
}

const InitSchema = z.object({
  email: z.string().email().max(160),
  amountNgn: z.number().finite().min(100).max(5_000_000_000),
  purpose: z.enum([
    'store_buy_now',
    'store_installment',
    'store_bnpl_downpayment',
    'property_inspection',
    'property_deposit',
    'property_installment',
    'property_full_payment',
  ]),
  targetId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
  targetLabel: z.string().min(1).max(180),
  reference: z.string().regex(/^[a-zA-Z0-9_-]{6,120}$/).optional(),
  callbackUrl: z.string().max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture raw body for exact HMAC SHA-512 Paystack webhook signature verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
        if (req.originalUrl.startsWith('/api/paystack/webhook')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );

  // Health & Paystack public configuration status (never returns secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'nwanyi-declutter-global' });
  });

  app.get('/api/paystack/config', (_req: Request, res: Response) => {
    const secret = getPaystackSecret();
    const configured = secret.length > 0;
    const mode = !configured ? 'unconfigured' : secret.startsWith('sk_live_') ? 'live' : 'test';
    res.json({
      configured,
      mode,
      publicKey: (process.env.PAYSTACK_PUBLIC_KEY || '').trim() || null,
      minimumDailyInstallmentNgn: 5000,
    });
  });

  // Initialize Paystack transaction (authenticated user required)
  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    const user = await verifyFirebaseUser(req);
    if (!user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Please sign in before initiating payment.' });
      return;
    }

    const secret = getPaystackSecret();
    if (!secret) {
      res.status(503).json({
        error: 'PAYSTACK_NOT_CONFIGURED',
        message: 'Paystack secret key is not configured yet. Add PAYSTACK_SECRET_KEY in Settings > Secrets to enable live/test Paystack checkout.',
      });
      return;
    }

    const parsed = InitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'Invalid payment initialization details.', details: parsed.error.flatten() });
      return;
    }

    const { email, amountNgn, purpose, targetId, targetLabel, callbackUrl, metadata } = parsed.data;
    const amountKobo = Math.round(amountNgn * 100);
    const reference = parsed.data.reference || `NDG_${purpose.toUpperCase().slice(0, 8)}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const safeCallback = safeCallbackOrigin(req, callbackUrl);

    const paystackMetadata = {
      ...(metadata || {}),
      userId: user.uid,
      customerEmail: email,
      purpose,
      targetId,
      targetLabel,
      platform: 'Nwanyi Declutter Global',
    };

    try {
      const response = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          callback_url: safeCallback,
          metadata: paystackMetadata,
        }),
      });

      const data = await response.json() as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; access_code?: string; reference?: string };
      };

      if (!response.ok || !data.status || !data.data?.authorization_url) {
        res.status(502).json({
          error: 'PAYSTACK_INIT_FAILED',
          message: data.message || 'Unable to initialize Paystack transaction.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      transactionStore.set(reference, {
        reference,
        email,
        amountNgn,
        amountKobo,
        purpose,
        targetId,
        userId: user.uid,
        status: 'initialized',
        createdAt: nowIso,
        updatedAt: nowIso,
        metadata: paystackMetadata,
      });

      res.json({
        reference: data.data.reference || reference,
        authorizationUrl: data.data.authorization_url,
        accessCode: data.data.access_code,
        amountNgn,
        amountKobo,
        currency: 'NGN',
      });
    } catch {
      res.status(502).json({
        error: 'PAYSTACK_NETWORK_ERROR',
        message: 'Could not reach Paystack right now. Please try again.',
      });
    }
  });

  // Server-side Paystack verification (never trust client success alone)
  app.get('/api/paystack/verify/:reference', async (req: Request, res: Response) => {
    const user = await verifyFirebaseUser(req);
    if (!user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Please sign in to verify payment.' });
      return;
    }

    const reference = String(req.params.reference || '').trim();
    if (!isValidReference(reference)) {
      res.status(400).json({ error: 'INVALID_REFERENCE', message: 'Invalid transaction reference.' });
      return;
    }

    const secret = getPaystackSecret();
    if (!secret) {
      res.status(503).json({
        error: 'PAYSTACK_NOT_CONFIGURED',
        message: 'Paystack secret key is not configured on the server.',
      });
      return;
    }

    try {
      const response = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secret}`,
        },
      });

      const payload = await response.json() as {
        status?: boolean;
        message?: string;
        data?: {
          reference?: string;
          status?: string;
          amount?: number;
          currency?: string;
          channel?: string;
          paid_at?: string;
          gateway_response?: string;
          customer?: { email?: string };
          metadata?: Record<string, unknown>;
        };
      };

      if (!response.ok || !payload.status || !payload.data) {
        res.status(404).json({
          error: 'PAYSTACK_VERIFY_FAILED',
          message: payload.message || 'Transaction not found or could not be verified.',
        });
        return;
      }

      const tx = payload.data;
      const metaUserId = typeof tx.metadata?.userId === 'string' ? tx.metadata.userId : null;
      if (metaUserId && metaUserId !== user.uid && !user.isAdmin) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'You are not allowed to verify another user transaction.' });
        return;
      }

      const rawStatus = String(tx.status || 'pending').toLowerCase();
      const canonicalStatus: TrackedTransaction['status'] =
        rawStatus === 'success'
          ? 'success'
          : rawStatus === 'failed'
            ? 'failed'
            : rawStatus === 'abandoned'
              ? 'abandoned'
              : 'pending';

      const amountKobo = Number(tx.amount || 0);
      const amountNgn = Math.round(amountKobo) / 100;
      const existingTx = transactionStore.get(reference);
      const nowIso = new Date().toISOString();

      if (existingTx) {
        existingTx.status = canonicalStatus;
        existingTx.channel = tx.channel;
        existingTx.gatewayResponse = tx.gateway_response;
        existingTx.paidAt = tx.paid_at;
        existingTx.updatedAt = nowIso;
      }

      res.json({
        reference: tx.reference || reference,
        status: canonicalStatus,
        amountKobo,
        amountNgn,
        currency: tx.currency || 'NGN',
        channel: tx.channel || 'card',
        paidAt: tx.paid_at || null,
        gatewayResponse: tx.gateway_response || '',
        customerEmail: tx.customer?.email || '',
        metadata: tx.metadata || {},
        verifiedByServer: true,
      });
    } catch {
      res.status(502).json({ error: 'PAYSTACK_VERIFY_NETWORK_ERROR', message: 'Unable to contact Paystack verification API.' });
    }
  });

  // Paystack webhook handler with strict HMAC SHA-512 signature & idempotency checks
  app.post('/api/paystack/webhook', (req: Request & { rawBody?: Buffer }, res: Response) => {
    const webhookSecret = getPaystackWebhookSecret();
    if (!webhookSecret) {
      res.status(503).json({ error: 'WEBHOOK_SECRET_NOT_CONFIGURED' });
      return;
    }

    const signature = req.get('x-paystack-signature') || '';
    const rawBody = req.rawBody;
    if (!signature || !rawBody) {
      res.status(401).json({ error: 'MISSING_SIGNATURE' });
      return;
    }

    const expectedHash = crypto.createHmac('sha512', webhookSecret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedHash, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'INVALID_SIGNATURE' });
      return;
    }

    const body = req.body as {
      event?: string;
      data?: {
        id?: number | string;
        reference?: string;
        status?: string;
        amount?: number;
        channel?: string;
        paid_at?: string;
        gateway_response?: string;
        customer?: { email?: string };
        metadata?: Record<string, unknown>;
      };
    };

    const eventName = String(body.event || 'unknown');
    const data = body.data || {};
    const reference = String(data.reference || '');
    const idempotencyKey = `${eventName}:${reference}:${data.id || ''}`;

    // Idempotent check — acknowledge duplicate deliveries without double-processing
    if (processedWebhookKeys.has(idempotencyKey)) {
      res.status(200).json({ received: true, idempotent: true });
      return;
    }
    processedWebhookKeys.add(idempotencyKey);

    const amountNgn = Math.round(Number(data.amount || 0)) / 100;
    const rawStatus = String(data.status || 'pending').toLowerCase();
    const canonicalStatus: TrackedTransaction['status'] =
      rawStatus === 'success'
        ? 'success'
        : rawStatus === 'failed'
          ? 'failed'
          : rawStatus === 'abandoned'
            ? 'abandoned'
            : 'pending';

    if (reference) {
      const tracked = transactionStore.get(reference);
      if (tracked) {
        tracked.status = canonicalStatus;
        tracked.channel = data.channel;
        tracked.gatewayResponse = data.gateway_response;
        tracked.paidAt = data.paid_at;
        tracked.updatedAt = new Date().toISOString();
      }
    }

    webhookEventLog.unshift({
      id: idempotencyKey,
      event: eventName,
      reference,
      status: canonicalStatus,
      amountNgn,
      customerEmail: data.customer?.email || '',
      receivedAt: new Date().toISOString(),
      signatureValid: true,
      metadata: data.metadata || {},
    });
    if (webhookEventLog.length > 100) {
      webhookEventLog.pop();
    }

    res.status(200).json({ received: true, idempotent: false });
  });

  // Admin-only endpoint to inspect verified Paystack webhook audit log
  app.get('/api/paystack/webhook-events', async (req: Request, res: Response) => {
    const user = await verifyFirebaseUser(req);
    if (!user || !user.isAdmin) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Admin access required.' });
      return;
    }
    res.json({ events: webhookEventLog });
  });

  // 404 for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'NOT_FOUND' });
  });

  // Global error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'INTERNAL_ERROR' });
  });

  // Dev Vite middleware or production static serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nwanyi Declutter Global server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
