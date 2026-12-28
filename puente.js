// puente.js: conecta la interfaz de E.V. con Supabase (reemplaza al puente de Python)
(function () {
  const SUPABASE_URL = "https://fdzhbqzwfmnmxwselfkv.supabase.co";
  const SUPABASE_KEY = "sb_publishable_UON4crv-qYvyo4hmXsqwAw_noMw13qt";
    // Guarda una copia de lo que se lee, para mostrarlo sin internet
  async function conCopia(url, opciones = {}) {
    const metodo = opciones.method || "GET";
    const sirve = ["GET", "HEAD"].includes(metodo) && String(url).includes("/rest/v1/") && !/=lte?\./.test(url);
    const clave = "evc:" + metodo + url;
    try {
      const r = await fetch(url, opciones);
      if (sirve && r.ok) {
        const copia = { cuerpo: await r.clone().text(), rango: r.headers.get("content-range") || "" };
        try { localStorage.setItem(clave, JSON.stringify(copia)); } catch (e) {}
      }
      return r;
    } catch (error) {
      const c = sirve && JSON.parse(localStorage.getItem(clave));
      if (!c) throw error;
      return new Response(metodo === "HEAD" ? null : c.cuerpo,
        { headers: { "Content-Type": "application/json", "content-range": c.rango } });
    }
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: conCopia } });

  const TEMAS = {
    cian:    { main: "#00f0ff", dim: "#00a9c4" },
    rosa:    { main: "#ff2bd6", dim: "#bf1fa0" },
    morado:  { main: "#b36bff", dim: "#7d3fd6" },
    naranja: { main: "#ff8a1f", dim: "#c2620f" },
    verde:   { main: "#2dff9e", dim: "#00b86a" }
  };
  const IDIOMAS = ["es", "en", "fr", "pt", "de", "it", "ja", "ko", "zh"];

  const FUENTES = {
    clasica:  { nombre: "Clásica",                   css: "'Times New Roman', serif",     gf: null },
    exo:      { nombre: "Futurista suave (Exo 2)",   css: "'Exo 2', sans-serif",          gf: "Exo+2:wght@400;700" },
    grotesk:  { nombre: "Moderna (Space Grotesk)",   css: "'Space Grotesk', sans-serif",  gf: "Space+Grotesk:wght@400;700" },
    michroma: { nombre: "Michroma",                  css: "'Michroma', sans-serif",       gf: "Michroma" },
    orbitron: { nombre: "Orbitron",                  css: "'Orbitron', sans-serif",       gf: "Orbitron:wght@400;700" },
    audiowide:{ nombre: "Audiowide",                 css: "'Audiowide', sans-serif",      gf: "Audiowide" },
    mono:     { nombre: "Terminal (JetBrains Mono)", css: "'JetBrains Mono', monospace",  gf: "JetBrains+Mono:wght@400;700" },
    lora:     { nombre: "Elegante (Lora)",           css: "'Lora', serif",                gf: "Lora:wght@400;700" }
  };

  // Solo se descarga la letra que la persona elige, no todas.
  function aplicarFuente(id) {
    const f = FUENTES[id] || FUENTES.clasica;
    if (f.gf && !document.getElementById("gf-" + id)) {
      const l = document.createElement("link");
      l.id = "gf-" + id;
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=" + f.gf + "&display=swap";
      document.head.appendChild(l);
    }
    document.documentElement.style.setProperty("--fuente", f.css);
  }

  let chatActual = null;
  let usuario = null;
  let ajustes = {};

  async function sesion() {
    const r = await Promise.race([sb.auth.getSession(), new Promise((ok) => setTimeout(ok, 4000))]);
    if (r?.data?.session) return r.data.session;
    // Sin internet se usa la sesión guardada
    return JSON.parse(localStorage.getItem("sb-fdzhbqzwfmnmxwselfkv-auth-token"));
  }

  function cabeceras(s) {
    return {
      "Content-Type": "application/json",
      "apikey": SUPABASE_KEY,
      "Authorization": "Bearer " + s.access_token
    };
  }

  function primerNombre() {
    const m = (usuario && usuario.user_metadata) || {};
    return (m.full_name || m.name || "").split(" ")[0] || "";
  }

  function nombreMostrado() {
    return ajustes.nombre !== undefined ? ajustes.nombre : primerNombre();
  }

  function hexARgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(",");
  }

  function aplicarTema(nombre) {
    const t = TEMAS[nombre];
    if (!t) return false;
    const e = document.documentElement.style;
    e.setProperty("--cyan", t.main);
    e.setProperty("--cyan-dim", t.dim);
    e.setProperty("--cyan-rgb", hexARgb(t.main));
    return true;
  }

  async function cargarAjustes() {
    const { data } = await sb.from("ajustes").select("datos").maybeSingle();
    ajustes = (data && data.datos) || {};
  }

  async function guardarAjustes(parche) {
    Object.assign(ajustes, parche);
    const { error } = await sb.from("ajustes").upsert({
      user_id: usuario.id, datos: ajustes, actualizado: new Date().toISOString()
    });
    return !error;
  }

    // Muestra qué claves están guardadas (solo las últimas 4 letras) al abrir el panel.
  async function mostrarEstadoClaves() {
    const s = await sesion();
    if (!s) return;
    try {
      const r = await fetch(SUPABASE_URL + "/functions/v1/claves", {
        method: "POST",
        headers: cabeceras(s),
        body: JSON.stringify({ accion: "estado" })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) return;
      ["groq", "gemini", "tavily", "anthropic"].forEach(function (c) {
        const i = document.getElementById(c);
        if (!i) return;
        i.placeholder = d.claves[c]
          ? "Guardada: ••••" + d.claves[c] + " (escribe para reemplazarla)"
          : "Sin configurar";
      });
    } catch (e) {}
  }

    // Copia de la apariencia en el navegador, para abrir ya con tus colores, letra e imagen
  function guardarCacheVisual() {
    try {
      const e = document.documentElement.style;
      const gf = document.getElementById("gf-" + (ajustes.fuente || ""));
      localStorage.setItem("ev_visual", JSON.stringify({
        main: e.getPropertyValue("--cyan"),
        dim: e.getPropertyValue("--cyan-dim"),
        rgb: e.getPropertyValue("--cyan-rgb"),
        fuente: e.getPropertyValue("--fuente"),
        gf: gf ? gf.href : null,
        fondoImg: ajustes.fondoImg || null
      }));
    } catch (err) {}
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") guardarCacheVisual();
  });
  window.addEventListener("pagehide", guardarCacheVisual);

  function revelar() { document.documentElement.classList.remove("cargando"); }

  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
    "septiembre", "octubre", "noviembre", "diciembre"];

  // Fecha y hora de quien escribe, con los días de la semana ya calculados
  function fechaParaIA() {
    const h = new Date();
    const hh = String(h.getHours()).padStart(2, "0");
    const mm = String(h.getMinutes()).padStart(2, "0");
    const prox = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date(h.getTime() + i * 86400000);
      prox.push(DIAS[d.getDay()] + " " + d.getDate() + "/" + (d.getMonth() + 1));
    }
    return "Hoy es " + DIAS[h.getDay()] + " " + h.getDate() + " de " + MESES[h.getMonth()] +
      " de " + h.getFullYear() + ". Hora actual: " + hh + ":" + mm +
      ". Próximos días: " + prox.join(", ") + ".";
  }
  
  
  const metodos = {
    // ---------------- Chat ----------------
    async enviar(texto, idPeticion, nivel, rutas, web) {
      texto = (texto || "").trim();
      const archivos = window.EVAdj ? window.EVAdj.tomar(rutas) : [];
      if (!texto && archivos.length) texto = "Resume este archivo.";
      if (!texto) return { ok: false };
      const s = await sesion();
      if (!s) { location.replace("index.html"); return { ok: false }; }
      const local = !archivos.length && window.EVRec && await window.EVRec.orden(texto);
      if (local) {
        try { chatActual = await window.EVRec.guardarTurno(chatActual, texto, local); } catch (e) {}
        return { ok: true, texto: local, modelo: "E.V.", fuentes: [] };
      }
      try {
        const r = await fetch(SUPABASE_URL + "/functions/v1/chat", {
          method: "POST",
          headers: cabeceras(s),
          body: JSON.stringify({mensaje: texto, chat_id: chatActual, idioma: ajustes.idioma || "es", fecha: fechaParaIA(), web: !!web , nivel, archivos
          })
        });
        const d = await r.json();
        if (d.chat_id) chatActual = d.chat_id;
        if (r.ok && d.respuesta) {
           return { ok: true, texto: d.respuesta, modelo: d.modelo || "", fuentes: d.fuentes || [] };
        }
        // Los avisos útiles (por ejemplo, falta la clave) se muestran como mensaje de E.V.
        if (d.error) return { ok: true, texto: "⚠️ " + d.error, modelo: "", fuentes: [] };
        return { ok: false };
      } catch (e) {
        return { ok: false };
      }
    },

    async cancelar() {},

    async recortar_historial(turno) {
      if (!chatActual) return;
      const { data } = await sb.from("mensajes").select("id")
        .eq("chat_id", chatActual).order("creado", { ascending: true });
      const ids = (data || []).slice(turno * 2).map((m) => m.id);
      if (ids.length) await sb.from("mensajes").delete().in("id", ids);
    },

    async obtener_historial() {
      if (!chatActual) return [];
      const { data } = await sb.from("mensajes").select("rol, contenido, fuentes")
        .eq("chat_id", chatActual).order("creado", { ascending: true });
      return (data || []).map((m, i) => ({
        rol: m.rol === "user" ? "usuario" : "ev",
        texto: m.contenido,
        fuentes: m.fuentes,
        turno: Math.floor(i / 2)
      }));
    },

    async nuevo_chat() { chatActual = null; },

    async listar_chats() {
      const { data } = await sb.from("chats").select("id, titulo, creado")
        .order("creado", { ascending: false });
      setTimeout(revelar, 80);
      return {
        chats: (data || []).map((c) => ({
          id: c.id, titulo: c.titulo, actualizado: Date.parse(c.creado) / 1000
        })),
        actual: chatActual
      };
    },

    async abrir_chat(id) {
      const { count } = await sb.from("mensajes")
        .select("id", { count: "exact", head: true }).eq("chat_id", id);
      if (!count) return { ok: false };
      chatActual = id;
      return { ok: true };
    },

    async renombrar_chat(id, titulo) {
      titulo = (titulo || "").trim().slice(0, 60);
      if (!titulo) return false;
      const { error } = await sb.from("chats").update({ titulo }).eq("id", id);
      return !error;
    },

    async borrar_chat(id) {
      const eraActual = id === chatActual;
      const { error } = await sb.from("chats").delete().eq("id", id);
      if (!error && eraActual) chatActual = null;
      return { ok: !error, era_actual: eraActual };
    },

    // ---------------- Ajustes por cuenta ----------------
    async obtener_ajustes() {
      return {
        tema: ajustes.tema || "cian",
        idioma: ajustes.idioma || "es",
        fondo: ajustes.fondo !== false
      };
    },
    async cambiar_color(n) {
      if (!aplicarTema(n)) return false;
      await guardarAjustes({ tema: n });
      return true;
    },
    async cambiar_idioma(c) {
      if (!IDIOMAS.includes(c)) return false;
      await guardarAjustes({ idioma: c });
      return true;
    },
    async cambiar_fondo(a) { await guardarAjustes({ fondo: !!a }); },
    async obtener_nombre() { return nombreMostrado(); },
    async guardar_nombre(n) { await guardarAjustes({ nombre: (n || "").trim().slice(0, 30) }); },
    async obtener_nivel_chat() { return ajustes.nivel || "bajo"; },
    async guardar_nivel_chat(n) {
      if (["bajo", "medio", "alto"].includes(n)) await guardarAjustes({ nivel: n });
    },
    async obtener_web_chat() { return !!ajustes.web; },
    async guardar_web_chat(a) { await guardarAjustes({ web: !!a }); },
    async listar_perfiles() {
      return { perfiles: [{ nombre: nombreMostrado() || "Perfil", activo: true }] };
    },

    // ---------------- Memoria ----------------
    async listar_memoria() {
      const { data, error } = await sb.from("memoria").select("id, texto").order("creado");
      if (error) throw error;
      return { datos: data || [] };
    },
    async agregar_memoria(texto) {
      texto = (texto || "").replace(/\s+/g, " ").replace(/^[ .,;:!?¡¿]+|[ .,;:!?¡¿]+$/g, "");
      if (!texto) return { resultado: "vacio" };
      if (texto.length > 200) return { resultado: "largo" };
      const { data, error } = await sb.from("memoria").select("texto");
      if (error) return { resultado: "error" };
      const norm = (t) => t.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
      if (data.some((d) => norm(d.texto) === norm(texto))) return { resultado: "repetido" };
      if (data.length >= 40) return { resultado: "lleno" };
      const r = await sb.from("memoria").insert({ texto });
      return { resultado: r.error ? "error" : "ok" };
    },
    async borrar_memoria(id) {
      const { error } = await sb.from("memoria").delete().eq("id", id);
      return { ok: !error };
    },
    async vaciar_memoria() {
      const { error } = await sb.from("memoria").delete().eq("user_id", usuario.id);
      return { ok: !error };
    },
    
    // ---------------- Claves de API ----------------
    async guardar_claves(gemini, tavily, groq, anthropic) {
      const s = await sesion();
      if (!s) return { ok: false, error: "Sin sesión" };
      try {
        const r = await fetch(SUPABASE_URL + "/functions/v1/claves", {
          method: "POST",
          headers: cabeceras(s),
          body: JSON.stringify({ accion: "guardar", gemini, tavily, groq, anthropic })
        });
        const d = await r.json();
        return r.ok && d.ok ? { ok: true } : { ok: false, error: d.error || "No se pudo guardar" };
      } catch (e) {
        return { ok: false, error: "No se pudo conectar" };
      }
    },
    async reiniciar() { location.reload(); },

    async abrir_enlace(url) { window.open(url, "_blank", "noopener"); }
  };

    // Para que colores.js pueda leer y guardar los ajustes
  window.EV = { ajustes: function () { return ajustes; }, guardar: guardarAjustes, sb: sb, uid: function () { return usuario.id; } };
  
  // Lo que todavía no existe falla con calma: el HTML ya lo envuelve en try/catch.
  window.pywebview = {
    api: new Proxy({}, {
      get: (_, nombre) => (...args) => {
        const f = metodos[nombre] || (window.EVRec && window.EVRec.metodos[nombre]);
        if (!f) return Promise.reject(new Error("Aún no disponible: " + String(nombre)));
        return Promise.resolve().then(() => f(...args));
      }
    })
  };

  // Si no hay sesión, al login; si la hay, se cargan los ajustes y se avisa a la interfaz.
  async function arrancar() {
    const s = await sesion();
    if (!s) { location.replace("index.html"); return; }
    usuario = s.user;
    try { await cargarAjustes(); } catch (e) {}
    aplicarTema(ajustes.tema || "cian");
    aplicarFuente(ajustes.fuente || "clasica");
    const selFuente = document.getElementById("selFuente");
    if (selFuente) {
      Object.keys(FUENTES).forEach(function (id) {
        const o = document.createElement("option");
        o.value = id;
        o.textContent = FUENTES[id].nombre;
        selFuente.appendChild(o);
      });
      selFuente.value = ajustes.fuente || "clasica";
      selFuente.addEventListener("change", function () {
        aplicarFuente(selFuente.value);
        guardarAjustes({ fuente: selFuente.value });
      });
    }
    window.dispatchEvent(new Event("ev-listo"));
    window.dispatchEvent(new Event("pywebviewready"));
    setTimeout(revelar, 1500);
    if (ajustes.fondo === false) {
      setTimeout(function () {
        const c = document.getElementById("chkFondo");
        if (c) { c.checked = false; c.dispatchEvent(new Event("change")); }
      }, 600);
    }
  }
  window.addEventListener("load", arrancar);

  // En pantallas angostas, elegir algo del panel lo cierra.
  window.addEventListener("load", function () {
    const lateral = document.getElementById("lateral");
    const btClaves = document.getElementById("btClaves");
    if (btClaves) btClaves.addEventListener("click", mostrarEstadoClaves);
    lateral.addEventListener("click", function (e) {
      if (window.innerWidth > 820) return;
      if (!e.target.closest(".it") || e.target.closest(".acc-chat, input")) return;
      if (lateral.classList.contains("fijo")) document.getElementById("btPanel").click();
    });
  });
    // Menú de perfil: sin "Nuevo perfil" y con "Cerrar sesión"
  window.addEventListener("load", function () {
    const mp = document.getElementById("menuPerfil");
    if (!mp) return;
    new MutationObserver(function () {
      if (!mp.children.length || mp.querySelector(".cerrar-sesion")) return;
      if (usuario && usuario.email) {
        const c = document.createElement("div");
        c.className = "nota correo-sesion";
        c.textContent = usuario.email;
        mp.appendChild(c);
      }
      const f = document.createElement("div");
      f.className = "perfil cerrar-sesion";
      f.innerHTML = "<span></span><span>Cerrar sesión</span>";
      f.addEventListener("click", async function () {
        try {
          localStorage.removeItem("ev_visual");
          localStorage.removeItem("ev_fondo_cache");
        } catch (e) {}
	Object.keys(localStorage).filter((k) => k.startsWith("evc:")).forEach((k) => localStorage.removeItem(k));
        await window.Capacitor?.Plugins?.Alarma?.sincronizar({ lista: [] });
        await sb.auth.signOut();
        location.replace("index.html");
      });
      mp.appendChild(f);
    }).observe(mp, { childList: true });
  });
})();
