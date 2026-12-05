// Amazon affiliate links. Every Amazon link the app shows goes through here, so new items get the tag automatically.
import { AMAZON_TAG, AMAZON_HOST, AFFILIATE_NOTE } from './config.js';
import { esc } from './util.js';

export const shopUrl = (query) => `https://${AMAZON_HOST}/s?k=${encodeURIComponent(query)}&tag=${encodeURIComponent(AMAZON_TAG)}`;

const AMAZON_RE = /^(?:[\w-]+\.)*amazon\.(?:com|ca|co\.uk|de|fr|it|es|com\.mx|com\.au|in|co\.jp)$/i;
// Adds (or replaces) the tag on a full Amazon product/search URL. Other links pass through unchanged.
export function tagAmazonUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!AMAZON_RE.test(u.hostname)) return null;
    u.protocol = 'https:';
    u.searchParams.set('tag', AMAZON_TAG);
    return u.toString();
  } catch { return null; }
}

const URL_RE = /https?:\/\/[^\s<>"']+/i;
// For text a person typed: an Amazon link inside it becomes a tagged link; otherwise search Amazon for the text.
export function shopFor(text) {
  const m = String(text || '').match(URL_RE);
  if (m) {
    const t = tagAmazonUrl(m[0]);
    return t ? { url: t, label: String(text).replace(m[0], '').trim() || 'Amazon item' } : null;
  }
  return { url: shopUrl(text), label: text };
}

export const shopLink = (url, label = 'Shop') =>
  `<a class="shop" href="${esc(url)}" target="_blank" rel="noopener sponsored nofollow">${esc(label)}</a>`;
export const affiliateNote = () => `<p class="hint aff">${esc(AFFILIATE_NOTE)}</p>`;
export { AFFILIATE_NOTE };
