# Configuración de Discogs

Usa la aplicación que ya tienes registrada en Discogs. Para el servidor Node, PUBLIC_ORIGIN es la dirección con la que **el navegador** abre Takiwasi. El callback que envía Takiwasi es ese origen seguido de /api/discogs/callback. Usa el mismo dominio para empezar la conexión y para volver de Discogs, de modo que el navegador pueda devolver la cookie del intento.

| Entorno | PUBLIC_ORIGIN de ejemplo | URL de devolución en Discogs |
|---|---|---|
| Linux local | http://localhost:3000 | http://localhost:3000/api/discogs/callback |
| Desarrollo con HTTPS | https://takiwasi-dev.example.org | https://takiwasi-dev.example.org/api/discogs/callback |
| Coolify | https://takiwasi.example.org | https://takiwasi.example.org/api/discogs/callback |

Sustituye los dominios de ejemplo por los tuyos. Para la versión original en Sites, el callback es https://surco-estanteria-vinilos.springyhorse7.chatgpt.site/api/discogs/callback. El adaptador Node siempre configura su propio origen e ignora las cabeceras de identidad del cliente.

## Linux

1. Si aún no existe .env, créalo con `(umask 077; cp -n .env.example .env)`. Conserva las credenciales que ya tengas.
2. En .env configura DISCOGS_CONSUMER_KEY y DISCOGS_CONSUMER_SECRET con los valores de la aplicación. TAKIWASI_SESSION_KEY debe contener 32 bytes aleatorios en base64url. Solo en un entorno nuevo y con el campo vacío, puedes generarlo sin imprimir la clave con el comando de abajo.
3. Para uso privado configura DISCOGS_ALLOWED_USERS con los nombres de cuenta de Discogs separados por comas. La comparación ignora mayúsculas y minúsculas. Vacío permite que cada visitante conecte y lea su propia colección. La lista restringe la API de Discogs de Takiwasi. La interfaz de muestra y el CSV están disponibles sin iniciar sesión.
4. Ejecuta `npm ci && npm test && npm start`. Después de editar .env reinicia el proceso.
5. Si Discogs o el navegador rechazan el retorno HTTP local, usa un dominio de desarrollo con HTTPS válido. Por ejemplo, apunta un subdominio al servidor Linux y configura un proxy Caddy con ese dominio y la directiva `reverse_proxy 127.0.0.1:3000`. Con DNS y puertos 80/443 accesibles, Caddy puede obtener el certificado. Configura PUBLIC_ORIGIN con ese origen HTTPS, registra su callback, reinicia Takiwasi y abre la prueba desde ese mismo dominio. Conserva Secure, HttpOnly y SameSite=Lax.

Para inicializar únicamente una clave de sesión vacía en un .env recién copiado:

```sh
node --input-type=module <<'JS'
import {readFileSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
const file = readFileSync('.env', 'utf8');
if (file.split(/\r?\n/).filter(line => line.startsWith('TAKIWASI_SESSION_KEY=')).length !== 1 ||
    !/^TAKIWASI_SESSION_KEY=$/m.test(file)) throw Error('Se requiere un único campo vacío.');
writeFileSync('.env', file.replace(/^TAKIWASI_SESSION_KEY=$/m, 'TAKIWASI_SESSION_KEY=' + randomBytes(32).toString('base64url')));
JS
```

## Coolify

Conecta tu repositorio, selecciona Dockerfile, configura el puerto interno 3000 y asigna el dominio con HTTPS. Define PUBLIC_ORIGIN con ese dominio y los tres secretos como variables de ejecución del servicio. Configura DISCOGS_ALLOWED_USERS para un despliegue privado. Guarda el callback de producción en Discogs y despliega. Mantén los secretos fuera del repositorio y de los argumentos de build. El contenedor arranca con Node en modo producción.

Takiwasi cifra y autentica las cookies con AES-GCM. El intento de conexión caduca a los diez minutos y la sesión a la hora. El protocolo OAuth transporta un identificador temporal en la URL de autorización y un verificador en el callback. Takiwasi redirige inmediatamente a una URL limpia. Configura cualquier proxy o servicio de analítica para omitir las cadenas de consulta del callback y las cabeceras de cookies y autorización en sus registros. Desconectar borra las cookies del navegador. Puedes revocar la autorización en los ajustes de aplicaciones de Discogs.

## Prueba de aceptación con tu cuenta

