# MesaVerso

Tienda virtual de juegos de mesa desarrollada como proyecto académico para FullStack II (DSY2202), Duoc UC.

## Tecnologías

- Angular 21 y TypeScript
- Bootstrap 5
- Jasmine y Karma para pruebas unitarias

## Funcionalidades

- Catálogo de juegos, categorías y ofertas.
- Carrito de compras, confirmación e historial de pedidos.
- Registro, inicio de sesión, recuperación de contraseña y perfil.
- Panel de administración para datos de demostración.

## S7 · Consumo de JSON y APIs

Página **Catálogo JSON** (`/catalogo-json`) con tres fuentes:

| Fuente | Archivo / URL | Qué muestra |
|---|---|---|
| 1 · JSON interno | `public/assets/data/juegos.json` | Los 12 juegos de MesaVerso (mismo contrato `Juego`) |
| 2 · GitHub Pages | `publicar/juegos.json` publicado en tu repo | El mismo catálogo, leído desde internet |
| 3 · API externa | `https://pokeapi.co/api/v2/pokemon/{id}` | "Carta del día" (nombre e imagen) |
| 4 · JSON Server | `http://127.0.0.1:3000/juegos` (datos en `db.json`) | Los 12 juegos desde tu propia API local |

- `src/app/services/json.service.ts`: único servicio que conoce las URL; hace GET con `HttpClient` y devuelve Observables.
- `src/app/models/validar-json.ts`: valida la forma real del JSON (precios, oferta menor al precio, stock, etc.).
- Las pantallas muestran carga, error y lista vacía. Es solo lectura (GET).
- El catálogo operativo, el carrito y los mantenedores siguen usando localStorage; se migrarán en S8.

### JSON Server (botón 4)
En una terminal ejecuta `npm run api` (queda corriendo en el puerto 3000) y en otra `npm start`. Si no está corriendo, el botón 4 muestra un aviso. En S8 se usará para el CRUD completo (POST, PUT, DELETE).

### Publicar juegos.json en GitHub Pages
1. En GitHub crea un repositorio público (ej.: `catalogo-json`) y sube `publicar/juegos.json` e `index.html` a la raíz.
2. Settings → Pages → *Deploy from a branch* → rama `main` → carpeta `/ (root)` → Save.
3. Espera 1–2 minutos: la URL será `https://TU-USUARIO.github.io/catalogo-json/juegos.json`.
4. Pégala en la página Catálogo JSON y pulsa **2 · GitHub Pages**.

## Ejecutar

Desde la raíz del proyecto:

```powershell
npm ci
npm start
```

La aplicación se abrirá en `http://localhost:4200`.

## Pruebas

Para ejecutar Jasmine/Karma en Chrome con observación de cambios:

```powershell
npm test
```

Para una ejecución puntual sin interfaz gráfica:

```powershell
npm test -- --watch=false --browsers=ChromeHeadlessCI
```

## Alcance

Es una simulación educativa que usa almacenamiento local. Los JSON de S7 son de solo lectura (GET). No cuenta con backend, base de datos externa, autenticación real ni envío de correos.
