# E.V. App: notas del proyecto

App web de E.V. (asistente personal) con el mismo diseño de la ventana de PC (`ventana_principal.py`).
Interfaz en GitHub Pages: https://ginoh-code.github.io/E.V.-APP/
Backend: Supabase, proyecto "E.V. APP" (id `fdzhbqzwfmnmxwselfkv`). Login con Google.

## Archivos
- `index.html`: login con Google (pide elegir cuenta). Con sesión, redirige a `ev.html`.
- `ev.html`: el HTML de la ventana de PC con los 8 marcadores ya reemplazados. Carga supabase-js, `puente.js`, iro.js, `colores.js` y `fondos.js` (cada uno con `?v=N`).
- `puente.js`: finge ser `window.pywebview.api` con un Proxy. Si falta un método, lo rechaza con "Aún no disponible" y el HTML lo atrapa con try/catch.
  Implementados: enviar, cancelar, recortar_historial, obtener_historial, nuevo_chat, listar_chats, abrir_chat, renombrar_chat, borrar_chat, obtener_ajustes, cambiar_color, cambiar_idioma, cambiar_fondo, obtener_nombre, guardar_nombre, obtener/guardar nivel_chat, obtener/guardar web_chat, listar_perfiles, guardar_claves, reiniciar, abrir_enlace.
  También: copia de apariencia en localStorage (`ev_visual`, `ev_fondo_cache`) para abrir sin parpadeo, selector de letra (`FUENTES`), fecha y hora para la IA, cerrar sesión en el menú del perfil, cierre del panel lateral en pantallas angostas, `window.EV` y evento `ev-listo` para los otros scripts.
- `colores.js`: rueda de color (iro.js): principal y secundario (secundario automático), hasta 5 combinaciones guardadas.
- `fondos.js`: imagen de fondo propia (Storage privado `fondos`, reducida a 1600 px JPEG) con control de oscurecer.
- `fuentes.html`: galería para probar letras de Google Fonts.
- `supabase/chat.ts` y `supabase/claves.ts`: copia del código de las funciones (la versión viva está en Supabase).

## Supabase
- Tablas (RLS: cada persona solo ve lo suyo, `user_id = auth.uid()`): `chats`, `mensajes` (rol `user`/`assistant`), `ajustes` (`datos` jsonb), `claves` (groq, gemini, tavily, anthropic cifradas con AES-GCM, formato `iv.ct` en base64).
- Storage: bucket privado `fondos` (2 MB, image/jpeg), una carpeta por `user_id`.
- Funciones Edge `chat` y `claves`, con Verify JWT apagado (verifican la sesión por dentro con `auth.getUser`).
- Secreto `CLAVES_MAESTRA` (clave para cifrar). Si se pierde, cada persona debe volver a pegar sus claves.
- `chat`: usa las claves de quien escribe. Prueba Groq (`openai/gpt-oss-120b`) y, si falla por límite, clave o error, Gemini (`gemini-flash-lite-latest`); vuelve a empezar por Groq en cada mensaje. Solo guarda la conversación si hubo respuesta. Devuelve `{chat_id, respuesta, modelo}`.
- Prompt = `SYSTEM_CHAT` de la PC + regla de humor sin raya ni firma. La fecha la manda el cliente.
- Memoria: tabla `memoria` (RLS por usuario), máximo 40 datos de 200 caracteres. `chat` resuelve "recuerda que…" y "olvida…" sin IA y añade los datos al prompt.
- Búsqueda web: botón del globo, Tavily con la clave de cada persona. Las fuentes se guardan en `mensajes.fuentes`. Preguntas de actualidad usan `topic: news`.
- Recordatorios y rutinas: `recordatorios.js`, tablas `recordatorios` y `rutinas`.
- Voz: función `voz` usa `node-edge-tts@1.2.12` (es-ES-ElviraNeural, sin cupo) con Azure F0 de respaldo. Si falla Edge, sale "Edge falló" en los Logs: actualizar la versión.
- Alarma: selector "Al avisar" en Recordatorios, se guarda por dispositivo.
## Ajustes por cuenta (`ajustes.datos`)
tema, idioma, nombre, fondo (partículas, bool), nivel, web, fuente, colorPers {main, dim|null}, paletas [{main, dim}] (máx. 5), fondoImg {ruta, oscuro}.
- Informe del día: `informe.js`. PWA: `manifest.json`, `sw.js`, `icono-negro-*.png`.
- Siguiente: dictado, adjuntos, Funcionalidades y APK (Capacitor) con alarma nativa.

## Cómo trabajamos
- Ginoh prefiere que le describa el cambio y le dé el código a pegar. Nada de zips. Las pruebas las hace él.
- Al cambiar `puente.js`, `colores.js` o `fondos.js`, subir el `?v=N` en `ev.html`. GitHub Pages tarda 1 o 2 minutos; probar en incógnito.
- Cada persona crea sus propias claves (Groq, Gemini, etc.) para no compartir cuota.

## Pendiente, en orden propuesto
5. Sugerencias de fondo de E.V. con maqueta.
6. Voz y adjuntos.
7. Modo ligero (el fondo animado lee `getComputedStyle` en cada cuadro); si las letras anchas cansan, separar letra de títulos y de mensajes.
8. Llevar todo a la PC.

## Para llevar a la PC
Selector de letra (8 opciones), colores personalizados con rueda y 5 combinaciones guardadas, fondo con imagen y control de oscurecer, humor sin raya ni firma, nivel Bajo con Groq y Gemini de respaldo en bucle.
