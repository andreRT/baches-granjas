# Publicación con almacenamiento de imágenes en la nube

Configuración preparada el 29 de noviembre de 2026. La aplicación conserva React, Node, MySQL y el motor de DBSCAN de Python. React y la API se sirven desde la misma dirección HTTPS para mantener el inicio de sesión mediante cookies.

## Servicios

| Componente | Servicio | Plan y límites relevantes |
| --- | --- | --- |
| Aplicación | Render, Web Service con Docker | Free: se suspende después de 15 minutos sin visitas y el primer acceso puede tardar aproximadamente un minuto. El análisis en segundo plano se pausa durante esa suspensión. |
| Base de datos | Clever Cloud, complemento MySQL | DEV gratuito para pruebas; capacidad y conexiones reducidas, sin respaldo administrado ni garantía de disponibilidad. Confirmar que se selecciona DEV antes de crear el complemento. |
| Fotografías | Cloudinary Image & Video API | Free: 25 créditos mensuales compartidos entre almacenamiento, transformaciones y transferencia. Las fotos se suben como `authenticated`. |

Fuentes: [Render Free](https://render.com/docs/free), [MySQL de Clever Cloud](https://www.clever.cloud/developers/doc/deploy/databases/mysql/), [planes de Cloudinary](https://cloudinary.com/pricing). Aiven retiró su plan gratuito de MySQL; no se utiliza como opción gratuita. Como alternativa, [TiDB Starter](https://docs.pingcap.com/tidbcloud/select-cluster-tier/) ofrece una cuota gratuita compatible con el protocolo MySQL; TiDB es un motor distinto y requiere verificar el flujo antes de cambiarlo.

## 1. Cloudinary

Crear una cuenta gratuita de Image & Video API. Si se preparó un entorno reclamable, completar su enlace de reclamación y verificar el correo antes de migrar fotos o publicar. Sin reclamarlo, ese entorno vence a las 24 horas. La reclamación conserva sus credenciales y elimina la restricción temporal de acceso por IP.

Configurar en el servidor `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` y `CLOUDINARY_CARPETA=baches-granjas`. Las claves nunca llevan prefijo `VITE_` ni se incluyen en React, Git o una captura de pantalla. La carpeta configurada se conserva después de migrar.

`ALMACENAMIENTO_FOTOGRAFIAS=cloudinary` activa las nuevas cargas a la nube. Las referencias anteriores siguen leyendo del disco local y las nuevas usan `cloudinary:nombre.webp`. La ruta `/api/fotografias/:id` conserva la autorización por ciudadano, alcaldía e ingeniero; el servidor recupera la imagen mediante una URL firmada de corta duración y devuelve sus bytes. No se publican las URL privadas de Cloudinary en el navegador.

Para pasar las fotos de una base existente a Cloudinary sin cambiar los demás datos:

```powershell
node --env-file=.env --env-file=.env.cloudinary scripts/migrar-fotografias.js
```

El comando comprueba cada copia antes de cambiar su referencia en la base. Conserva los archivos locales y puede repetirse si se interrumpe. Solo debe ejecutarse una vez reclamada la cuenta. Para que las siguientes fotos también se guarden en la nube, cargar las mismas credenciales en el entorno de la aplicación y activar `ALMACENAMIENTO_FOTOGRAFIAS=cloudinary`.

## 2. MySQL externo y datos iniciales

Crear un complemento MySQL DEV vacío. Guardar su servidor, puerto, base, usuario y contraseña en un archivo local `.env.despliegue` ignorado por Git. Utilizar TLS con verificación del certificado: `MYSQL_SSL=true`; si el proveedor requiere una CA propia, proporcionar su PEM en `MYSQL_SSL_CA`. No utilizar `rejectUnauthorized=false`. Si el plan elegido no permite una conexión verificada, revisar otro proveedor antes de publicar.

Usar `MYSQL_LIMITE_CONEXIONES=2` para dejar margen dentro del límite de conexiones de un plan pequeño. No copiar `MYSQL_LOCAL=true` ni las rutas de Python de Windows al servidor.

Para conservar las cuentas, los reportes, el historial y las fotos actuales, crear un respaldo local y restaurarlo sobre la base remota vacía. En `.env.despliegue` deben estar las credenciales remotas y las de Cloudinary, con `ALMACENAMIENTO_FOTOGRAFIAS=cloudinary`:

```powershell
npm run respaldar
node --env-file=.env.despliegue scripts/restore.js backups/ruta-del-respaldo-creado
```

La restauración convierte las referencias de imágenes al almacenamiento configurado. Las sesiones no se copian, por lo que hay que iniciar sesión nuevamente. Los respaldos de formato 3 guardan también las imágenes de la nube; se mantiene lectura de formatos 1 y 2. No ejecutar restauraciones sobre una base con datos: el programa las rechaza.

Para empezar con una base vacía en lugar de trasladar los datos, configurar las credenciales remotas y utilizar `scripts/create-user.js` desde la computadora para crear las cuentas de personal. No hay registro público de alcaldía ni ingeniería.

## 3. Render

Conectar la cuenta de Render al repositorio `andreRT/baches-granjas`. Crear un Blueprint con `render.yaml` o un Web Service con runtime Docker, plan Free y ruta de salud `/api/salud`. El archivo `Dockerfile` compila React e incluye Node 24, Python 3 y los certificados TLS. No se usa el entorno de Python de Windows.

Completar en Render las variables MySQL y Cloudinary indicadas en `render.yaml`, usando el puerto entregado por el proveedor. `PORT` y `RENDER_EXTERNAL_URL` los proporciona Render. `CONFIAR_PROXY=1` permite identificar al cliente detrás del proxy. Si se agrega un dominio propio, configurar `ORIGEN_APLICACION` con su origen HTTPS exacto.

El despliegue no incluye `.env`, las bases locales, las fotografías del disco ni los respaldos. No se inicia SMTP: las notificaciones siguen dentro del sistema. El contenedor se ejecuta como usuario sin privilegios. La configuración rechaza el almacenamiento local en Render para impedir perder fotos al reiniciar.

## Comprobación de la publicación

- `/api/salud` responde y `/` muestra el mapa sin iniciar sesión.
- El ciudadano puede iniciar sesión y subir un reporte con foto; la imagen aparece en Cloudinary con entrega autenticada.
- Una sesión ajena no puede abrir la foto privada.
- Alcaldía puede asignar y cerrar; el ingeniero asignado puede agregar evidencia de resolución.
- El mapa y los avisos se actualizan al registrar o atender incidencias.
- Después de un reinicio del servicio siguen disponibles la base y las fotos.

La preparación del contenedor requiere validar su compilación en Linux o en Render. Las pruebas locales no sustituyen la comprobación con las credenciales reales de MySQL y el dominio publicado.

## Desarrollo en esta computadora

La dependencia de producción es Sharp 0.35.6 o posterior, con las correcciones de seguridad consultadas. Windows bloquea su biblioteca nativa en esta computadora. Solo en desarrollo local de Windows se permite usar `sharp-local`, la versión 0.34.5 previamente autorizada, si el bloqueo aparece. Esa dependencia tiene avisos conocidos y no debe exponerse como servicio público. Se omite del contenedor de producción; en producción no se permite esa alternativa y se falla si no carga la versión corregida. Las protecciones de Windows no se modifican.
