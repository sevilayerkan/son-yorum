const MEASUREMENT_ID = /^G-[A-Z0-9]{6,20}$/;

export interface AnalyticsEnv {
  measurementId?: string | undefined;
  force?: string | undefined;
  development: boolean;
  test: boolean;
}

export interface AnalyticsConfig {
  gaMeasurementId: string | null;
  /** True when this build may send, after consent. Development and tests stay off unless forced. */
  enabled: boolean;
  invalidMeasurementId: boolean;
}

function clean(value: string | undefined): string {
  return value?.trim() ?? '';
}

export function isValidMeasurementId(value: string): boolean {
  return MEASUREMENT_ID.test(value);
}

/** A missing id disables collection. An invalid id is also disabled and flagged. */
export function resolveAnalyticsConfig(env: AnalyticsEnv): AnalyticsConfig {
  const measurement = clean(env.measurementId);
  const invalidMeasurementId = measurement.length > 0 && !isValidMeasurementId(measurement);
  const gaMeasurementId = isValidMeasurementId(measurement) ? measurement : null;
  const forced = env.force === 'true';
  const allowedBuild = forced || (!env.development && !env.test);
  return {
    gaMeasurementId,
    enabled: allowedBuild && gaMeasurementId !== null,
    invalidMeasurementId,
  };
}

export function currentAnalyticsConfig(): AnalyticsConfig {
  return resolveAnalyticsConfig({
    measurementId: import.meta.env.VITE_GA_MEASUREMENT_ID,
    force: import.meta.env.VITE_ANALYTICS_FORCE,
    development: import.meta.env.DEV,
    test: import.meta.env.MODE === 'test',
  });
}
