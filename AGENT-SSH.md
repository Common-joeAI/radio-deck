# Private studio deployment

The site is served by a Node user service behind nginx. Keep authentication in the request path. **Do not copy the studio HTML into the public webroot.** Use the authorized deployment login and verify the SSH host key before connecting. Credentials stay outside the repository.

## Release

1. Test locally with the commands in the README. Check the current branch and any uncommitted changes before updating the server checkout at `~/radio-deck`.
2. Fast-forward the deployed branch to the tested commit. Run `./deploy.sh --no-pull` from that checkout. Without the flag it pulls first. It verifies the private owner configuration, installs the user unit, restarts it and checks for the login and an anonymous 401. Restarting the server invalidates existing sign-ins. Schedule updates between takes.
3. Check `systemctl --user status radio-deck` and `journalctl --user -u radio-deck`. Test the public URL from outside the VPS network. An anonymous request for / or /index.html should serve only the sign-in page. An anonymous request for /api/status must return 401. Test an authorized sign-in, a rundown and a sign-out.
4. For rollback, restore the prior authenticated service release. If it is unavailable leave a maintenance page or deny access until fixed. Do not roll back to a public console.

## Initial setup

Use Node 20+ and a persistent user manager with lingering enabled. Prepare the private owner hash as described in the README, verify that the service origin matches the TLS domain, and deploy the service. Verify it on loopback before routing traffic. The service expects the Host header to match the configured domain.

Preserve the existing TLS, ACME location and HTTP redirect. Back up the radio subdomain configuration privately and stage a copy with only the root location replaced by the block in `nginx-location.conf`. Validate with `nginx -t`, reload nginx and verify externally. The HTML, API routes and error responses all go through the same private service.
