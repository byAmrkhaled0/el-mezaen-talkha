// Positive manual discounts must use the endpoint whose presence proves that
// the audited callable contract is available. Never fall back after failure.
export function routePosOrder(payload, { standard, audited }) {
  const submit = Number(payload?.discountAmount || 0) > 0 ? audited : standard;
  if (typeof submit !== "function") throw new Error("POS_ORDER_ENDPOINT_UNAVAILABLE");
  return submit(payload);
}
