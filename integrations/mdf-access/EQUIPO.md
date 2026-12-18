# Permisos del piloto
Ejecutar npm run team y npm run browser en el entorno de DEMO.md. El servidor de prueba exige los emuladores y consulta los permisos vigentes de cada usuario. Las credenciales de prueba no se reutilizan en el sistema real.

| Perfil | Funciones ensayadas |
| --- | --- |
| Vendedor | Catálogo, registro básico y ventas propias mediante vendedorUid |
| Jefe de Bodega | Existencias, lista de pedidos y marca de preparación sin datos de contacto |
| Encargado de Despacho | Existencias, logística y salida en ruta de pedidos preparados, pagados y de entrega a domicilio |
| Post-Venta | Consulta de casos y comentarios internos sin modificar cupones |
| Administrador Maestro | Gestión de claves del equipo en su panel separado |

La separación por vendedor y los requisitos de despacho son provisionales. Antes del corte hay que validar pedidos por pagar, retiros, agencias y excepciones, relacionar el historial con identidades verificadas y migrar las pantallas existentes. El registro de venta del ensayo cubre un artículo por operación, sin numeración comercial, comisiones, descuentos ni cobros reales. Las listas de ventas y casos se limitan a 100 entradas. No se habilitan perfiles adicionales por similitud de nombre. No desplegar en producción ni reemplazar las reglas actuales por las de los emuladores.
