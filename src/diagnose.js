import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { MongoClient } from 'mongodb';
const results=[];
if(!process.env.SUPABASE_DATABASE_URL)results.push(['Supabase','Falta SUPABASE_DATABASE_URL en .env']);
else {
 let pool;
 try {const url=new URL(process.env.SUPABASE_DATABASE_URL);for(const k of ['sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(k);const ca=process.env.SUPABASE_CA_FILE?await readFile(process.env.SUPABASE_CA_FILE,'utf8'):undefined;pool=new pg.Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true,...(ca?{ca}:{})},connectionTimeoutMillis:10000,max:1});await pool.query('select 1');const {rows}=await pool.query("select table_name from information_schema.tables where table_schema='public' and table_name=any($1)",[['categorias','productos','clientes','proveedores','ventas','detalle_venta','integracion_pendientes']]);results.push(['Supabase',rows.length===7?'Conexión TLS y 7 tablas verificadas':`Conexión TLS correcta; ${rows.length}/7 tablas. Ejecuta npm run db:init.`]);}
 catch(e){results.push(['Supabase',`No conectó (${e.code||e.name}). Revisa host, contraseña, certificado y disponibilidad.`]);}finally{await pool?.end();}
}
if(!process.env.MONGODB_URI)results.push(['MongoDB Atlas','Falta MONGODB_URI en .env']);
else {let client;try{client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});await client.connect();const db=client.db(process.env.MONGODB_DATABASE||'belrod');await db.command({ping:1});const names=(await db.listCollections().toArray()).map(r=>r.name);results.push(['MongoDB Atlas',names.includes('pedidos_personalizados')&&names.includes('compras_proveedores')?'Conexión y 2 colecciones verificadas':'Conexión correcta; faltan colecciones. Ejecuta npm run db:init.']);}catch(e){results.push(['MongoDB Atlas',`No conectó (${e.code||e.name}). Revisa usuario, contraseña y acceso de tu IP.`]);}finally{await client?.close();}}
for(const [name,status]of results)console.log(`${name}: ${status}`);
if(results.some(([,s])=>/Falta|No conectó|faltan|tablas\. Ejecuta/i.test(s)))process.exitCode=1;
