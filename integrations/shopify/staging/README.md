# Piloto local de acceso e inventario MDF

Usa exclusivamente el proyecto de emulación `demo-mdf-staging` y datos de prueba. Las reglas de este directorio se cargan con `firebase.pilot.json`. Las reglas de producción siguen en `firestore.rules`.

Desde la raíz del repositorio, ejecuta las verificaciones con el emulador de Auth y Firestore:

```sh
npm ci
npx --yes firebase-tools@14 emulators:exec --config firebase.pilot.json --project demo-mdf-staging --only auth,firestore 'node integrations/shopify/staging/smoke.mjs'
```

Para probar la pantalla de MDF, arranca los emuladores con la misma configuración e inicia Vite en otra terminal con `VITE_MDF_LOCAL_STAFF_PILOT=1 npm run dev`. El modo de prueba está habilitado exclusivamente en Vite Dev. Aprovisiona una cuenta de prueba en Auth y su documento `pilot_staff_identity/<uid>` con `enabled: true`, `nombre` y `rol` (por ejemplo, `Vendedor`). Los usuarios de la aplicación solo pueden leer su propio documento de identidad. Las operaciones de aprovisionamiento las realiza un administrador fuera del cliente.

El catálogo público usa una colección separada, `catalog_public`. Las pruebas la inicializan con datos ficticios. Antes de usar estas reglas con el personal real, hay que implementar y probar la actualización de esa proyección, revisar los flujos fuera del alcance del piloto (ediciones, devoluciones y despachos), eliminar los PIN de los datos migrados y completar la prueba con la pantalla de ventas.

El piloto de Shopify compara un SKU con inventario de Bodega 27 y necesita secretos de servidor. La prueba del emulador usa una variante simulada y no llama a Shopify. La operación de escritura del piloto requiere `--apply` y está bloqueada si Bodega 27 prepara pedidos online. Procesar pedidos y cancelaciones de Shopify sigue siendo una integración separada.
