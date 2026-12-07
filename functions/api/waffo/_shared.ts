// Shared helpers for the Waffo Pancake payment endpoints.
//
// These Pages Functions deliberately have no npm dependencies: RSA signing and
// webhook verification use WebCrypto, so the whole API runs on the Workers
// runtime without a nodejs_compat flag.

export interface KV {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
}

export interface Env {
  WAFFO_MERCHANT_ID?: string;
  WAFFO_STORE_ID?: string;
  WAFFO_PRIVATE_KEY?: string;
  WAFFO_ENV?: string;
  WAFFO_ORDERS?: KV;

  WAFFO_PRODUCT_PACK30?: string;
  WAFFO_PRODUCT_UNLIMITED?: string;

  WAFFO_PRICE_CNY_PACK30?: string;
  WAFFO_PRICE_USD_PACK30?: string;
  WAFFO_PRICE_CNY_UNLIMITED?: string;
  WAFFO_PRICE_USD_UNLIMITED?: string;

  WAFFO_WEBHOOK_PUBLIC_KEY?: string;
  WAFFO_DEV_MEMORY?: string;
}

export const DEFAULT_PRODUCT_PACK30 = 'PROD_3opgGqwzuN8wUZNAhnACzJ';
export const DEFAULT_PRODUCT_UNLIMITED = 'PROD_0tVSrYNIccUjcDvspuWl35';
export const DEFAULT_STORE_ID = 'STO_16sEJCUuzaGeRJGi6yEi3D';
export const API_BASE = 'https://api.waffo.ai';
export const SUCCESS_URL = 'https://dublane.com/thanks';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return json({ error: error.message }, error.status);
  }
  const message = error instanceof Error ? error.message : String(error);
  return json({ error: message }, 500);
}

export function requireConfig(env: Env): {
  merchantId: string;
  storeId: string;
  privateKey: string;
  kv: KV;
} {
  const merchantId = env.WAFFO_MERCHANT_ID;
  const privateKey = env.WAFFO_PRIVATE_KEY;
  if (!merchantId || !privateKey) {
    throw new HttpError(500, 'Waffo merchant credentials are not configured');
  }
  return {
    merchantId,
    storeId: env.WAFFO_STORE_ID || DEFAULT_STORE_ID,
    privateKey,
    kv: getKV(env),
  };
}

let memoryKv: KV | undefined;

export function getKV(env: Env): KV {
  if (env.WAFFO_ORDERS) return env.WAFFO_ORDERS;
  if (env.WAFFO_DEV_MEMORY === '1') {
    memoryKv ??= memoryKvFactory();
    return memoryKv;
  }
  throw new HttpError(
    500,
    'WAFFO_ORDERS KV binding is missing (bind it in the Pages project)',
  );
}

function memoryKvFactory(): KV {
  const map = new Map<string, string>();
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async put(key, value) {
      map.set(key, value);
    },
  };
}

export type Sku = 'pack30' | 'unlimited';

export interface Product {
  sku: Sku;
  name: string;
  credits: number;
  unlimited: boolean;
  productId: string;
  prices: Record<'CNY' | 'USD', { amount: string; label: string }>;
}

export function products(env: Env): Product[] {
  const packId = env.WAFFO_PRODUCT_PACK30 || DEFAULT_PRODUCT_PACK30;
  const unlimitedId =
    env.WAFFO_PRODUCT_UNLIMITED || DEFAULT_PRODUCT_UNLIMITED;
  const cnyPack = env.WAFFO_PRICE_CNY_PACK30 || '9.90';
  const usdPack = env.WAFFO_PRICE_USD_PACK30 || '1.90';
  const cnyUnlimited = env.WAFFO_PRICE_CNY_UNLIMITED || '29.90';
  const usdUnlimited = env.WAFFO_PRICE_USD_UNLIMITED || '4.99';
  return [
    {
      sku: 'pack30',
      name: 'Dublane 导出次数包 +30 次',
      credits: 30,
      unlimited: false,
      productId: packId,
      prices: {
        CNY: { amount: cnyPack, label: `CN¥${cnyPack}` },
        USD: { amount: usdPack, label: `$${usdPack}` },
      },
    },
    {
      sku: 'unlimited',
      name: 'Dublane 无限次导出',
      credits: 0,
      unlimited: true,
      productId: unlimitedId,
      prices: {
        CNY: { amount: cnyUnlimited, label: `CN¥${cnyUnlimited}` },
        USD: { amount: usdUnlimited, label: `$${usdUnlimited}` },
      },
    },
  ];
}

