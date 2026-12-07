// Configuración privada local: las contraseñas no se muestran ni se envían al chat.
import { readFile,writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const file=path.join(root,'.env');
let env=await readFile(file,'utf8');
function hidden(question){return new Promise((resolve,reject)=>{if(!process.stdin.isTTY){reject(Error('Abre este comando en una terminal interactiva de VS Code.'));return;}let value='';process.stdout.write(question);process.stdin.setRawMode(true);process.stdin.setEncoding('utf8');process.stdin.resume();const done=()=>{process.stdin.off('data',receive);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');};function receive(chunk){for(const character of chunk){if(character==='\u0003'){done();process.exit(130);}if(character==='\r'||character==='\n'){done();resolve(value);return;}if(character==='\u007f'||character==='\b')value=value.slice(0,-1);else if(character>=' ')value+=character;}}process.stdin.on('data',receive);});}
function set(key,value){const line=key+'='+JSON.stringify(value);const rx=new RegExp('^'+key+'=.*$','m');env=rx.test(env)?env.replace(rx,()=>line):env+'\n'+line;}
const config=JSON.parse(await readFile(path.join(root,'data','connection-targets.json'),'utf8'));
console.log('BELROD — Conexión a las bases de datos en la nube');
console.log('Escribe las contraseñas existentes de BASE DE DATOS, no las de inicio de sesión de las páginas.');
console.log('No se verán caracteres al escribir. No pegues contraseñas en el chat.');
let sqlPassword;
if(!process.argv.includes('--mongo-only')){sqlPassword=await hidden('Contraseña PostgreSQL del proyecto BELROD en Supabase: ');if(!sqlPassword)throw Error('No se guardó nada: falta la contraseña de Supabase.');}
let mongoPassword=await hidden(`Contraseña MongoDB del usuario ${config.mongoUser}: `);
if(!mongoPassword)throw Error('No se guardó nada: falta la contraseña de MongoDB.');
if(sqlPassword){const sql=new URL(config.sqlTemplate);sql.password=sqlPassword;set('SUPABASE_DATABASE_URL',sql.toString());}
const mongo=new URL(config.mongoTemplate);mongo.password=mongoPassword;mongo.searchParams.set('authSource','admin');
set('MONGODB_URI',mongo.toString());set('MONGODB_DATABASE','belrod');
set('PORT','3001');set('DATA_MODE','cloud');set('SESSION_SECRET',randomBytes(32).toString('hex'));
await writeFile(file,env,{mode:0o600});sqlPassword=mongoPassword='';
console.log('Credenciales guardadas únicamente en .env (excluido de Git).');
console.log('Siguiente paso: npm run diagnose. La página necesita reiniciarse para cargar el modo cloud.');
