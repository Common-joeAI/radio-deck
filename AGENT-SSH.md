# Private studio deployment

The site is served by a Node user service behind nginx. Keep authentication in the request path. **Do not copy the studio HTML into the public webroot.** Use the authorized deployment login and verify the SSH host key before connecting. Credentials stay outside the repository.

## Release

1. Test locally with the commands in the README. Check the current branch and any uncommitted changes before updating the server checkout at `~/radio-deck`.
2. Fast-forward the deployed branch to the tested commit. Run `./deploy.sh --no-pull` from that checkout. Without the flag it pulls first. It installs production dependencies, verifies the private owner configuration, installs the user unit, restarts it and checks for the login and an anonymous 401. Restarting the server invalidates existing sign-ins. Schedule updates between takes.
3. Check `systemctl --user status radio-deck` and `journalctl --user -u radio-deck`. Test the public URL from outside the VPS network. An anonymous request for / or /index.html should serve only the sign-in page. An anonymous request for /api/status must return 401. Test an authorized sign-in, a rundown and a sign-out.
4. For rollback, restore the prior authenticated service release. If it is unavailable leave a maintenance page or deny access until fixed. Do not roll back to a public console.

## Initial setup

Use Node 20+ and a persistent user manager with lingering enabled. Prepare the private owner hash as described in the README, verify that the service origin matches the TLS domain, and deploy the service. Verify it on loopback before routing traffic. The service expects the Host header to match the configured domain.

Preserve the existing TLS, ACME location and HTTP redirect. Back up the radio subdomain configuration privately and stage a copy with only the root location replaced by the two blocks in `nginx-location.conf`. Validate with `nginx -t`, reload nginx and verify externally. The HTML, API routes and error responses all go through the same private service.

## Public listener page

Use the same Node service for /call and /line/. The /line/ proxy needs HTTP/1.1, Upgrade, Connection and the same Host and X-Real-IP overrides as the rest of the app. The original root location stays authenticated. The service reads the public wordmark and station logo from common-joe.png and reactivvibeai.png in the private configuration directory. An optional common-joe.webp in the same directory provides a smaller version to compatible browsers. Refresh it when the PNG changes. The public poster, styles and fonts are served from the tracked public directory using an explicit allowlist. Keep the original artwork outside version control.

Check /call while signed out and confirm /api/lines is closed after a restart. In a signed-in studio tab open the lines, join from a separate browser profile, verify audio in both directions and hang up. Close the lines after testing.


## Video and replay checks

The existing /line/ proxy handles /line/program and /line/obs. Keep /obs and /api/show on the same origin. Only the authenticated studio can open the sending end of the OBS connection or publish a listing. Never log Browser Source pairing links. Camera permissions are limited to the studio. Preserve ~/.radio-deck/replays.json alongside the private configuration. It is created on the first replay edit.

Before restarting, check that /api/lines is closed, /api/show has no live listing and the host is between shows. Confirm that the signed-out root still requests a login, /api/status returns 401 and /call loads the show artwork. Use npm run test:video locally for simulated media, channel links and replay tests. Do not publish test streams to real channels.
