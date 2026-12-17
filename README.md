# GRIPX Argentina · Landing

Tienda de un solo producto: el soporte magnético con ventosa GRIPX. Es un sitio estático, sin build ni dependencias: HTML, CSS y JavaScript.

- `index.html`: la landing con el visor 3D, el carrito y el checkout por WhatsApp.
- `staff/`: el panel interno de pedidos y etiquetas (PIN inicial `1234`; se cambia en Ajustes). Los pedidos se guardan en el navegador de quien lo usa, así que hay que exportar respaldos.
- `js/config.js`: **lo que se toca seguido.** Número de WhatsApp de ventas, precios, fecha de fin de la promo, costo de envío y desde cuánto es gratis.

## Ramas

| Rama | Para qué | Dónde se ve |
|---|---|---|
| `main` | Lo que está publicado | El dominio de producción en Vercel |
| `develop` | Donde trabajamos | Una URL de vista previa de Vercel |

1. Los cambios van a `develop` (o a una rama `feature/...` que sale de `develop`).
2. Vercel arma una vista previa sola en cada push.
3. Cuando está bien, se abre un pull request de `develop` a `main` y lo aprueba Lautaro. Al mergearlo, Vercel publica.

## Probarlo en la compu

```
python -m http.server 5173
```

Y abrir http://localhost:5173. También sirve cualquier servidor estático (por ejemplo, la extensión Live Server).

## Deploy en Vercel

- Framework preset: **Other**. Build command: vacío. Output directory: `.` (la raíz).
- Production branch: `main`.

## Antes de publicar

- Poner el número real de WhatsApp en `js/config.js` (hoy es de ejemplo).
- Revisar el costo de envío y la fecha de fin de la promo en el mismo archivo.
- Al cambiar CSS o JS, subir el número `?v=` en `index.html` para que los navegadores no muestren la versión vieja.
