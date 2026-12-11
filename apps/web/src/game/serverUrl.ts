const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function parseOrigin(configured: string, allowLocal: boolean): string {
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error('VITE_SERVER_URL must be an absolute http(s) URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('VITE_SERVER_URL must use http or https');
  }
  if (url.username !== '' || url.password !== '') {
    throw new Error('VITE_SERVER_URL must not include credentials');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!allowLocal && LOCAL_HOSTS.has(host)) {
    throw new Error('VITE_SERVER_URL must not target a local address in production');
  }
  return url.origin;
}

/** Development API origin. An empty setting keeps the local server on port 3001. */
export function developmentServerUrl(configured: string | undefined): string {
  const raw = configured?.trim() ?? '';
  if (raw === '') return 'http://localhost:3001';
  return parseOrigin(raw, true);
}

/**
 * Production API origin. An empty setting is the page origin, which is the Nginx deployment.
 * A local address is rejected so a production build cannot call the developer's machine.
 */
export function productionServerUrl(configured: string | undefined): string {
  const raw = configured?.trim() ?? '';
  if (raw === '') return '';
  return parseOrigin(raw, false);
}

/** Socket.IO treats an empty string as a broken relative URL. Undefined selects the page origin. */
export function socketEndpoint(serverUrl: string): string | undefined {
  return serverUrl === '' ? undefined : serverUrl;
}

export function feedbackEndpoint(serverUrl: string): string {
  return `${serverUrl}/feedback`;
}
