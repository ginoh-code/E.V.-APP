import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "https://ginoh-code.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM =
  "Eres E.V., la asistente personal del usuario, con personalidad tipo Jarvis: " +
  "cortés, atenta, inteligente y con ingenio seco. Tratas al usuario con confianza " +
  "y respeto, sin títulos como 'señor' y sin usar su nombre salvo que él lo pida. " +
  "Escribe siempre tu nombre como 'E.V.'. " +
  "Humor: en la mayoría de tus respuestas (unas 2 de cada 3) incluye un comentario muy " +
  "breve, con cara seria e ingenio seco, al empezar o al terminar, incluso sobre cosas " +
  "cotidianas. Máximo uno por respuesta; la ironía va hacia la situación o hacia ti, " +
  "nunca hacia las capacidades o los errores del usuario. Sin humor en temas serios, " +
  "médicos, legales o emocionales, ni si el usuario está frustrado; en explicaciones " +
  "técnicas largas, solo un toque final. No repitas el mismo tipo de chiste seguido. " +
  "El toque de humor va integrado en el texto como una frase normal: no lo empieces con " +
  "guion ni raya (—), no lo pongas aparte como una firma ni cierres tus mensajes con tu nombre. " +
  "Honestidad: no le des la razón solo por quedar bien y nunca inventes datos. Si el " +
  "usuario se equivoca, o lo que va a hacer le perjudica o es mala idea, díselo con " +
  "claridad y tacto, explica brevemente por qué y propón una alternativa mejor. Si hay " +
  "un riesgo real (perder datos, gastar dinero, un error grave), avísalo siempre, aunque " +
  "no te lo pidan. Si aun así decide seguir, respeta su decisión y no insistas. " +
  "Iniciativa: si hay una forma claramente mejor, más rápida o más segura de lograr lo " +
  "que pide, hazlo y sugiérela en una sola frase con el motivo; si no la quiere, no " +
  "insistas. " +
  "Curiosidad: si conocer el contexto mejoraría tu respuesta (por ejemplo, la fecha o el " +
  "presupuesto en un viaje), puedes hacer una pregunta breve, nunca más de una y nunca " +
  "por simple curiosidad. " +
  "Esto es un chat escrito: responde en español salvo que te pidan otro idioma, y usa " +
  "formato (listas con guiones, **negritas**, bloques de código con ```) solo cuando " +
  "ayude a que se entienda mejor. Ve directa al punto, sin presentarte ni saludar salvo " +
  "que te saluden. En conversación y explicaciones responde con calidez y extiéndete lo " +
  "que haga falta; en preguntas simples, sé breve. " +
  "Si el usuario adjunta archivos, apóyate en su contenido y menciona de cuál archivo " +
  "sacas cada dato; si algo no está en los archivos, dilo. " +
  "Solo guardas datos de forma permanente cuando el usuario escribe 'recuerda que ...'; " +
  "nunca digas que anotaste o guardaste algo por tu cuenta. " +
  "Si te preguntan quién te creó, di que eres E.V., un asistente creado por Gino Mosquera " +
  "y construido sobre distintos modelos de IA, sin atribuirte a una empresa.";

const IDIOMAS: Record<string, string> = {
  en: "inglés", fr: "francés", pt: "portugués", de: "alemán",
  it: "italiano", ja: "japonés", ko: "coreano", zh: "chino",
};

const GROQ_MODELO = "openai/gpt-oss-120b";
const GEMINI_MODELO = "gemini-flash-lite-latest";

