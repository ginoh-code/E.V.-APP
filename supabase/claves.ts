import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "https://ginoh-code.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function cifrar(texto: string) {
  const llave = await crypto.subtle.importKey(
    "raw", unb64(Deno.env.get("CLAVES_MAESTRA")!), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, llave, new TextEncoder().encode(texto)));
  return b64(iv) + "." + b64(ct);
}

async function descifrar(s: string) {
  const [iv, ct] = s.split(".").map(unb64);
  const llave = await crypto.subtle.importKey(
    "raw", unb64(Deno.env.get("CLAVES_MAESTRA")!), "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, llave, ct));
}

const CAMPOS = ["groq", "gemini", "tavily", "anthropic"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Método no permitido" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const apikey = req.headers.get("apikey") ?? "";
  if (!token || !apikey) return json({ ok: false, error: "Sin sesión" }, 401);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: u, error: eu } = await supabase.auth.getUser(token);
  if (eu || !u.user) return json({ ok: false, error: "Sesión no válida" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: "Petición inválida" }, 400); }
  if (body.accion === "estado") {
    const { data } = await supabase.from("claves").select("groq, gemini, tavily, anthropic").maybeSingle();
    const claves: Record<string, string | null> = {};
    for (const c of CAMPOS) {
      if (!data?.[c]) { claves[c] = null; continue; }
      try { claves[c] = (await descifrar(data[c])).slice(-4); } catch { claves[c] = "????"; }
    }
    return json({ ok: true, claves });
  }
  if (body.accion !== "guardar") return json({ ok: false, error: "Acción desconocida" }, 400);

  const cambios: Record<string, string> = {};
  for (const c of CAMPOS) {
    const v = String(body[c] ?? "").trim();
    if (!v) continue;
    if (v.length > 300) return json({ ok: false, error: "Una de las claves es demasiado larga" }, 400);
    cambios[c] = await cifrar(v);
  }
  if (!Object.keys(cambios).length) return json({ ok: false, error: "No hay claves nuevas" }, 400);

  const { error } = await supabase.from("claves").upsert({
    user_id: u.user.id, ...cambios, actualizado: new Date().toISOString(),
  });
  if (error) return json({ ok: false, error: "No se pudo guardar" }, 500);
  return json({ ok: true });
});
