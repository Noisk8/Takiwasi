# Takiwasi

Estantería de vinilos con Cover Flow, Cajón, Cuadrícula, búsqueda, fichas por edición y anotaciones privadas de BPM por cuenta. Puedes importar un CSV o conectar tu cuenta con el botón **Conectar con Discogs**. La cuenta se identifica en Discogs. Takiwasi solo lee la colección de esa cuenta y las fichas de las ediciones.

<img width="1283" height="624" alt="imagen" src="https://github.com/user-attachments/assets/4cfd9cc2-76d0-478b-b572-ec042df8ceb3" />

# Login Discogs

<div align="center">

https://github.com/user-attachments/assets/498891b5-2300-47c8-863d-503d0b25fb51

</div>

# Filtros de Colección


<div align="center">
  
https://github.com/user-attachments/assets/1c424368-3846-4c6c-aa19-cb16fa225046

</div>




# Agregar Bpm a tus colecciones

<div align="center">

https://github.com/user-attachments/assets/2d1ca5b0-89b4-41c9-b3c5-832c1797094e


</div>




## Desarrollo en Linux

Usa Node.js 22.13 o posterior y npm. Desde la raíz del repositorio:

```sh
npm ci
npm test
npm start
```

Abre http://localhost:3000. El comando de inicio compila la interfaz y carga el archivo local .env si existe. La muestra y el CSV funcionan sin credenciales.

Consulta [DESARROLLO.md](DESARROLLO.md) para configurar los secretos, registrar el callback del entorno que vas a probar y desplegar con Coolify.

## Desplegar en Netlify

Importa el repositorio en Netlify con la rama main y el directorio base en la raíz. El archivo netlify.toml configura el build, las funciones y la carpeta pública. En las variables de entorno de **Functions**, contexto **Production**, define:

- PUBLIC_ORIGIN con el dominio definitivo HTTPS, sin barra final, por ejemplo https://mi-takiwasi.netlify.app.
- DISCOGS_CONSUMER_KEY, DISCOGS_CONSUMER_SECRET y TAKIWASI_SESSION_KEY con los valores de tu aplicación y tu clave de sesión existente (también se admite SURCO_SESSION_KEY).
- DISCOGS_ALLOWED_USERS si quieres restringir las cuentas autorizadas.

En Discogs registra el callback exacto de ese origen más /api/discogs/callback. Despliega después de configurar las variables. Abre /api/discogs/status en el dominio elegido, comprueba que configured sea true y prueba la conexión y el guardado de un BPM. Los dominios alternativos y las URL de preview reciben 404 cuando difieren de PUBLIC_ORIGIN.

Netlify usa un almacén privado de Netlify Blobs del proyecto, compartido entre despliegues del mismo sitio. El servidor local y Coolify siguen usando SQLite. Los BPM existentes en SQLite requieren una migración aparte para aparecer en Netlify. [Documentación de Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
