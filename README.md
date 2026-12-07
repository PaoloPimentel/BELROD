# BELROD — Administración de joyería

Aplicación web individual de la Unidad 3: Integración de aplicaciones y bases de datos. Interfaz HTML, CSS y JavaScript con identidad vino y crema. Servidor HTTP de Node.js 22, PostgreSQL alojado en Supabase y MongoDB Atlas.

## Estado verificable

- Interfaz y lógica de CRUD implementadas; 7 pruebas de dominio aprobadas.
- Conectores `pg` y `mongodb` instalados.
- Base `belrod` creada en Atlas con `pedidos_personalizados` y `compras_proveedores`.
- Conexiones reales verificadas con TLS. La laptop ejecuta `DATA_MODE=cloud` y guarda en los dos servicios.
- Proyecto BELROD creado en Supabase con las seis tablas funcionales y la tabla técnica; verificado en Table Editor.
- Repositorio privado: https://github.com/PaoloPimentel/BELROD . Aplicación alojada localmente en http://127.0.0.1:3001; las bases están en la nube. No hay un despliegue público de la aplicación.
- CRUD real verificado mediante la API: catálogos, ventas y detalles en SQL; compras y pedidos en MongoDB. Resultado reproducible en `docs/cloud-verification.json`.

## Inicio local

Requisitos: Node.js 22 o posterior. Abre esta carpeta completa en VS Code.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

La copia de `.env.example` se hace solo si todavía no existe `.env`. No sobreescribas tus credenciales al reiniciar. La URL por defecto es http://127.0.0.1:3000. En esta laptop se utiliza http://127.0.0.1:3001 porque el otro puerto estaba ocupado; `iniciar-belrod.cmd` establece ese puerto.

El usuario inicial es `admin`. Sin `ADMIN_PASSWORD`, el servidor genera una contraseña local en `data/acceso-local.txt`. Ese archivo es privado, queda fuera de Git y no se incluye en el documento. La sesión dura 8 horas; un reinicio cierra las sesiones.

## Conexión real

1. Crear un proyecto exclusivo BELROD en Supabase, con contraseña propia. No sobrescribir proyectos anteriores.
2. Copiar de **Connect → Session pooler** la cadena PostgreSQL del puerto 5432 a `SUPABASE_DATABASE_URL` en `.env`. Reemplazar el marcador de contraseña y codificar caracteres especiales en la URL.
3. En Atlas, usar un usuario autorizado para la base `belrod`. Copiar su URI SRV con credenciales a `MONGODB_URI`, y establecer `MONGODB_DATABASE=belrod`. Permitir únicamente la IP de la laptop en Network Access cuando se autorice; no abrir todas las IP.
4. Si Supabase requiere su certificado raíz, descargarlo desde su panel y poner su ruta en `SUPABASE_CA_FILE`. La aplicación verifica los certificados TLS.
5. Con los dos secretos configurados, ejecutar:

```powershell
npm run db:init
npm run diagnose
```

6. Establecer `DATA_MODE=cloud` y reiniciar. La cabecera debe mostrar **Supabase + MongoDB**; el aviso de demostración desaparece. En nube no se insertan ejemplos automáticamente.
7. Crear registros desde la interfaz y comprobarlos en ambos paneles; cerrar y abrir la aplicación para demostrar persistencia.

Problemas corregidos durante la instalación: el error de autenticación 8000 de Atlas se resolvió ingresando la contraseña del usuario de base de datos `belrod_app`; el bloqueo de red se corrigió autorizando únicamente la IP actual de la laptop; la validación TLS de PostgreSQL se resolvió usando el certificado raíz oficial de Supabase. No fue necesario conceder permisos de administrador a MongoDB: `readWrite` sobre `belrod` permite el CRUD requerido. Si cambia la conexión de Internet, revisa la IP autorizada en Atlas.

`npm run setup` es una utilidad de esta laptop que utiliza un perfil privado excluido de Git. En otra computadora configura `.env` con los pasos anteriores.

## Datos y relaciones

| Servicio | Entidades |
|---|---|
| Supabase | `categorias`, `proveedores`, `clientes`, `productos`, `ventas`, `detalle_venta` |
| MongoDB Atlas | `pedidos_personalizados`, `compras_proveedores` |

