# Updating encrypted case studies

Edit the HTML fragments in `.private-cases/`, then run `node scripts/seal-projects.mjs` and enter the current passcode at the hidden prompt. The script updates the protected HTML files in place. To change the passcode, run the same command with `--rotate` and enter the new one.

The list fragment is still named `.private-cases/projects.html`. Its encrypted output lives in `work.html`.

Keep a private backup of `.private-cases/`. It is intentionally ignored by Git. Publish the encrypted HTML and `projects-crypto.js` together. Keep private images and videos out of publicly served paths unless they are also encrypted.

Test over HTTPS or a localhost preview so the browser can use Web Crypto and share the tab session across portfolio pages. If starting a local preview server, serve a staging copy that excludes `.private-cases/` and `.git/`.
