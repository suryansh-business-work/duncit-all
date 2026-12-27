const BOT_AGENT = /bot|crawl|spider|slurp|preview|lighthouse|headless/i;

/** In the browser: a crawler or an automated one, which is never stopped by a welcome or a question. */
export const isAutomatedVisitor = (): boolean => navigator.webdriver || BOT_AGENT.test(navigator.userAgent);
