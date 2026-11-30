import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const origin = "https://camilalordelo1.github.io";
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, secret, { auth: { persistSession: false } });
const media = db.storage.from("charmy-media");
const maxFileSize = 50 * 1024 * 1024;
const mediaId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mediaTypes = new Set(["image/avif", "image/gif", "image/jpeg", "image/png", "image/webp",
  "video/mp4", "video/quicktime", "video/webm", "video/ogg",
  "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac", "audio/webm"]);
const encode = new TextEncoder();
const key = crypto.subtle.importKey("raw", encode.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers });
}

async function issueToken() {
  const payload = `${Date.now() + 12 * 60 * 60 * 1000}.${crypto.randomUUID()}`;
  const signature = await crypto.subtle.sign("HMAC", await key, encode.encode(payload));
  return payload + "." + btoa(String.fromCharCode(...new Uint8Array(signature)));
}

async function authorized(request: Request) {
  const token = request.headers.get("Authorization")?.match(/^Bearer (\d{13}\.[a-f0-9-]{36})\.([\w+/=]+)$/);
  if (!token || Number(token[1].split(".")[0]) <= Date.now()) return false;
  return crypto.subtle.verify("HMAC", await key, Uint8Array.from(atob(token[2]), char => char.charCodeAt(0)), encode.encode(token[1]));
}

Deno.serve(async request => {
  if (request.headers.has("Origin") && request.headers.get("Origin") !== origin) return json({ error: "Origem inválida." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Método inválido." }, 405);
  try {
    const input = await request.json();
    if (input.action === "login") {
      if (typeof input.password !== "string" || input.password.length > 128) return json({ error: "Senha incorreta." }, 401);
      const bytes = await crypto.subtle.digest("SHA-256", encode.encode(input.password));
      const candidate = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
      const { data, error } = await db.rpc("charmy_check_password", { candidate });
      if (error) throw error;
      return data ? json({ token: await issueToken() }) : json({ error: "Senha incorreta." }, 401);
    }
    if (!await authorized(request)) return json({ error: "Sessão encerrada. Entre novamente." }, 401);
    if (input.action === "load") {
      const { data, error } = await db.from("charmy_calendar").select("posts,revision").eq("id", 1).single();
      if (error) throw error;
      return json(data);
    }
    if (input.action === "save") {
      const { posts, revision } = input;
      if (!Number.isInteger(revision) || !Array.isArray(posts) || posts.length > 2000 ||
          JSON.stringify(posts).length > 2_000_000 ||
          posts.some(post => !post || !["id", "title", "date", "time", "notes"].every(field => typeof post[field] === "string")) ||
          new Set(posts.map(post => post.id)).size !== posts.length) {
        return json({ error: "Planejamento inválido." }, 400);
      }
      const { data, error } = await db.from("charmy_calendar").update({ posts, revision: revision + 1 })
        .eq("id", 1).eq("revision", revision).select("revision").maybeSingle();
      if (error) throw error;
      return data ? json(data) : json({ error: "O calendário mudou em outro navegador. Recarregue a página antes de salvar." }, 409);
    }
    if (input.action === "kpis_load" || input.action === "kpis_save") {
      if (typeof input.month !== "string" || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(input.month)) {
        return json({ error: "Selecione um mês válido." }, 400);
      }
      const month = input.month + "-01";
      const table = db.from("charmy_kpis");
      if (input.action === "kpis_load") {
        const { data, error } = await table.select("measurements,revision").eq("month", month).maybeSingle();
        if (error) throw error;
        return json(data ?? { measurements: {}, revision: 0 });
      }
      const { measurements, revision } = input;
      if (!Number.isSafeInteger(revision) || revision < 0 || !measurements ||
          typeof measurements !== "object" || Array.isArray(measurements) ||
          Object.keys(measurements).length > 40 ||
          Object.entries(measurements).some(([metric, value]) =>
            !/^[a-z][a-z0-9_]{0,39}$/.test(metric) ||
            (metric === "editorial_notes" ? typeof value !== "string" || value.length > 1500 :
              typeof value !== "number" || !Number.isFinite(value) || value < 0))) {
        return json({ error: "Medições inválidas." }, 400);
      }
      const next = { measurements, revision: revision + 1 };
      const { data, error } = await (revision === 0
        ? table.insert({ ...next, month })
        : table.update(next).eq("month", month).eq("revision", revision))
        .select("revision").maybeSingle();
      if (error && error.code !== "23505") throw error;
      return data ? json(data) : json({ error: "Este mês foi alterado em outra sessão. Recarregue as medições para consultar a versão atual." }, 409);
    }
    if (input.action === "upload") {
      if (!mediaId.test(input.id) || !mediaTypes.has(input.type) || !Number.isInteger(input.size) || input.size < 1 || input.size > maxFileSize) {
        return json({ error: "Envie uma imagem ou vídeo compatível de até 50 MB." }, 400);
      }
      const { data, error } = await media.createSignedUploadUrl(input.id);
      if (error) throw error;
      return json({ url: data.signedUrl });
    }
    if (input.action === "media") {
      if (!Array.isArray(input.ids) || input.ids.length > 2000 || input.ids.some(id => !mediaId.test(id))) return json({ error: "Mídia inválida." }, 400);
      if (!input.ids.length) return json([]);
      const { data, error } = await media.createSignedUrls(input.ids, 3600);
      if (error) throw error;
      return json(data);
    }
    return json({ error: "Operação inválida." }, 400);
  } catch (error) {
    console.error("Charmy request failed", error instanceof Error ? error.message : "backend error");
    return json({ error: "O calendário está indisponível. Tente novamente." }, 503);
  }
});
