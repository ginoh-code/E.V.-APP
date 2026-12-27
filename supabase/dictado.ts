import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "https://ginoh-code.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function descifrar(s: string) {
  const [iv, ct] = s.split(".").map(unb64);
  const llave = await crypto.subtle.importKey(
    "raw", unb64(Deno.env.get("CLAVES_MAESTRA")!), "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, llave, ct));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const apikey = req.headers.get("apikey") ?? "";
  if (!token || !apikey) return json({ error: "Sin sesión" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return json({ error: "Sesión no válida" }, 401);

  const audio = (await req.formData().catch(() => null))?.get("audio");
  if (!(audio instanceof File) || audio.size > 10_000_000) return json({ error: "Audio no válido" });

  const { data: fila } = await sb.from("claves").select("groq").maybeSingle();
  if (!fila?.groq) return json({ error: "Pon tu clave de Groq en Ajustes para dictar." });

  try {
    const f = new FormData();
    f.append("file", audio, audio.name);
    f.append("model", "whisper-large-v3-turbo");
    f.append("language", "es");
    f.append("temperature", "0");
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${await descifrar(fila.groq)}` },
      body: f,
    });
    if (!r.ok) {
      console.error("Groq", r.status, await r.text());
      return json({ error: r.status === 429 ? "Se acabó el límite de Groq por ahora." : "Groq no pudo transcribir." });
    }
    return json({ texto: String((await r.json()).text ?? "").trim() });
  } catch (e) {
    console.error(e);
    return json({ error: "No pude transcribir." });
  }
});
