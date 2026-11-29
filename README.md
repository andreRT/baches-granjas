# Sistema para reporte de baches y socavones en la colonia Granjas México

Aplicación para la gestión de reportes de baches y socavones en la colonia Granjas México de la alcaldía Iztacalco.

## Link de la aplicación web

**[baches-granjas.onrender.com](https://baches-granjas.onrender.com/)**


## Instalación y arranque local

Abre una terminal en la **raíz del proyecto**, la carpeta que contiene `package.json`. Se requieren Node.js 24.13 o superior, Python 3.10 o superior y MySQL 8.0/8.4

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


## Crear cuentas de alcaldía e ingeniería

Ejecuta los siguientes pasos desde **PowerShell, en la raíz del proyecto**. La herramienta registra la cuenta directamente en la base de datos y guarda la contraseña mediante scrypt.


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

Cuando aparezca **Cuenta de personal creada**, la persona podrá iniciar sesión en la página con el correo y la contraseña registrados. 