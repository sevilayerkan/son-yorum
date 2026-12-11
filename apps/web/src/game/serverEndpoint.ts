import { developmentServerUrl, productionServerUrl } from './serverUrl';

export const SERVER_URL = import.meta.env.DEV
  ? developmentServerUrl(import.meta.env.VITE_SERVER_URL)
  : productionServerUrl(import.meta.env.VITE_SERVER_URL);

export { feedbackEndpoint, socketEndpoint } from './serverUrl';