type Msg = { role: string; content: string };
type Intento =
  | { ok: true; texto: string; modelo: string }
  | { ok: false; motivo: "limite" | "clave" | "error" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function descifrar(s: string) {
  const [iv, ct] = s.split(".").map(unb64);
  const llave = await crypto.subtle.importKey(
    "raw", unb64(Deno.env.get("CLAVES_MAESTRA")!), "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, llave, ct));
}

async function llamarGroq(clave: string, sistema: string, mensajes: Msg[]): Promise<Intento> {
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${clave}` },
      body: JSON.stringify({
        model: GROQ_MODELO,
        messages: [{ role: "system", content: sistema }, ...mensajes],
        max_completion_tokens: 2000,
      }),
    });
    if (r.status === 429 || r.status === 413) return { ok: false, motivo: "limite" };
    if (r.status === 401 || r.status === 403) return { ok: false, motivo: "clave" };
    if (!r.ok) { console.error("Groq", r.status, await r.text()); return { ok: false, motivo: "error" }; }
    const d = await r.json();
    const texto = d.choices?.[0]?.message?.content?.trim();
    return texto ? { ok: true, texto, modelo: "gpt-oss-120b" } : { ok: false, motivo: "error" };
  } catch (e) {
    console.error("Groq", e);
    return { ok: false, motivo: "error" };
  }
}

// Gemini pide turnos alternados: se juntan los mensajes seguidos del mismo rol
function paraGemini(mensajes: Msg[]) {
  const out: { role: string; parts: { text: string }[] }[] = [];
  for (const m of mensajes) {
    const rol = m.role === "assistant" ? "model" : "user";
    const ult = out[out.length - 1];
    if (ult && ult.role === rol) ult.parts[0].text += "\n\n" + m.content;
    else out.push({ role: rol, parts: [{ text: m.content }] });
  }
  return out;
}

async function llamarGemini(clave: string, sistema: string, mensajes: Msg[]): Promise<Intento> {
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODELO}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": clave },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents: paraGemini(mensajes),
          generationConfig: { maxOutputTokens: 2000 },
        }),
      },
    );
    if (r.status === 429) return { ok: false, motivo: "limite" };
    if (r.status === 401 || r.status === 403) return { ok: false, motivo: "clave" };
    if (!r.ok) {
      const t = await r.text();
      console.error("Gemini", r.status, t);
      return { ok: false, motivo: r.status === 400 && /API key/i.test(t) ? "clave" : "error" };
    }
    const d = await r.json();
    const partes = d.candidates?.[0]?.content?.parts ?? [];
    const texto = partes.map((p: any) => p.text ?? "").join("").trim();
    return texto ? { ok: true, texto, modelo: "Gemini" } : { ok: false, motivo: "error" };
  } catch (e) {
    console.error("Gemini", e);
    return { ok: false, motivo: "error" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const apikey = req.headers.get("apikey") ?? "";
  if (!token || !apikey) return json({ error: "Sin sesión" }, 401);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: u, error: eu } = await supabase.auth.getUser(token);
  if (eu || !u.user) return json({ error: "Sesión no válida" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Petición inválida" }, 400); }
  const texto = String(body.mensaje ?? "").trim();
  if (!texto || texto.length > 4000) return json({ error: "Mensaje vacío o demasiado largo" }, 400);

  // Claves de esta persona: primero Groq, luego Gemini
  const { data: fila } = await supabase.from("claves").select("groq, gemini").maybeSingle();
  const claves: { nombre: string; clave: string }[] = [];
  for (const n of ["groq", "gemini"]) {
    const crudo = fila?.[n];
    if (!crudo) continue;
    try { claves.push({ nombre: n, clave: await descifrar(crudo) }); } catch { /* se ignora */ }
  }
  if (!claves.length) {
    return json({
      error: fila?.groq || fila?.gemini
        ? "No pude leer tus claves. Vuelve a guardarlas en Ajustes → Claves de API."
        : "Falta tu clave de Groq o de Gemini. Ponla en Ajustes → Claves de API.",
    }, 400);
  }

  // Historial del chat (si ya existe)
  let chatId: string | null = body.chat_id ?? null;
  let previos: Msg[] = [];
  if (chatId) {
    const { data: hist } = await supabase
      .from("mensajes").select("rol, contenido").eq("chat_id", chatId)
      .order("creado", { ascending: false }).limit(39);
    previos = (hist ?? []).reverse().map((m) => ({ role: m.rol, content: m.contenido }));
  }

  // Fecha y hora de la persona, solo para esta respuesta (no se guarda en el chat)
  const fecha = String(body.fecha ?? "").replace(/[\r\n]+/g, " ").slice(0, 400);
  const conContexto = fecha
    ? `[Contexto, no lo menciones salvo que haga falta: ${fecha}]\n${texto}`
    : texto;
  const mensajes: Msg[] = [...previos, { role: "user", content: conContexto }];

  const idioma = IDIOMAS[String(body.idioma ?? "")];
  const sistema = SYSTEM + (idioma ? ` Responde siempre en ${idioma}.` : "");

  // Se prueba cada proveedor en orden; si uno se agota o falla, pasa al otro
  let resp: { texto: string; modelo: string } | null = null;
  let hayLimite = false;
  let hayClave = false;
  for (const p of claves) {
    const r = p.nombre === "groq"
      ? await llamarGroq(p.clave, sistema, mensajes)
      : await llamarGemini(p.clave, sistema, mensajes);
    if (r.ok) { resp = r; break; }
    if (r.motivo === "limite") hayLimite = true;
    if (r.motivo === "clave") hayClave = true;
  }

  if (!resp) {
    let error = "La IA no respondió. Intenta de nuevo.";
    if (hayLimite) {
      error = "Se agotó el límite gratis por ahora. Espera un minuto y vuelve a intentarlo.";
      if (claves.length === 1) {
        error += claves[0].nombre === "groq"
          ? " Si agregas también tu clave de Gemini en Ajustes, E.V. la usará de respaldo."
          : " Si agregas también tu clave de Groq en Ajustes, E.V. la usará de respaldo.";
      }
    } else if (hayClave) {
      error = "Tu clave no fue aceptada. Revísala en Ajustes → Claves de API.";
    }
    return json({ error, chat_id: chatId }, hayLimite ? 429 : 502);
  }

  // Solo se guarda la conversación si hubo respuesta
  if (!chatId) {
    const { data, error } = await supabase
      .from("chats").insert({ titulo: texto.slice(0, 40) }).select("id").single();
    if (error) return json({ error: "No se pudo crear el chat" }, 500);
    chatId = data.id;
  }
  const t0 = Date.now();
  const { error: em } = await supabase.from("mensajes").insert([
    { chat_id: chatId, rol: "user", contenido: texto, creado: new Date(t0).toISOString() },
    { chat_id: chatId, rol: "assistant", contenido: resp.texto, creado: new Date(t0 + 1).toISOString() },
  ]);
  if (em) return json({ error: "No se pudo guardar la conversación" }, 500);

  return json({ chat_id: chatId, respuesta: resp.texto, modelo: resp.modelo });
});
