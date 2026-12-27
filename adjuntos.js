// Adjuntos: convierte cada archivo en texto (en el navegador; las fotos, con Gemini)
(function () {
  const guardados = new Map();
  const minis = new Map();
  const originales = new Map();
  const MAX = 60000; // unas 20 páginas
  const TEXTO = /\.(txt|md|csv|json|xml|html?|css|js|ts|py|java|c|cpp|h|cs|php|sql|psc|log|yml|yaml)$/i;
  const IMAGEN = /\.(jpe?g|png|webp|gif|bmp)$/i;
  const CDN = "https://cdn.jsdelivr.net/npm/";

  function cargar(url) {
    return new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = url;
      s.onload = ok;
      s.onerror = mal;
      document.head.appendChild(s);
    });
  }

  // Reduce la imagen y la devuelve como JPEG en base64
  function aJpeg(fuente, ancho, alto) {
    const k = Math.min(1, 1600 / Math.max(ancho, alto));
    const c = document.createElement("canvas");
    c.width = Math.round(ancho * k);
    c.height = Math.round(alto * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(fuente, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8).split(",")[1];
  }

  async function verImagenes(imagenes) {
    const { data, error } = await window.EV.sb.functions.invoke("imagen", { body: { imagenes } });
    if (error || data.error) throw new Error(data?.error || "No pude ver la imagen");
    return data.texto;
  }

  async function leerPdf(archivo) {
    const pdf = await import(CDN + "pdfjs-dist@4.10.38/build/pdf.min.mjs");
    pdf.GlobalWorkerOptions.workerSrc = CDN + "pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
    const doc = await pdf.getDocument({ data: await archivo.arrayBuffer() }).promise;
    let texto = "";
    for (let i = 1; i <= doc.numPages && texto.length < MAX; i++) {
      const pagina = await (await doc.getPage(i)).getTextContent();
      texto += pagina.items.map((x) => x.str + (x.hasEOL ? "\n" : "")).join("") + "\n";
    }
    if (texto.trim().length > 30) return texto;

    // Escaneado: se leen como imágenes las primeras 8 páginas
    const imagenes = [];
    for (let i = 1; i <= Math.min(doc.numPages, 8); i++) {
      const pagina = await doc.getPage(i);
      const vista = pagina.getViewport({ scale: 1.5 });
      const c = document.createElement("canvas");
      c.width = vista.width;
      c.height = vista.height;
      await pagina.render({ canvasContext: c.getContext("2d"), viewport: vista }).promise;
      imagenes.push(aJpeg(c, c.width, c.height));
    }
    return await verImagenes(imagenes);
  }

  async function leerWord(archivo) {
    if (!window.mammoth) await cargar(CDN + "mammoth@1.8.0/mammoth.browser.min.js");
    return (await window.mammoth.extractRawText({ arrayBuffer: await archivo.arrayBuffer() })).value;
  }

  async function leerExcel(archivo) {
    if (!window.XLSX) await cargar("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js");
    const libro = window.XLSX.read(await archivo.arrayBuffer());
    return libro.SheetNames.map((n) => `Hoja ${n}:\n${window.XLSX.utils.sheet_to_csv(libro.Sheets[n])}`).join("\n\n");
  }

  async function leerPowerPoint(archivo) {
    if (!window.JSZip) await cargar(CDN + "jszip@3.10.1/dist/jszip.min.js");
    const zip = await window.JSZip.loadAsync(await archivo.arrayBuffer());
    const numero = (n) => Number(n.match(/(\d+)\.xml$/)[1]);
    const nombres = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => numero(a) - numero(b));
    const partes = [];
    for (const n of nombres) {
      const xml = new DOMParser().parseFromString(await zip.file(n).async("string"), "application/xml");
      const lineas = [...xml.getElementsByTagName("a:p")]
        .map((p) => [...p.getElementsByTagName("a:t")].map((t) => t.textContent).join(""))
        .filter(Boolean);
      if (lineas.length) partes.push(`Diapositiva ${numero(n)}:\n${lineas.join("\n")}`);
    }
    return partes.join("\n\n");
  }

  async function leerImagen(archivo) {
    const foto = await createImageBitmap(archivo);
    return await verImagenes([aJpeg(foto, foto.width, foto.height)]);
  }

  function lectorDe(nombre) {
    return /\.pdf$/i.test(nombre) ? leerPdf : /\.docx$/i.test(nombre) ? leerWord
      : /\.xlsx?$/i.test(nombre) ? leerExcel : /\.pptx$/i.test(nombre) ? leerPowerPoint
      : IMAGEN.test(nombre) ? leerImagen : TEXTO.test(nombre) ? (f) => f.text() : null;
  }

  // Lee lo que hay dentro de un ZIP o RAR (las fotos solo se listan)
  async function leerDentro(entradas) {
    const partes = ["Contenido del comprimido:\n" + entradas.map((x) => "- " + x.nombre).join("\n")];
    let largo = 0, leidos = 0;
    for (const x of entradas) {
      const lector = !IMAGEN.test(x.nombre) && lectorDe(x.nombre);
      if (!lector || leidos >= 15 || largo >= MAX) continue;
      try {
        const bytes = await x.abrir();
        if (!bytes || bytes.byteLength > 5_000_000) continue;
        const t = await lector(new File([bytes], x.nombre));
        partes.push(`--- ${x.nombre} ---\n${t}`);
        largo += t.length;
        leidos++;
      } catch (e) {
        console.error("Comprimido", x.nombre, e);
      }
    }
    return partes.join("\n\n");
  }

  async function leerZip(archivo) {
    if (!window.JSZip) await cargar(CDN + "jszip@3.10.1/dist/jszip.min.js");
    const zip = await window.JSZip.loadAsync(await archivo.arrayBuffer());
    return leerDentro(Object.values(zip.files).filter((f) => !f.dir)
      .map((f) => ({ nombre: f.name, abrir: () => f.async("uint8array") })));
  }

  async function leerRar(archivo) {
    const base = CDN + "node-unrar-js@2.0.2/";
    const { createExtractorFromData } = await import(base + "+esm");
    const wasmBinary = await (await fetch(base + "esm/js/unrar.wasm")).arrayBuffer();
    const extractor = await createExtractorFromData({ wasmBinary, data: await archivo.arrayBuffer() });
    const cabeceras = [...extractor.getFileList().fileHeaders].filter((h) => !h.flags.directory);
    return leerDentro(cabeceras.map((h) => ({
      nombre: h.name,
      abrir: async () => h.unpSize > 5_000_000 ? null
        : [...extractor.extract({ files: [h.name] }).files][0]?.extraction,
    })));
  }

  async function preparar(a) {
    const info = { ruta: `${a.name}-${a.size}-${a.lastModified}`, nombre: a.name, tamano: a.size, ok: false };
    originales.set(a.name, a);
    if (a.size > 10_000_000) return { ...info, motivo: "Pesa más de 10 MB" };
    if (/\.doc$/i.test(a.name)) return { ...info, motivo: "Guárdalo como .docx" };
    const lector = /\.zip$/i.test(a.name) ? leerZip : /\.rar$/i.test(a.name) ? leerRar : lectorDe(a.name);
    if (!lector) return { ...info, motivo: "Formato aún no admitido" };
    try {
      const texto = await lector(a);
      if (!texto.trim()) return { ...info, motivo: "No encontré texto" };
      if (IMAGEN.test(a.name)) minis.set(info.ruta, URL.createObjectURL(a));
      guardados.set(info.ruta, { nombre: a.name, texto: texto.slice(0, MAX) });
      return { ...info, ok: true };
    } catch (e) {
      console.error("Adjunto", e);
      return { ...info, motivo: e.message?.length < 80 ? e.message : "No pude leerlo" };
    }
  }

  Object.assign(window.EVRec.metodos, {
    miniatura: async (ruta) => minis.get(ruta) || "",
    elegir_archivos: () => new Promise((listo) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.onchange = async () => listo(await Promise.all([...input.files].slice(0, 5).map(preparar)));
      input.oncancel = () => listo([]);
      input.click();
    }),
  });

  // ---------- Visor: tocar un adjunto lo abre ----------
  async function abrir(archivo) {
    const panel = document.createElement("div");
    panel.style.cssText = "position:fixed;inset:0;z-index:9997;background:rgba(0,0,0,.95);display:flex;flex-direction:column;padding:env(safe-area-inset-top,0) 0 0";
    const barra = document.createElement("div");
    barra.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;color:#fff";
    const titulo = document.createElement("span");
    titulo.textContent = archivo.name;
    titulo.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    const cerrar = document.createElement("button");
    cerrar.className = "boton";
    cerrar.textContent = "Cerrar";
    const cuerpo = document.createElement("div");
    cuerpo.style.cssText = "flex:1;overflow:auto;padding:12px;text-align:center;color:#fff";
    cuerpo.textContent = "Abriendo...";
    barra.append(titulo, cerrar);
    panel.append(barra, cuerpo);
    document.body.appendChild(panel);
    let url = "";
    cerrar.onclick = () => { panel.remove(); if (url) URL.revokeObjectURL(url); };

    try {
      if (IMAGEN.test(archivo.name)) {
        const img = document.createElement("img");
        url = img.src = URL.createObjectURL(archivo);
        img.style.maxWidth = "100%";
        cuerpo.replaceChildren(img);
      } else if (/\.pdf$/i.test(archivo.name)) {
        const pdf = await import(CDN + "pdfjs-dist@4.10.38/build/pdf.min.mjs");
        pdf.GlobalWorkerOptions.workerSrc = CDN + "pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
        const doc = await pdf.getDocument({ data: await archivo.arrayBuffer() }).promise;
        cuerpo.textContent = "";
        for (let i = 1; i <= Math.min(doc.numPages, 30) && panel.isConnected; i++) {
          const pagina = await doc.getPage(i);
          const vista = pagina.getViewport({ scale: 1.5 });
          const c = document.createElement("canvas");
          c.width = vista.width;
          c.height = vista.height;
          c.style.cssText = "max-width:100%;display:block;margin:0 auto 12px";
          cuerpo.appendChild(c);
          await pagina.render({ canvasContext: c.getContext("2d"), viewport: vista }).promise;
        }
      } else if (/\.docx$/i.test(archivo.name)) {
        if (!window.mammoth) await cargar(CDN + "mammoth@1.8.0/mammoth.browser.min.js");
        const r = await window.mammoth.convertToHtml({ arrayBuffer: await archivo.arrayBuffer() });
        const hoja = document.createElement("iframe");
        hoja.sandbox = ""; // sin scripts: el documento solo se muestra
        hoja.style.cssText = "width:100%;max-width:800px;height:100%;border:none;background:#fff";
        hoja.srcdoc = "<meta charset='utf-8'><style>body{font-family:sans-serif;padding:24px;line-height:1.5}img{max-width:100%}table{border-collapse:collapse}td{border:1px solid #999;padding:4px}</style>" + r.value;
        cuerpo.replaceChildren(hoja);
      } else {
        const guardado = [...guardados.values()].find((g) => g.nombre === archivo.name);
        const pre = document.createElement("pre");
        pre.style.cssText = "text-align:left;white-space:pre-wrap;word-break:break-word;margin:0";
        pre.textContent = guardado ? guardado.texto : "No hay vista previa de este archivo.";
        cuerpo.replaceChildren(pre);
      }
    } catch (e) {
      console.error("Visor", e);
      cuerpo.textContent = "No pude abrirlo.";
    }
  }

  document.addEventListener("click", (e) => {
    const tarjeta = e.target.closest(".adj");
    if (!tarjeta || e.target.closest(".x")) return;
    const nombre = tarjeta.querySelector(".adj-nom")?.textContent || tarjeta.title;
    const archivo = originales.get(nombre);
    if (archivo) abrir(archivo);
  });

  window.EVAdj = { tomar: (rutas) => (rutas || []).map((r) => guardados.get(r)).filter(Boolean) };
})();
