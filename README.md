# Pocket

A calm, simple money tracker for iPhone, made of cloth. It is a web app: open the link in Safari, then Share → Add to Home Screen. It works offline.

Everything you enter stays on your device. There is no account, no server and no tracking, and the page is not allowed to contact any other site.

- `app/` is the whole app. There is nothing to build or install.
- `node serve.mjs` previews it at http://localhost:4173
- `node --test test/*.test.mjs` runs the logic tests
- `node test/browser.mjs <folder>` runs the browser checks in Chrome (Windows path) and saves screenshots
- `node test/browser.mjs <folder> --lock` checks the privacy lock

The optional privacy lock encrypts data and backups with AES-256-GCM. The key opens with a password (PBKDF2, 600,000 rounds) or Face ID (WebAuthn PRF). There is no recovery without one of them.
