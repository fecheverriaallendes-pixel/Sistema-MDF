# Pruebas de acceso sin cuentas reales

Ejecutar en este directorio con Node 22 o 24 y Chromium. Usar npm install, npm test, npm run demo y npm run browser. Si el navegador no está en /usr/bin/chromium, indicar CHROMIUM_PATH. No hace falta iniciar sesión en Google. No usar claves reales ni archivos de servicio.

Ambas pruebas requieren un emulador local nuevo en 127.0.0.1:9099, proyecto demo-mdf-access. Se crean cuentas sintéticas con claves aleatorias. La prueba de recuperación usa el SDK de administración en el emulador. La prueba de Chromium utiliza una página local interceptada por Playwright, llama al manejador del panel en memoria y reenvía las solicitudes de Auth al emulador local. No hay un sitio público. Los resultados no verifican la configuración de red de producción, los permisos del dueño en la consola, las reglas de Firestore ni el cliente actual del Cuaderno.

Antes de cambiar el acceso real, validar las reglas y los flujos de venta en un entorno privado separado y confirmar la recuperación del titular. No copiar usuarios de la base expuesta ni cambiar el acceso maestro con este ensayo.

## Integración de prueba con Cuaderno
El comando npm run browser requiere también las dependencias de React y lucide-react en la raíz del repositorio y Java 21 o posterior. Ejecuta la entrada index.tsx en modo mdf-demo. El catálogo comparte CatalogoVista con el Cuaderno original. Los endpoints se montan únicamente en el navegador automatizado, con Auth y Firestore locales. El modo normal conserva el proveedor de datos anterior. Se comprueban la lectura del resumen por el Maestro y el descuento de inventario al recibir dos veces el mismo pedido sintético. No se envían pedidos a Shopify ni se crean ventas contables.

No publicar firestore.demo.rules en producción. Estas reglas bloquean todo acceso directo del cliente, incluido el de los trabajadores. El resto de módulos aún requiere autorización y migración. El catálogo del piloto permite proveedor y descripción visibles según el diseño original. Revisar textos libres y registros antes de cualquier exposición. No se ha probado la interfaz de producción.
