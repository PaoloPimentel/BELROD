import pg from 'pg';
import { MongoClient } from 'mongodb';
import { readFile } from 'node:fs/promises';
if(!process.env.SUPABASE_DATABASE_URL||!process.env.MONGODB_URI)throw new Error('Configura las dos cadenas privadas en .env.');
const url=new URL(process.env.SUPABASE_DATABASE_URL);for(const k of ['sslmode','sslrootcert','sslcert','sslkey'])url.searchParams.delete(k);
const ca=process.env.SUPABASE_CA_FILE?await readFile(process.env.SUPABASE_CA_FILE,'utf8'):undefined;
const pool=new pg.Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true,...(ca?{ca}:{})}});
const mongo=new MongoClient(process.env.MONGODB_URI);
try{
 await pool.query(await readFile(new URL('../database/supabase.sql',import.meta.url),'utf8'));
 await mongo.connect();const db=mongo.db(process.env.MONGODB_DATABASE||'belrod');
 for(const name of ['pedidos_personalizados','compras_proveedores']){
  if(!(await db.listCollections({name}).toArray()).length)await db.createCollection(name,{validator:{$jsonSchema:{bsonType:'object',required:['_id','id',name==='pedidos_personalizados'?'cliente_id':'proveedor_id'],properties:{_id:{bsonType:'string'},id:{bsonType:'string'},productos:{bsonType:'array'}}}}});
  await db.collection(name).createIndex({creado_en:-1});
 }
 console.log('Tablas, políticas y colecciones de BELROD listas. No se agregaron datos de demostración a la nube.');
}finally{await pool.end();await mongo.close();}
