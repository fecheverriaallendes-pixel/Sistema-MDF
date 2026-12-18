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
