# Takiwasi

Estantería de vinilos con Cover Flow, Cajón, Cuadrícula, búsqueda, fichas por edición y anotaciones privadas de BPM por cuenta. Puedes importar un CSV o conectar tu cuenta con el botón **Conectar con Discogs**. La cuenta se identifica en Discogs. Takiwasi solo lee la colección de esa cuenta y las fichas de las ediciones.

## Desarrollo en Linux

Usa Node.js 22.13 o posterior y npm. Desde la raíz del repositorio:

```sh
npm ci
npm test
npm start
```

Abre http://localhost:3000. El comando de inicio compila la interfaz y carga el archivo local .env si existe. La muestra y el CSV funcionan sin credenciales.

Consulta [DESARROLLO.md](DESARROLLO.md) para configurar los secretos, registrar el callback del entorno que vas a probar y desplegar con Coolify.
