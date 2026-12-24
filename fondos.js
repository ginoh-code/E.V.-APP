// fondos.js: imagen propia de fondo, guardada en la cuenta (Supabase Storage)
(function () {
  const CUBO = "fondos";
  let EV, capa, rng, btQuitar, filaOscuro, urlActual = null;

  function nota(t) {
    const n = document.getElementById("notaFondo");
    if (n) n.textContent = t || "";
  }

  function aplicarCapa(url, oscuro) {
    const a = oscuro / 100;
    capa.style.backgroundImage =
      "linear-gradient(rgba(0,0,0," + a + "), rgba(0,0,0," + a + ")), url(\"" + url + "\")";
    capa.classList.add("visible");
  }

  // Reduce la foto a 1600 px como máximo y la pasa a JPEG
  function reducir(archivo) {
    return new Promise(function (ok, no) {
      const img = new Image();
      const u = URL.createObjectURL(archivo);
      img.onload = function () {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) {
          b ? ok(b) : no(new Error("No se pudo preparar la imagen."));
        }, "image/jpeg", 0.82);
      };
      img.onerror = function () {
        URL.revokeObjectURL(u);
        no(new Error("No se pudo leer esa imagen."));
      };
      img.src = u;
    });
  }

  async function urlFirmada(ruta) {
    const r = await EV.sb.storage.from(CUBO).createSignedUrl(ruta, 60 * 60 * 6);
    return r.error ? null : r.data.signedUrl;
  }

  function leerCache() {
    try { return JSON.parse(localStorage.getItem("ev_fondo_cache") || "null"); }
    catch (e) { return null; }
  }

  async function cachearImagen(ruta, url) {
    try {
      const r = await fetch(url);
      const b = await r.blob();
      const fr = new FileReader();
      fr.onload = function () {
        try { localStorage.setItem("ev_fondo_cache", JSON.stringify({ ruta: ruta, dataUrl: fr.result })); }
        catch (e) {}
      };
      fr.readAsDataURL(b);
    } catch (e) {}
  }

  async function mostrarGuardado() {
    const f = EV.ajustes().fondoImg;
    if (!f || !f.ruta) {
      urlActual = null;
      capa.classList.remove("visible");
      capa.style.backgroundImage = "";
      btQuitar.style.display = "none";
      filaOscuro.style.display = "none";
      try { localStorage.removeItem("ev_fondo_cache"); } catch (e) {}
      return;
    }
    const oscuro = f.oscuro === undefined ? 55 : f.oscuro;
    rng.value = oscuro;
    btQuitar.style.display = "";
    filaOscuro.style.display = "";

    // Si la imagen ya está guardada en este navegador, no se vuelve a descargar
    const cache = leerCache();
    if (cache && cache.ruta === f.ruta && cache.dataUrl) {
      urlActual = cache.dataUrl;
      aplicarCapa(urlActual, oscuro);
      return;
    }
    const url = await urlFirmada(f.ruta);
    if (!url) return;
    urlActual = url;
    aplicarCapa(url, oscuro);
    cachearImagen(f.ruta, url);
  }

  async function subir(archivo) {
    if (!archivo || !archivo.type.startsWith("image/")) { nota("Elige una imagen."); return; }
    nota("Preparando la imagen…");
    let blob;
    try { blob = await reducir(archivo); }
    catch (e) { nota(e.message); return; }

    const anterior = (EV.ajustes().fondoImg || {}).ruta;
    const ruta = EV.uid() + "/fondo-" + Date.now() + ".jpg";
    nota("Subiendo…");
    const r = await EV.sb.storage.from(CUBO).upload(ruta, blob, { contentType: "image/jpeg" });
    if (r.error) { nota("No se pudo subir la imagen."); return; }

    await EV.guardar({ fondoImg: { ruta: ruta, oscuro: Number(rng.value) } });
    if (anterior) await EV.sb.storage.from(CUBO).remove([anterior]);
    nota("");
    await mostrarGuardado();
  }

  async function quitar() {
    const f = EV.ajustes().fondoImg;
    await EV.guardar({ fondoImg: null });
    if (f && f.ruta) await EV.sb.storage.from(CUBO).remove([f.ruta]);
    await mostrarGuardado();
  }

  function iniciar() {
    EV = window.EV;
    capa = document.getElementById("fondoImg");
    rng = document.getElementById("rngOscuro");
    btQuitar = document.getElementById("btQuitarFondo");
    filaOscuro = document.getElementById("filaOscuro");
    const btElegir = document.getElementById("btElegirFondo");
    const arch = document.getElementById("archFondo");
    if (!capa || !rng || !btQuitar || !filaOscuro || !btElegir || !arch) return;

    btElegir.addEventListener("click", function () { arch.click(); });
    arch.addEventListener("change", function () {
      const f = arch.files && arch.files[0];
      arch.value = "";
      subir(f);
    });
    btQuitar.addEventListener("click", quitar);

    rng.addEventListener("input", function () {
      if (urlActual) aplicarCapa(urlActual, Number(rng.value));
    });
    rng.addEventListener("change", function () {
      const f = EV.ajustes().fondoImg;
      if (f) EV.guardar({ fondoImg: { ruta: f.ruta, oscuro: Number(rng.value) } });
    });

    mostrarGuardado();
  }

  window.addEventListener("ev-listo", iniciar);
})();
