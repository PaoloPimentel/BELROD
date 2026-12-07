"""Construye el documento técnico con OOXML nativo y figuras precisas.
Usa Pillow solo para el diagrama; no modifica capturas de pantalla.
"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from html import escape
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'.doc-tools'))
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parent
WINE='#98243c'; INK='#30262a'; CREAM='#fffdf3'
font=ImageFont.truetype('C:/Windows/Fonts/times.ttf',30)
bold=ImageFont.truetype('C:/Windows/Fonts/timesbd.ttf',34)
small=ImageFont.truetype('C:/Windows/Fonts/times.ttf',24)
im=Image.new('RGB',(1400,660),'white'); draw=ImageDraw.Draw(im)
def box(bounds,title,lines,fill=CREAM):
 draw.rounded_rectangle(bounds,radius=15,fill=fill,outline=WINE,width=3)
 x0,y0,x1,y1=bounds;cx=(x0+x1)/2
 draw.text((cx,y0+22),title,font=bold,fill=WINE,anchor='mt')
 for i,line in enumerate(lines):draw.text((cx,y0+75+i*36),line,font=font,fill=INK,anchor='mt')
def arrow(a,b):
 draw.line([a,b],fill=WINE,width=4)
 x,y=b
 if b[1]>a[1]:draw.polygon([(x,y),(x-10,y-16),(x+10,y-16)],fill=WINE)
 else:draw.polygon([(x,y),(x-10,y+16),(x+10,y+16)],fill=WINE)
box((395,15,1005,145),'Interfaz BELROD',['HTML, CSS y JavaScript'])
arrow((700,145),(700,225));draw.text((720,177),'HTTP local / HTTPS al publicar',font=small,fill=INK)
box((350,225,1050,365),'Servidor Node.js',['Sesión, validación, CRUD e inventario'])
draw.line([(700,365),(700,410),(350,410)],fill=WINE,width=4);arrow((350,410),(350,465))
draw.line([(700,410),(1050,410)],fill=WINE,width=4);arrow((1050,410),(1050,465))
draw.text((285,423),'PostgreSQL con TLS',font=small,fill=INK,anchor='mt')
draw.text((1050,423),'Driver MongoDB con TLS',font=small,fill=INK,anchor='mt')
box((30,465,670,640),'Supabase',['Catálogos, productos y ventas','Inventario y eventos pendientes'])
box((730,465,1370,640),'MongoDB Atlas',['Compras a proveedores','Pedidos personalizados'])
im.save(ROOT/'arquitectura.png')

NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
parts=[]; relationships=[]; media=[]; image_id=0
def run(text,bold=False,size=None,color=None):
 props=('<w:b/>' if bold else '')+(f'<w:sz w:val="{size}"/>' if size else '')+(f'<w:color w:val="{color}"/>' if color else '')
 return f'<w:r><w:rPr>{props}</w:rPr><w:t xml:space="preserve">{escape(str(text))}</w:t></w:r>'
def p(text='',style='Normal',bold=False):
 parts.append(f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr>{run(text,bold)}</w:p>')
def h(text):p(text,'Heading1')
def page():parts.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
def table(headers,rows,widths=None):
 widths=widths or [9360//len(headers)]*len(headers)
 xml='<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+''.join(f'<w:{s} w:val="single" w:sz="4" w:color="D9D9D9"/>' for s in ['top','left','bottom','right','insideH','insideV'])+'</w:tblBorders><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>'
 xml+='<w:tblGrid>'+''.join(f'<w:gridCol w:w="{w}"/>' for w in widths)+'</w:tblGrid>'
 for i,row in enumerate([headers]+rows):
  xml+='<w:tr><w:trPr><w:cantSplit/>'+('<w:tblHeader/>' if i==0 else '')+'</w:trPr>'
  for text,width in zip(row,widths):
   xml+=f'<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/><w:shd w:fill="{("98243C" if i==0 else "F8F5EE" if i%2 else "FFFFFF")}"/><w:vAlign w:val="top"/></w:tcPr>'
   for line in str(text).split('\n'):xml+='<w:p><w:pPr><w:pStyle w:val="TableText"/></w:pPr>'+run(line,i==0,21,'FFFFFF' if i==0 else None)+'</w:p>'
   xml+='</w:tc>'
  xml+='</w:tr>'
 parts.append(xml+'</w:tbl>');p('','Caption')
def picture(file,caption,width=6.5):
 global image_id
 path=ROOT/file
 if not path.exists():p('Evidencia pendiente: '+caption);return
 image_id+=1;rid='img'+str(image_id);name=path.name
 with Image.open(path) as image:iw,ih=image.size
 cx=int(width*914400);cy=int(cx*ih/iw)
 relationships.append((rid,'image','media/'+name));media.append(path)
 parts.append(f'''<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/><wp:docPr id="{image_id}" name="{escape(name)}" descr="{escape(caption)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="{escape(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>''')
 p(caption,'Caption')
def hyperlink(label,url):
 rid='link'+str(len(relationships)+1);relationships.append((rid,'hyperlink',url))
 parts.append(f'<w:p><w:hyperlink r:id="{rid}">{run(label,color="98243C")}</w:hyperlink></w:p>')

p('BELROD','Title')
p('Sistema de administración de joyería','Subtitle')
p('Documento técnico de integración, Unidad 3','Subtitle')
p('Desarrollo de Software Multiplataforma. Proyecto individual')
p('Estudiante: Paolo Pimentel. Fecha de revisión: 6 de diciembre de 2026')
h('1. Descripción y problema')
p('BELROD reúne el inventario de joyas, los clientes, los proveedores, las ventas, las compras y los pedidos personalizados. Su interfaz usa vino y crema, de acuerdo con la identidad proporcionada de la marca.')
p('El sistema atiende la dificultad de llevar por separado las existencias y los movimientos de una joyería. Una compra agrega piezas al inventario y una venta las descuenta; modificar o eliminar esas operaciones aplica el ajuste correspondiente. Los expedientes reúnen información relacionada para consultarla desde la misma pantalla.')
h('Alcance y estado verificado')
table(['Componente','Estado'],[
 ['Interfaz y CRUD','Implementados y probados con las dos bases de datos reales.'],
 ['MongoDB Atlas','Base belrod con dos colecciones y documentos registrados desde la aplicación.'],
 ['Supabase','Proyecto BELROD con seis tablas funcionales, sus registros y una tabla técnica de sincronización.'],
 ['Conexión real','Conexiones TLS verificadas. CRUD de altas, consultas, cambios y bajas probado en ambas bases.'],
 ['GitHub y despliegue','Repositorio privado PaoloPimentel/BELROD. Aplicación ejecutada localmente; las dos bases están en la nube.']
],[2400,6960])
p('Las evidencias muestran datos ficticios registrados desde la interfaz en modo cloud. La aplicación se ejecuta localmente conforme al alcance acordado; no tiene una URL pública de despliegue.','Caption')

page();h('2. Arquitectura de la aplicación')
picture('arquitectura.png','Figura 1. Arquitectura implementada: servidor local y las dos bases en la nube.')
p('El navegador solicita datos al servidor de Node.js mediante rutas HTTP. El servidor verifica la sesión, valida los formularios y decide qué repositorio debe atender cada operación. Las credenciales permanecen en el servidor; no se incorporan a los archivos de la interfaz.')
table(['Capa','Tecnologías y responsabilidad'],[
 ['Presentación','HTML, CSS y JavaScript; formularios, búsqueda, tablas, ventanas de edición y expedientes.'],
 ['Aplicación','Node.js 22 y módulo HTTP nativo; sesiones, rutas, validación, inventario y manejo de errores.'],
 ['Datos relacionales','PostgreSQL de Supabase mediante pg; claves foráneas, transacciones y consultas parametrizadas.'],
 ['Datos documentales','MongoDB Atlas mediante el driver oficial mongodb; documentos con arreglos de productos y pedidos de configuración variable.'],
 ['Verificación','node:test para reglas de negocio, persistencia y escrituras concurrentes; comprobación adicional desde el navegador.']
],[2300,7060])
p('La ejecución verificada usa DATA_MODE=cloud y recupera información de los dos servicios. El modo demo utiliza un archivo JSON independiente para pruebas sin conexión; las capturas incluidas corresponden al modo cloud.')

page();h('3. Diseño de Supabase')
p('Se definieron seis tablas funcionales. Todas usan id UUID como clave primaria y creado_en TIMESTAMPTZ como fecha de creación. El archivo database/supabase.sql contiene la estructura, restricciones, índices y políticas.')
table(['Tabla','Campos principales y tipos'],[
 ['categorias','nombre TEXT NOT NULL.'],
 ['proveedores','nombre TEXT NOT NULL; contacto TEXT NOT NULL. No contiene compras ni detalles de compra.'],
 ['clientes','nombre TEXT NOT NULL; telefono TEXT; correo TEXT.'],
 ['productos','codigo TEXT UNIQUE; nombre TEXT; categoria_id UUID (FK); proveedor_id UUID (FK); material TEXT; precio NUMERIC(14,2); existencias INTEGER.'],
 ['ventas','cliente_id UUID (FK, opcional para público general); fecha DATE; metodo_pago TEXT; total NUMERIC(16,2).'],
 ['detalle_venta','venta_id UUID (FK); producto_id UUID (FK); cantidad INTEGER; precio_unitario NUMERIC(14,2). Una fila por producto dentro de la venta.']
],[2200,7160])
h('Relaciones y restricciones')
table(['Relación','Regla'],[
 ['Categoría a productos','Una categoría clasifica varios productos.'],
 ['Proveedor a productos','Un proveedor puede suministrar varias piezas.'],
 ['Cliente a ventas','Un cliente puede tener varias ventas; se admite público general.'],
 ['Venta a detalles','Una venta tiene uno o más productos; eliminarla elimina sus detalles y devuelve existencias desde la lógica de la aplicación.'],
 ['Producto a detalles','Un producto puede aparecer en varias ventas. No se elimina mientras tenga referencias.']
],[3000,6360])
p('Los precios y existencias deben ser no negativos, las cantidades positivas y los códigos de producto únicos. La tabla técnica integracion_pendientes guarda la colección, el ID y el documento pendiente de sincronizar con MongoDB; no sustituye las dos colecciones funcionales.')

page();h('4. Diseño de MongoDB Atlas')
p('La base belrod contiene dos colecciones. Cada documento utiliza un UUID de texto como _id e id, y creado_en como fecha ISO. Los UUID relacionados con Supabase se validan desde el servidor antes de guardar.')
table(['pedidos_personalizados','Tipo y significado'],[
 ['cliente_id','String UUID del cliente de Supabase.'],
 ['tipo_joya y materiales','String; tipo de pieza y materiales solicitados.'],
 ['medidas y descripcion','String; talla o longitud y detalles adicionales del diseño.'],
 ['presupuesto','Number; importe monetario expresado en MXN, redondeado a dos decimales en la aplicación.'],
 ['fecha_entrega','String con formato AAAA-MM-DD.'],
 ['estado','Pendiente, En proceso, Terminado o Entregado.']
],[3400,5960])
p('No se incluyen piedras ni texto del grabado como campos del pedido, conforme al alcance acordado. No existe módulo de reparaciones.')
table(['compras_proveedores','Tipo y significado'],[
 ['proveedor_id','String UUID del proveedor de Supabase.'],
 ['fecha','String con formato AAAA-MM-DD.'],
 ['productos','Array de objetos: producto_id (String UUID), cantidad (Integer) y precio_unitario (Number, costo de compra).'],
 ['total','Number calculado en el servidor con los productos de la compra.'],
 ['observaciones','String opcional con notas de la operación.']
],[3400,5960])
p('MongoDB permite conservar los productos de una compra como un arreglo dentro del mismo documento. En los pedidos, las medidas y descripciones pueden variar por tipo de joya. Supabase conserva catálogos y movimientos de venta que requieren relaciones y restricciones explícitas.')
h('Integración visible')
p('El expediente del cliente combina datos y ventas de Supabase con pedidos de MongoDB. El expediente del proveedor reúne su contacto y productos de Supabase con las compras almacenadas en MongoDB. El expediente de cada producto muestra sus datos SQL y sus compras documentales.')

page();h('5. Conexión, seguridad y consistencia')
p('Supabase se conecta mediante la cadena de PostgreSQL del Session pooler y el paquete pg. Atlas utiliza MongoClient con una URI mongodb+srv://. La implementación habilita TLS y valida el certificado de PostgreSQL; si se necesita, puede configurarse el certificado raíz del proyecto en SUPABASE_CA_FILE.')
table(['Variable privada','Uso'],[
 ['SUPABASE_DATABASE_URL','Cadena de PostgreSQL con usuario, contraseña, host, puerto y base.'],
 ['MONGODB_URI','Cadena privada del usuario autorizado para conectarse a Atlas.'],
 ['MONGODB_DATABASE','Nombre de la base, belrod.'],
 ['DATA_MODE','demo para pruebas locales; cloud para usar los dos servicios.'],
 ['ADMIN_USER y ADMIN_PASSWORD','Acceso al panel administrativo.'],
 ['SESSION_SECRET','Valor privado para proteger la configuración de acceso.']
],[3900,5460])
p('Las variables se guardan en .env. Ese archivo, los datos locales, las contraseñas generadas y node_modules se excluyen de Git mediante .gitignore. Las tablas SQL habilitan RLS y revocan el acceso desde los roles públicos de la API; el servidor utiliza la conexión privada.')
p('El panel usa cookies HttpOnly y SameSite, validación de origen, límite de intentos de acceso, validaciones del servidor y cabeceras de seguridad. Las sesiones duran ocho horas, permanecen en memoria y se invalidan al reiniciar; esta versión está diseñada para una sola instancia administrativa.')
h('Inventario entre dos servicios')
p('Una compra confirma en PostgreSQL el ajuste de inventario y un evento pendiente en la misma transacción. Después se aplica el documento en MongoDB usando su ID. Si Atlas falla tras confirmar SQL, el servidor devuelve 202 y reintenta el evento en una lectura posterior. El usuario no debe volver a registrar la compra. Este mecanismo ofrece recuperación eventual; no es una transacción distribuida instantánea.')
p('Las ventas y sus detalles se confirman de forma transaccional. Al editar compras o ventas se aplica la diferencia de cantidades. Se rechazan cambios que dejarían existencias negativas y bajas de catálogos que todavía tienen referencias.')

page();h('6. CRUD y validación')
table(['Interfaz','Operaciones disponibles'],[
 ['Categorías, proveedores, clientes y productos','Agregar, consultar, buscar, editar y eliminar. Se protegen relaciones existentes.'],
 ['Ventas y detalle_venta','Crear una venta y sus renglones; ver detalle; editar cantidades o precios; agregar o quitar productos; eliminar la venta y restituir stock.'],
 ['Compras a proveedores','Crear, consultar, editar y eliminar documentos; ajuste de existencias en el catálogo SQL.'],
 ['Pedidos personalizados','Crear, consultar, editar diseño o estado y eliminar. El cliente pertenece al catálogo SQL.']
],[3000,6360])
h('Pruebas ejecutadas')
p('npm test aprobó siete pruebas sobre ventas, compras, reversión de stock, referencias, validaciones y escrituras concurrentes. npm run check aprobó la sintaxis. La prueba npm run test:cloud verificó altas, consultas, cambios y bajas mediante la API conectada a Supabase y Atlas, incluidos los detalles de venta y los ajustes de inventario.')
p('El resultado docs/cloud-verification.json confirma passed=true, cero registros temporales restantes y conservación de los registros previos. Las comprobaciones se realizaron con una instancia local conectada a la nube; no incluyen simulación de interrupciones de red ni auditoría de seguridad.')
h('Demostración conservada')
table(['Movimiento','Resultado verificado'],[
 ['Inventario inicial','12 piezas del Anillo Aurora, código BL-001.'],
 ['Compra en MongoDB','3 piezas a $400 MXN; total $1,200 MXN. Stock SQL: 15.'],
 ['Venta en Supabase','2 piezas a $850 MXN; total $1,700 MXN. Stock final: 13.'],
 ['Pedido personalizado','Collar de plata de 45 cm, presupuesto $1,200 MXN; estado actualizado de Pendiente a En proceso.']
],[3000,6360])

page();h('7. Aplicación conectada')
picture('09_dashboard.jpg','Figura 2. Panel BELROD en modo Supabase + MongoDB: ventas por $1,700 MXN y 13 piezas en inventario.')
p('Los movimientos se realizaron desde los formularios de BELROD. Los datos del panel provienen del servidor, que consulta ambas bases remotas. Los contactos de las evidencias son ficticios y utilizan el dominio example.com.')
picture('08_integracion.jpg','Figura 3. Expediente del cliente: venta de Supabase y pedido personalizado de MongoDB en una sola ventana.')

page();h('8. Evidencias de Supabase')
picture('06_supa_producto.jpg','Figura 4. Table Editor del proyecto BELROD: seis tablas funcionales y registro BL-001, Anillo Aurora.')
picture('10_supa_stock.jpg','Figura 5. Consulta directa en Supabase: precio $850 MXN y 13 existencias después de compra y venta.')
p('El producto conserva las claves de su categoría y proveedor. Los seis módulos SQL tienen registros creados desde la aplicación; la venta genera automáticamente su detalle.')

page();h('9. Registros SQL y persistencia')
picture('11_supa_conteos.jpg','Figura 6. Consulta de las seis tablas funcionales en Supabase; cada tabla contiene un registro de la demostración.')
p('Las consultas se ejecutaron directamente en el panel de Supabase después de guardar las operaciones desde BELROD. Así se comprueba que los registros se almacenaron en la base remota, además de aparecer en la interfaz.')
h('Cómo repetir la demostración')
p('Iniciar BELROD con iniciar-belrod.cmd y entrar con la cuenta administrativa local. Crear una categoría, un proveedor, un cliente y un producto; registrar una compra y una venta; consultar el inventario y el expediente del cliente. Abrir los paneles de Supabase y Atlas para localizar los mismos registros. Editar y eliminar únicamente registros de prueba sin relaciones pendientes.')
p('Para repetir la comprobación automatizada, mantener la aplicación iniciada en modo cloud y ejecutar npm run test:cloud. El script crea identificadores temporales propios, verifica la lectura posterior a cada cambio y retira solo los registros que generó.')

page();h('10. Compra almacenada en MongoDB Atlas')
picture('05_atlas_compra.jpg','Figura 7. Documento real de compras_proveedores: tres piezas a $400 MXN, total $1,200 MXN y referencias UUID a Supabase.')
p('El proveedor de esta compra es 3797d21a-d1cd-4ffa-9e1a-264f3e87b7a1. El producto es 13f7fb16-11af-4ce4-90a6-a52ff50c31a5, correspondiente al Anillo Aurora de la figura 4. El documento conserva el arreglo de productos y la observación ingresada desde la aplicación.')
p('Al registrar esta compra, BELROD incrementó las existencias en PostgreSQL y creó el documento en MongoDB. La venta posterior descontó dos piezas; por eso el valor final SQL es 13.')

page();h('11. Pedido almacenado en MongoDB Atlas')
picture('07_atlas_pedido.jpg','Figura 8. Documento real de pedidos_personalizados: collar de plata, presupuesto $1,200 MXN y estado En proceso.')
p('El cliente relacionado es 0ab3d142-565f-438e-a7f9-a9b1525884e3, guardado en Supabase. La aplicación usa ese UUID para reunir la venta y el pedido en el expediente de la figura 3. El cambio de estado se realizó en BELROD y se comprobó en Atlas.')
h('Conclusión')
p('BELROD permite administrar una joyería mediante una interfaz gráfica y realizar CRUD sobre datos SQL y NoSQL. Supabase mantiene catálogos, inventario y ventas; MongoDB almacena compras con productos anidados y pedidos personalizados. La integración se comprueba en los expedientes y en el ajuste de inventario de las compras.')
p('La aplicación funciona localmente con ambas bases alojadas en la nube. La publicación pública del servidor queda fuera del alcance local acordado y no se presenta como realizada.')

page();h('12. Ejecución, código y referencias')
hyperlink('Aplicación local: http://127.0.0.1:3001','http://127.0.0.1:3001')
hyperlink('Repositorio privado: https://github.com/PaoloPimentel/BELROD','https://github.com/PaoloPimentel/BELROD')
p('El repositorio privado requiere iniciar sesión con una cuenta autorizada. Para que el docente lo revise se debe conceder acceso al repositorio desde GitHub. Las contraseñas, .env y archivos de acceso local están excluidos.')
h('Preparación en otra computadora')
p('Instalar Node.js 22 o posterior, clonar el repositorio y ejecutar npm install. Copiar .env.example a .env solo si el archivo no existe. Completar las cadenas privadas de PostgreSQL y MongoDB; configurar DATA_MODE=cloud y SUPABASE_CA_FILE=database/certs/supabase-ca.crt. En Atlas debe autorizarse la IP de la computadora que ejecutará el servidor.')
p('Ejecutar npm run db:init y npm run diagnose. Iniciar con npm start o iniciar-belrod.cmd. La cuenta inicial es admin; cuando no se configura ADMIN_PASSWORD, la contraseña local se genera en data/acceso-local.txt y no se publica. Reiniciar el servidor invalida las sesiones abiertas.')
h('Referencias técnicas')
hyperlink('Supabase. Conexión a PostgreSQL.','https://supabase.com/docs/guides/database/connecting-to-postgres')
hyperlink('node-postgres. Conexiones TLS/SSL.','https://node-postgres.com/features/ssl')
hyperlink('MongoDB. Driver Node.js y operaciones CRUD.','https://www.mongodb.com/docs/drivers/node/current/crud/')
p('Las referencias respaldan los métodos de conexión y los drivers. Las decisiones de diseño, los resultados y las evidencias corresponden a la implementación de BELROD.')

styles=f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="{NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="24"/><w:lang w:val="es-MX"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/><w:widowControl/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="0" w:after="100"/><w:keepNext/></w:pPr><w:rPr><w:sz w:val="38"/><w:color w:val="98243C"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:sz w:val="27"/><w:color w:val="65565B"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="30" w:line="230" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="21"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="Caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="110" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:i/><w:sz w:val="20"/><w:color w:val="65565B"/></w:rPr></w:style></w:styles>'''
section='<w:sectPr><w:headerReference w:type="default" r:id="header"/><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1200" w:right="1440" w:bottom="1200" w:left="1440" w:header="600" w:footer="600"/></w:sectPr>'
document=f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="{NS}" xmlns:r="{REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>{''.join(parts)}{section}</w:body></w:document>'''
rels=f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="styles" Type="{REL}/styles" Target="styles.xml"/><Relationship Id="header" Type="{REL}/header" Target="header1.xml"/><Relationship Id="footer" Type="{REL}/footer" Target="footer1.xml"/>'
for rid,typ,target in relationships:rels+=f'<Relationship Id="{rid}" Type="{REL}/{typ}" Target="{escape(target,quote=True)}"'+(' TargetMode="External"' if typ=='hyperlink' else '')+'/>'
rels+='</Relationships>'
header=f'<w:hdr xmlns:w="{NS}"><w:p><w:pPr><w:jc w:val="right"/></w:pPr>{run("BELROD · DOCUMENTACIÓN TÉCNICA",size=18,color="98243C")}</w:p></w:hdr>'
footer=f'<w:ftr xmlns:w="{NS}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>{run("Página ",size=20)}<w:fldSimple w:instr="PAGE"/></w:p></w:ftr>'
types='''<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'''
out=ROOT/'BELROD_Reporte_Final.docx'
with ZipFile(out,'w',ZIP_DEFLATED) as z:
 for name,content in {'[Content_Types].xml':types,'_rels/.rels':f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="doc" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':document,'word/styles.xml':styles,'word/_rels/document.xml.rels':rels,'word/header1.xml':header,'word/footer1.xml':footer}.items():z.writestr(name,content)
 for path in media:z.write(path,'word/media/'+path.name)
print(out)