Supabase también contiene `integracion_pendientes`, una tabla técnica de sincronización. Las compras incluyen un arreglo de productos en un solo documento. Los pedidos incluyen cliente, tipo de joya, materiales, medidas, descripción, presupuesto, entrega y estado; no tienen campos de piedras ni texto de grabado.

Un producto pertenece a una categoría y un proveedor. Una venta tiene varios detalles; cada detalle apunta a un producto. Los documentos de Mongo guardan UUID de clientes, proveedores y productos de Supabase. Los expedientes de cliente, proveedor y producto combinan ambas fuentes en el servidor.

## Operaciones e inventario

Todos los módulos tienen altas, consultas, cambios y bajas desde la interfaz. `detalle_venta` se administra dentro de la venta: agregar un renglón crea el detalle; editarlo cambia sus datos; quitarlo lo elimina; Ver muestra sus valores. Guardar la venta confirma todos sus detalles e inventario juntos.

- Compra: suma cantidades; modificación: aplica la diferencia; eliminación: revierte la entrada.
- Venta: resta cantidades; modificación: aplica la diferencia; eliminación: devuelve las piezas.
- No se permiten existencias negativas ni borrar catálogos con relaciones.
- El total se calcula en el servidor. Se validan fechas, cantidades enteras, precios, duplicados y referencias.
- Los ajustes manuales de existencias se permiten para inventario inicial o conteo físico.

Las escrituras de la aplicación en nube se serializan con un bloqueo asesor en PostgreSQL. El inventario SQL y el evento pendiente de Mongo se confirman en una transacción. Después, el evento se aplica a Mongo mediante reemplazos por ID o eliminaciones idempotentes. Una interrupción posterior devuelve estado HTTP 202, sin pedir registrar la compra otra vez. La siguiente lectura reintenta los pendientes. No es una transacción distribuida instantánea; no editar directamente las bases mientras se usa la aplicación.

## Seguridad

Las claves y cadenas viven únicamente en `.env`, nunca en JavaScript del navegador. Consultas parametrizadas, validación del servidor, cookies HttpOnly y SameSite, comprobación de origen, límite de intentos de acceso y cabeceras de seguridad. En nube las tablas tienen RLS y el acceso desde los roles públicos de la API está revocado: el servidor usa PostgreSQL privado.

La cuenta administrativa local es para una entrega individual. Antes de desplegar: configurar contraseña fuerte, `SESSION_SECRET` de 32+ caracteres, `NODE_ENV=production`, `DATA_MODE=cloud` y `HOST=0.0.0.0`, además de HTTPS. Las sesiones están en memoria, por lo que esta versión requiere una sola instancia de servidor. La lectura completa de catálogos es apropiada para un proyecto escolar; un sistema comercial necesitaría paginación y permisos por usuario.

## Validación

```powershell
npm test
npm run check
npm run diagnose
```

Las siete pruebas de dominio verifican creación, modificación y eliminación de compras y ventas, reversión de stock, referencias, validaciones, pedidos y escrituras concurrentes con persistencia local.

Con la aplicación iniciada en modo cloud, `npm run test:cloud` prueba la API con registros temporales propios. Verifica el CRUD de todos los módulos, los detalles anidados de venta, cambios de stock entre servicios y conservación de los datos previos; elimina únicamente lo que creó y escribe `docs/cloud-verification.json`. La ejecución registrada aprobó todos los controles y dejó cero registros temporales.

La demostración conservada parte de 12 anillos, registra una compra de 3 a $400 y una venta de 2 a $850: stock final 13, compra $1,200 y venta $1,700. Un pedido de collar de $1,200 aparece en estado «En proceso». Son datos ficticios creados desde la interfaz y visibles en los paneles de los dos servicios. El documento `docs/BELROD_Reporte_Final.docx` contiene las capturas.

## GitHub y publicación

No subir `.env`, `data/`, `.doc-tools/`, `.npm-cache/` ni `node_modules/`. `.gitignore` los excluye. Sí subir el código, `package.json`, `package-lock.json`, scripts de bases, pruebas, README y documento técnico sin secretos.

Esta aplicación necesita un servicio que ejecute Node.js y tenga salida a PostgreSQL y MongoDB; alojar únicamente HTML en GitHub Pages no ejecuta el servidor. Para ejecutar localmente no se requiere contratar hosting.

## Documentación oficial

- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://node-postgres.com/features/ssl
- https://www.mongodb.com/docs/drivers/node/current/crud/

