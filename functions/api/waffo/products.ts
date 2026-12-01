import { errorResponse, json, products, type Env } from './_shared';

export const onRequestGet = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  try {
    const url = new URL(request.url);
    const requested = (url.searchParams.get('currency') || 'USD').toUpperCase();
    const currency = requested === 'CNY' ? 'CNY' : 'USD';
    const available = products(env).map((product) => ({
      sku: product.sku,
      name: product.name,
      credits: product.credits,
      unlimited: product.unlimited,
      currency,
      amount: product.prices[currency].amount,
      price: product.prices[currency].label,
    }));
    return json({ products: available });
  } catch (error) {
    return errorResponse(error);
  }
};
