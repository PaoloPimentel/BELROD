-- BELROD. Ejecutar en un proyecto nuevo de Supabase con SQL Editor.
begin;
create table if not exists categorias(id uuid primary key,nombre text not null,creado_en timestamptz not null default now());
create table if not exists proveedores(id uuid primary key,nombre text not null,contacto text not null,creado_en timestamptz not null default now());
create table if not exists clientes(id uuid primary key,nombre text not null,telefono text not null default '',correo text not null default '',creado_en timestamptz not null default now());
create table if not exists productos(id uuid primary key,codigo text not null unique,nombre text not null,categoria_id uuid not null references categorias(id),proveedor_id uuid not null references proveedores(id),material text not null,precio numeric(14,2) not null check(precio>=0),existencias integer not null check(existencias>=0),creado_en timestamptz not null default now());
create table if not exists ventas(id uuid primary key,cliente_id uuid references clientes(id),fecha date not null,metodo_pago text not null check(metodo_pago in ('Efectivo','Tarjeta','Transferencia')),total numeric(16,2) not null check(total>=0),creado_en timestamptz not null default now());
create table if not exists detalle_venta(id uuid primary key,venta_id uuid not null references ventas(id) on delete cascade,producto_id uuid not null references productos(id),cantidad integer not null check(cantidad>0),precio_unitario numeric(14,2) not null check(precio_unitario>=0),creado_en timestamptz not null default now(),unique(venta_id,producto_id));
-- Tabla técnica outbox: cambios pendientes de entrega a MongoDB.
create table if not exists integracion_pendientes(id bigint generated always as identity primary key,coleccion text not null check(coleccion in ('pedidos_personalizados','compras_proveedores')),documento_id uuid not null,documento jsonb,creado_en timestamptz not null default now());
create index if not exists productos_categoria_idx on productos(categoria_id);
create index if not exists productos_proveedor_idx on productos(proveedor_id);
create index if not exists ventas_cliente_idx on ventas(cliente_id);
create index if not exists detalle_venta_producto_idx on detalle_venta(producto_id);
alter table categorias enable row level security;
alter table proveedores enable row level security;
alter table clientes enable row level security;
alter table productos enable row level security;
alter table ventas enable row level security;
alter table detalle_venta enable row level security;
alter table integracion_pendientes enable row level security;
-- Acceso exclusivamente desde el servidor, con credencial PostgreSQL privada.
revoke all on categorias,proveedores,clientes,productos,ventas,detalle_venta,integracion_pendientes from anon,authenticated;
commit;
