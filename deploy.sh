#!/usr/bin/env bash
# Run on the VPS (cjoe@67.38.45.238) from this repo checkout: ./deploy.sh
# Authenticated service only. Never install the private console as a public static file.
set -euo pipefail
cd "$(dirname "$0")"
if [[ ${1:-} != --no-pull ]]; then git pull --ff-only; fi
for file in account.js lines.js obs.js show.js call-audio.js line-worklet.js editorial.js funny.js news.js server.js; do node --check "$file"; done
npm install --omit=dev --ignore-scripts --no-audit --no-fund
node -e "require('ws')"
test -s "$HOME/.radio-deck/owner.json"
node -e "for (const page of ['index.html','call.html','obs.html']) new Function(require('fs').readFileSync(page,'utf8').split('<script>')[1].split('</script>')[0])"
install -Dm644 radio-deck.service "$HOME/.config/systemd/user/radio-deck.service"
systemctl --user daemon-reload
systemctl --user enable radio-deck.service
systemctl --user restart radio-deck.service
for i in {1..15}; do
  if curl -fs -H 'Host: radio.common-joe.com' http://127.0.0.1:4782/ | grep -q 'Studio sign in'; then
    code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: radio.common-joe.com' http://127.0.0.1:4782/api/status)
    if [[ $code == 401 ]]; then
      echo "Studio service ready at $(git rev-parse --short HEAD). Check the public HTTPS login after deployment."
      exit 0
    fi
  fi
  sleep 1
done
echo 'Service check failed. Check journalctl --user -u radio-deck' >&2
exit 1
