# Permisos del piloto
Ejecutar npm run team y npm run browser en el entorno de DEMO.md. El servidor de prueba exige los emuladores y consulta los permisos vigentes de cada usuario. Las credenciales de prueba no se reutilizan en el sistema real.

| Perfil | Funciones ensayadas |
| --- | --- |
| Vendedor | Catálogo, registro básico y ventas propias mediante vendedorUid |
| Jefe de Bodega | Existencias, lista de pedidos y marca de preparación sin datos de contacto |
| Encargado de Despacho | Existencias, logística y salida en ruta de pedidos preparados, pagados y de entrega a domicilio |
| Post-Venta | Consulta de casos y comentarios internos sin modificar cupones |
| Administrador Maestro | Gestión de claves del equipo en su panel separado |

La separación por vendedor y los requisitos de despacho son provisionales. Antes del corte hay que validar pedidos por pagar, retiros, agencias y excepciones, relacionar el historial con identidades verificadas y migrar las pantallas existentes. Las listas de ventas y casos se limitan a 100 entradas. No se habilitan perfiles adicionales por similitud de nombre. No desplegar en producción ni reemplazar las reglas actuales por las de los emuladores.

## Actualización de integración de pantallas
El registro de prueba ya admite varios códigos, agrupa códigos repetidos y valida cada precio frente al stock del emulador. El servidor asigna correlativo, valida existencias y descuenta en la misma transacción. Un reintento con el mismo identificador y contenido no vuelve a descontar. El formulario vuelve a consultar existencias al abrir la vista de nuevo. Todas las ventas de prueba quedan pendientes de pago. La prueba no calcula comisiones ni admite precios negociados. No introducir información real.

En el modo mdf-demo se cargan RegistrarVenta, Ventas, Stock, Despachos y PostVenta con datos filtrados en servidor. Sólo RegistrarVenta permite guardar desde la pantalla original. El resto se muestra en consulta y los cambios limitados se ejercitan desde el panel auxiliar. Los campos ocultos pueden verse vacíos o con valores predeterminados en estas vistas. En pruebas se interceptan las solicitudes localmente, no se aloja una API pública. El logo binario no se valida en la prueba de Chromium.

La compilación normal conserva la conexión y los permisos existentes. Antes de migrar hay que sustituir las lecturas y escrituras del proveedor anterior, resolver los registros sin vendedorUid, validar costos y comisiones, habilitar los flujos de agencias y retiros, revisar los demás perfiles, ensayar con respaldo y establecer cuentas verificadas. No usar firestore.demo.rules para producción. Mantener desactivado el proceso automático hasta completar el corte de seguridad.

## Revisión previa sin escrituras
En Cloud Shell del titular, con el proyecto cuaderno-mdf seleccionado, ejecutar bash ~/revisar-accesos-mdf.sh. No requiere la clave de Shopify. Lee indicadores de acceso y rol de las fichas de personal, consulta cuentas por UID en Auth y compara el indicador de disponibilidad con el saldo. No muestra nombres ni asigna permisos. Las fichas antiguas sin indicador explícito se cuentan como posibles accesos, sujeto a validación del titular. Los indicadores de discrepancia se pueden superponer. No importar identidades desde los datos antiguos. La coincidencia por identificador de documento y rol no demuestra que las personas controlen las cuentas. Verificar el ingreso de cada perfil antes del cambio. Para regenerar el diagnóstico ejecutar bash build-readiness.sh.

El piloto comprueba ahora los precios confirmados de MDF-1183, MDF-1191 y MDF-466 en las ventas y la vista pública. Una ficha con disponibilidad explícitamente falsa se excluye de venta hasta revisarla. Ejecutar npm run team para comprobar la disputa de la última unidad y el diagnóstico. Usar npm run browser con CHROMIUM_PATH apuntando al ejecutable de Chromium para probar las pantallas y los permisos directos en el emulador.

La vista pública del piloto sigue stockActual > 0 con las validaciones de ficha y precio. No publica el indicador disponible. El catálogo interno del vendedor y el registro de ventas conservan el bloqueo explícito disponible=false. La excepción manual de la integración no impide que Shopify procese compras. Probar los dos sentidos con npm run team antes de activar.
