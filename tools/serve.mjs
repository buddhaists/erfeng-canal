// 本機預覽：node tools/serve.mjs  →  http://localhost:8123
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),port=+process.env.PORT||8123;
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',bin:'application/octet-stream',txt:'text/plain'};
http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);
 if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('404')}
 r.writeHead(200,{'Content-Type':(T[f.split('.').pop()]||'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-cache'});fs.createReadStream(f).pipe(r)}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port));
