const MEASUREMENT_ID = /^G-[A-Z0-9]{6,20}$/;
const CF_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

export interface AnalyticsEnv {
  measurementId?: string | undefined;
  cfToken?: string | undefined;
  force?: string | undefined;
  development: boolean;
  test: boolean;
}

export interface AnalyticsConfig {
  gaMeasurementId: string | null;
  cfToken: string | null;
  /** True when this build may send, after consent. Development and tests stay off unless forced. */
  enabled: boolean;
  invalidMeasurementId: boolean;
  invalidCfToken: boolean;
}

function clean(value: string | undefined): string {
  return value?.trim() ?? '';
}

export function isValidMeasurementId(value: string): boolean {
  return MEASUREMENT_ID.test(value);
}

export function isValidCfToken(value: string): boolean {
  return CF_TOKEN.test(value);
}

/** Missing ids disable collection. An invalid id is also disabled and flagged. */
export function resolveAnalyticsConfig(env: AnalyticsEnv): AnalyticsConfig {
  const measurement = clean(env.measurementId);
  const token = clean(env.cfToken);
  const invalidMeasurementId = measurement.length > 0 && !isValidMeasurementId(measurement);
  const invalidCfToken = token.length > 0 && !isValidCfToken(token);
  const gaMeasurementId = isValidMeasurementId(measurement) ? measurement : null;
  const cfToken = isValidCfToken(token) ? token : null;
  const forced = env.force === 'true';
  const allowedBuild = forced || (!env.development && !env.test);
  return {
    gaMeasurementId,
    cfToken,
    enabled: allowedBuild && (gaMeasurementId !== null || cfToken !== null),
    invalidMeasurementId,
    invalidCfToken,
  };
}

export function currentAnalyticsConfig(): AnalyticsConfig {
  return resolveAnalyticsConfig({
    measurementId: import.meta.env.VITE_GA_MEASUREMENT_ID,
    cfToken: import.meta.env.VITE_CF_WEB_ANALYTICS_TOKEN,
    force: import.meta.env.VITE_ANALYTICS_FORCE,
    development: import.meta.env.DEV,
    test: import.meta.env.MODE === 'test',
  });
}
