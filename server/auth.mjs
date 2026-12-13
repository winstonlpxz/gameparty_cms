import {readFileSync,writeFileSync,renameSync} from "node:fs";
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64);
  return { algorithm: 'scrypt', salt, hash: key.toString('hex') };
}
// https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback
export async function verifyPassword(password, credential) {
  if (typeof password !== 'string' || !password || password.length > 1024) return false;
  const expected = Buffer.from(credential.hash, 'hex');
  const actual = await derive(password, credential.salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export function createAuth(credential, file) {
  const sessions = new Map(); const attempts = new Map();
  const digest = token => createHash('sha256').update(token).digest('hex');
  const identity = digest(credential.salt + credential.hash);
  function persist() {
    if (!file) return;
    writeFileSync(file+'.tmp', JSON.stringify({identity, sessions:[...sessions]}), {mode:0o600});
    renameSync(file+'.tmp',file);
  }
  if (file) {
    try {
      const stored = JSON.parse(readFileSync(file,'utf8'));
      if (stored.identity === identity) {
        for (const [id, session] of stored.sessions)
          if (session.expires > Date.now()) sessions.set(id,session);
      }
      if (stored.identity !== identity || stored.sessions.length !== sessions.size) persist();
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return {
    async login(password, address, now = Date.now()) {
      let entry = attempts.get(address);
      if (!entry || now >= entry.until) { entry = {count: 0, until: now + 15 * 60 * 1000}; attempts.set(address, entry); }
      if (entry.count >= 5) return { status: 429, error: '尝试次数过多，请 15 分钟后重试。' };
      entry.count++;
      if (!await verifyPassword(password, credential)) return { status: 401, error: '密码不正确。' };
      attempts.delete(address);
      for (const [id, session] of sessions) if (now >= session.expires) sessions.delete(id);
      const token = randomBytes(32).toString('hex');
      sessions.set(digest(token), { csrf: randomBytes(24).toString('hex'), expires: now + SESSION_SECONDS * 1000 });
      persist();
      return { status: 200, token };
    },
    get(token, now = Date.now()) { if (!token) return null; const session = sessions.get(digest(token)); if (!session) return null; if (now >= session.expires) {this.logout(token);return null;} return session; },
    logout(token) {if (token && sessions.delete(digest(token))) persist();},
  };
}
export function sessionToken(req) {return (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('jyt_session='))?.slice('jyt_session='.length);}
// HttpOnly and SameSite: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie
export function sessionCookie(token, secure = false) {return `jyt_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? SESSION_SECONDS : 0}${secure ? '; Secure' : ''}`;}
