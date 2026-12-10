import { createHmac, timingSafeEqual } from "crypto";

/** How old a signed request may be before it is refused as a replay. */
const MAX_AGE_MS = 5 * 60 * 1000;

/**
 * Checks Sanity's "sanity-webhook-signature" header, "t=<ms>,v1=<sig>",
 * where sig is the unpadded base64url HMAC-SHA256 of "<t>.<raw body>"
 * under the webhook's secret.
 */
export const isValidSanitySignature = (
  header: string | undefined,
  rawBody: string,
  secret: string,
  now = Date.now(),
): boolean => {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const i = part.indexOf("=");
      return [part.slice(0, i).trim(), part.slice(i + 1).trim()];
    }),
  );
  const timestamp = Number(parts.t);
  const signature = parts.v1;
  if (!Number.isFinite(timestamp) || !signature) return false;
  if (Math.abs(now - timestamp) > MAX_AGE_MS) return false;

  const expected = createHmac("sha256", secret)
    .update(`${parts.t}.${rawBody}`)
    .digest("base64url");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
