// Informe del día de E.V. (sin IA). Se carga después de recordatorios.js
(function () {
  const F = {
    calor: ["Hidratarte hoy no es opcional.", "El sol anda con ganas. Agua y sombra, en ese orden.",
      "El agua es la decisión más barata del día.", "El termómetro va con ambiciones. Tú ve con agua."],
    fresco: ["Una chaqueta no te hará daño.", "Disfruta el clima antes de que cambie de opinión."],
    despejado: ["Sin excusas climáticas para no salir.", "El sol está de servicio hoy."],
    nublado: ["Un día gris con buenas intenciones.", "Ideal para concentrarse."],
    varios: ["Nada que un buen café no resuelva.", "Agenda con carácter. Vamos de a una.",
      "Respira, que yo te voy recordando.", "No es una montaña, pero sí una colina empinada."],
    pocos: ["Agenda ligera. No me lo agradezcas.", "Es llevadero. Diría que hasta sobra tiempo.",
      "Día tranquilo en lo que cuenta."],
    vacio: ["No tienes nada pendiente. Sospechoso, pero lo acepto.", "Agenda vacía. O eres muy eficiente, o yo me perdí algo.",
      "Disfruta el silencio, que no dura."],
    vencidos: ["No te juzgo, solo lo anoto.", "Lo importante es que no se haga costumbre.",
      "Todavía está a tiempo de redimirse."],
    rutina: ["Paso a paso, que así se arma el hábito.", "El plan está listo, falta el protagonista.",
      "Yo llevo la hora, tú pones las ganas."],
    finde: ["Es fin de semana: el descanso es casi una obligación legal.", "Los pendientes pueden esperar un poquito."],
    madrugada: ["Por cierto, es de madrugada. Tu cama te echa de menos.", "A esta hora, dormir también es productividad."],
    cierre: ["Eso es todo. El resto del día es tuyo.", "Informe terminado. Intenta que el día no lo arruine.",
      "Fin del informe. Yo me quedo por aquí.", "Listo. A conquistar el día, con moderación.",
      "Informe entregado. Sin devoluciones."],
  };
const DIA = { ...F };
const NOCHE = {
    fresco: ["La noche está fresca. Abrígate un poco.", "Buen clima para descansar."],
    nublado: ["Noche nublada y tranquila.", "Las estrellas se tomaron el turno libre."],
    pocos: ["Queda poco por hoy.", "Cierre de día ligero."],
    cierre: ["Eso es todo. Que tengas buena noche.", "Fin del informe. Descansa cuando puedas.",
      "Informe terminado. Yo me quedo por aquí."],
  };
  const azar = (k) => F[k][Math.floor(Math.random() * F[k].length)];
  const chiste = (k) => (Math.random() < 0.7 ? " " + azar(k) : "");
  const hoyClave = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-DD local
  const lista = (cosas) => cosas.slice(0, 5).join("; ") + (cosas.length > 5 ? `; y ${cosas.length - 5} más` : "");

  function describir(c) {
    if (c === 0) return "despejado";
    if (c <= 2) return "parcialmente nublado";
    if (c === 3) return "nublado";
    if (c <= 48) return "con neblina";
    if (c <= 57) return "con llovizna";
    if (c <= 67 || (c >= 80 && c <= 82)) return "con lluvia";
    if (c >= 95) return "con tormenta";
    return "variable";
  }

  // Ubicación real; si no se puede, la última guardada o Milagro
  const pedirUbicacion = () => new Promise((ok, mal) =>
    navigator.geolocation.getCurrentPosition((p) => {
      const c = { latitude: p.coords.latitude, longitude: p.coords.longitude };
      try { localStorage.setItem("evUbicacion", JSON.stringify(c)); } catch (e) {}
      ok(c);
    }, mal, { enableHighAccuracy: true, timeout: 20000, maximumAge: 3600000 }));

  async function ubicacion() {
    try {
      return await pedirUbicacion();
    } catch (e) {
      console.error("Ubicación", e.code, e.message);
      try {
        const guardada = JSON.parse(localStorage.getItem("evUbicacion"));
        if (guardada) return guardada;
      } catch (x) {}
      return { latitude: -2.134, longitude: -79.594, lugar: "Milagro" };
    }
  }

  async function clima() {
    try {
      const p = await ubicacion();
      const url = "https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code,is_day,precipitation" +
        "&daily=temperature_2m_max&hourly=precipitation_probability,precipitation" +
        "&forecast_days=1&forecast_hours=8&timezone=auto" +
        `&latitude=${p.latitude.toFixed(2)}&longitude=${p.longitude.toFixed(2)}`;
      const j = await (await fetch(url, { signal: AbortSignal.timeout(6000) })).json();
      const c = j.current, actual = Math.round(c.temperature_2m), max = Math.round(j.daily.temperature_2m_max[0]);
      const code = c.weather_code;
      // Las lloviznas del modelo suelen ser falsas: solo cuenta la lluvia clara
      const lloviendo = c.precipitation >= 0.5 || (code >= 61 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
      const uno = (l) => l[Math.floor(Math.random() * l.length)];

      // 1) Lo que hace ahora
      const estado = lloviendo && code <= 48 ? "con lluvia"
        : !lloviendo && code >= 51 && code <= 57 ? "parcialmente nublado" : describir(code);
      let comentario;
      if (lloviendo) comentario = ["Ya está cayendo agua. El paraguas hoy no es consejo, es física.",
        "Si sales sin paraguas, será por convicción.", "Mojarse es menos heroico de lo que parece."];
      else if (actual >= 29) comentario = c.is_day ? F.calor
        : ["Noche calurosa. El ventilador va a tener trabajo.", "Hace calor aun de noche. Ten agua cerca."];
      else if (c.is_day && code <= 1) comentario = F.despejado;
      else if (actual <= 20) comentario = F.fresco;
      else if (code <= 1) comentario = ["Noche despejada. Buen momento para mirar arriba un rato."];
      else comentario = F.nublado;
      let texto = `${p.lugar ? "En " + p.lugar + ", ahora" : "Ahora"} hace ${actual} grados, ${estado}${c.is_day ? `, con máxima de ${max}` : ""}. ${uno(comentario)}`;

      // 2) Precaución, solo si todavía no llueve
      const prob = Math.max(0, ...j.hourly.precipitation_probability);
      const mm = j.hourly.precipitation.reduce((a, b) => a + (b || 0), 0);
      if (!lloviendo && prob >= 60 && mm >= 1) {
        texto += ` Ojo: parece que va a llover en las próximas horas (${prob}%). ` +
          uno(["Lleva paraguas, por si acaso.", "Las nubes tienen planes, y no te incluyen.",
            "Si vas a salir, mejor temprano o con paraguas."]);
      }
      return texto;
    } catch (e) {
      return "";
    }
  }

  async function generar() {
    const sb = window.EV.sb, ahora = new Date(), h = ahora.getHours();
    Object.assign(F, h >= 19 || h < 5 ? NOCHE : DIA);
    const [ajustes, usuario, recs, rutinas, tiempo] = await Promise.all([
      sb.from("ajustes").select("datos").maybeSingle(),
      sb.auth.getUser(),
      sb.from("recordatorios").select("texto, cuando").eq("hecho", false).order("cuando"),
      sb.from("rutinas").select("*").eq("activa", true),
      clima(),
    ]);
    if (recs.error || rutinas.error) throw recs.error || rutinas.error;
    const meta = usuario.data.user?.user_metadata || {};
    const nombre = ajustes.data?.datos?.nombre || String(meta.full_name || meta.name || "").split(" ")[0];
    const saludo = h >= 5 && h < 12 ? "Buenos días" : h >= 12 && h < 19 ? "Buenas tardes" : "Buenas noches";
    const fecha = ahora.toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long" });
    const partes = [`${saludo}${nombre ? ", " + nombre : ""}. Hoy es ${fecha}.`];
    if (tiempo) partes.push(tiempo);

    const vencidos = [], deHoy = [], sinHora = [];
    for (const r of recs.data) {
      if (!r.cuando) { sinHora.push(r.texto); continue; }
      const f = new Date(r.cuando);
      if (f < ahora) vencidos.push(r.texto);
      else if (f.toDateString() === ahora.toDateString()) {
        deHoy.push(`${r.texto} a las ${f.toTimeString().slice(0, 5)}`);
      }
    }
    if (vencidos.length) partes.push(`Se te pasó: ${lista(vencidos)}.` + chiste("vencidos"));
    if (deHoy.length) partes.push(`Para hoy: ${lista(deHoy)}.` + chiste(deHoy.length > 2 ? "varios" : "pocos"));
    if (sinHora.length) partes.push(`Sin hora tienes: ${lista(sinHora)}.`);

    const rutina = rutinas.data[0];
    if (rutina && rutina.dias.includes(ahora.getDay())) {
      const hm = ahora.toTimeString().slice(0, 5);
      const quedan = rutina.items.filter((x) => x.hora >= hm).map((x) => `${x.texto} a las ${x.hora}`);
      partes.push(quedan.length ? `De tu rutina ${rutina.nombre} queda: ${lista(quedan)}.` + chiste("rutina")
        : `Tu rutina ${rutina.nombre} ya terminó por hoy.`);
    } else if (!vencidos.length && !deHoy.length && !sinHora.length) {
      partes.push(azar("vacio"));
    }

    if (ahora.getDay() % 6 === 0) partes.push(azar("finde"));
    if (h < 5) partes.push(azar("madrugada"));
    partes.push(azar("cierre"));
    return partes.join("\n\n");
  }

  const hablar = (t) => window.EVRec.metodos.leer_respuesta(t);
  const callar = () => window.EVRec.metodos.detener_lectura();

  // ---------- En el chat: "informe del día" ----------
  const PIDE = /^\s*(?:e\.?v\.?[,:]?\s+)?(?:(?:dame|dime|quiero|haz(?:me)?|muestrame)\s+)?(?:el\s+|mi\s+)?informe(?:\s+del?\s+dia)?\s*[.!?]*$/;
  const anterior = window.EVRec.orden;
  window.EVRec.orden = async (texto) => {
    const n = texto.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
    if (/^\s*activa(?:r)?\s+(?:la\s+|mi\s+)?ubicacion\s*[.!]*$/.test(n)) {
      try {
        await pedirUbicacion();
        return "Listo, ya tengo tu ubicación. El informe usará el clima de donde estés.";
      } catch (e) {
        const motivo = e.code === 1 ? "el permiso está denegado" : e.code === 2 ? "el dispositivo no pudo ubicarse (revisa que la ubicación esté encendida)" : "tardó demasiado";
        return `No pude: ${motivo}. Código ${e.code}: ${e.message}. Mientras tanto usaré la última ubicación guardada o Milagro.`;
      }
    }
    if (!PIDE.test(n)) return anterior(texto);
    try {
      const informe = await generar();
      hablar(informe);
      return informe;
    } catch (e) {
      console.error("Informe", e);
      return "No pude armar el informe. Intenta de nuevo.";
    }
  };

  // ---------- Primera vez del día ----------
  function mostrar(texto) {
    const panel = document.createElement("div");
    panel.style.cssText = "position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center";
    const caja = document.createElement("div");
    caja.style.cssText = "background:#0b0f14;color:#fff;border:1px solid var(--cyan);border-radius:18px;padding:22px;width:min(520px,88vw);max-height:80vh;overflow:auto";
    const cuerpo = document.createElement("div");
    cuerpo.style.cssText = "white-space:pre-line;line-height:1.5;margin-bottom:16px";
    cuerpo.textContent = texto;
    const boton = (nombre, fn) => {
      const b = document.createElement("button");
      b.className = "boton";
      b.textContent = nombre;
      b.style.marginRight = "10px";
      b.onclick = fn;
      return b;
    };
    const cerrar = boton("Cerrar", () => { callar(); panel.remove(); });
    caja.append(cuerpo, boton("Escuchar", () => hablar(texto)), cerrar);
    panel.append(caja);
    document.body.append(panel);

    // El navegador no deja sonar sin un toque: habla con el primero
    if (navigator.userActivation?.hasBeenActive) hablar(texto);
    else {
      document.addEventListener("pointerdown", (e) => {
        if (panel.isConnected && !e.target.closest("button")) hablar(texto);
      }, { once: true });
    }
  }

  let revisando = false;
  async function primeraDelDia() {
    if (revisando || !window.EV) return;
    revisando = true;
    try {
      const { data } = await window.EV.sb.auth.getUser();
      const hoy = hoyClave();
      if (data.user && data.user.user_metadata?.ev_informe !== hoy) {
        // Se marca en la cuenta, así no se repite en otro dispositivo
        const r = await window.EV.sb.auth.updateUser({ data: { ev_informe: hoy } });
        if (!r.error) mostrar(await generar());
      }
    } catch (e) {
      console.error("Informe", e);
    }
    revisando = false;
  }

  window.addEventListener("ev-listo", primeraDelDia);
  if (window.EV) primeraDelDia();
  // Por si la app queda abierta de un día para otro
  document.addEventListener("visibilitychange", () => { if (!document.hidden) primeraDelDia(); });
})();
