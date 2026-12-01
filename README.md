# Monitor remoto · GeoPlay VR (Práctica 3.3)

Dashboard estático de **solo lectura**. Muestra en tiempo real el intento más reciente del aula virtual y los últimos 10 intentos. Está hecho con HTML5, CSS3, Bootstrap 5 y JavaScript vanilla en módulos ES, y usa Fetch con async/await. No tiene cuentas, ni datos personales, ni secretos.

```
index.html          estructura accesible (landmarks, aria-live, tabla con caption)
css/monitor.css     paleta del aula, contraste AA, responsivo, prefers-reduced-motion
js/config.js        API_BASE y WS_URL (placeholders de producción; modo local automático)
js/api.js           GET /health, /ready, /intentos/ultimos, /{id}/dashboard, /{id}/eventos
js/ws.js            WSS con reconexión exponencial + jitter y vigilancia del heartbeat
js/state.js         estado confirmado, secuencia por conexión, tabla de 10 (reemplazo por ID)
js/ui.js            renderizado con textContent, cronómetro interpolado solo EN_CURSO
js/main.js          orquestación: WSS principal, REST para indicadores y recuperación
```

## Comportamiento
- **Al cargar**: pide el estado por REST y abre el WSS, que envía un `snapshot`. Después aplica cada evento (`intento_iniciado`, `clasificacion_registrada`, `intento_finalizado`, `intento_cancelado`) sin recargar la página.
- **Orden**: descarta todo mensaje con `seq` ≤ al último aplicado; la secuencia se reinicia en cada conexión. La respuesta REST no sobrescribe un snapshot WSS que haya llegado después.
- **Reconexión**: 1 s, 2 s, 4 s… hasta 30 s, con jitter. Si no llega ningún mensaje en 50 s (el heartbeat es cada 20 s), fuerza la reconexión. Mientras reconecta, recupera los datos por REST. También reconecta al volver la red o la pestaña.
- **Indicadores**: REST (`/health`), RDS (`/ready`) cada 15 s, WSS (abierto o latido) y Actividad VR. Actividad VR muestra la hora del último evento confirmado, no el estado de la conexión.
- **Tabla**: ordenada de forma descendente por inicio y luego por ID. Un intento nuevo agrega fila; una actualización reemplaza la fila por ID. Solo se ven 10 filas: el histórico completo sigue en RDS.

## Probar en local
1. Levanta el backend (consulta `../backend/README.md`) con `ALLOWED_ORIGINS` que incluya `http://127.0.0.1:5500`.
2. Abre esta carpeta con **Live Server** (VS Code), que sirve en `http://127.0.0.1:5500`, o ejecuta:

```powershell
py -m http.server 5500 --bind 127.0.0.1
```

En un host local, `config.js` usa automáticamente `http://127.0.0.1:8000/api` y `ws://127.0.0.1:8000/ws/monitor`. Con `?api=prod` usa las URL de producción.

## Publicar (GitHub Pages)
1. En `js/config.js` → `PRODUCCION`, sustituye `PROYECTO.vercel.app` (el WSS ya apunta a `geoplay.duckdns.org`). Usa solo `https://` y `wss://`; si no, aparece Mixed Content.
2. Crea el repositorio `vr-monitor` y súbelo (`git remote add origin …`, `git push -u origin main`). Activa Pages en Settings → Pages → `main` / root.
3. Añade `https://alonsorgt1.github.io` a `ALLOWED_ORIGINS` del backend, sin `/vr-monitor`.
