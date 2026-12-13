import { mkdir, writeFile, rename } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { emitKeypressEvents } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.mjs';
// Password is read from stdin, never a command-line argument or log.
let password = '';
if (process.stdin.isTTY) {
  process.stdout.write('设置入口密码：'); emitKeypressEvents(process.stdin);process.stdin.setRawMode(true);process.stdin.resume();
  password = await new Promise(resolve => { process.stdin.on('keypress', (text,key) => {if(key?.ctrl && key.name==='c') process.exit(130);if(key?.name==='return'){process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');resolve(password);}else if(key?.name==='backspace') password=password.slice(0,-1);else if(text && !key?.ctrl) password+=text;});});
} else {const rl=createInterface({input:process.stdin});for await(const line of rl){password=line;break;}}
if(password.length<8 || password.length>1024) {console.error('密码长度需为 8–1024 位。');process.exit(1);}
const dir=(process.env.DATA_DIR || fileURLToPath(new URL('../data/',import.meta.url))).replace(/\/?$/, '/');await mkdir(dir,{recursive:true});
const file=dir+'auth.json';await writeFile(file+'.tmp',JSON.stringify(await hashPassword(password)),{mode:0o600});await rename(file+'.tmp',file);console.log('密码已设置，重启服务后生效。');process.exit(0);
