/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
  readonly VITE_GA_MEASUREMENT_ID?: string;
  readonly VITE_CF_WEB_ANALYTICS_TOKEN?: string;
  readonly VITE_ANALYTICS_FORCE?: string;
}
