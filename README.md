# Sistema de Pedidos

App móvil (PWA) para tomar pedidos en una tienda y generar el texto del pedido listo para enviar por WhatsApp — funciona sin conexión y se instala en el móvil como una app nativa.

> Nació de una necesidad muy concreta: cada semana había que escribir a mano el pedido para cada proveedor, producto por producto. Esta app guarda el catálogo, permite marcar cantidades con dos toques y devuelve el pedido ya formateado para copiar y pegar.

## Funcionalidades

- **Catálogo por categorías y subgrupos** — pestañas por categoría (Tabaco, Frutas...), buscador tolerante a mayúsculas/acentos y filtro «solo productos pedidos».
- **Cantidades rápidas** — botones `+` / `−` por producto, edición directa del número y longitud de paso configurable; cada producto puede mostrar u ocultar su unidad (caja, kg, bolsa, cartón...).
- **Plantillas por proveedor** — cada proveedor define su formato de salida con variables `{cantidad}`, `{nombre}`, `{unidad}`, `{unidad_plural}`, `{notas}`, `{n}`, `{fecha}`, `{tienda}`, además de bloques condicionales `[[...]]` que solo aparecen si el valor existe.
- **Extracción del pedido** — genera el texto final por proveedor, con cabecera, líneas, títulos de subgrupo y pie; un botón lo copia al portapapeles.
- **Pegado masivo** — pega una lista de productos (uno por línea) y se añaden a la categoría elegida.
- **Panel de gestión** — alta/edición de productos (nombre, subgrupo, unidad, notas), categorías, subgrupos y plantillas.
- **Orden de productos** — en Gestión › Productos la lista está agrupada igual que la pantalla principal (sin subgrupo, luego cada subgrupo); se reordena arrastrando el asa ≡ (funciona en el móvil), con ↑/↓, con «A→Z» o con «En lote»: tocas los productos en el orden que quieras (salen 1, 2, 3…), esos van primero y el resto se queda detrás en su orden actual; se puede deshacer. El mismo orden se usa en la lista y en el texto del pedido. Categorías y subgrupos también se reordenan.
- **Mover varios a la vez** — «Seleccionar varios» (o mantén pulsado un producto), toca los que quieras y arrastra el ≡ de cualquiera de ellos: se mueven todos juntos, en su orden, también a otro subgrupo. «Mover a…» los pone al principio o al final de cualquier subgrupo sin arrastrar. Se puede deshacer.
- **Historial de pedidos** — en «Extraer», **Guardar pedido en el historial** guarda los productos y cantidades del proveedor que estás viendo (avisa si ya guardaste ese mismo pedido hace poco) y ofrece **Poner a 0 lo pedido** (con deshacer).
- **Análisis** (botón en la barra de abajo), por periodo (4 semanas, 3 meses, 12 meses, todo) y categoría:
  - **Resumen**: pedidos, productos distintos y unidades; tendencia por semana o mes (unidades, productos o pedidos; toca una barra para ver su valor, «Ver tabla»); **lo que más pides** (por cantidad o por veces; toca un producto para ver su historial); reparto por **categoría o proveedor**.
  - **Reposición**: para cada producto calcula cada cuántos días lo sueles pedir (mediana, mínimo 3 pedidos) y lo marca como *Toca pedir*, *Pronto*, *Al día* o *Pocos datos*.
  - **Historial**: los pedidos por día; en cada uno, **Repetir pedido** (carga sus cantidades, con deshacer), copiar el texto, cambiar la fecha o borrarlo.
- **Copia de seguridad** — Opciones › Copia de seguridad: descargar/compartir un JSON (productos **e historial de pedidos**) y restaurarlo (archivo o texto pegado). Las copias antiguas sin historial se pueden restaurar y no borran el historial del móvil.
- **Pensado para el móvil** — mantener pulsado +/− repite, empezar a desplazar sobre un botón no cuenta como pulsación, «Poner a 0» se puede deshacer, el botón atrás de Android cierra Gestión o el pedido en vez de salir, y «Compartir» abre WhatsApp directamente.
- **Base de datos local y offline** — todo se guarda en **IndexedDB** en el propio móvil (Dexie): el catálogo (con una copia de seguridad en `localStorage`) y el historial de pedidos. La app pide al navegador almacenamiento persistente y funciona sin red gracias al service worker (PWA).

## Stack

| Capa | Herramienta |
| --- | --- |
| UI | React 19 + TypeScript |
| Build | Vite 8 + `vite-plugin-pwa` |
| Estilos | Tailwind CSS 3 |
| Estado | Zustand (con middleware `persist`) |
| Base de datos | IndexedDB con Dexie (`dexie-react-hooks` para las consultas en vivo) |
| Iconos / DnD | lucide-react, @dnd-kit |
| Tests | Vitest |
| Lint | Oxlint |

## Empezar

```bash
npm install
npm run dev      # servidor de desarrollo
npm run build    # compila a dist/ (incluye service worker)
npm run preview  # sirve la build de producción
npm test         # tests unitarios
npm run lint     # oxlint
```

## Despliegue

La app está en Netlify. Para que cada `git push` a `main` se publique solo:

1. Netlify → tu sitio → **Site configuration → Build & deploy → Continuous deployment → Link repository**.
2. Elige GitHub → `weijzzz/sistema-pedidos`, rama `main`. El comando (`npm run build`), la carpeta (`dist`) y la versión de Node ya vienen en `netlify.toml`.

Mantener **el mismo sitio de Netlify** conserva los datos de los móviles que ya usan la app: el navegador guarda los datos por dirección web, y la nueva versión los actualiza en el sitio (migración de versión 3 → 4: solo renumera el orden, no toca cantidades ni nombres).

Al abrir por primera vez la versión con base de datos, el catálogo que había en `localStorage` se copia a IndexedDB; `localStorage` se sigue actualizando como copia, así que una versión anterior de la app seguiría encontrando los datos. La pantalla no se muestra hasta que los datos están cargados, de modo que el catálogo de ejemplo nunca puede sobrescribir el real.

Alternativa manual: `npm run build` y arrastra `dist/` a la pestaña *Deploys* del mismo sitio.

## Estructura

```
src/
├── components/   # lista de productos, filas, barras, modal de extracción, gráficos
├── db/           # IndexedDB (Dexie): esquema, almacenamiento del estado, pedidos guardados
├── pages/        # gestión (productos, categorías, pegado, opciones) y Análisis
├── lib/          # generador de pedidos, plantillas, orden, copias, cálculos del análisis
├── store/        # estado global (Zustand + persistencia)
├── data/         # catálogo semilla de ejemplo
├── types/        # modelo de datos
└── utils/        # normalización de texto, long-press
```

---

## English summary

Mobile-first PWA for a small shop to take weekly supplier orders. Products are organised by categories/subgroups with quick quantity steppers; each supplier has a text template (`{cantidad}`, `{unidad}`, conditional `[[...]]` blocks) that renders a WhatsApp-ready order message, copied with one tap. Orders can be saved to a local IndexedDB history (Dexie), which powers an «Análisis» screen: weekly/monthly trend, top products, category/supplier share, restock reminders from each product's usual ordering interval, and an order history with repeat/copy/re-date/delete. The catalog lives in IndexedDB too (migrated from `localStorage` on first start, which is kept as a mirror). Works offline and installs to the home screen. Built with React 19, TypeScript, Vite 8, Tailwind 3, Zustand, Dexie and Vitest.
