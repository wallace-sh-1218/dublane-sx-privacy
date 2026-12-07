import {
  createCheckoutSession,
  errorResponse,
  getKV,
  HttpError,
  json,
  normalizeLanguage,
  productBySku,
  requireConfig,
  type Env,
  type Sku,
} from './_shared';

interface CheckoutBody {
  installId?: string;
  sku?: string;
  currency?: string;
  language?: string;
}

const INSTALL_ID = /^[A-Za-z0-9_-]{8,64}$/;

function orderRef(installId: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `DL-${installId.slice(0, 8)}-${Date.now().toString(36)}-${random}`;
}

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  try {
    requireConfig(env);
    const body = (await request.json().catch(() => ({}))) as CheckoutBody;
    const installId = String(body.installId || '');
    if (!INSTALL_ID.test(installId)) {
      throw new HttpError(400, 'installId must be 8-64 letters, digits, _ or -');
    }
    const sku = body.sku as Sku;
    const product = productBySku(env, sku);
    const currency = body.currency === 'CNY' ? 'CNY' : 'USD';
    const ref = orderRef(installId);

    const session = await createCheckoutSession(env, {
      productId: product.productId,
      currency,
      orderRef: ref,
      installId,
      sku: product.sku,
      language: normalizeLanguage(body.language),
      successUrl: new URL(request.url).origin + '/thanks',
    });

    const kv = getKV(env);
    await kv.put(
      `order:${ref}`,
      JSON.stringify({
        orderRef: ref,
        installId,
        sku: product.sku,
        currency,
        sessionId: session.sessionId,
        status: 'pending',
        createdAt: new Date().toISOString(),
      }),
      { expirationTtl: 7 * 24 * 60 * 60 },
    );

    return json({
      orderRef: ref,
      checkoutUrl: session.checkoutUrl,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
      sku: product.sku,
      credits: product.credits,
      unlimited: product.unlimited,
    });
  } catch (error) {
    return errorResponse(error);
  }
};
