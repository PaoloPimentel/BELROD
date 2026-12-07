import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { emptyState,seed,sqlEntities,mongoEntities } from './domain.js';
const clone=structuredClone;
const lockId=74021839;
export class DemoRepository {
 constructor(folder){this.folder=folder;this.queue=Promise.resolve();}
 async init(){await mkdir(this.folder,{recursive:true});this.file=path.join(this.folder,'demo.json');try{this.state=JSON.parse(await readFile(this.file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;this.state=seed();await this.save(this.state);}}
 async save(state){const tmp=this.file+'.tmp';await writeFile(tmp,JSON.stringify(state,null,2));await rename(tmp,this.file);}
 async read(){await this.queue;return clone(this.state);}
 async mutate(fn){const work=this.queue.then(async()=>{const s=clone(this.state);const result=fn(s);await this.save(s);this.state=s;return {result,pending:false};});this.queue=work.catch(()=>{});return work;}
 async close(){}
}
export class CloudRepository {
 async init(){
  const {default:pg}=await import('pg');const {MongoClient}=await import('mongodb');
  pg.types.setTypeParser(1700,Number);pg.types.setTypeParser(1082,v=>v);
  const connectionString=process.env.SUPABASE_DATABASE_URL;
  if(!connectionString||!process.env.MONGODB_URI)throw new Error('Faltan SUPABASE_DATABASE_URL o MONGODB_URI.');
  const url=new URL(connectionString);for(const key of ['sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(key);
  const ca=process.env.SUPABASE_CA_FILE?await readFile(process.env.SUPABASE_CA_FILE,'utf8'):undefined;
  this.pool=new pg.Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true,...(ca?{ca}:{})},max:5,connectionTimeoutMillis:10000});
  this.pool.on('error',()=>console.error('Conexión PostgreSQL interrumpida.'));
  if(!process.env.MONGODB_URI.startsWith('mongodb+srv://'))throw new Error('Usa la cadena TLS mongodb+srv:// de Atlas.');
  this.client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});await this.client.connect();this.db=this.client.db(process.env.MONGODB_DATABASE||'belrod');
  await this.pool.query('select 1 from categorias limit 1');await this.pool.query('select 1 from integracion_pendientes limit 1');
  for(const name of mongoEntities){const c=this.db.collection(name);await c.createIndex({creado_en:-1});await c.createIndex({[name==='pedidos_personalizados'?'cliente_id':'proveedor_id']:1});}
 }
 async drain(c){
  const {rows}=await c.query('select * from integracion_pendientes order by id');
  for(const row of rows){const collection=this.db.collection(row.coleccion);if(row.documento)await collection.replaceOne({_id:row.documento_id},{...row.documento,_id:row.documento_id},{upsert:true});else await collection.deleteOne({_id:row.documento_id});await c.query('delete from integracion_pendientes where id=$1',[row.id]);}
 }
 async snapshot(c){const s=emptyState();for(const name of sqlEntities){const {rows}=await c.query(`select * from ${name} order by creado_en desc,id`);s[name]=rows.map(r=>({...r,creado_en:new Date(r.creado_en).toISOString()}));}for(const name of mongoEntities)s[name]=(await this.db.collection(name).find({}).sort({creado_en:-1}).toArray()).map(({_id,...r})=>({...r,id:String(_id)}));return s;}
 async read(){const c=await this.pool.connect();try{await c.query('begin');await c.query('select pg_advisory_xact_lock($1)',[lockId]);await this.drain(c);const s=await this.snapshot(c);await c.query('commit');return s;}catch(e){await c.query('rollback');throw e;}finally{c.release();}}
 async mutate(fn){
  const c=await this.pool.connect();let result;
  try{
   await c.query('begin');await c.query('select pg_advisory_xact_lock($1)',[lockId]);await this.drain(c);
   const before=await this.snapshot(c),after=clone(before);result=fn(after);
   for(const name of [...sqlEntities].reverse())for(const row of before[name])if(!after[name].some(r=>r.id===row.id))await c.query(`delete from ${name} where id=$1`,[row.id]);
   for(const name of sqlEntities)for(const row of after[name]){
    const old=before[name].find(r=>r.id===row.id);if(old&&JSON.stringify(old)===JSON.stringify(row))continue;
    const keys=Object.keys(row),values=keys.map(k=>row[k]);
    await c.query(`insert into ${name} (${keys.join(',')}) values (${keys.map((_,i)=>'$'+(i+1)).join(',')}) on conflict(id) do update set ${keys.filter(k=>k!=='id').map(k=>`${k}=excluded.${k}`).join(',')}`,values);
   }
   for(const name of mongoEntities){for(const old of before[name])if(!after[name].some(r=>r.id===old.id))await c.query('insert into integracion_pendientes(coleccion,documento_id,documento) values($1,$2,null)',[name,old.id]);for(const row of after[name])if(JSON.stringify(row)!==JSON.stringify(before[name].find(r=>r.id===row.id)))await c.query('insert into integracion_pendientes(coleccion,documento_id,documento) values($1,$2,$3)',[name,row.id,JSON.stringify(row)]);}
   await c.query('commit');
  }catch(e){await c.query('rollback');throw e;}finally{c.release();}
  // SQL ya está confirmado. Un error posterior no debe presentarse como escritura fallida.
  try{await this.read();return {result,pending:false};}catch{return {result,pending:true};}
 }
 async close(){await this.pool?.end();await this.client?.close();}
}
