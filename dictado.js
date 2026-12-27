// Dictado por voz: graba en el navegador y transcribe con Groq
(function () {
  let grabadora = null, trozos = [];

  function soltar() {
    grabadora.stream.getTracks().forEach((t) => t.stop());
    grabadora = null;
  }

  Object.assign(window.EVRec.metodos, {
    async iniciar_grabacion() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        trozos = [];
        grabadora = new MediaRecorder(stream);
        grabadora.ondataavailable = (e) => trozos.push(e.data);
        grabadora.start();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: "permite el micrófono en el navegador" };
      }
    },
    async detener_grabacion() {
      if (!grabadora) return { ok: false, error: "no estaba grabando" };
      const tipo = grabadora.mimeType || "audio/webm";
      await new Promise((r) => { grabadora.onstop = r; grabadora.stop(); });
      soltar();
      const forma = new FormData();
      forma.append("audio", new Blob(trozos, { type: tipo }), tipo.includes("mp4") ? "voz.mp4" : "voz.webm");
      const { data, error } = await window.EV.sb.functions.invoke("dictado", { body: forma });
      if (error || data.error) return { ok: false, error: data?.error || "falló la transcripción" };
      return { ok: true, texto: data.texto };
    },
    async cancelar_grabacion() {
      if (!grabadora) return;
      grabadora.stop();
      soltar();
    },
  });
})();
