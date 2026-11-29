# Publicación con almacenamiento de imágenes en la nube

Aplicación publicada el 29 de noviembre de 2026 en **[https://baches-granjas.onrender.com/](https://baches-granjas.onrender.com/)**, con React, Node y el motor de DBSCAN de Python. El proveedor para la base en la nube es TiDB Cloud Starter, en modo compatible con MySQL; TiDB es un motor distinto y utiliza el controlador `mysql2` que ya usa el proyecto. El desarrollo local conserva su base MySQL independiente. React y la API se sirven desde la misma dirección HTTPS para mantener el inicio de sesión mediante cookies. La conexión TLS y la migración están verificadas; las 23 pruebas del flujo pasaron sobre una base TiDB temporal independiente. El servidor Linux ya compiló e inició correctamente.

La migración conservó 23 cuentas, 202 reportes, 203 fotografías y 205 entradas de historial. Las cuentas conservan sus contraseñas; las sesiones anteriores no se trasladaron. Las comprobaciones de la publicación confirmaron el panel y el mapa de calor públicos, ocho zonas de concentración, la ejecución de DBSCAN en Python, las sesiones y la entrega privada de fotografías desde Cloudinary. Las dos sesiones temporales usadas para comprobar permisos se retiraron al terminar.

## Servicios

| Componente | Servicio | Plan y límites relevantes |
| --- | --- | --- |
| Aplicación | Render, Web Service con Docker | Free: se suspende después de 15 minutos sin visitas y el primer acceso puede tardar aproximadamente un minuto. El análisis en segundo plano se pausa durante esa suspensión. |
| Base de datos | TiDB Cloud Starter, modo compatible con MySQL | Cuota gratuita por instancia elegible: 5 GiB de almacenamiento por filas, 5 GiB por columnas y 50 millones de RU mensuales. Mantener el gasto máximo en 0; al agotar la cuota se restringe el servicio. |
| Fotografías | Cloudinary Image & Video API | Free: 25 créditos mensuales compartidos entre almacenamiento, transformaciones y transferencia. Las fotos se suben como `authenticated`. |

Fuentes: [Render Free](https://render.com/docs/free), [plan y cuota gratuita de TiDB Cloud Starter](https://docs.pingcap.com/tidbcloud/select-cluster-tier/), [conexión de TiDB con mysql2](https://docs.pingcap.com/developer/dev-guide-sample-application-nodejs-mysql2/), [planes de Cloudinary](https://cloudinary.com/pricing).

## 1. Cloudinary

Crear una cuenta gratuita de Image & Video API. Si se preparó un entorno reclamable, completar su enlace de reclamación y verificar el correo antes de migrar fotos o publicar. Sin reclamarlo, ese entorno vence a las 24 horas. La reclamación conserva sus credenciales y elimina la restricción temporal de acceso por IP.

Configurar en el servidor `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` y `CLOUDINARY_CARPETA=baches-granjas`. Las claves nunca llevan prefijo `VITE_` ni se incluyen en React, Git o una captura de pantalla. La carpeta configurada se conserva después de migrar.

`ALMACENAMIENTO_FOTOGRAFIAS=cloudinary` activa las nuevas cargas a la nube. Las referencias anteriores siguen leyendo del disco local y las nuevas usan `cloudinary:nombre.webp`. La ruta `/api/fotografias/:id` conserva la autorización por ciudadano, alcaldía e ingeniero; el servidor recupera la imagen mediante una URL firmada de corta duración y devuelve sus bytes. No se publican las URL privadas de Cloudinary en el navegador.

Para pasar las fotos de una base existente a Cloudinary sin cambiar los demás datos:

```powershell
node --env-file=.env --env-file=.env.cloudinary scripts/migrar-fotografias.js
```

El comando comprueba cada copia antes de cambiar su referencia en la base. Conserva los archivos locales y puede repetirse si se interrumpe. Solo debe ejecutarse una vez reclamada la cuenta. Para que las siguientes fotos también se guarden en la nube, cargar las mismas credenciales en el entorno de la aplicación y activar `ALMACENAMIENTO_FOTOGRAFIAS=cloudinary`.

## 2. TiDB Cloud Starter y datos iniciales

Seleccionar una instancia Starter en modo compatible con MySQL y fijar su gasto máximo en 0 para permanecer dentro de la cuota gratuita. Crear una base vacía en esa instancia. En **Connect**, obtener el servidor, puerto, usuario completo con su prefijo y contraseña; guardarlos en un archivo local `.env.despliegue` ignorado por Git. La aplicación mantiene sus nombres actuales de variables:

```dotenv
MOTOR_BASE_DATOS=mysql
MYSQL_LOCAL=false
MYSQL_SERVIDOR=servidor-entregado-por-tidb
MYSQL_PUERTO=4000
MYSQL_BASE_DATOS=nombre-de-la-base-creada
MYSQL_USUARIO=usuario-completo-con-prefijo
MYSQL_CONTRASENA=contrasena-de-la-instancia
MYSQL_SSL=true
MYSQL_LIMITE_CONEXIONES=2
```

El puerto habitual de TiDB Cloud Starter es 4000; utilizar siempre el que entregue **Connect**. La conexión pública requiere TLS. El cliente MySQL de Node verifica tanto la cadena del certificado como el nombre del servidor mediante `rejectUnauthorized=true` y `verifyIdentity=true`. Para Starter, Node utiliza sus autoridades de confianza incorporadas; retirar cualquier `MYSQL_SSL_CA` de un proveedor anterior. La opción `MYSQL_SSL_CA` queda disponible para otros proveedores que entreguen una CA propia en PEM. No desactivar la verificación del certificado.

Usar `MYSQL_LIMITE_CONEXIONES=2` mantiene un grupo pequeño de conexiones. Las rutas de Python de Windows se usan únicamente en desarrollo local.

Para conservar las cuentas, los reportes, el historial y las fotos actuales, crear un respaldo local y restaurarlo sobre la base remota vacía. En `.env.despliegue` deben estar las credenciales remotas y las de Cloudinary, con `ALMACENAMIENTO_FOTOGRAFIAS=cloudinary`:

```powershell
npm run respaldar
node --env-file=.env.despliegue scripts/restore.js backups/ruta-del-respaldo-creado
```

La restauración convierte las referencias de imágenes al almacenamiento configurado. Las sesiones no se copian, por lo que hay que iniciar sesión nuevamente. Los respaldos de formato 3 guardan también las imágenes de la nube; se mantiene lectura de formatos 1 y 2. No ejecutar restauraciones sobre una base con datos: el programa las rechaza.

Para empezar con una base vacía en lugar de trasladar los datos, configurar las credenciales remotas y utilizar `scripts/create-user.js` desde la computadora para crear las cuentas de personal. No hay registro público de alcaldía ni ingeniería.

## 3. Render

Conectar la cuenta de Render al repositorio `andreRT/baches-granjas`. Crear un Blueprint con `render.yaml` o un Web Service con runtime Docker, plan Free y ruta de salud `/api/salud`. El archivo `Dockerfile` compila React e incluye Node 24, Python 3 y los certificados TLS. No se usa el entorno de Python de Windows.

Completar en Render las variables MySQL y Cloudinary indicadas en `render.yaml`. Para TiDB Starter, establecer `MYSQL_PUERTO=4000` o el puerto que indique **Connect**, reemplazando el valor 3306 si aparece en el formulario o en la plantilla. `PORT` y `RENDER_EXTERNAL_URL` los proporciona Render. `CONFIAR_PROXY=1` permite identificar al cliente detrás del proxy. Si se agrega un dominio propio, configurar `ORIGEN_APLICACION` con su origen HTTPS exacto.

El despliegue no incluye `.env`, las bases locales, las fotografías del disco ni los respaldos. No se inicia SMTP: las notificaciones siguen dentro del sistema. El contenedor se ejecuta como usuario sin privilegios. La configuración rechaza el almacenamiento local en Render para impedir perder fotos al reiniciar.

## Comprobación de la publicación

- `/api/salud` responde y `/` muestra el mapa sin iniciar sesión.
- El ciudadano puede iniciar sesión y subir un reporte con foto; la imagen aparece en Cloudinary con entrega autenticada.
- Una sesión ajena no puede abrir la foto privada.
- Alcaldía puede asignar y cerrar; el ingeniero asignado puede agregar evidencia de resolución.
- El mapa y los avisos se actualizan al registrar o atender incidencias.
- Después de un reinicio del servicio siguen disponibles la base y las fotos.

La compilación y el inicio del contenedor se comprobaron en Render. En futuras publicaciones, repetir las comprobaciones que correspondan al cambio: las pruebas locales no sustituyen la validación de la conexión real y del dominio HTTPS. Las pruebas automatizadas que eliminan registros deben ejecutarse en una base desechable separada. El servidor envía `Referrer-Policy: strict-origin-when-cross-origin` para permitir que OpenStreetMap identifique el origen al servir el mapa sin compartir las rutas privadas; consultar su [política de teselas](https://operations.osmfoundation.org/policies/tiles/).

## Desarrollo en esta computadora

La dependencia de producción es Sharp 0.35.6 o posterior, con las correcciones de seguridad consultadas. Windows bloquea su biblioteca nativa en esta computadora. Solo en desarrollo local de Windows se permite usar `sharp-local`, la versión 0.34.5 previamente autorizada, si el bloqueo aparece. Esa dependencia tiene avisos conocidos y no debe exponerse como servicio público. Se omite del contenedor de producción; en producción no se permite esa alternativa y se falla si no carga la versión corregida. Las protecciones de Windows no se modifican.
