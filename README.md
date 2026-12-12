# MesaVerso

Tienda virtual de juegos de mesa desarrollada como proyecto académico para FullStack II (DSY2202), Duoc UC. La aplicación conserva el diseño de las semanas anteriores y centraliza el catálogo operativo en JSON Server.

## Tecnologías

- Angular 21.2.1, TypeScript y RxJS
- Bootstrap 5
- JSON Server 0.17.4
- Jasmine, Karma y `HttpTestingController`

## Funcionalidades

- Catálogo, categorías, ofertas y detalle de productos.
- Administración de productos con operaciones REST y validaciones, incluida imagen opcional con vista previa y respaldo automático.
- Carrito con precios y stock obtenidos desde el catálogo compartido.
- Compra simulada, historial y pedidos almacenados en el navegador.
- Registro, inicio de sesión, recuperación de contraseña y perfil con formularios reactivos.
- Fuentes de demostración: JSON local, GitHub Pages, PokéAPI y JSON Server.

## Arquitectura de datos

- `db.json` es la fuente principal de productos; JSON Server persiste allí los cambios mientras el proceso se ejecuta.
- `CatalogoService` centraliza GET, POST, PUT y DELETE en `/api/juegos`, valida las respuestas y comparte el estado del catálogo con señales.
- Las imágenes existentes pueden seguir usando rutas locales en `public/img`; el administrador admite URLs HTTP(S), guarda el valor en JSON Server y usa una imagen predeterminada si se deja vacío o el recurso no carga.
- El proxy de desarrollo reenvía `/api` a JSON Server en `127.0.0.1:3000`; el navegador no usa una URL fija para el backend.
- Usuarios, sesiones, perfiles, carrito e historial de pedidos siguen en `localStorage`/`sessionStorage`.
- Las fuentes de la página **Catálogo JSON** son demostraciones de solo lectura y no agregan productos ajenos al carrito operativo.

## Ejecutar localmente

Instala dependencias:

```powershell
npm ci
```

En una terminal inicia JSON Server:

```powershell
npm run api
```

En otra terminal inicia Angular:

```powershell
npm start
```

Abre `http://localhost:4200`. El proxy local conecta las llamadas `/api/juegos` con JSON Server. Si el backend no está disponible, el catálogo muestra el error y no sustituye los datos con un catálogo local.

## API REST

La ruta consumida por la aplicación es `/api/juegos`. En desarrollo, el proxy quita el prefijo `/api` y lo dirige a la colección `/juegos` de JSON Server.

| Método | Uso |
|---|---|
| GET | Carga y valida el catálogo |
| POST | Registra un producto; JSON Server asigna el ID |
| PUT | Actualiza el producto completo, incluido precio y stock |
| DELETE | Elimina el producto; las entradas existentes del carrito se marcan para que el cliente las quite |

El pago es simulado. Antes de registrar el pedido se vuelve a consultar el catálogo y se espera la confirmación de los PUT de stock. JSON Server no proporciona transacciones para varios productos: ante un fallo parcial, la aplicación intenta revertir las actualizaciones confirmadas, recarga el catálogo e informa del resultado. No existe garantía de atomicidad frente a caídas de red o compras simultáneas.

El botón de restablecimiento del administrador sincroniza los productos iniciales mediante la API y borra los datos locales de demostración solo cuando la restauración del catálogo se completa. La operación también puede quedar parcialmente aplicada si JSON Server falla a mitad de la secuencia.

## Fuentes adicionales (solo demostración)

La página `/catalogo-json` conserva las cuatro fuentes de S7:

| Fuente | Archivo o URL |
|---|---|
| JSON interno | `public/assets/data/juegos.json` |
| GitHub Pages | `https://catalinapalma.github.io/MesaVerso/publicar/juegos.json` |
| PokéAPI | `https://pokeapi.co/api/v2/pokemon/{id}` |
| JSON Server | `/api/juegos` |

Estas consultas conservan sus estados de carga y error y son independientes del catálogo que usa la tienda para comprar.

## Pruebas y compilación

Pruebas unitarias en Chrome Headless:

```powershell
npm.cmd test -- --watch=false --browsers=ChromeHeadlessCI
```

Compilación de producción:

```powershell
npm.cmd run build
```

## Cuentas de demostración

| Rol | Correo | Clave |
|---|---|---|
| Cliente | `cliente@mesaverso.cl` | `Cliente123!` |
| Administrador | `admin@mesaverso.cl` | `Admin123!` |

Son cuentas ficticias para la evaluación. Los roles se simulan en el navegador; JSON Server no es un sistema de autenticación ni debe exponerse con datos sensibles.

## Recursos

- Repositorio: [Catalinapalma/MesaVerso](https://github.com/Catalinapalma/MesaVerso)
- JSON publicado: [juegos.json en GitHub Pages](https://catalinapalma.github.io/MesaVerso/publicar/juegos.json)
- Documentación Compodoc generada: carpeta `documentation/`.

El despliegue Docker Lab se preparará en una etapa posterior; aún no se publican imágenes ni se realizan despliegues externos.

## Docker (Semana 8)
Requisitos: Docker Desktop iniciado.
1. `npm install`
2. `docker compose config` (valida el archivo)
3. `docker compose up -d --build`
4. Abre http://localhost:8080 y prueba el CRUD de juegos.
5. Los datos se guardan en `data/db.json` (volumen montado). Para reiniciar la API, usa `seed/db.inicial.json` como respaldo.
6. Para detener: `docker compose down`.

La API queda en el servicio `api` (JSON Server, puerto 3000) y el front en `web` (nginx, puerto 80 dentro del contenedor y 8080 en tu equipo). El navegador llama a `/api/juegos`, y nginx lo reenvía a `api:3000/juegos`.