1. En el origen configurado abre /api/discogs/status. Antes de conectar debe devolver configured igual a true y connected igual a false.
2. Abre la raíz del mismo origen. En **Cargar colección**, pulsa **Conectar con Discogs**. Inicia sesión en Discogs y autoriza la aplicación.
3. Al regresar, comprueba que aparece tu cuenta y que la estantería carga tus discos o indica que la colección está vacía. Compara una edición con tu colección, abre la portada o el título y comprueba posición, título y duración cuando existan.
4. Anota un BPM en una pista editable. En otro navegador, conecta la misma cuenta y abre la misma edición para comprobar el valor.
5. Desconecta. El estado debe volver a connected igual a false y /api/discogs/collection debe devolver HTTP 401. Para probar la cancelación, inicia la conexión otra vez y cancela en Discogs.
6. Abre **Mi BPM**, busca y filtra por rango, cambia el orden y exporta el CSV. Comprueba que aparecen también anotaciones antiguas sin título con edición y posición.
7. Abre **Listas**, crea una, añade una pista desde una ficha, súbela o bájala y quítala. Recarga: el orden debe conservarse. Con otra cuenta de Discogs las listas deben estar vacías.
8. Abre una ficha con videos en Discogs y comprueba que solo aparecen enlaces HTTPS, junto a «Buscar en YouTube» y «Buscar en Bandcamp» por pista.
9. En **Prensados** busca por catálogo, código de barras o matriz. Deben aparecer candidatas y abrirse la ficha al pulsarlas.
10. Abre **Wishlist** y pasa de página; prueba una cuenta con lista vacía. En **Altas por mes**, confirma que se agrupa por fecha de incorporación y no por año de publicación.

Todas las consultas a Discogs de estas vistas son GET. Si revisas el tráfico, no debe aparecer ningún POST hacia Discogs: los BPM y las listas solo se guardan en Takiwasi.

Las pruebas de npm simulan Discogs. Cubren intercambio de tokens, identidad, cookies, caducidad, lista de acceso, paginación desde la interfaz y cierre de sesión. La prueba interactiva anterior requiere el consentimiento del titular de la cuenta.

## Mi BPM, listas y prensados

La sesión cifrada guarda el id numérico de Discogs de la cuenta. Todas las rutas privadas usan ese id; el navegador no puede elegir otra cuenta. Rutas añadidas:

- GET /api/discogs/bpm-entries: todas las pistas con BPM de la cuenta, con metadatos opcionales (título, artista, posición) y compatibilidad con anotaciones antiguas.
- GET y PUT /api/discogs/playlists: listas privadas completas. El PUT exige mismo origen y un JSON válido; no toca los BPM.
- GET /api/discogs/wishlist?page=N: lista de deseos de solo lectura con paginación.
- GET /api/discogs/search?type=catno|barcode|runout&q=…: búsqueda bajo demanda en Discogs. Devuelve candidatas.

En SQLite las columnas nuevas se añaden solas al arrancar. En Netlify Blobs los documentos antiguos siguen siendo legibles: los metadatos y las listas se guardan en documentos separados. Para verificar la migración, arranca con una base existente y abre Mi BPM: las filas antiguas aparecen con edición y posición aunque no tengan título.

La búsqueda de prensados usa los parámetros `catno` y `barcode` de database/search; para matriz/runout se envía el texto como consulta general (`q`), porque Discogs no expone un campo dedicado. Si Discogs no indexa esa matriz, la vista mostrará cero candidatas sin romper el resto de la app.

## BPM por cuenta y volumen de Coolify
El servidor Node crea la base SQLite al arrancar y registra cada cuenta al verificar su ID numérico con Discogs. Los BPM se guardan por cuenta, edición y pista. Borrar el contenido del campo elimina la anotación. Los datos de acceso de Discogs quedan fuera de SQLite. Las anotaciones locales anteriores siguen en el navegador que las creó; para asignarlas a una cuenta, pulsa «Usar … BPM de este navegador» en la pista correspondiente con esa cuenta conectada.

En desarrollo la ruta predeterminada es data/takiwasi.sqlite, excluida de Git. En Coolify, antes del primer despliegue, configura un volumen persistente con nombre (por ejemplo takiwasi-data) y destino **/app/data**. Reutiliza el mismo volumen al redesplegar. El directorio debe permitir escritura al usuario node del contenedor (UID 1000). Usa una instancia de la aplicación sobre disco local. Si necesitas otra ruta, configura BPM_DB_PATH apuntando a un archivo dentro del volumen. Para hacer una copia de respaldo sencilla, detén la aplicación y copia el directorio completo, incluidos los archivos auxiliares de SQLite. [Almacenamiento persistente en Coolify](https://coolify.io/docs/core/persistent-storage/storage-mounts/overview)

## Indexación de la portada

En Coolify configura PUBLIC_ORIGIN con el dominio HTTPS definitivo. El contenedor usa NODE_ENV=production. La portada, la vista previa social y el sitemap toman sus direcciones de ese origen. Al desplegar, abre /robots.txt y /sitemap.xml en el dominio público. Verifica el dominio en Google Search Console, envía la URL de /sitemap.xml e inspecciona la portada. El sitemap incluye únicamente la portada pública.
