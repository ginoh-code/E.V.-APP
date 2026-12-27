// Contenido de la ventana de Funcionalidades
(function () {
  const s = (icono, titulo, texto, ejemplos) => ({ icono, titulo, texto, ejemplos });
  const secciones = [
    s("chat", "Conversar", "Pregunta lo que quieras. El globo activa la búsqueda en internet y muestra las fuentes.", "«¿Qué es la ingeniería industrial?»"),
    s("documento", "Memoria", "Recuerda datos tuyos entre chats.", "«recuerda que prefiero ejemplos cortos» · «olvida lo de los ejemplos»"),
    s("campana", "Recordatorios", "Te avisa a la hora, con la app abierta.", "«recuérdame mañana a las 9 subir la tarea»"),
    s("lista", "Rutinas", "Actividades por días de la semana. Solo una encendida a la vez.", "«agrégame una rutina día de clases de lunes a viernes: a las 7 desayunar»"),
    s("altavoz", "Voz y alarma", "Lee las respuestas y los avisos. Elige alarma o notificación en Recordatorios.", "Toca el altavoz de una respuesta"),
    s("editar", "Informe del día", "Saludo, clima, pendientes y rutina. Sale la primera vez que abres la app cada día.", "«informe del día» · «activar ubicación»"),
    s("mic", "Dictado", "Toca el micrófono, habla y vuelve a tocar.", ""),
    s("clip", "Archivos", "PDF, Word, Excel, PowerPoint, texto, fotos, ZIP y RAR. Toca uno para abrirlo mientras no cierres la app.", "«resúmelo» · «¿qué pide el ejercicio 2?»"),
    s("ajustes", "Claves de API", "Cada persona pone las suyas: Groq o Gemini para el chat, Gemini para fotos, Tavily para la web y Anthropic (de pago) para Medio y Alto.", "Ajustes → Claves de API"),
  ];
  const niveles = [
    { nombre: "Bajo", modelo: "Groq o Gemini", uso: "El de siempre, para lo diario. Plan gratuito." },
    { nombre: "Medio", modelo: "Claude Haiku", uso: "Respuestas más elaboradas. Gasta saldo." },
    { nombre: "Alto", modelo: "Claude Sonnet", uso: "Tareas difíciles y código. Gasta más saldo." },
  ];
  const guion = secciones.map((x) => `${x.titulo}. ${x.texto}`).join(" ");

  window.EVRec.metodos.obtener_funcionalidades = async () => ({ guion, secciones, niveles });
})();