export function productBySku(env: Env, sku: string): Product {
  const product = products(env).find((p) => p.sku === sku);
  if (!product) throw new HttpError(400, `unknown sku: ${sku}`);
  return product;
}

/** Waffo cashier accepts a fixed language enum; unsupported UI languages fall back to English. */
export function normalizeLanguage(value: string | undefined): string {
  const raw = (value || '').trim();
  const lang = raw.split('-')[0].toLowerCase();
  if (lang === 'zh') {
    return /TW|HK/i.test(raw) ? 'zh-Hant-HK' : 'zh-Hans';
  }
  const map: Record<string, string> = {
    en: 'en',
    ja: 'ja-JP',
    ko: 'ko-KR',
    pt: 'pt-BR',
    es: 'es-MX',
    ru: 'ru-RU',
    id: 'id-ID',
    vi: 'vi-VN',
    th: 'th-TH',
    pl: 'pl-PL',
    tr: 'tr-TR',
    ms: 'ms-MY',
  };
  return map[lang] || 'en';
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < view.length; i += 1) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary);
}

/** Accepts raw base64 DER or a PEM block; WebCrypto wants DER bytes. */
function privateKeyBytes(pemOrBase64: string): Uint8Array {
  return base64ToBytes(
    pemOrBase64.replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, ''),
  );
}

async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return bytesToBase64(digest);
}

async function signedHeaders(
  merchantId: string,
  privateKey: string,
  path: string,
  body: string,
): Promise<Record<string, string>> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const bodyHash = await sha256Base64(body);
  const canonical = `POST\n${path}\n${timestamp}\n${bodyHash}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    privateKeyBytes(privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(canonical),
  );
  return {
    'content-type': 'application/json',
    'x-merchant-id': merchantId,
    'x-timestamp': timestamp,
    'x-signature': bytesToBase64(signature),
  };
}

export interface CheckoutSession {
  sessionId: string;
  checkoutUrl: string;
  expiresAt?: string;
}

export async function createCheckoutSession(
  env: Env,
  params: {
    productId: string;
    currency: 'CNY' | 'USD';
    orderRef: string;
    installId: string;
    sku: Sku;
    language?: string;
    successUrl?: string;
  },
): Promise<CheckoutSession> {
  const { merchantId, privateKey } = requireConfig(env);
  const path = '/v1/actions/checkout/create-session';
  const body = JSON.stringify({
    productId: params.productId,
    currency: params.currency,
    orderMerchantExternalId: params.orderRef,
    metadata: {
      installId: params.installId,
      sku: params.sku,
    },
    successUrl: params.successUrl || SUCCESS_URL,
    language: params.language,
  });
  const headers = await signedHeaders(merchantId, privateKey, path, body);
  const response = await fetch(API_BASE + path, {
    method: 'POST',
    headers,
    body,
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: CheckoutSession;
    errors?: Array<{ message?: string }>;
  };
  if (!response.ok) {
    const message =
      payload.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
      `Waffo checkout failed with HTTP ${response.status}`;
    throw new HttpError(502, message);
  }
  if (!payload.data?.checkoutUrl || !payload.data.sessionId) {
    throw new HttpError(502, 'Waffo returned no checkout session');
  }
  return payload.data;
}

// Built-in Waffo Pancake webhook keys (same keys the official SDK embeds).
const TEST_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxnmRY6yMMA3lVqmAU6ZG
b1sjL/+r/z6E+ZjkXaDAKiqOhk9rpazni0bNsGXwmftTPk9jy2wn+j6JHODD/WH/
SCnSfvKkLIjy4Hk7BuCgB174C0ydan7J+KgXLkOwgCAxxB68t2tezldwo74ZpXgn
F49opzMvQ9prEwIAWOE+kV9iK6gx/AckSMtHIHpUesoPDkldpmFHlB2qpf1vsFTZ
5kD6DmGl+2GIVK01aChy2lk8pLv0yUMu18v44sLkO5M44TkGPJD9qG09wrvVG2wp
OTVCn1n5pP8P+HRLcgzbUB3OlZVfdFurn6EZwtyL4ZD9kdkQ4EZE/9inKcp3c1h4
xwIDAQAB
-----END PUBLIC KEY-----`;

