export const DEFAULT_RELAY = 'https://motionsick.onrender.com';
export const PRIVACY_URL = `${DEFAULT_RELAY}/privacy.html`;
export const SUPPORT_URL = `${DEFAULT_RELAY}/support.html`;
export const savedRelay = (value: unknown) => typeof value === 'string' && value.trim() ? value : DEFAULT_RELAY;
