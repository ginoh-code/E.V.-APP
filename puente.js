// puente.js: conecta la interfaz de E.V. con Supabase (reemplaza al puente de Python)
(function () {
  const SUPABASE_URL = "https://fdzhbqzwfmnmxwselfkv.supabase.co";
  const SUPABASE_KEY = "sb_publishable_UON4crv-qYvyo4hmXsqwAw_noMw13qt";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  let chatActual = null;
  let usuario = null;
  const prefs = { nivel: "medio", web: false }; // por ahora solo en esta pestaña

  async function sesion() {
    const { data } = await sb.auth.getSession();
    return data.session;
  }

  function primerNombre() {
    const m = (usuario && usuario.user_metadata) || {};
    return (m.full_name || m.name || "").split(" ")[0] || "";
  }

  const metodos = {
    // ---------------- Chat ----------------
    async enviar(texto, idPeticion, nivel, rutas, web) {
      texto = (texto || "").trim();
      if (!texto) return { ok: false };
      const s = await sesion();
      if (!s) { location.replace("index.html"); return { ok: false }; }
      try {
        const r = await fetch(SUPABASE_URL + "/functions/v1/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "apikey": SUPABASE_KEY,
            "Authorization": "Bearer " + s.access_token
          },
          body: JSON.stringify({ mensaje: texto, chat_id: chatActual })
        });
        const d = await r.json();
        if (d.chat_id) chatActual = d.chat_id;
        if (!r.ok || !d.respuesta) return { ok: false };
        return { ok: true, texto: d.respuesta, modelo: "gpt-oss-120b", fuentes: [] };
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
      const { data } = await sb.from("mensajes").select("rol, contenido")
        .eq("chat_id", chatActual).order("creado", { ascending: true });
      return (data || []).map((m, i) => ({
        rol: m.rol === "user" ? "usuario" : "ev",
        texto: m.contenido,
        turno: Math.floor(i / 2)
      }));
    },

    async nuevo_chat() { chatActual = null; },

    async listar_chats() {
      const { data } = await sb.from("chats").select("id, titulo, creado")
        .order("creado", { ascending: false });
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

    // ---------------- Preferencias y perfil ----------------
    async obtener_nivel_chat() { return prefs.nivel; },
    async guardar_nivel_chat(n) { if (["bajo", "medio", "alto"].includes(n)) prefs.nivel = n; },
    async obtener_web_chat() { return prefs.web; },
    async guardar_web_chat(a) { prefs.web = !!a; },
    async obtener_nombre() { return primerNombre(); },
    async listar_perfiles() {
      return { perfiles: [{ nombre: primerNombre() || "Perfil", activo: true }] };
    },

    async abrir_enlace(url) { window.open(url, "_blank", "noopener"); }
  };

  // Lo que todavía no existe falla con calma: el HTML ya lo envuelve en try/catch.
  window.pywebview = {
    api: new Proxy({}, {
      get: (_, nombre) => (...args) => {
        const f = metodos[nombre];
        if (!f) return Promise.reject(new Error("Aún no disponible: " + String(nombre)));
        return Promise.resolve().then(() => f(...args));
      }
    })
  };

  // Si no hay sesión, a la pantalla de login; si la hay, se le avisa a la interfaz.
  async function arrancar() {
    const s = await sesion();
    if (!s) { location.replace("index.html"); return; }
    usuario = s.user;
    window.dispatchEvent(new Event("pywebviewready"));
  }
  window.addEventListener("load", arrancar);

    // En pantallas angostas, elegir algo del panel lo cierra.
  window.addEventListener("load", function () {
    const lateral = document.getElementById("lateral");
    lateral.addEventListener("click", function (e) {
      if (window.innerWidth > 820) return;
      if (!e.target.closest(".it") || e.target.closest(".acc-chat, input")) return;
      if (lateral.classList.contains("fijo")) document.getElementById("btPanel").click();
    });
  });
})();
