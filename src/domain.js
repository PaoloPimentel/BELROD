import { randomUUID } from 'node:crypto';

export const sqlEntities = ['categorias','proveedores','clientes','productos','ventas','detalle_venta'];
export const mongoEntities = ['pedidos_personalizados','compras_proveedores'];
export const entities = [...sqlEntities,...mongoEntities];
export class BusinessError extends Error { constructor(message, status=400) { super(message); this.status=status; } }
export const fail = (message) => { throw new BusinessError(message); };
const text=(v,label,required=true,max=500)=>{ const s=String(v??'').trim(); if(required&&!s) fail(`Falta ${label}.`); if(s.length>max) fail(`${label}: máximo ${max} caracteres.`); return s; };
const number=(v,label,integer=false)=>{if(v===''||v==null)fail(`Falta ${label}.`);const n=Number(v); if(!Number.isFinite(n)||n<0||(integer&&!Number.isInteger(n)))fail(`${label} debe ser ${integer?'un entero':'un número'} mayor o igual a cero.`);return integer?n:Math.round(n*100)/100;};
const ref=(state,type,id,label,optional=false)=>{if(optional&&!id)return null; if(!state[type].some(r=>r.id===id))fail(`${label} no existe.`);return id;};
const date=(v)=>{const s=text(v,'fecha');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail('Fecha inválida.');return s;};
const money=n=>Math.round(n*100)/100;
export function emptyState(){return Object.fromEntries(entities.map(e=>[e,[]]));}
export function normalize(state,entity,input,old){
 const d={};
 if(entity==='categorias')d.nombre=text(input.nombre,'nombre');
 if(entity==='proveedores'){d.nombre=text(input.nombre,'proveedor');d.contacto=text(input.contacto,'contacto');}
 if(entity==='clientes'){d.nombre=text(input.nombre,'nombre');d.telefono=text(input.telefono,'teléfono',false,40);d.correo=text(input.correo,'correo',false,254);if(d.correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo))fail('Correo inválido.');}
 if(entity==='productos'){
  d.codigo=text(input.codigo,'código',true,80).toUpperCase();d.nombre=text(input.nombre,'nombre');
  if(state.productos.some(p=>p.codigo===d.codigo&&p.id!==old?.id))fail('Ese código ya está registrado.');
  d.categoria_id=ref(state,'categorias',input.categoria_id,'Categoría');d.proveedor_id=ref(state,'proveedores',input.proveedor_id,'Proveedor');
  d.material=text(input.material,'material');d.precio=number(input.precio,'Precio');
  d.existencias=number(input.existencias,'Existencias',true);
  if(d.existencias>1000000)fail('Existencias fuera de rango.');
 }
 if(entity==='pedidos_personalizados'){
  d.cliente_id=ref(state,'clientes',input.cliente_id,'Cliente');d.tipo_joya=text(input.tipo_joya,'tipo de joya');
  d.materiales=text(input.materiales,'materiales');d.medidas=text(input.medidas,'medidas',false);d.descripcion=text(input.descripcion,'descripción',false,3000);
  d.presupuesto=number(input.presupuesto,'Presupuesto');d.fecha_entrega=date(input.fecha_entrega);d.estado=text(input.estado,'estado');
  if(!['Pendiente','En proceso','Terminado','Entregado'].includes(d.estado))fail('Estado inválido.');
 }
 if(entity==='ventas'||entity==='compras_proveedores'){
  d.fecha=date(input.fecha);
  if(entity==='ventas'){d.cliente_id=ref(state,'clientes',input.cliente_id,'Cliente',true);d.metodo_pago=text(input.metodo_pago,'método de pago');if(!['Efectivo','Tarjeta','Transferencia'].includes(d.metodo_pago))fail('Método de pago inválido.');}
  else{d.proveedor_id=ref(state,'proveedores',input.proveedor_id,'Proveedor');d.observaciones=text(input.observaciones,'observaciones',false,3000);}
  const raw=input.productos;
  if(!Array.isArray(raw)||!raw.length||raw.length>100)fail('Agrega entre 1 y 100 productos.');
  const seen=new Set();
  d.productos=raw.map(row=>{const producto_id=ref(state,'productos',row.producto_id,'Producto');if(seen.has(producto_id))fail('Combina las cantidades del producto repetido.');seen.add(producto_id);const cantidad=number(row.cantidad,'Cantidad',true);if(!cantidad||cantidad>1000000)fail('Cantidad fuera de rango.');const precio_unitario=number(row.precio_unitario,'Precio unitario');if(precio_unitario>100000000)fail('Precio fuera de rango.');return {producto_id,cantidad,precio_unitario};});
  d.total=money(d.productos.reduce((sum,r)=>sum+money(r.cantidad*r.precio_unitario),0));
 }
 return d;
}
function lines(state,entity,row){return !row?[]:entity==='ventas'?state.detalle_venta.filter(d=>d.venta_id===row.id):row.productos;}
function adjustStock(state,entity,old,next){
 const sign=entity==='ventas'?-1:1;const deltas=new Map();
 for(const [rows,mult] of [[lines(state,entity,old),-sign],[next?.productos||[],sign]])for(const r of rows)deltas.set(r.producto_id,(deltas.get(r.producto_id)||0)+mult*r.cantidad);
 for(const [id,delta] of deltas){const p=state.productos.find(p=>p.id===id);if(!p)fail('Producto relacionado no encontrado.');if(p.existencias+delta<0)fail(`Existencias insuficientes de ${p.nombre}. No se aplicó ningún cambio.`);}
 for(const [id,delta] of deltas)state.productos.find(p=>p.id===id).existencias+=delta;
}
export function mutate(state,entity,method,id,input={}){
 if(!entities.includes(entity))throw new BusinessError('Sección no encontrada.',404);
 if(entity==='detalle_venta')fail('Los detalles se administran dentro de la venta para actualizar el inventario de forma segura.');
 const old=id?state[entity].find(r=>r.id===id):null;
 if(id&&!old)throw new BusinessError('Registro no encontrado.',404);
 if(method==='DELETE'){
  const relationships={categorias:[['productos','categoria_id']],proveedores:[['productos','proveedor_id'],['compras_proveedores','proveedor_id']],clientes:[['ventas','cliente_id'],['pedidos_personalizados','cliente_id']],productos:[['detalle_venta','producto_id']]};
  for(const [table,key] of relationships[entity]||[])if(state[table].some(r=>r[key]===id))fail('Este registro tiene información relacionada. Modifica o elimina primero sus relaciones.');
  if(entity==='productos'&&state.compras_proveedores.some(c=>c.productos.some(p=>p.producto_id===id)))fail('El producto está relacionado con una compra.');
  if(entity==='ventas'||entity==='compras_proveedores')adjustStock(state,entity,old,null);
  if(entity==='ventas')state.detalle_venta=state.detalle_venta.filter(d=>d.venta_id!==id);
  state[entity]=state[entity].filter(r=>r.id!==id);return {id};
 }
 const d=normalize(state,entity,input,old); const row={...d,id:old?.id||randomUUID(),creado_en:old?.creado_en||new Date().toISOString()};
 if(entity==='ventas'||entity==='compras_proveedores')adjustStock(state,entity,old,row);
 if(entity==='ventas'){
  state.detalle_venta=state.detalle_venta.filter(r=>r.venta_id!==row.id);
  state.detalle_venta.push(...row.productos.map(r=>({...r,id:randomUUID(),venta_id:row.id,creado_en:row.creado_en})));
  delete row.productos;
 }
 if(old)state[entity][state[entity].findIndex(r=>r.id===id)]=row;else state[entity].push(row);
 return row;
}
export function seed(){
 const s=emptyState();
 for(const nombre of ['Anillos','Collares','Pulseras','Aretes'])mutate(s,'categorias','POST',null,{nombre});
 const p=mutate(s,'proveedores','POST',null,{nombre:'Distribuidora Demo',contacto:'proveedor@example.com'});
 mutate(s,'clientes','POST',null,{nombre:'Cliente de demostración',telefono:'656 000 0000',correo:'cliente@example.com'});
 for(const [i,nombre,material,precio,existencias] of [[0,'Anillo Aurora','Plata .925',850,12],[1,'Collar Esencia','Acero inoxidable',620,8],[2,'Pulsera Alba','Chapa de oro',450,3],[3,'Aretes Destello','Plata .925',390,15]])mutate(s,'productos','POST',null,{codigo:`BL-${String(i+1).padStart(3,'0')}`,nombre,material,precio,existencias,categoria_id:s.categorias[i].id,proveedor_id:p.id});
 return s;
}
