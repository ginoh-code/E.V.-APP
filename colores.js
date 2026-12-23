// colores.js: personalizar el color principal y el secundario con una rueda
(function () {
  let rueda = null;
  let objetivo = "main";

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
    const c = leer();
    const cp = document.getElementById("circPrincipal");
    const cs = document.getElementById("circSecundario");
    if (cp) cp.style.background = c.main;
    if (cs) cs.style.background = c.dim;
  }
  function aplicar(main, dim) {
    const e = document.documentElement.style;
    e.setProperty("--cyan", main);
    e.setProperty("--cyan-dim", dim);
    e.setProperty("--cyan-rgb", hexARgb(main));
    pintarCirculos();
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

    const ajustes = window.EV.ajustes();
    const guardado = ajustes.colorPers;
    auto.checked = !(guardado && guardado.dim);
    if (guardado && guardado.main) aplicar(guardado.main, guardado.dim || hexOscuro(guardado.main));
    else pintarCirculos();

    function guardar() {
      const c = leer();
      window.EV.guardar({ colorPers: { main: c.main, dim: auto.checked ? null : c.dim } });
    }

    function alMover(color) {
      const hsv = color.hsv;
      const actual = leer();
      if (objetivo === "main") {
        const main = hexVivo(hsv, 55);
        aplicar(main, auto.checked ? hexOscuro(main) : actual.dim);
      } else {
        auto.checked = false;
        aplicar(actual.main, hexVivo(hsv, 35));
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
      const color = leer()[cual];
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
      if (auto.checked) {
        const c = leer();
        aplicar(c.main, hexOscuro(c.main));
      }
      guardar();
    });

    reset.addEventListener("click", function () {
      const ajustesAhora = window.EV.ajustes();
      window.EV.guardar({ colorPers: null });
      auto.checked = true;
      panel.classList.remove("abierto");
      cp.classList.remove("sel");
      cs.classList.remove("sel");
      // Vuelve al color de siempre que tenía elegido
      const nombre = ajustesAhora.tema || "cian";
      const botones = sw ? sw.querySelectorAll(".sw") : [];
      botones.forEach(function (b) { if (b.dataset.n === nombre) b.click(); });
    });

    // Al elegir uno de los 5 colores de siempre, se descarta el personalizado
    if (sw) {
      sw.addEventListener("click", function () {
        window.EV.guardar({ colorPers: null });
        auto.checked = true;
        setTimeout(pintarCirculos, 250);
      });
    }
  }

  window.addEventListener("ev-listo", iniciar);
})();
