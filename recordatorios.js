// Recordatorios y rutinas semanales de E.V. (todo en el navegador, sin gastar IA)
(function () {
  // La app de Android no trae voz del navegador: se pone una vacía para que no falle
  if (!window.speechSynthesis) {
    window.speechSynthesis = { cancel() {}, speak(u) { setTimeout(() => u.onend && u.onend()); } };
    window.SpeechSynthesisUtterance = function () {};
  }
  const NUM = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
    nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, media: 0.5 };
  const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
    "septiembre", "octubre", "noviembre", "diciembre"];
  const HORA = /\b(?:a|para)\s+las?\s+(\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b(?:[:.h](\d{2})| y (media|cuarto))?(?:\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?![a-z])|\s+(?:de|en|por) la (manana|tarde|noche|madrugada))?|\bal mediodia\b/;

  const PEDIDO = /^[\s¿]*(?:(?:oye|porfa|por favor)[\s,]+)?(?:recuerdame|recordarme|hazme (?:acuerdo|acordar)|avisame|me haces acuerdo|(?:me )?(?:podrias|puedes)(?: por favor| porfa)? (?:recordar(?:me)?|hacer(?:me)? (?:acuerdo|acordar)|avisar(?:me)?))(?![a-z])(?: de(?![a-z]))?[\s,:]*/;
  const db = () => window.EV.sb.from("recordatorios");
  const tablaRutinas = () => window.EV.sb.from("rutinas");
  // Minúsculas y sin tildes, con el mismo largo que el original
  const norm = (s) => s.split("").map((c) => c.normalize("NFD")[0].toLowerCase()[0]).join("");
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const dos = (n) => String(n).padStart(2, "0");
  const masDias = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  const aLas = (d, h, m) => { const r = new Date(d); r.setHours(h, m, 0, 0); return r; };
  const isoLocal = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;

  function decir(d) {
    const dif = Math.round((aLas(d, 0, 0) - aLas(new Date(), 0, 0)) / 86400000);
    const dia = dif === 0 ? "hoy" : dif === 1 ? "mañana" : `el ${DIAS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
    return `${dia} a las ${dos(d.getHours())}:${dos(d.getMinutes())}`;
  }

  function hora24(m) {
    if (!m[1]) return { h: 12, min: 0, marcada: true };
    let h = NUM[m[1]] || Number(m[1]);
    const min = m[2] ? Number(m[2]) : m[3] === "media" ? 30 : m[3] ? 15 : 0;
    const parte = m[5] || (m[4] ? (m[4][0] === "p" ? "tarde" : "madrugada") : "");
    if ((parte === "tarde" || parte === "noche") && h < 12) h += 12;
    else if ((parte === "noche" || parte === "madrugada") && h === 12) h = 0;
    return { h: h % 24, min: min % 60, marcada: !!parte };
  }

  // Quita conectores al principio y al final de una tarea
  function limpiar(s) {
    const inicio = /^[\s,.;:\-]*(?:(?:y|luego|despues|que|de|hare|voy a|tengo que|debo|me toca|toca)\b)?[\s,.;:\-]*/;
    let antes;
    do {
      antes = s;
      s = s.slice(norm(s).match(inicio)[0].length);
      const fin = norm(s).match(/(?:[\s,.;:\-]+(?:y|luego|despues))*[\s,.;:\-]*$/);
      s = s.slice(0, fin.index);
    } while (s !== antes);
    return s;
  }

  function interpretar(texto) {
    const pedido = norm(texto).match(PEDIDO);
    if (pedido) texto = texto.slice(pedido[0].length);
    texto = texto.replace(/[¿?]+/g, "");
    const ahora = new Date();
    let n = norm(texto), resto = texto;
    const quitar = (re) => {
      const m = n.match(re);
      if (m) {
        const hueco = " ".repeat(m[0].length);
        n = n.slice(0, m.index) + hueco + n.slice(m.index + m[0].length);
        resto = resto.slice(0, m.index) + hueco + resto.slice(m.index + m[0].length);
      }
      return m;
    };
    const fin = (cuando) => ({ cuando, resto: mayus(limpiar(resto.replace(/\s+/g, " ").trim())),
      estado: !cuando ? "sinhora" : cuando <= ahora ? "pasado" : "ok" });

    const rel = quitar(/\b(?:en|dentro de)\s+(\d{1,3}|un|una|media|dos|tres|cuatro|cinco|diez|quince|veinte|treinta)\s+(minutos?|min|horas?|dias?|semanas?)\b/);
    if (rel) {
      const valor = NUM[rel[1]] ?? Number(rel[1]);
      const u = rel[2][0];
      const ms = u === "m" ? 60000 : u === "h" ? 3600000 : u === "d" ? 86400000 : 604800000;
      return fin(new Date(ahora.getTime() + valor * ms));
    }

    const mh = quitar(HORA);
    let dia = null, m;
    if (quitar(/\bpasado manana\b/)) dia = masDias(ahora, 2);
    else if (quitar(/\bmanana\b/)) dia = masDias(ahora, 1);
    else if (quitar(/\bhoy\b/)) dia = ahora;
    else if ((m = quitar(/\b(?:el|este|el proximo)\s+(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/))) {
      dia = masDias(ahora, (DIAS.indexOf(m[1]) - ahora.getDay() + 7) % 7 || 7);
    } else if ((m = quitar(new RegExp(`\\b(?:el\\s+)?(\\d{1,2}) de (${MESES.join("|")})\\b`)))) {
      dia = new Date(ahora.getFullYear(), MESES.indexOf(m[2]), Number(m[1]));
      if (dia < aLas(ahora, 0, 0)) dia.setFullYear(dia.getFullYear() + 1);
    }
    if (!mh && !dia) return fin(null);
    if (!mh) return fin(aLas(dia, 8, 0));

    const t = hora24(mh);
    if (!t.marcada && t.h >= 1 && t.h <= 6) t.h += 12;
    let cuando = aLas(dia || ahora, t.h, t.min);
    if (!dia && cuando <= ahora) {
      const tarde = aLas(ahora, t.h + 12, t.min);
      cuando = !t.marcada && t.h < 12 && tarde > ahora ? tarde : masDias(cuando, 1);
    }
    return fin(cuando);
  }

  function pedirPermiso() {
    if (window.Notification && Notification.permission === "default") Notification.requestPermission();
  }

  async function ok(consulta) {
    const { data, error } = await consulta;
    if (error) throw error;
    return data;
  }

  const refrescar = () => window.cargarRecordatorios && window.cargarRecordatorios();

  const esApp = () => !!window.Capacitor?.isNativePlatform?.();
  let ultimas = "";

  // Mensaje pequeño que se quita solo
  function avisoCorto(texto) {
    document.getElementById("avisoCorto")?.remove();
    const a = el("div", { id: "avisoCorto", textContent: texto,
      style: "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:10001;" +
        "background:#0b0f14;color:#fff;border:1px solid var(--cyan);border-radius:14px;padding:10px 18px;white-space:nowrap" });
    document.body.appendChild(a);
    setTimeout(() => a.remove(), 3000);
  }

  // Descarga la voz de cada alarma para que suene sin internet
  async function descargarVoces(lista) {
    const A = window.Capacitor.Plugins.Alarma;
    let bajadas = 0;
    for (const texto of new Set(lista.map((x) => x.texto))) {
      try {
        if (!(await A.faltaVoz({ texto })).falta) continue;
        const frase = `${nombre ? nombre + ", te" : "Te"} recuerdo: ${texto.replace(/[.!]+$/, "")}.`;
        const { data, error } = await window.EV.sb.functions.invoke("voz",
          { body: { texto: frase.replace(/ginoh?/gi, "yino") } });
        if (error) throw error;
        const url = await new Promise((listo) => {
          const f = new FileReader();
          f.onload = () => listo(f.result);
          f.readAsDataURL(new Blob([data]));
        });
        await A.guardarVoz({ texto, datos: url.split(",")[1] });
        bajadas++;
      } catch (e) {
        console.error("Voz de alarma", e);
        avisoCorto("Sin voz: sonará el tono");
        return;
      }
    }
    if (bajadas) avisoCorto("🔊 Voz lista");
  }

  // Entrega a Android las alarmas que vienen
  async function programarNativas() {
    if (!esApp() || !window.EV) return;
    const numero = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0) & 0x3fffffff;
    try {
      const css = getComputedStyle(document.documentElement);
      await window.Capacitor.Plugins.Alarma.estilo({
        main: css.getPropertyValue("--cyan").trim(),
        dim: css.getPropertyValue("--cyan-dim").trim(),
        fuente: window.EV.ajustes().fuente || "clasica"
      });
      const ahora = new Date(), lista = [];
      const recs = await ok(db().select("*").eq("hecho", false).order("cuando"));
      for (const d of recs) {
        const t = d.cuando && new Date(d.cuando);
        if (t && t > ahora) lista.push({ id: numero("r" + d.id), cuando: t.getTime(), texto: d.texto });
      }
      for (const r of await ok(tablaRutinas().select("*").eq("activa", true))) {
        for (let i = 0; i < 14; i++) {
          const dia = masDias(ahora, i);
          if (!r.dias.includes(dia.getDay())) continue;
          for (const hora of new Set(r.items.map((x) => x.hora))) {
            const t = aLas(dia, ...hora.split(":").map(Number));
            const texto = r.items.filter((x) => x.hora === hora).map((x) => x.texto).join(" y ");
            if (t > ahora) lista.push({ id: numero("u" + r.id + isoLocal(t)), cuando: t.getTime(), texto });
          }
        }
      }
      const nuevas = JSON.stringify(lista);
      if (nuevas === ultimas) return;
      await window.Capacitor.Plugins.Alarma.sincronizar({ lista });
      ultimas = nuevas;
      descargarVoces(lista);
    } catch (e) {
      console.error("Alarmas", e);
    }
  }

  async function agregar(texto) {
    pedirPermiso();
    const r = interpretar(texto);
    if (!r.resto) return { ok: false, mensaje: "¿Qué quieres que te recuerde?" };
    if (r.estado === "pasado") return { ok: false, mensaje: "Esa hora ya pasó; dime una futura." };
    await ok(db().insert({ texto: r.resto.slice(0, 200), cuando: r.cuando && r.cuando.toISOString() }));
    refrescar();
    programarNativas();	
    return { ok: true, mensaje: r.cuando ? `Listo, te lo recordaré ${decir(r.cuando)}: ${r.resto}.`
      : "Lo anoté como pendiente, sin hora. Si quieres que te avise, dime cuándo." };
  }

  // ---------- Rutinas ----------
  const SEMANA = [1, 2, 3, 4, 5, 6, 0];            // lunes a domingo
  const LETRA = ["D", "L", "M", "X", "J", "V", "S"];
  const ordenar = (items) => items.sort((a, b) => a.hora.localeCompare(b.hora));

  function textoDias(dias) {
    const k = SEMANA.filter((d) => dias.includes(d));
    if (k.length === 7) return "todos los días";
    if (k.join() === "1,2,3,4,5") return "lunes a viernes";
    if (k.join() === "6,0") return "fines de semana";
    return k.map((d) => DIAS[d]).join(", ");
  }
  const detalle = (r) => `«${r.nombre}» (${textoDias(r.dias)}):\n` +
    r.items.map((x) => `- ${x.hora} ${x.texto}`).join("\n");

  // Separa "a las 10 haré X a las 11 Y" en tareas con su hora
  function leerTareas(texto) {
    const n = norm(texto);
    const marcas = [...n.matchAll(new RegExp(HORA.source, "g"))];
    if (!marcas.length) return [];
    const horaDespues = !limpiar(texto.slice(0, marcas[0].index));
    let anterior = -1;
    return marcas.map((m, i) => {
      const desde = horaDespues ? m.index + m[0].length : i ? marcas[i - 1].index + marcas[i - 1][0].length : 0;
      const hasta = horaDespues ? (marcas[i + 1] ? marcas[i + 1].index : texto.length) : m.index;
      const t = hora24(m);
      if (!t.marcada && t.h < 12 && t.h * 60 + t.min < anterior) t.h += 12;
      anterior = t.h * 60 + t.min;
      return { hora: `${dos(t.h)}:${dos(t.min)}`, texto: mayus(limpiar(texto.slice(desde, hasta).trim())).slice(0, 200) };
    }).filter((x) => x.texto);
  }

  // De "día de clases de lunes a viernes" saca el nombre y los días
  function leerEncabezado(texto) {
    let n = norm(texto), nombre = texto, dias = [];
    const quitar = (re) => {
      let m, hubo = null;
      while ((m = n.match(re))) {
        n = n.slice(0, m.index) + " " + n.slice(m.index + m[0].length);
        nombre = nombre.slice(0, m.index) + " " + nombre.slice(m.index + m[0].length);
        hubo = m;
      }
      return hubo;
    };
    if (quitar(/\b(?:de )?lunes a viernes\b/)) dias = [1, 2, 3, 4, 5];
    if (/\bfin(?:es)? de semana\b/.test(n)) dias = [6, 0];
    quitar(/\b(?:todos los dias|cada dia|diaria)\b/);
    let m;
    while ((m = quitar(/\b(?:los |el )?(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b/))) {
      dias.push(DIAS.indexOf(m[1].replace(/^(sabado|domingo)s$/, "$1")));
    }
    nombre = nombre.replace(/\s+/g, " ").replace(/^[\s,.:]*(?:(?:llamada|que se llame)\s+)?/i, "")
      .replace(/(?:[\s,.:]+(?:y|para|los|el|de))*[\s,.:]*$/i, "");
    if (/^(?:para|de|los|el)$/i.test(nombre)) nombre = "";
    return { nombre: mayus(nombre).slice(0, 60) || "Mi rutina", dias: dias.length ? [...new Set(dias)] : [...SEMANA] };
  }

  const listarRutinas = () => ok(tablaRutinas().select("*").order("creado"));

  // Solo una rutina puede estar encendida
  async function activar(id, si) {
    if (si) {
      pedirPermiso();
      await ok(tablaRutinas().update({ activa: false }).neq("id", id));
    }
    await ok(tablaRutinas().update({ activa: si }).eq("id", id));
    programarNativas();
  }

  // ---------- Órdenes del chat ----------
  let armando = null;      // rutina que se está dictando
  let porActivar = null;   // rutina recién guardada

  async function guardarDictada(r) {
    const fila = await ok(tablaRutinas().insert({ nombre: r.nombre, dias: r.dias, items: ordenar(r.items) }).select("*").single());
    porActivar = fila.id;
    pintar();
    return `Guardé ${detalle(fila)}\n\n¿La activo? (sí / no)`;
  }

  async function atender(texto) {
    const n = norm(texto).replace(/^(?:oye\s+)?(?:e\.?v\.?[,:]?\s+)?/, "");
    const limpio = texto.slice(texto.length - n.length);
    if (/^probar alarma/.test(n) && window.Capacitor?.isNativePlatform?.()) {
      await window.Capacitor.Plugins.Alarma.programar({ id: 999, cuando: Date.now() + 60000, texto: "Prueba de E.V." });
      return "Sonará en 1 minuto. Puedes cerrar la app.";
    }

    if (porActivar) {
      const id = porActivar;
      porActivar = null;
      if (/^(si|dale|claro|activala|ok)\b/.test(n)) { await activar(id, true); pintar(); return "Listo, quedó activada."; }
      if (/^no\b/.test(n)) return "Bien, la dejo guardada y apagada.";
    }

    if (armando) {
      if (/^cancel/.test(n)) { armando = null; return "Cancelé la rutina, no guardé nada."; }
      if (/^(listo|ya esta|eso es todo|terminar|guardar)\b/.test(n)) {
        const r = armando;
        if (!r.items.length) { armando = null; return "No había tareas, así que no guardé nada."; }
        const resp = await guardarDictada(r);
        armando = null;
        return resp;
      }
      const nuevas = leerTareas(limpio);
      if (!nuevas.length) return "No encontré la hora. Dímelo así: «a las 10 estudiar». Para terminar, «listo».";
      armando.items.push(...nuevas);
      return `Anotado (${armando.items.length}). Sigue, o escribe «listo» para guardar.`;
    }

    const crearR = n.match(/^(?:(?:agrega|crea|arma|anota|guarda)(?:me)?\s+(?:una\s+|la\s+)?(?:nueva\s+)?rutina|nueva rutina)\b/);
    if (crearR) {
      const cuerpo = limpio.slice(crearR[0].length);
      const primera = norm(cuerpo).match(HORA);
      let corte = primera ? primera.index : cuerpo.length;
      const puntos = cuerpo.slice(0, corte).indexOf(":");
      if (puntos >= 0) corte = puntos + 1;
      const r = { ...leerEncabezado(cuerpo.slice(0, corte)), items: leerTareas(cuerpo.slice(corte)) };
      if (r.items.length) return guardarDictada(r);
      armando = r;
      return `Dale, «${r.nombre}» (${textoDias(r.dias)}). Dime las tareas con su hora y termina con «listo».`;
    }

    const accion = n.match(/^(activa|enciende|prende|apaga|desactiva|borra|elimina|quita)(?:me)?\s+(?:mi|la)\s+rutina\b\s*/);
    if (accion) {
      const todas = await listarRutinas();
      const buscada = n.slice(accion[0].length).replace(/[.!]+$/, "").trim();
      const apagar = /^(apaga|desactiva)/.test(accion[1]);
      let hay = buscada ? todas.filter((r) => norm(r.nombre).includes(buscada)) : todas;
      if (apagar && !buscada) hay = todas.filter((r) => r.activa);
      if (!hay.length) return "No encontré esa rutina.";
      if (hay.length > 1) return "¿Cuál? Tienes: " + hay.map((r) => r.nombre).join(", ") + ".";
      if (/^(borra|elimina|quita)/.test(accion[1])) await ok(tablaRutinas().delete().eq("id", hay[0].id));
      else await activar(hay[0].id, !apagar);
      pintar();
      return `Listo: ${/^(borra|elimina|quita)/.test(accion[1]) ? "borré" : apagar ? "apagué" : "activé"} «${hay[0].nombre}».`;
    }

    if (/^(?:(?:cual es |cuales son |ver |dime )?mis? rutinas?|que rutinas tengo)\b/.test(n)) {
      const todas = await listarRutinas();
      return todas.length ? todas.map((r) => `${r.activa ? "🟢" : "⚪"} ${detalle(r)}`).join("\n\n")
        : "Todavía no tienes rutinas.";
    }

    if (/^que (?:recordatorios|pendientes) tengo\b/.test(n)) {
      const datos = await ok(db().select("*").eq("hecho", false).order("cuando"));
      return datos.length ? datos.map((d) => `- ${d.cuando ? decir(new Date(d.cuando)) : "sin hora"}: ${d.texto}`).join("\n")
        : "No tienes nada pendiente.";
    }

    const crear = n.match(PEDIDO);
    if (crear) return (await agregar(limpio.slice(crear[0].length))).mensaje;
    return null;
  }

  async function orden(texto) {
    try { return await atender(texto); }
    catch (e) { console.error(e); return "No pude guardar o leer tus recordatorios. Intenta de nuevo."; }
  }

  async function guardarTurno(chatId, texto, respuesta) {
    if (!chatId) chatId = (await ok(window.EV.sb.from("chats").insert({ titulo: texto.slice(0, 40) }).select("id").single())).id;
    const t0 = Date.now();
    await ok(window.EV.sb.from("mensajes").insert([
      { chat_id: chatId, rol: "user", contenido: texto, creado: new Date(t0).toISOString() },
      { chat_id: chatId, rol: "assistant", contenido: respuesta, creado: new Date(t0 + 1).toISOString() },
    ]));
    return chatId;
  }

  // ---------- Sección de rutinas ----------
  let editando = false;

  function el(tag, props, ...hijos) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...hijos);
    return e;
  }
  const boton = (texto, titulo, fn, clase = "boton") => el("button", { className: clase, textContent: texto, title: titulo, onclick: fn });

  function montar() {
    if (document.getElementById("zonaRutinas")) return true;
    const scroll = document.querySelector("#s-recordatorios .scroll");
    if (!scroll) return false;
    const zona = el("div", { id: "zonaRutinas" },
      el("div", { textContent: "MIS RUTINAS", style: "margin:26px 0 8px;letter-spacing:2px;color:var(--cyan)" }),
      el("p", { className: "nota", textContent: "Avisa en los días elegidos mientras esté encendida. Solo una a la vez." }),
      boton("+ Nueva rutina", "Crear rutina", () => formulario()),
      el("div", { id: "formRutina" }),
      el("div", { id: "listaRutinas", style: "margin-top:12px" }));
    scroll.append(zona);
    zona.prepend(selectorModo());
    return true;
  }

  function formulario(r) {
    editando = true;
    const caja = document.getElementById("formRutina");
    const dias = new Set(r ? r.dias : SEMANA);
    const nombre = el("input", { type: "text", maxLength: 60, placeholder: "Nombre, p. ej. Día de clases", value: r ? r.nombre : "" });
    const filas = el("div", {});
    const aviso = el("div", { className: "mensaje error" });
    const fila = (x = {}) => {
      const f = el("div", { style: "display:flex;gap:8px;margin:6px 0" },
        el("input", { type: "time", value: x.hora || "" }),
        el("input", { type: "text", maxLength: 200, placeholder: "Actividad", value: x.texto || "", style: "flex:1;min-width:0" }));
      f.append(boton("×", "Quitar actividad", () => f.remove()));
      filas.append(f);
    };
    (r ? r.items : [{}]).forEach(fila);

    const chips = el("div", { style: "display:flex;gap:6px;flex-wrap:wrap;margin:10px 0" });
    SEMANA.forEach((d) => {
      const c = boton(LETRA[d], DIAS[d], () => { dias.has(d) ? dias.delete(d) : dias.add(d); pintarChip(); });
      const pintarChip = () => {
        c.style.background = dias.has(d) ? "var(--cyan)" : "transparent";
        c.style.color = dias.has(d) ? "#000" : "";
      };
      pintarChip();
      chips.append(c);
    });

    const cerrar = () => { editando = false; caja.replaceChildren(); pintar(); };
    const guardar = async () => {
      const items = [...filas.children].map((f) => {
        const [h, t] = f.querySelectorAll("input");
        return { hora: h.value, texto: t.value.trim() };
      }).filter((x) => x.hora || x.texto);
      if (!nombre.value.trim()) aviso.textContent = "Ponle un nombre.";
      else if (!dias.size) aviso.textContent = "Elige al menos un día.";
      else if (!items.length || items.some((x) => !x.hora || !x.texto)) aviso.textContent = "Cada actividad necesita hora y nombre.";
      else {
        const datos = { nombre: nombre.value.trim(), dias: [...dias], items: ordenar(items) };
        try {
          await ok(r ? tablaRutinas().update(datos).eq("id", r.id) : tablaRutinas().insert(datos));
          cerrar();
        } catch (e) { aviso.textContent = "No se pudo guardar."; }
      }
    };

    caja.replaceChildren(el("div", { className: "rec", style: "display:block;margin-top:10px" },
      nombre, chips, filas, boton("+ Otra actividad", "Añadir actividad", () => fila()), aviso,
      el("div", { style: "display:flex;gap:8px;margin-top:8px" },
        boton("Guardar", "Guardar rutina", guardar), boton("Cancelar", "Descartar", cerrar))));
  }

  async function pintar() {
    if (!montar() || !window.EV) return;
    let todas;
    try { todas = await listarRutinas(); } catch (e) { return; }
    const lista = document.getElementById("listaRutinas");
    lista.replaceChildren(...todas.map((r) => {
      const detalleDiv = el("div", { style: "display:none;width:100%;white-space:pre-line;opacity:.85",
        textContent: r.items.map((x) => `${x.hora}  ${x.texto}`).join("\n") });
      const casilla = el("input", { type: "checkbox", checked: r.activa });
      casilla.onchange = async () => { await activar(r.id, casilla.checked); pintar(); };
      return el("div", { className: "rec" },
        el("span", { className: "txt", textContent: r.nombre }),
        el("span", { className: "cuando", textContent: textoDias(r.dias) }),
        el("label", { className: "interruptor", title: "Encender o apagar" }, casilla, el("span", { className: "pista" })),
        boton("👁", "Ver actividades", () => { detalleDiv.style.display = detalleDiv.style.display === "none" ? "block" : "none"; }, "acc"),
        boton("✎", "Editar", () => formulario(r), "acc"),
        boton("×", "Eliminar", async () => {
          if (!lista.dataset.borrar || lista.dataset.borrar !== r.id) {
            lista.dataset.borrar = r.id;
            avisar(`Pulsa × otra vez para borrar «${r.nombre}»`, false);
            return;
          }
          await ok(tablaRutinas().delete().eq("id", r.id));
          pintar();
        }, "acc borrar"),
        detalleDiv);
    }));
  }

  // ---------- Ventana de recordatorios ----------
  function paraVentana(d) {
    const f = d.cuando ? new Date(d.cuando) : null;
    const ahora = new Date();
    const dif = f ? Math.round((aLas(f, 0, 0) - aLas(ahora, 0, 0)) / 86400000) : 0;
    const grupo = d.hecho ? "hechos" : !f ? "sinhora" : f < ahora ? "vencidos" : dif === 0 ? "hoy"
      : dif === 1 ? "manana" : dif <= 7 ? "semana" : "despues";
    return { id: d.id, texto: d.texto, hecho: d.hecho, grupo, vencido: grupo === "vencidos",
      avisado: !!d.avisado, cuando: f ? decir(f) : "", iso: f ? isoLocal(f) : "" };
  }

  const cambiar = (id, datos) => ok(db().update(datos).eq("id", id));
  const vencidos = async () => (await ok(db().select("id").eq("hecho", false).lt("cuando", new Date().toISOString()))).length;

  const metodos = {
    async listar_recordatorios() {
      programarNativas();	
      if (!editando) pintar();
      const items = (await ok(db().select("*").order("cuando"))).map(paraVentana);
      return { items, vencidos: items.filter((x) => x.vencido).length };
    },
    async contar_recordatorios() { return { vencidos: await vencidos() }; },
    async previsualizar_recordatorio(texto) {
      if (!texto.trim()) return { estado: "vacio" };
      const r = interpretar(texto);
      return { estado: r.estado, cuando: r.cuando ? decir(r.cuando) : "", texto: r.resto };
    },
    agregar_recordatorio: agregar,
    async editar_recordatorio(id, texto, iso) {
      if (!texto.trim()) return { ok: false, mensaje: "El texto no puede quedar vacío." };
      await cambiar(id, { texto: texto.trim(), cuando: iso ? new Date(iso).toISOString() : null, avisado: null });
      return { ok: true };
    },
    async posponer_recordatorio(id, opcion) {
      const f = opcion === "manana" ? aLas(masDias(new Date(), 1), 8, 0)
        : new Date(Date.now() + (opcion === "1h" ? 3600000 : 600000));
      await cambiar(id, { cuando: f.toISOString(), avisado: null });
    },
    async marcar_recordatorio(id, hecho) { await cambiar(id, { hecho }); },
    async borrar_recordatorio(id) { await ok(db().delete().eq("id", id)); },
    async quitar_recordatorios_hechos() { await ok(db().delete().eq("hecho", true)); },
  };

  // ---------- Avisos (solo con la app abierta) ----------
  // ---------- Frases de los avisos ----------
  // El tono se elige por palabras del texto. La primera categoría que coincide gana.
  const TONOS = [
    [/medicin|pastilla|doctor|medic|cita|pagar|funeral|hospital/, []],
    [/examen|prueba|estudi|tarea|deber|proyecto|exposicion|repasar|clase|program|entrega/,
      ["¡Con todo!", "Tú puedes con esto.", "Un paso a la vez, vas bien.", "Que esa nota lo agradezca.", "Concentración y a darle."]],
    [/ejercicio|correr|gym|gimnasio|entren|salta|camina|trota|bici|pesas/,
      ["¡A moverse!", "Dale con energía.", "Ve más allá de tus límites.", "Tu yo de mañana te lo agradece."]],
    [/jugar|juego|pelicula|serie|fiesta|cine|salir|bailar|cumple|pasear/,
      ["¡Que lo disfrutes!", "Esto sí da gusto recordarlo.", "¡A pasarla bien!", "Diversión a la vista."]],
    [/dormir|descansar|acostar|siesta/,
      ["Que descanses.", "Deja el celular un rato.", "Te lo has ganado."]],
    [/desayun|almorz|almuerz|comer|cenar|merend/,
      ["¡Buen provecho!", "Con el estómago lleno se piensa mejor.", "Disfruta esa comida", "Que esté rico, buen provecho."]],
  ];
  const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
  let nombre = "";

  async function cargarNombre() {
    try {
      const { data } = await window.EV.sb.from("ajustes").select("datos").maybeSingle();
      const meta = (await window.EV.sb.auth.getUser()).data.user?.user_metadata || {};
      nombre = data?.datos?.nombre || String(meta.full_name || meta.name || "").split(" ")[0];
    } catch (e) {}
  }

  function frase(texto, hora) {
    let t = texto.charAt(0).toLowerCase() + texto.slice(1).replace(/[.!]+$/, "");
    const esVerbo = /^\S+[aei]r(me|se|te)?(?!\S)/i.test(t);
    t = t.replace(/^(\S+[aei]r)me(?!\S)/i, "$1te")               // levantarme -> levantarte
      .replace(/(^|\s)mi(s?)(?=\s)/gi, "$1tu$2");                 // mi examen -> tu examen
    const son = /^(01|13):/.test(hora) ? "Es la" : "Son las";
    const quien = nombre && Math.random() < 0.5 ? nombre : "";
    const base = esVerbo
      ? [`No te olvides de ${t}. ${son} ${hora}.`, `${son} ${hora}, toca ${t}.`, `Ya es hora de ${t} (${hora}).`,
         `${son} ${hora}: momento de ${t}.`, `Aviso de las ${hora}: te toca ${t}.`, `Te recuerdo ${t}. ${son} ${hora}.`]
      : [`No te olvides: ${t}. ${son} ${hora}.`, `${son} ${hora}. Te recuerdo: ${t}.`,
         `Aviso de las ${hora}: ${t}.`, `Pendiente para ahora (${hora}): ${t}.`];
    let f = azar(base);
    if (quien) f = `${quien}, ${f.charAt(0).toLowerCase()}${f.slice(1)}`;
    const tono = TONOS.find(([re]) => re.test(norm(t)));
    return tono && tono[1].length ? `${f} ${azar(tono[1])}` : f;
  }


  // ---------- Voz: Elvira (Azure); si falla, la del navegador ----------
  let turnoVoz = 0;
  const audio = new Audio();

  const guardados = new Map();

  async function conElvira(texto, turno) {
    let url = guardados.get(texto);
    if (!url) {
      const { data, error } = await window.EV.sb.functions.invoke("voz", { body: { texto } });
      if (error) throw error;
      url = URL.createObjectURL(new Blob([data], { type: "audio/mpeg" }));
      guardados.set(texto, url);
    }
    if (turno !== turnoVoz) return;
    audio.src = url;
    await audio.play();
    await new Promise((listo) => { audio.onended = audio.onpause = audio.onerror = listo; });
  }

  async function hablar(texto) {
    const turno = ++turnoVoz;
    audio.pause();
    speechSynthesis.cancel();
    const limpio = texto.replace(/```[\s\S]*?```/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/https?:\/\/\S+|\[\d+\]|[*_#`>|]|\p{Extended_Pictographic}/gu, "")
      // Solo cambia cómo suena
      .replace(/E\.V\.(?=\s*$|\s+[A-ZÁÉÍÓÚ¿¡])/g, "ivi.")
      .replace(/(?<![\p{L}\d])E\.?V\.?(?![\p{L}\d])/gu, "ivi")
      .replace(/(?<!\p{L})ginoh?(?!\p{L})/giu, "yino").trim();
    // Trozos de hasta 1000 caracteres, cortando al final de una frase
    const trozos = limpio.match(/[\s\S]{1,1000}(?=[.!?\n\s]|$)|[\s\S]{1,1000}/g) || [];
    for (const trozo of trozos) {
      if (turno !== turnoVoz) break;
      try {
        await conElvira(trozo.trim(), turno);
      } catch (e) {
        console.error("Voz", e);
        if (turno !== turnoVoz) break;
        await new Promise((listo) => {
          const u = new SpeechSynthesisUtterance(trozo);
          u.lang = "es-ES";
          u.onend = u.onerror = listo;
          speechSynthesis.speak(u);
        });
      }
    }
    return { ok: true };
  }

  Object.assign(metodos, {
    leer_respuesta: hablar,
    async detener_lectura() { turnoVoz++; audio.pause(); speechSynthesis.cancel(); },
  });
  
    // ---------- Avisos y alarma ----------
  const modoAviso = () => { try { return localStorage.getItem("evAviso") || "ambas"; } catch (e) { return "ambas"; } };
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  let alarma = null, ctx = null;

  // El navegador solo deja sonar después de un toque
  document.addEventListener("pointerdown", () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { ctx = ctx || new AC(); ctx.resume(); }
  });

  function pitidos() {
    if (navigator.vibrate) navigator.vibrate([400, 200, 400]);
    if (!ctx) return;
    for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.3;
      o.frequency.value = 880;
      g.gain.value = 0.2;
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.15);
    }
  }


  function selectorNativo() {
    const s = el("select", { className: "boton" },
      ...[["ambas", "Tono y voz"], ["voz", "Solo voz"], ["tono", "Solo tono"]]
        .map(([value, textContent]) => el("option", { value, textContent })));
    s.value = localStorage.getItem("evModoNativo") || "ambas";
    s.onchange = () => {
      localStorage.setItem("evModoNativo", s.value);
      window.Capacitor.Plugins.Alarma.ajustar({ modo: s.value });
    };
    return el("div", { style: "margin-top:20px;display:flex;gap:8px;flex-wrap:wrap;align-items:center" },
      "Al sonar: ", s,
      boton("Elegir tono", "Tonos del teléfono", () => window.Capacitor.Plugins.Alarma.elegirTono()));
  }

  function selectorModo() {
    if (esApp()) return selectorNativo();
    const s = el("select", { className: "boton" },
      ...[["ambas", "Alarma y notificación"], ["alarma", "Solo alarma"], ["notificacion", "Solo notificación"]]
        .map(([value, textContent]) => el("option", { value, textContent })));
    s.value = modoAviso();
    s.onchange = () => { try { localStorage.setItem("evAviso", s.value); } catch (e) {} };
    return el("div", { style: "margin-top:20px" }, "Al avisar: ", s);
  }

  async function sonar(a) {
    const inicio = Date.now();
    while (alarma === a && Date.now() - inicio < 120000) {
      pitidos();
      await esperar(1500);
      if (alarma === a) await hablar(a.textos.join(" "));
      await esperar(3000);
    }
  }

  function callar() {
    alarma.panel.remove();
    alarma = null;
    turnoVoz++;
    audio.pause();
    speechSynthesis.cancel();
  }

  function abrirAlarma(texto) {
    if (alarma) {
      alarma.textos.push(texto);
      alarma.lista.textContent = alarma.textos.join("\n");
      return;
    }
    const lista = el("div", { textContent: texto, style: "white-space:pre-line;margin:16px 0" });
    const posponer = boton("Posponer 5 min", "Volver a sonar luego", () => {
      const textos = alarma.textos;
      callar();
      setTimeout(() => textos.forEach((t) => avisar(t)), 5 * 60000);
    });
    const panel = el("div", { style: "position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center" },
      el("div", { style: "background:#0b0f14;color:#fff;border:1px solid var(--cyan);border-radius:18px;padding:24px;max-width:85vw;text-align:center" },
        el("div", { textContent: "⏰", style: "font-size:42px" }), lista,
        el("div", { style: "display:flex;gap:10px;justify-content:center" }, boton("Apagar", "Apagar la alarma", callar), posponer)));
    document.body.appendChild(panel);
    alarma = { panel, lista, textos: [texto] };
    sonar(alarma);
  }

  function avisar(texto, sistema = true) {
    let caja = document.getElementById("avisosRec");
    if (!caja) {
      caja = el("div", { id: "avisosRec", style: "position:fixed;right:16px;top:80px;z-index:9999;display:flex;flex-direction:column;gap:8px;max-width:min(320px,85vw)" });
      document.body.appendChild(caja);
    }
    const a = el("button", { textContent: "🔔 " + texto + "  ×", title: "Cerrar",
      style: "background:#0b0f14;color:#fff;border:1px solid var(--cyan);border-radius:14px;padding:14px 16px;text-align:left;font:inherit;cursor:pointer" });
    a.onclick = () => a.remove();
    caja.appendChild(a);
    if (!sistema) return;
    if (esApp()) return;
    const modo = modoAviso();
    if (modo === "notificacion") hablar(texto);
    else abrirAlarma(texto);
    try {
      if (modo !== "alarma" && window.Notification && Notification.permission === "granted") new Notification("E.V.", { body: texto });
    } catch (e) {}
  }

  async function revisar() {
    if (!window.EV) return;
    programarNativas();
    await cargarNombre();
    const ahora = new Date();
    const { data } = await db().select("*").eq("hecho", false).is("avisado", null).lte("cuando", ahora.toISOString());
    for (const d of data || []) {
      // Solo avisa quien logra marcarlo (evita avisos dobles con dos pestañas)
      const r = await db().update({ avisado: ahora.toISOString() }).eq("id", d.id).is("avisado", null).select("id");
      if (r.data && r.data.length) { avisar(frase(d.texto, isoLocal(new Date(d.cuando)).slice(11))); refrescar(); }
    }
    await revisarRutina(ahora);
  }

  async function revisarRutina(ahora) {
    const { data } = await tablaRutinas().select("*").eq("activa", true);
    for (const r of data || []) {
      if (!r.dias.includes(ahora.getDay())) continue;
      for (const x of r.items) {
        const [h, m] = x.hora.split(":").map(Number);
        const atraso = ahora - aLas(ahora, h, m);
        const clave = isoLocal(aLas(ahora, h, m));
        // Si abres la app más de 15 minutos tarde, esa actividad ya no se avisa
        if (atraso < 0 || atraso > 15 * 60000 || (r.avisado || "") >= clave) continue;
        const marca = await tablaRutinas().update({ avisado: clave }).eq("id", r.id)
          .or(`avisado.is.null,avisado.lt."${clave}"`).select("id");
        if (!marca.data || !marca.data.length) continue;
        r.avisado = clave;
        avisar(frase(r.items.filter((y) => y.hora === x.hora).map((y) => y.texto).join(" y "), x.hora));
      }
    }
  }

  window.EVRec = { metodos, orden, guardarTurno };
  window.addEventListener("ev-listo", revisar);
  setInterval(revisar, 20000);
})();
