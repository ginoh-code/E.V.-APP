// Adjuntos: convierte cada archivo en texto (en el navegador; las fotos, con Gemini)
(function () {
  const guardados = new Map();
  const MAX = 60000; // unas 20 páginas
  const TEXTO = /\.(txt|md|csv|json|xml|html?|css|js|ts|py|java|c|cpp|h|cs|php|sql|psc|log|yml|yaml)$/i;
  const IMAGEN = /\.(jpe?g|png|webp)$/i;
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

  async function preparar(a) {
    const info = { ruta: `${a.name}-${a.size}-${a.lastModified}`, nombre: a.name, tamano: a.size, ok: false };
    if (a.size > 10_000_000) return { ...info, motivo: "Pesa más de 10 MB" };
    const lector = /\.pdf$/i.test(a.name) ? leerPdf : /\.docx$/i.test(a.name) ? leerWord
      : /\.xlsx?$/i.test(a.name) ? leerExcel : /\.pptx$/i.test(a.name) ? leerPowerPoint
      : IMAGEN.test(a.name) ? leerImagen : TEXTO.test(a.name) ? (f) => f.text() : null;
    if (!lector) return { ...info, motivo: "Formato aún no admitido" };
    try {
      const texto = await lector(a);
      if (!texto.trim()) return { ...info, motivo: "No encontré texto" };
      guardados.set(info.ruta, { nombre: a.name, texto: texto.slice(0, MAX) });
      return { ...info, ok: true };
    } catch (e) {
      console.error("Adjunto", e);
      return { ...info, motivo: e.message?.length < 80 ? e.message : "No pude leerlo" };
    }
  }

  Object.assign(window.EVRec.metodos, {
    elegir_archivos: () => new Promise((listo) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.onchange = async () => listo(await Promise.all([...input.files].slice(0, 5).map(preparar)));
      input.oncancel = () => listo([]);
      input.click();
    }),
  });

  window.EVAdj = { tomar: (rutas) => (rutas || []).map((r) => guardados.get(r)).filter(Boolean) };
})();
