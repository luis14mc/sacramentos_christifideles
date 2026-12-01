# Marca ChristiFideles (identidad actualizada, dic-2026)

Originales en alta resolución, fondo transparente:

| Archivo | Uso |
|---|---|
| `ChristiFideles_horizontal.png` | Ícono a la izquierda, texto a la derecha |
| `ChristiFideles_centrado.png` | Ícono arriba, texto en una línea |
| `ChristiFideles_vertical.png` | Ícono arriba, texto en dos líneas |

Versiones optimizadas que usa la app (`public/assets/marca/`):

| Archivo | Origen | Dónde se ve |
|---|---|---|
| `CF_LOGO_LETRAS.webp` | horizontal | Menú lateral |
| `CF_LOGO.webp` | centrado | Pantalla de inicio de sesión; `<ChristiFidelesLogo variant="full">` |
| `CF_LOGO_VERTICAL.webp` | vertical | Reservado (material impreso, pantallas angostas) |
| `CF_LOGO_IMG.webp` | círculo recortado (512 px) | `<ChristiFidelesLogo variant="img">` |
| `apple-touch-icon.png` | círculo (180 px) | Ícono al guardar la app en el teléfono |
| `favicon.ico`, `favicon-32x32.png` | círculo | Pestaña del navegador |

Color de marca: vino `#660000`; gris del texto `#363636`.

Los logos de la app están en **WebP sin pérdida** (≈ 50 % más livianos que PNG, con transparencia). Los íconos (`favicon.ico`, `favicon-32x32.png`, `apple-touch-icon.png`) quedan en ICO/PNG porque los navegadores y el iPhone los exigen así.

Para cambiar la marca: reemplazar los originales aquí y regenerar los archivos de `public/assets/marca/` con los mismos nombres (recorte del margen transparente, ancho máx. 1200 px, WebP sin pérdida).