const PROD_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAz+xApdTIb4ua+DgZKQ54
iBsD82ybyhGCLRETONW4Jgbb3A8DUM1LqBk6r/CmTOCHqLalTQHNigvP3R5zkDNX
iRJz6gA4MJ/+8K0+mnEE2RISQzN+Qu65TNd6svb+INm/kMaftY4uIXr6y6kchtTJ
dwnQhcKdAL2v7h7IFnkVelQsKxDdb2PqX8xX/qwd01iXvMcpCCaXovUwZsxH2QN5
ZKBTseJivbhUeyJCco4fdUyxOMHe2ybCVhyvim2uxAl1nkvL5L8RCWMCAV55LLo0
9OhmLahz/DYNu13YLVP6dvIT09ZFBYU6Owj1NxdinTynlJCFS9VYwBgmftosSE1U
dwIDAQAB
-----END PUBLIC KEY-----`;

function parseSignatureHeader(value: string): { t: string; v1: string } {
  let t = '';
  let v1 = '';
  for (const pair of value.split(',')) {
    const index = pair.indexOf('=');
    if (index < 0) continue;
    const key = pair.slice(0, index).trim();
    const val = pair.slice(index + 1).trim();
    if (key === 't') t = val;
    if (key === 'v1') v1 = val;
  }
  return { t, v1 };
}

export interface WaffoWebhookEvent {
  id: string;
  eventType: string;
  storeId: string;
  mode: 'test' | 'prod';
  data: Record<string, unknown>;
}

export async function verifyWebhook(
  env: Env,
  rawBody: string,
  signatureHeader: string | null,
): Promise<WaffoWebhookEvent> {
  if (!signatureHeader) {
    throw new HttpError(401, 'missing X-Waffo-Signature header');
  }
  let event: WaffoWebhookEvent;
  try {
    event = JSON.parse(rawBody) as WaffoWebhookEvent;
  } catch {
    throw new HttpError(400, 'invalid webhook JSON');
  }
  const mode = event.mode === 'prod' ? 'prod' : 'test';
  const expectedMode = env.WAFFO_ENV === 'prod' ? 'prod' : env.WAFFO_ENV === 'test' ? 'test' : null;
  if (expectedMode && mode !== expectedMode) {
    throw new HttpError(401, `webhook mode ${mode} does not match ${expectedMode}`);
  }
  const { t, v1 } = parseSignatureHeader(signatureHeader);
  if (!t || !v1) {
    throw new HttpError(401, 'malformed X-Waffo-Signature header');
  }
  const timestamp = Number(t);
  if (!Number.isFinite(timestamp)) {
    throw new HttpError(401, 'invalid webhook timestamp');
  }
  const age = Date.now() - timestamp;
  if (age > 45 * 60 * 1000 || age < -60 * 1000) {
    throw new HttpError(401, 'webhook timestamp outside tolerance');
  }
  const pem = env.WAFFO_WEBHOOK_PUBLIC_KEY || (mode === 'prod' ? PROD_PUBLIC_KEY : TEST_PUBLIC_KEY);
  const keyData = base64ToBytes(
    pem.replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, ''),
  );
  const key = await crypto.subtle.importKey(
    'spki',
    keyData,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64ToBytes(v1),
    new TextEncoder().encode(`${t}.${rawBody}`),
  );
  if (!ok) throw new HttpError(401, 'invalid webhook signature');
  return event;
}

export function metadataOf(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // ignore
    }
  }
  return {};
}
