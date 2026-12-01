import {
  errorResponse,
  getKV,
  json,
  metadataOf,
  productBySku,
  verifyWebhook,
  type Env,
} from './_shared';

interface GrantOrder {
  orderId: string;
  sku: string;
  credits: number;
  unlimited: boolean;
  grantedAt: string;
  eventId: string;
}

interface GrantRecord {
  credits: number;
  unlimited: boolean;
  orders: GrantOrder[];
}

function emptyGrant(): GrantRecord {
  return { credits: 0, unlimited: false, orders: [] };
}

function parseGrant(raw: string | null): GrantRecord {
  if (!raw) return emptyGrant();
  try {
    const parsed = JSON.parse(raw) as Partial<GrantRecord>;
    return {
      credits: Math.max(0, Number(parsed.credits) || 0),
      unlimited: parsed.unlimited === true,
      orders: Array.isArray(parsed.orders) ? (parsed.orders as GrantOrder[]) : [],
    };
  } catch {
    return emptyGrant();
  }
}

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-waffo-signature');
    const event = await verifyWebhook(env, rawBody, signature);

    const expectedStore = env.WAFFO_STORE_ID;
    if (expectedStore && event.storeId && event.storeId !== expectedStore) {
      return json({ error: 'webhook store mismatch' }, 401);
    }
    if (event.eventType !== 'order.completed') {
      return json({ ok: true, ignored: event.eventType });
    }

    const data = event.data || {};
    const orderId = String(data.orderId || '');
    if (!orderId) {
      return json({ ok: true, ignored: 'missing orderId' });
    }

    const kv = getKV(env);
    const eventId = event.id || orderId;
    const dedupeKey = `event:${eventId}`;
    if (await kv.get(dedupeKey)) {
      return json({ ok: true, duplicate: true });
    }

    const meta = metadataOf(data.orderMetadata);
    let installId = String(meta.installId || '');
    let sku = String(meta.sku || '');
    const orderRef = String(data.orderMerchantExternalId || '');

    // Metadata is the primary mapping. If an older checkout omitted it, fall
    // back to the record written when the checkout session was created.
    if ((!installId || !sku) && orderRef) {
      const rawOrder = await kv.get(`order:${orderRef}`);
      if (rawOrder) {
        try {
          const order = JSON.parse(rawOrder) as {
            installId?: string;
            sku?: string;
          };
          installId = installId || String(order.installId || '');
          sku = sku || String(order.sku || '');
        } catch {
          // keep the metadata values
        }
      }
    }

    if (!installId || !sku) {
      return json({ ok: true, ignored: 'missing installId/sku' });
    }

    const product = productBySku(env, sku);
    const grantKey = `grant:${installId}`;
    const grant = parseGrant(await kv.get(grantKey));

    // KV has no atomic increment; dedupe by the business order id as well as
    // the delivery id so a webhook replay cannot grant twice.
    if (grant.orders.some((order) => order.orderId === orderId)) {
      await kv.put(dedupeKey, '1', { expirationTtl: 30 * 24 * 60 * 60 });
      return json({ ok: true, duplicateOrder: true });
    }

    grant.orders.unshift({
      orderId,
      sku: product.sku,
      credits: product.credits,
      unlimited: product.unlimited,
      grantedAt: new Date().toISOString(),
      eventId,
    });
    grant.orders = grant.orders.slice(0, 100);
    if (product.unlimited) {
      grant.unlimited = true;
    } else {
      grant.credits += product.credits;
    }

    await kv.put(grantKey, JSON.stringify(grant), {
      expirationTtl: 365 * 24 * 60 * 60,
    });
    await kv.put(dedupeKey, '1', { expirationTtl: 30 * 24 * 60 * 60 });

    if (orderRef) {
      await kv.put(
        `order:${orderRef}`,
        JSON.stringify({
          orderRef,
          installId,
          sku: product.sku,
          orderId,
          status: 'paid',
          paidAt: new Date().toISOString(),
        }),
        { expirationTtl: 7 * 24 * 60 * 60 },
      );
    }

    return json({ ok: true, granted: product.sku });
  } catch (error) {
    return errorResponse(error);
  }
};
