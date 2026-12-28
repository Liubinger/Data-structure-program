const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {execFile} = require('node:child_process');
const root = __dirname;
const types = {html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml',png:'image/png',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',woff2:'font/woff2',mp3:'audio/mpeg',wav:'audio/wav'};
const server = http.createServer((req,res)=>{
  const fail = () => {res.writeHead(404); res.end();};
  try {
    if(req.headers.host !== '127.0.0.1:'+server.address().port) return fail();
    const name = decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file = path.resolve(root,'.'+(name==='/'?'/index.html':name));
    const ext = path.extname(file).slice(1);
    if(!file.startsWith(root+path.sep) || !Object.hasOwn(types,ext) || !fs.statSync(file).isFile()) return fail();
    res.setHeader('Content-Type',types[ext]);
    if (['html','js','css','json'].includes(ext)) res.setHeader('Cache-Control','no-cache');
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch {fail();}
});
let retry = true;
server.on('error',e=>{
  if (retry && ['EADDRINUSE','EACCES'].includes(e.code)) {
    retry = false;
    server.listen(0,'127.0.0.1');
  }
  else throw e;
});
server.on('listening',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/?mock=1';
  console.log('Link Link - keep this window open. Press Ctrl+C to stop.\n'+url);
  if(process.platform !== 'win32' || process.env.LINK_LINK_NO_OPEN === '1') return;
  execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},err=>{
    if(err) console.log('Open the address above in your browser.');
  });
});
server.listen(8765,'127.0.0.1');
