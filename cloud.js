// Sends the already-encrypted backup to a small script in the user's own Google account (google-backup.txt).
export const cloudUrl = s => { const u = String(s).trim(); return /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]{20,200}\/exec$/.test(u) ? u : null; };
export const readCloud = c => (c && cloudUrl(c.url) && /^[a-z0-9]{4}$/.test(c.device) ? { cloud: { url: cloudUrl(c.url), device: c.device } } : {});

export async function send(url, body) {
  // Plain text keeps this a simple request, which is the only kind Google scripts accept from a web page.
  const r = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: body.length < 60000, signal: AbortSignal.timeout(30000) });
  let d; try { d = JSON.parse(await r.text()); } catch { throw new Error('Google did not answer as expected. Check that access is set to Anyone.'); }
  if (d.ok !== true) throw new Error(d.error || 'Google could not save the backup.');
}
