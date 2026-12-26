import { createClient } from "npm:@supabase/supabase-js@2";
import { EdgeTTS } from "npm:node-edge-tts@1.2.12";
import { Buffer } from "node:buffer";

const VOZ = "es-ES-ElviraNeural";
const CORS = {
  "Access-Control-Allow-Origin": "https://ginoh-code.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const fallo = (error: string, status: number) =>
  new Response(JSON.stringify({ error }), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const enviar = (audio: BodyInit) =>
  new Response(audio, { headers: { ...CORS, "Content-Type": "application/octet-stream" } });

// Opción principal: la voz de Edge (sin cupo, no oficial)
async function conEdge(texto: string) {
  const tts = new EdgeTTS({ voice: VOZ, lang: "es-ES", timeout: 20000 });
  const partes: Uint8Array[] = [];
  for await (const p of tts.streamAudio(texto)) if (Buffer.isBuffer(p)) partes.push(p);
  if (!partes.length) throw new Error("Sin audio");
  return new Blob(partes);
}

// Respaldo: Azure, solo gasta cupo cuando Edge falla
async function conAzure(texto: string) {
  const region = (Deno.env.get("AZURE_SPEECH_REGION") ?? "").toLowerCase().replace(/\s/g, "");
  const xml = texto.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": Deno.env.get("AZURE_SPEECH_KEY") ?? "",
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "ev-app",
    },
    body: `<speak version="1.0" xml:lang="es-ES"><voice name="${VOZ}">${xml}</voice></speak>`,
  });
  if (!r.ok) throw new Error(`Azure ${r.status}`);
  return await r.blob();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const apikey = req.headers.get("apikey") ?? "";
  if (!token || !apikey) return fallo("Sin sesión", 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return fallo("Sesión no válida", 401);

  const texto = String((await req.json().catch(() => ({}))).texto ?? "").trim().slice(0, 1500);
  if (!texto) return fallo("Sin texto", 400);

  try {
    return enviar(await conEdge(texto));
  } catch (e) {
    console.error("Edge falló", String((e as Error)?.message ?? e));
  }
  try {
    return enviar(await conAzure(texto));
  } catch (e) {
    console.error("Azure falló", String((e as Error)?.message ?? e));
    return fallo("No se pudo generar la voz", 502);
  }
});
