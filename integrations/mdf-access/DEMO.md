# Pruebas de acceso sin cuentas reales

Ejecutar en este directorio con Node 22 o 24 y Chromium. Usar npm install, npm test, npm run demo y npm run browser. Si el navegador no está en /usr/bin/chromium, indicar CHROMIUM_PATH. No hace falta iniciar sesión en Google. No usar claves reales ni archivos de servicio.

Ambas pruebas requieren un emulador local nuevo en 127.0.0.1:9099, proyecto demo-mdf-access. Se crean cuentas sintéticas con claves aleatorias. La prueba de recuperación usa el SDK de administración en el emulador. La prueba de Chromium utiliza una página local interceptada por Playwright, llama al manejador del panel en memoria y reenvía las solicitudes de Auth al emulador local. No hay un sitio público. Los resultados no verifican la configuración de red de producción, los permisos del dueño en la consola, las reglas de Firestore ni el cliente actual del Cuaderno.

Antes de cambiar el acceso real, validar las reglas y los flujos de venta en un entorno privado separado y confirmar la recuperación del titular. No copiar usuarios de la base expuesta ni cambiar el acceso maestro con este ensayo.
