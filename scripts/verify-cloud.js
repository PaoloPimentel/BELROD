// Integration test against the running application. Only its own temporary records are deleted.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
const base = process.env.BELROD_TEST_URL || 'http://127.0.0.1:3001';
let cookie = '';
const created = [], checks = [];
async function request(method, route, payload) {
  const response = await fetch(base + '/api/' + route, {
    method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(90000)
  });
  const output = await response.json();
  if (!response.ok) throw Error(`${method} ${route}: ${response.status} ${output.error || ''}`);
  if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
  return output;
}
async function create(entity, input) {
  await request('POST', entity, input);
  const rows = await request('GET', entity);
  // All test inputs have a unique identifying field or reference.
  const row = rows.find(r => Object.entries(input).filter(([k]) => k !== 'productos').every(([k,v]) => r[k] === v));
  assert.ok(row, `Persisted ${entity}`); created.push([entity,row.id]); return row;
}
const state = async () => (await request('GET','state')).data;
const stamp = 'TEST-' + Date.now();
let failure;
try {
  const password = process.env.ADMIN_PASSWORD || (await readFile(new URL('../data/acceso-local.txt',import.meta.url),'utf8')).trim();
  await request('POST','login',{username:process.env.ADMIN_USER || 'admin',password});
  const initial = await request('GET','state'); assert.equal(initial.mode,'cloud');
  const baseline = initial.data;
  const cat = await create('categorias',{nombre:stamp});
  await request('PUT',`categorias/${cat.id}`,{nombre:stamp+' editada'});
  const prov = await create('proveedores',{nombre:stamp,contacto:'prueba@example.com'});
  await request('PUT',`proveedores/${prov.id}`,{nombre:stamp,contacto:'editado@example.com'});
  const client = await create('clientes',{nombre:stamp,telefono:'6560000000',correo:'prueba@example.com'});
  await request('PUT',`clientes/${client.id}`,{...client,telefono:'6560000001'});
  const product = await create('productos',{codigo:stamp,nombre:'Producto temporal',categoria_id:cat.id,proveedor_id:prov.id,material:'Plata',precio:100,existencias:10});
  await request('PUT',`productos/${product.id}`,{...product,precio:110});
  let s = await state();
  assert.equal(s.categorias.find(r=>r.id===cat.id).nombre,stamp+' editada');
  assert.equal(s.proveedores.find(r=>r.id===prov.id).contacto,'editado@example.com');
  assert.equal(s.clientes.find(r=>r.id===client.id).telefono,'6560000001');
  assert.equal(s.productos.find(r=>r.id===product.id).precio,110);
  checks.push('CRUD de cuatro catalogos SQL: altas, lecturas y cambios persistidos');
  const purchaseInput = {proveedor_id:prov.id,fecha:'2026-12-06',observaciones:stamp,productos:[{producto_id:product.id,cantidad:3,precio_unitario:40}]};
  const purchase = await create('compras_proveedores',purchaseInput);
  assert.equal((await state()).productos.find(r=>r.id===product.id).existencias,13);
  await request('PUT',`compras_proveedores/${purchase.id}`,{...purchaseInput,productos:[{producto_id:product.id,cantidad:5,precio_unitario:40}]});
  s=await state();assert.equal(s.productos.find(r=>r.id===product.id).existencias,15);assert.equal(s.compras_proveedores.find(r=>r.id===purchase.id).total,200);
  checks.push('Compra MongoDB: alta y cambio actualizan stock SQL (10 -> 13 -> 15)');
  const saleInput={cliente_id:client.id,fecha:'2026-12-06',metodo_pago:'Efectivo',productos:[{producto_id:product.id,cantidad:2,precio_unitario:110}]};
  const sale=await create('ventas',saleInput);
  assert.equal((await state()).productos.find(r=>r.id===product.id).existencias,13);
  await request('PUT',`ventas/${sale.id}`,{...saleInput,productos:[{producto_id:product.id,cantidad:4,precio_unitario:110}]});
  s=await state();assert.equal(s.productos.find(r=>r.id===product.id).existencias,11);assert.equal(s.detalle_venta.find(r=>r.venta_id===sale.id).cantidad,4);
  checks.push('Venta SQL: alta y cambio de detalles ajustan inventario (15 -> 13 -> 11)');
  const orderInput={cliente_id:client.id,tipo_joya:stamp,materiales:'Plata',medidas:'45 cm',descripcion:'Temporal de verificacion',presupuesto:200,fecha_entrega:'2026-12-15',estado:'Pendiente'};
  const order=await create('pedidos_personalizados',orderInput);
  await request('PUT',`pedidos_personalizados/${order.id}`,{...orderInput,estado:'En proceso'});
  assert.equal((await state()).pedidos_personalizados.find(r=>r.id===order.id).estado,'En proceso');
  checks.push('Pedido MongoDB: alta, consulta y cambio de estado persistidos');
  await request('DELETE',`pedidos_personalizados/${order.id}`);created.splice(created.findIndex(r=>r[1]===order.id),1);
  await request('DELETE',`ventas/${sale.id}`);created.splice(created.findIndex(r=>r[1]===sale.id),1);
  s=await state();assert.equal(s.productos.find(r=>r.id===product.id).existencias,15);assert.ok(!s.detalle_venta.some(r=>r.venta_id===sale.id));
  await request('DELETE',`compras_proveedores/${purchase.id}`);created.splice(created.findIndex(r=>r[1]===purchase.id),1);
  assert.equal((await state()).productos.find(r=>r.id===product.id).existencias,10);
  checks.push('Bajas SQL y MongoDB eliminan detalles y revierten stock (11 -> 15 -> 10)');
  for(const [entity,id] of [...created].reverse()){await request('DELETE',`${entity}/${id}`);created.splice(created.findIndex(r=>r[1]===id),1);}
  s=await state();
  for(const entity of Object.keys(baseline)){
    const canonical=rows=>JSON.stringify([...rows].sort((a,b)=>a.id.localeCompare(b.id)));
    assert.equal(canonical(s[entity]),canonical(baseline[entity]),`Original data preserved: ${entity}`);
  }
  checks.push('Bajas de catalogos confirmadas; todos los registros previos permanecen intactos');
} catch(error){failure=error;console.error(error.message);}
finally {
  for(const [entity,id] of [...created].reverse())try{await request('DELETE',`${entity}/${id}`);}catch(error){console.error(`Cleanup pendiente: ${entity}/${id}: ${error.message}`);}
  const report={date:new Date().toISOString(),mode:'cloud',passed:!failure,checks,remainingTemporaryRecords:created.length};
  await writeFile(new URL('../docs/cloud-verification.json',import.meta.url),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
if(failure)process.exitCode=1;
