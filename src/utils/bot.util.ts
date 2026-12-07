const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|embedly|headless|lighthouse|curl|wget|python-requests|axios|node-fetch|go-http-client|java\//i;

/**
 * True for obvious automated user agents (search crawlers, link unfurlers,
 * HTTP libraries) and for requests that send no user agent at all.
 */
export const isBot = (userAgent: string | undefined): boolean =>
  !userAgent || BOT_PATTERN.test(userAgent);
