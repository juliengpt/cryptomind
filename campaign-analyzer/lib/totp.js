'use strict';
/**
 * Générateur TOTP (RFC 6238) — code 2FA à 6 chiffres pour le login Facebook.
 * Le secret vient de FB_TOTP_SECRET (.env), en base32.
 */
const crypto = require('crypto');

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(s) {
  const clean = s.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error(`Caractère base32 invalide: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Code TOTP à `digits` chiffres pour l'instant `atMs` (défaut : maintenant). */
function totp(secret, { digits = 6, step = 30, atMs = Date.now() } = {}) {
  const counter = Math.floor(atMs / 1000 / step);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).toString();
  return code.padStart(digits, '0');
}

/** Secondes restantes avant rotation du code. */
function secondsLeft(step = 30) {
  return step - (Math.floor(Date.now() / 1000) % step);
}

module.exports = { totp, secondsLeft, base32Decode };
