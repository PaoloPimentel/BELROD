import http from 'node:http';
import { randomBytes,scryptSync,timingSafeEqual } from 'node:crypto';
import { mkdir,writeFile,readFile,stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DemoRepository,CloudRepository } from './repository.js';
import { BusinessError,mutate,entities } from './domain.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const production=process.env.NODE_ENV==='production',mode=process.env.DATA_MODE||'demo';
if(!['demo','cloud'].includes(mode))throw new Error('DATA_MODE debe ser demo o cloud.');
if(production&&mode!=='cloud')throw new Error('Producción requiere DATA_MODE=cloud.');
if(production&&(!process.env.ADMIN_PASSWORD||process.env.ADMIN_PASSWORD.length<12||!process.env.SESSION_SECRET||process.env.SESSION_SECRET.length<32))throw new Error('Configura ADMIN_PASSWORD (12+ caracteres) y SESSION_SECRET (32+) antes de publicar.');
await mkdir(path.join(root,'data'),{recursive:true});
let password=process.env.ADMIN_PASSWORD;
if(!password){const local=path.join(root,'data','acceso-local.txt');try{password=(await readFile(local,'utf8')).trim();}catch(e){if(e.code!=='ENOENT')throw e;password=randomBytes(18).toString('base64url');await writeFile(local,password,{mode:0o600});}console.log('Acceso local: usuario admin; contraseña en data/acceso-local.txt.');}
const salt=process.env.SESSION_SECRET||randomBytes(32).toString('hex'),hash=scryptSync(password,salt,64);password=undefined;
const repository=mode==='cloud'?new CloudRepository():new DemoRepository(path.join(root,'data'));await repository.init();
const sessions=new Map(),attempts=new Map();
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));}
async function body(req){let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>250000)throw new BusinessError('Solicitud demasiado grande.',413);chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}catch{throw new BusinessError('JSON inválido.');}}
function cookie(req){return req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('belrod='))?.slice(7);}
function cleanup(){for(const [id,expiry]of sessions)if(expiry<Date.now())sessions.delete(id);for(const [id,entry]of attempts)if(entry.expiry<Date.now())attempts.delete(id);}
const cleanupTimer=setInterval(cleanup,60000);cleanupTimer.unref();
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"+(production?'; upgrade-insecure-requests':''));
 if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
 try{
  const url=new URL(req.url,'http://localhost'),pathname=url.pathname;
  if(pathname.startsWith('/api/')){
   res.setHeader('Cache-Control','no-store');
   if(!['GET','HEAD'].includes(req.method)){
    const protocol=production?'https':'http',origin=req.headers.origin;
    if(origin&&origin!==`${protocol}://${req.headers.host}`)throw new BusinessError('Origen no permitido.',403);
    if(req.method!=='DELETE'&&!req.headers['content-type']?.startsWith('application/json'))throw new BusinessError('Se requiere JSON.',415);
   }
   if(pathname==='/api/login'&&req.method==='POST'){
    const address=req.socket.remoteAddress;let entry=attempts.get(address);if(!entry||entry.expiry<Date.now()){entry={count:0,expiry:Date.now()+15*60*1000};attempts.set(address,entry);}if(++entry.count>15)throw new BusinessError('Demasiados intentos. Intenta más tarde.',429);
    const input=await body(req);const ok=typeof input.password==='string'&&input.password.length<=1000&&timingSafeEqual(scryptSync(input.password,salt,64),hash)&&input.username===(process.env.ADMIN_USER||'admin');
    if(!ok)throw new BusinessError('Usuario o contraseña incorrectos.',401);
    cleanup();if(sessions.size>=1000)throw new BusinessError('Demasiadas sesiones activas.',429);const id=randomBytes(32).toString('hex');sessions.set(id,Date.now()+8*3600000);
    res.setHeader('Set-Cookie',`belrod=${id}; HttpOnly; SameSite=Strict; Max-Age=28800; Path=/`+(production?'; Secure':''));return json(res,200,{ok:true});
   }
   const sessionId=cookie(req);if(!sessionId||!sessions.has(sessionId)||sessions.get(sessionId)<Date.now())throw new BusinessError('Inicia sesión para continuar.',401);
   if(pathname==='/api/logout'&&req.method==='POST'){sessions.delete(sessionId);res.setHeader('Set-Cookie','belrod=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/'+(production?'; Secure':''));return json(res,200,{ok:true});}
   if(pathname==='/api/state'&&req.method==='GET')return json(res,200,{mode,data:await repository.read()});
   const match=pathname.match(/^\/api\/([a-z_]+)(?:\/([0-9a-f-]{36}))?$/);
   if(!match||!entities.includes(match[1]))throw new BusinessError('Ruta no encontrada.',404);
   const [,entity,id]=match;
   if(req.method==='GET'&&!id)return json(res,200,(await repository.read())[entity]);
   if((req.method==='POST'&&!id)||(['PUT','DELETE'].includes(req.method)&&id)){
    const payload=req.method==='DELETE'?{}:await body(req);
    if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new BusinessError('Objeto JSON inválido.');
    const output=await repository.mutate(s=>mutate(s,entity,req.method,id,payload));return json(res,output.pending?202:req.method==='POST'?201:200,output);
   }
   throw new BusinessError('Método no permitido.',405);
  }
  if(!['GET','HEAD'].includes(req.method))throw new BusinessError('Método no permitido.',405);
  const file=path.resolve(root,'public','.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(path.join(root,'public')+path.sep))throw new BusinessError('No encontrado.',404);
  let bytes;try{const metadata=await stat(file);if(!metadata.isFile())throw Error();bytes=await readFile(file);}catch{throw new BusinessError('No encontrado.',404);}
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
 }catch(error){if(res.headersSent){res.destroy();return;}const status=error instanceof BusinessError?error.status:503;if(status===503)console.error('Operación no disponible:',error.code||error.name);json(res,status,{error:error instanceof BusinessError?error.message:'No se pudo acceder a los datos. Revisa las conexiones e inténtalo de nuevo.'});}
});
const port=Number(process.env.PORT)||3000,host=process.env.HOST||(production?'0.0.0.0':'127.0.0.1');
server.listen(port,host,()=>console.log(`BELROD: http://${host}:${port} | modo ${mode}`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await repository.close();process.exit(0);}));
