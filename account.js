'use strict';
const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = process.env.DECK_HOME || path.join(os.homedir(), '.radio-deck');
const file = path.join(dir, 'owner.json');
const derive = (password, salt) => promisify(scrypt)(password, salt, 64, {
  N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024
});

async function createOwner(password, replace = false) {
  if (password.length < 14 || password.length > 256) throw Error('Use a password of 14 to 256 characters.');
  const salt = randomBytes(24).toString('hex');
  const hash = (await derive(password, salt)).toString('hex');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const options = { mode: 0o600, flag: 'wx' };
  const dest = replace ? file + '.' + randomBytes(6).toString('hex') : file;
  fs.writeFileSync(dest, JSON.stringify({ salt, hash }), options);
  if (replace) fs.renameSync(dest, file);
}
function readOwner() {
  if (!fs.existsSync(file)) throw Error('Studio is locked. Run npm run setup first.');
  const { salt, hash } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return async password => timingSafeEqual(await derive(password, salt), Buffer.from(hash, 'hex'));
}
module.exports = { createOwner, readOwner, dir };
if (require.main === module) {
  (async () => {
    const supplied = process.argv.includes('--stdin');
    const password = supplied ? fs.readFileSync(0,'utf8').replace(/\r?\n$/, '') : randomBytes(21).toString('base64url');
    await createOwner(password, process.argv.includes('--replace'));
    console.log('Owner configured. Restart any running server to clear old sessions.');
    if (!supplied) console.log('Save this password in your password manager. It is shown once.\n' + password);
  })().catch(e => { console.error(e.code === 'EEXIST' ? 'Owner already configured. Use --replace to reset.' : e.message); process.exitCode = 1; });
}
