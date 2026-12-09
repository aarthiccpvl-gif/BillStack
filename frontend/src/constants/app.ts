/**
 * Product-level strings. Kept in one place so the shell has no hard-coded copy
 * and so an i18n layer can be introduced later without touching JSX.
 */

/**
 * The wordmark is set in two tones, so the name is declared as its halves and
 * the whole is joined from them. The other way round — slicing APP_TITLE at a
 * hard-coded index — is a silent way to break the name the day it changes.
 */
export const APP_TITLE_PARTS = ['Bill', 'Stack'] as const;

export const APP_TITLE = APP_TITLE_PARTS.join('');

export const APP_TAGLINE = 'Quotations and invoices';

export const SEARCH_PLACEHOLDER = 'Search invoices, quotations, customers…';
