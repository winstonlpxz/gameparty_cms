import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, createAuth, sessionCookie, SESSION_SECONDS } from './auth.mjs';
const credential=await hashPassword('test-password-only');
test('salted hash verifies correct password and rejects invalid inputs',async()=>{
 assert.equal(await verifyPassword('test-password-only',credential),true);
 assert.equal(await verifyPassword('wrong',credential),false);
 assert.equal(await verifyPassword(null,credential),false);
 assert.equal(await verifyPassword('x'.repeat(1025),credential),false);
 assert.notEqual((await hashPassword('test-password-only')).hash,credential.hash);
});
test('session expires and logout invalidates token',async()=>{
 const auth=createAuth(credential),now=1000;
 const result=await auth.login('test-password-only','ip',now);assert.equal(result.status,200);
 assert.ok(auth.get(result.token,now)?.csrf);assert.equal(auth.get('forged',now),null);
 assert.equal(auth.get(result.token,now+SESSION_SECONDS*1000),null);
 const next=await auth.login('test-password-only','ip',now);auth.logout(next.token);assert.equal(auth.get(next.token,now),null);
});
test('failed login is throttled and window recovers',async()=>{
 const auth=createAuth(credential),now=1000;
 for(let i=0;i<5;i++)assert.equal((await auth.login('wrong','ip',now)).status,401);
 assert.equal((await auth.login('test-password-only','ip',now)).status,429);
 assert.equal((await auth.login('test-password-only','ip',now+15*60*1000)).status,200);
});
test('cookies are HttpOnly, SameSite strict, scoped, and removable',()=>{
 assert.match(sessionCookie('token'),/HttpOnly; SameSite=Strict/);
 assert.match(sessionCookie('token',true),/; Secure$/);
 assert.match(sessionCookie(''),/Max-Age=0/);
});
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
test('seven-day sessions survive deployment, logout and credential rotation revoke them',async t=>{
 const dir=mkdtempSync(tmpdir()+'/session-'),file=dir+'/sessions.json';
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const first=createAuth(credential,file), now=Date.now();
 const {token}=await first.login('test-password-only','ip',now);
 assert.match(sessionCookie(token,true),/Max-Age=604800;/);
 assert.ok(!readFileSync(file,'utf8').includes(token));
 const second=createAuth(credential,file);
 assert.deepEqual(second.get(token,now+604799999),first.get(token));
 assert.equal(second.get(token,now+604800000),null);
 assert.equal(createAuth(credential,file).get(token),null);
 const other=await second.login('test-password-only','ip');
 second.logout(other.token);
 assert.equal(createAuth(credential,file).get(other.token),null);
 const last=await second.login('test-password-only','ip');
 assert.equal(createAuth(await hashPassword('different'),file).get(last.token),null);
});
