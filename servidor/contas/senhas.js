// Senhas guardadas só em hash (scrypt com sal aleatório).
import crypto from 'node:crypto';

const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? rej(e) : res(k))));

export async function hashPw(pw) {
  const salt = crypto.randomBytes(16); const k = await scrypt(pw, salt);
  return 's1$' + salt.toString('base64') + '$' + k.toString('base64');
}
export async function checkPw(pw, stored) {
  const [v, s, h] = String(stored).split('$'); if (v !== 's1' || !s || !h) return false;
  const k = await scrypt(pw, Buffer.from(s, 'base64')), hb = Buffer.from(h, 'base64');
  return hb.length === k.length && crypto.timingSafeEqual(hb, k);
}
