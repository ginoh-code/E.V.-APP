// Adjuntos: lee el texto de los archivos en el navegador
(function () {
  const guardados = new Map();
  const TEXTO = /\.(txt|md|csv|json|xml|html?|css|js|ts|py|java|c|cpp|h|cs|php|sql|psc|log|yml|yaml)$/i;
  const CDN = "https://cdn.jsdelivr.net/npm/";

  async function leerPdf(archivo) {
    const pdf = await import(CDN + "pdfjs-dist@4.10.38/build/pdf.min.mjs");
    pdf.GlobalWorkerOptions.workerSrc = CDN + "pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
    const doc = await pdf.getDocument({ data: await archivo.arrayBuffer() }).promise;
    let texto = "";
    for (let i = 1; i <= doc.numPages && texto.length < 16000; i++) {
      const pagina = await (await doc.getPage(i)).getTextContent();
      texto += pagina.items.map((x) => x.str + (x.hasEOL ? "\n" : "")).join("") + "\n";
    }
    return texto;
  }

  async function leerWord(archivo) {
    if (!window.mammoth) {
      await new Promise((ok, mal) => {
        const s = document.createElement("script");
        s.src = CDN + "mammoth@1.8.0/mammoth.browser.min.js";
        s.onload = ok;
        s.onerror = mal;
        document.head.appendChild(s);
      });
    }
    return (await window.mammoth.extractRawText({ arrayBuffer: await archivo.arrayBuffer() })).value;
  }

  async function preparar(a) {
    const info = { ruta: `${a.name}-${a.size}-${a.lastModified}`, nombre: a.name, tamano: a.size, ok: false };
    if (a.size > 10_000_000) return { ...info, motivo: "Pesa más de 10 MB" };
    try {
      let texto;
      if (/\.pdf$/i.test(a.name)) texto = await leerPdf(a);
      else if (/\.docx$/i.test(a.name)) texto = await leerWord(a);
      else if (TEXTO.test(a.name)) texto = await a.text();
      else return { ...info, motivo: "Formato aún no admitido" };
      if (!texto.trim()) return { ...info, motivo: "No encontré texto" };
      guardados.set(info.ruta, { nombre: a.name, texto: texto.slice(0, 16000) });
      return { ...info, ok: true };
    } catch (e) {
      console.error("Adjunto", e);
      return { ...info, motivo: "No pude leerlo" };
    }
  }

  Object.assign(window.EVRec.metodos, {
    elegir_archivos: () => new Promise((listo) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.onchange = async () => listo(await Promise.all([...input.files].map(preparar)));
      input.oncancel = () => listo([]);
      input.click();
    }),
  });

  window.EVAdj = { tomar: (rutas) => (rutas || []).map((r) => guardados.get(r)).filter(Boolean) };
})();
