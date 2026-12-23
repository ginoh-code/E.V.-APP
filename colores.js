// colores.js: personalizar el color principal y el secundario con una rueda
(function () {
  let rueda = null;
  let objetivo = "main";
  let estado = null;   // colores actuales: así no se leen del estilo en cada movimiento
  let cuadro = null;

  function hexARgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(",");
  }
  // Los tonos muy oscuros no se leen sobre el fondo negro: se aclaran solos.
  function hexVivo(hsv, minV) {
    return new iro.Color({ h: hsv.h, s: hsv.s, v: Math.max(hsv.v, minV) }).hexString;
  }
  function hexOscuro(hex) {
    const hsv = new iro.Color(hex).hsv;
    return new iro.Color({ h: hsv.h, s: hsv.s, v: hsv.v * 0.74 }).hexString;
  }
  function leer() {
    const c = getComputedStyle(document.documentElement);
    return { main: c.getPropertyValue("--cyan").trim(), dim: c.getPropertyValue("--cyan-dim").trim() };
  }
  function pintarCirculos() {
    const cp = document.getElementById("circPrincipal");
    const cs = document.getElementById("circSecundario");
    if (cp) cp.style.background = estado.main;
    if (cs) cs.style.background = estado.dim;
  }
  function aplicarYa() {
    const e = document.documentElement.style;
    e.setProperty("--cyan", estado.main);
    e.setProperty("--cyan-dim", estado.dim);
    e.setProperty("--cyan-rgb", hexARgb(estado.main));
    pintarCirculos();
  }
  // Mientras se arrastra, se aplica como mucho una vez por cuadro de pantalla.
  function aplicar(main, dim) {
    estado = { main: main, dim: dim };
    if (cuadro) return;
    cuadro = requestAnimationFrame(function () { cuadro = null; aplicarYa(); });
  }
  function resincronizar() {
    estado = leer();
    pintarCirculos();
  }

    // Hasta 5 combinaciones de colores guardadas en la cuenta
  function iniciarPaletas() {
    const cont = document.getElementById("misColores");
    if (!cont) return;
    let paletas = (window.EV.ajustes().paletas || []).slice(0, 5);
    let quitando = false;

    function guardarPaletas() { window.EV.guardar({ paletas: paletas }); }

    function usar(p) {
      const auto = document.getElementById("chkAuto");
      if (auto) auto.checked = false;
      aplicar(p.main, p.dim);
      window.EV.guardar({ colorPers: { main: p.main, dim: p.dim } });
    }

    function pintar() {
      cont.innerHTML = "";
      paletas.forEach(function (p, i) {
        const b = document.createElement("button");
        b.className = "circ paleta" + (quitando ? " quitando" : "");
        b.style.background = "linear-gradient(135deg, " + p.main + " 50%, " + p.dim + " 50%)";
        b.title = quitando ? "Quitar este color" : "Usar este color";
        b.addEventListener("click", function () {
          if (quitando) {
            paletas.splice(i, 1);
            if (!paletas.length) quitando = false;
            guardarPaletas();
            pintar();
          } else {
            usar(p);
          }
        });
        cont.appendChild(b);
      });
      if (paletas.length < 5 && !quitando) {
        const m = document.createElement("button");
        m.className = "circ mas";
        m.textContent = "+";
        m.title = "Guardar los colores que tienes ahora";
        m.addEventListener("click", function () {
          if (!estado) return;
          const repetido = paletas.some(function (p) { return p.main === estado.main && p.dim === estado.dim; });
          if (repetido) return;
          paletas.push({ main: estado.main, dim: estado.dim });
          guardarPaletas();
          pintar();
        });
        cont.appendChild(m);
      }
      if (paletas.length) {
        const q = document.createElement("button");
        q.className = "link-q";
        q.textContent = quitando ? "Listo" : "Quitar";
        q.addEventListener("click", function () { quitando = !quitando; pintar(); });
        cont.appendChild(q);
      }
    }
    pintar();
  }
  
  function iniciar() {
    const cp = document.getElementById("circPrincipal");
    const cs = document.getElementById("circSecundario");
    const panel = document.getElementById("panelRueda");
    const auto = document.getElementById("chkAuto");
    const nota = document.getElementById("notaRueda");
    const reset = document.getElementById("btRestablecer");
    const sw = document.getElementById("swatches");
    if (typeof iro === "undefined" || !cp || !cs || !panel || !auto || !nota || !reset) return;

    estado = leer();
    const guardado = window.EV.ajustes().colorPers;
    auto.checked = !(guardado && guardado.dim);
    if (guardado && guardado.main) aplicar(guardado.main, guardado.dim || hexOscuro(guardado.main));
    else pintarCirculos();

    function guardar() {
      window.EV.guardar({ colorPers: { main: estado.main, dim: auto.checked ? null : estado.dim } });
    }

    function alMover(color) {
      const hsv = color.hsv;
      if (objetivo === "main") {
        const main = hexVivo(hsv, 55);
        aplicar(main, auto.checked ? hexOscuro(main) : estado.dim);
      } else {
        auto.checked = false;
        aplicar(estado.main, hexVivo(hsv, 35));
      }
    }

    function abrir(cual) {
      if (panel.classList.contains("abierto") && objetivo === cual) {
        panel.classList.remove("abierto");
        cp.classList.remove("sel");
        cs.classList.remove("sel");
        return;
      }
      objetivo = cual;
      cp.classList.toggle("sel", cual === "main");
      cs.classList.toggle("sel", cual === "dim");
      panel.classList.add("abierto");
      resincronizar();
      const color = estado[cual];
      if (!rueda) {
        rueda = new iro.ColorPicker("#rueda", { width: 220, color: color, borderWidth: 1, borderColor: "#fff" });
        rueda.on("input:change", alMover);
        rueda.on("input:end", guardar);
      } else {
        rueda.color.hexString = color;
      }
      nota.textContent = cual === "main"
        ? "Color principal. Los tonos muy oscuros se aclaran solos para que se lea."
        : (auto.checked
          ? "Color secundario, en automático. Muévelo para elegirlo tú."
          : "Color secundario.");
    }

    cp.addEventListener("click", function () { abrir("main"); });
    cs.addEventListener("click", function () { abrir("dim"); });

    auto.addEventListener("change", function () {
      if (auto.checked) aplicar(estado.main, hexOscuro(estado.main));
      guardar();
    });

    reset.addEventListener("click", function () {
      const nombre = window.EV.ajustes().tema || "cian";
      window.EV.guardar({ colorPers: null });
      auto.checked = true;
      panel.classList.remove("abierto");
      cp.classList.remove("sel");
      cs.classList.remove("sel");
      // Vuelve al color de siempre que tenía elegido
      const botones = sw ? sw.querySelectorAll(".sw") : [];
      botones.forEach(function (b) { if (b.dataset.n === nombre) b.click(); });
      setTimeout(resincronizar, 300);
    });

    // Al elegir uno de los 5 colores de siempre, se descarta el personalizado
    if (sw) {
      sw.addEventListener("click", function () {
        window.EV.guardar({ colorPers: null });
        auto.checked = true;
        setTimeout(resincronizar, 300);
      });
    }
  }

  window.addEventListener("ev-listo", function () { iniciar(); iniciarPaletas(); });
})();
