// Adora7X lead webhook: ad-tracking capture on landing, and the lead POST from the contact form.
const PIXEL_ID = import.meta.env.VITE_ADORA_PIXEL_ID;
const WEBHOOK_URL = import.meta.env.VITE_ADORA_WEBHOOK_URL;
const PARAMS = ['utm_source', 'utm_campaign', 'utm_content', 'oppref'];
const KEY = 'adora_ad_params';

// Saves ad parameters from the landing URL so they survive navigation to other pages.
export function captureAdParams() {
  try {
    const url = new URLSearchParams(window.location.search);
    const found = {};
    PARAMS.forEach((p) => {
      const v = url.get(p);
      if (v) found[p] = v;
    });
    if (Object.keys(found).length) {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
      sessionStorage.setItem(KEY, JSON.stringify({ ...saved, ...found }));
    }
  } catch {
    // Storage can be blocked; tracking must never break the page.
  }
}

const readAdParams = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
};

// POSTs the lead. Resolves true only on HTTP 200; false on any other status or network failure.
export async function sendLead({ name, email, phone, message, consent }) {
  if (!WEBHOOK_URL) {
    console.warn('[adora] VITE_ADORA_WEBHOOK_URL is not set, so no request was sent.');
    return false;
  }
  const saved = readAdParams();
  const body = { pixelId: PIXEL_ID, name, email, phone, message, page_url: window.location.href };
  PARAMS.forEach((p) => {
    if (saved[p]) body[p] = saved[p];
  });
  if (consent === false) body.consent = false;
  // TEMPORARY debug aid: key names only (no values). Remove once the webhook is confirmed working.
  console.log('[adora] POST', WEBHOOK_URL, 'body keys:', Object.keys(JSON.parse(JSON.stringify(body))));
  try {
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
      body: JSON.stringify(body),
      credentials: 'omit',
    });
    console.log('[adora] webhook status:', res.status);
    return res.status === 200;
  } catch {
    console.warn('[adora] request failed before a response (network or CORS).');
    return false;
  }
}
