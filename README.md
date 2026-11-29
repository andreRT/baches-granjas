# Reportes viales de Granjas México

Aplicación para reportar baches y socavones y gestionar su atención entre ciudadanía, alcaldía e ingeniería civil. Utiliza React, Node.js, Python y una base compatible con MySQL.

## Aplicación publicada

**[baches-granjas.onrender.com](https://baches-granjas.onrender.com/)**

Render ejecuta la aplicación, TiDB Cloud Starter almacena los datos y Cloudinary guarda las fotografías privadas. TiDB es un motor compatible con MySQL; el desarrollo local utiliza una base MySQL independiente. El plan gratuito de Render puede suspenderse tras un periodo de inactividad y tardar al abrir nuevamente.

El panel y el mapa se consultan sin iniciar sesión. El registro público está disponible únicamente para ciudadanos. Alcaldía e ingeniería acceden con las cuentas creadas por el responsable técnico.

## Instalación y arranque local

Abre una terminal en la **raíz del proyecto**, la carpeta que contiene `package.json`. Se requieren Node.js 24.13 o superior, Python 3.10 o superior y MySQL 8.0/8.4 o una base compatible.

Para una instalación nueva:

```powershell
npm ci
Copy-Item .env.example .env
```

Configura en `.env` las variables `MYSQL_SERVIDOR`, `MYSQL_PUERTO`, `MYSQL_BASE_DATOS`, `MYSQL_USUARIO` y `MYSQL_CONTRASENA`, apuntando a una base vacía. Configura `PYTHON_EJECUTABLE` si Python no está disponible mediante el comando habitual del sistema.

```powershell
npm run base:preparar
npm run dev
```

Abre **http://127.0.0.1:5173**. La API usa el puerto 3001. Para detener los procesos, pulsa Ctrl+C.

En Windows de 64 bits, `npm run python:preparar` instala una copia oficial de Python en `.python/`. El motor predeterminado de DBSCAN utiliza la biblioteca estándar. `analysis/requirements.txt` contiene las dependencias del motor alternativo `scikit-learn`.

Para crear una instancia MySQL local aislada en Windows, utiliza `npm run db:local:init` antes de crear `.env`. Requiere una instalación de MySQL y el puerto 3307 disponible.

## Crear cuentas de alcaldía e ingeniería

Ejecuta los siguientes pasos desde **PowerShell, en la raíz del proyecto**. La herramienta registra la cuenta directamente en la base de datos y guarda la contraseña mediante scrypt.

Para crear cuentas en la aplicación publicada, utiliza `.env.despliegue`, un archivo privado con los datos de conexión a TiDB: `MYSQL_SERVIDOR`, `MYSQL_PUERTO`, `MYSQL_BASE_DATOS`, `MYSQL_USUARIO`, `MYSQL_CONTRASENA`, `MOTOR_BASE_DATOS=mysql`, `MYSQL_LOCAL=false` y `MYSQL_SSL=true`. El puerto de la instancia actual es 4000. Este archivo se configura en la computadora del responsable técnico y está excluido de Git.

1. Captura una contraseña de entre 10 y 128 caracteres. La entrada permanece oculta:

   ```powershell
   $env:NUEVA_CONTRASENA_USUARIO = [System.Net.NetworkCredential]::new("", (Read-Host "Contraseña" -AsSecureString)).Password
   ```

2. Ejecuta **uno** de estos comandos, sustituyendo el correo y el nombre completo.

   Para alcaldía:

   ```powershell
   node --env-file=.env.despliegue scripts/create-user.js administracion alcaldia@ejemplo.com "Nombre Completo"
   ```

   Para ingeniería civil:

   ```powershell
   node --env-file=.env.despliegue scripts/create-user.js ingeniero ingeniero@ejemplo.com "Nombre Completo"
   ```

3. Retira la contraseña temporal de la terminal:

   ```powershell
   Remove-Item Env:\NUEVA_CONTRASENA_USUARIO
   ```

Cuando aparezca **Cuenta de personal creada**, la persona podrá iniciar sesión en la página con el correo y la contraseña registrados. Para otra cuenta, repite los pasos con sus propios datos y una contraseña distinta.

Para crear cuentas únicamente en la base local, sustituye `--env-file=.env.despliegue` por `--env-file=.env`.

## Operación y despliegue

- `npm run build`: compila React en `dist/`.
- `npm start`: sirve la API y la interfaz compilada. Para uso local, configura `ORIGEN_APLICACION=http://127.0.0.1:3001`.
- `npm run fotos:migrar`: copia las fotografías locales a Cloudinary y comprueba cada copia antes de actualizar su referencia.
- `npm run respaldar`: respalda los datos y las fotografías del entorno local configurado; conserva tres copias.
- `npm run restaurar -- ruta-del-respaldo`: restaura sobre una base vacía.

Para respaldar la base publicada desde la raíz del proyecto:

```powershell
node --env-file=.env.despliegue scripts/backup.js
```

El despliegue utiliza `Dockerfile` y `render.yaml`. Render proporciona `PORT` y `RENDER_EXTERNAL_URL`. Configura las variables de TiDB y Cloudinary como variables privadas del servicio, junto con `MYSQL_LOCAL=false`, `MYSQL_SSL=true`, `CONFIAR_PROXY=1` y `ALMACENAMIENTO_FOTOGRAFIAS=cloudinary`.

Cloudinary requiere `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` y `CLOUDINARY_CARPETA`. Las fotografías se entregan a través de la API con los permisos de cada usuario. Las notificaciones permanecen dentro del sistema.

Los archivos `.env`, `.env.despliegue`, las bases locales, las fotografías y los respaldos están excluidos de Git. Las credenciales permanecen en el servidor y en los archivos privados de configuración.

`.env` contiene la configuración local y `.env.despliegue` la conexión al sistema publicado. MySQL utiliza `data/local-mysql/` y `data/local-mysql-admin.json`; la instalación local de Python está en `.python/`. Las copias de recuperación se guardan en `backups/`.

## Fuentes cartográficas

Mapa base © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright). Los contornos proceden del [visor cartográfico del IECM](https://scmgpc.iecm.mx/Cartografia_SCMGPC.php); su procedencia se conserva en `shared/geografia/procedencia.json`.
