import { errorResponse, getKV, HttpError, json, type Env } from './_shared';

const INSTALL_ID = /^[A-Za-z0-9_-]{8,64}$/;

export const onRequestGet = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  try {
    const url = new URL(request.url);
    const installId = url.searchParams.get('installId') || '';
    if (!INSTALL_ID.test(installId)) {
      throw new HttpError(400, 'invalid installId');
    }
    const kv = getKV(env);
    const raw = await kv.get(`grant:${installId}`);
    if (!raw) {
      return json({ credits: 0, unlimited: false, orders: [] });
    }
    const record = JSON.parse(raw) as {
      credits?: number;
      unlimited?: boolean;
      orders?: unknown[];
    };
    return json({
      credits: Math.max(0, Number(record.credits) || 0),
      unlimited: record.unlimited === true,
      orders: Array.isArray(record.orders) ? record.orders : [],
    });
  } catch (error) {
    return errorResponse(error);
  }
};
