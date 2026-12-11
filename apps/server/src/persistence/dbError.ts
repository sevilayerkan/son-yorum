const URL_IN_TEXT = /[a-z][a-z0-9+.-]*:\/\/\S+/gi;
const SECRET_PARAM = /(?:password|pwd)=([^\s&]+)/gi;

/** A short log line. Connection strings and password parameters are removed. */
export function sanitizeDbError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'database error';
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[0-9A-Za-z_]{1,16}$/.test(error.code)
      ? error.code
      : '';
  const cleaned = message
    .replace(URL_IN_TEXT, '[redacted]')
    .replace(SECRET_PARAM, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  return code === '' ? cleaned : `${code} ${cleaned}`;
}
