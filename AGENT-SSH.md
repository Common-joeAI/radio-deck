# Agent SSH access

A dedicated SSH key is authorized for agents on the VPS account `cjoe`. The key's comment in
`/home/cjoe/.ssh/authorized_keys` is `gpt-agent@radio-deck`.

## Connect

```bash
ssh cjoe@67.38.45.238
```

- Host key fingerprints (verify on first connect):
  - `ED25519 SHA256:T8PArSDekmsDBcnG6ghf+V9E12guJL+0EEjpbXa/HWw`
  - `ECDSA SHA256:8KnDpX5Suavh8EHaGYnUwDfI2WbDj9h4WLXWFTUUCGw`
  - `RSA SHA256:75LL3n0Fs48X60IMr6iQzExYdTJ9UUrYMCa+T8zdX+E`
- Shell: bash. Home: `/home/cjoe`.

## Where things are

| Piece | Path |
| --- | --- |
| Git repo (source) | `/home/cjoe/radio-deck` (remote `origin` = https://github.com/Common-joeAI/radio-deck.git, branch `main`) |
| App file | `/home/cjoe/radio-deck/index.html` (HTML + CSS + JS inline, no build step) |
| Live webroot | `/var/www/common-joe.com/radio/index.html` |
| Live site | https://radio.common-joe.com |
| nginx vhost | `/etc/nginx/sites-enabled/radio.common-joe.com` (serves the webroot directly, no reload needed after copying) |

`git push` works from the VPS: HTTPS credentials for GitHub are stored in `~/.git-credentials` (mode 600).

## Edit, test, publish

```bash
cd ~/radio-deck
# 1. edit index.html (or any file)
# 2. optional: npm install && npm test        # headless Chrome smoke test, needs /usr/bin/google-chrome
# 3. commit + push
git add -A && git commit -m "describe the change" && git push
# 4. deploy to the live webroot
./deploy.sh --no-pull        # copies index.html into /var/www/common-joe.com/radio/
# or: ./deploy.sh             # git pull --ff-only first, then copy
# 5. verify
sha256sum index.html /var/www/common-joe.com/radio/index.html
```

The VPS is behind NAT, so curling https://radio.common-joe.com from the VPS itself fails; check
the live site from outside, or compare the sha256 of the webroot file with the repo file.

## Notes

- `README.md` documents the audio graph, code map, element IDs and the `window.__deck` test hook.
- The API/console user is `cjoe`; `sudo` is password-gated except for nginx, certbot and `cp`/`ln` helpers.
- Do not edit nginx configs in place; stage a copy and use `sudo cp` (see README for the vhost path).
