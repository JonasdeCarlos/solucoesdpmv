import { requireInternalUser } from "../_shared/internalAuth.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const denied = await requireInternalUser(req, corsHeaders);
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const cargoNome = String(body?.cargo_nome || "").trim().slice(0, 160);
    if (cargoNome.length < 2) return json({ error: "Informe o nome do cargo." }, 400);
    const authorization = req.headers.get("Authorization") || "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const uc = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData } = await uc.auth.getUser();
    if (!authData.user) return json({ error: "Não autenticado" }, 401);
    let cnaeDescricao = "";
    const clientId = String(body?.client_id || "");
    if (/^[0-9a-f-]{36}$/i.test(clientId)) {
      const { data: cliente } = await uc.from("clientes").select("cnae_descricao").eq("id", clientId).maybeSingle();
      cnaeDescricao = String(cliente?.cnae_descricao || "").slice(0, 300);
    }
    const prompt = `Sugira até 3 códigos da Classificação Brasileira de Ocupações (CBO 2002, MTE) para o cargo "${cargoNome}"${cnaeDescricao ? `, de empresa com atividade "${cnaeDescricao}"` : ""}.
Use apenas códigos de 6 dígitos que existam na CBO. Ordene do mais adequado ao menos adequado.
Responda SOMENTE JSON: {"sugestoes":[{"cbo":"0000-00","titulo":"","justificativa":"frase curta"}]}`;
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) throw new Error("LOVABLE_API_KEY missing");
    const response = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", store: false, reasoning: { effort: "medium" },
        input: [{ role: "user", content: [{ type: "input_text", text: prompt }] }],
        text: { format: { type: "json_schema", name: "cbo_sugestoes", strict: true, schema: {
          type: "object", additionalProperties: false, properties: { sugestoes: { type: "array", maxItems: 3, items: {
            type: "object", additionalProperties: false,
            properties: { cbo: { type: "string" }, titulo: { type: "string" }, justificativa: { type: "string" } },
            required: ["cbo", "titulo", "justificativa"],
          } } }, required: ["sugestoes"],
        } } },
      }),
    });
    if (response.status === 429) return json({ error: "Limite de requisições atingido. Tente em instantes." }, 429);
    if (response.status === 402) return json({ error: "Créditos de IA esgotados." }, 402);
    const data = await response.json();
    if (!response.ok) return json({ error: data?.error?.message || "Falha ao sugerir CBO" }, 500);
    const raw = data?.output_text || (data?.output || []).flatMap((o: any) => o?.content || []).map((c: any) => c?.text || "").join("");
    let parsed: any = {};
    try { parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); } catch { parsed = {}; }
    await uc.from("ai_usage_log").insert({
      client_id: clientId || null, function_name: "cbo-sugerir", model: "openai/gpt-6-astra",
      prompt_tokens: Number(data?.usage?.input_tokens || 0), completion_tokens: Number(data?.usage?.output_tokens || 0),
      total_tokens: Number(data?.usage?.total_tokens || 0), meta: { user_id: authData.user.id, cargo_nome: cargoNome },
    });
    const candidates = (Array.isArray(parsed?.sugestoes) ? parsed.sugestoes : []).slice(0, 3).map((s: any) => ({
      cbo: String(s?.cbo || "").replace(/\D/g, "").slice(0, 6),
      titulo: String(s?.titulo || "").trim().slice(0, 180),
      justificativa: String(s?.justificativa || "").trim().slice(0, 300),
    })).filter((s: any) => /^\d{6}$/.test(s.cbo));
    let mteIndisponivel = false;
    const checked = await Promise.all(candidates.map(async (s: any) => {
      try {
        const mte = await fetch(`${supabaseUrl}/functions/v1/cargo-cbo-mte`, {
          method: "POST", headers: { Authorization: authorization, apikey: Deno.env.get("SUPABASE_ANON_KEY")!, "Content-Type": "application/json" },
          body: JSON.stringify({ cbo: s.cbo, nome: cargoNome }),
        });
        if (!mte.ok) { mteIndisponivel = true; return { ...s, cbo: `${s.cbo.slice(0, 4)}-${s.cbo.slice(4)}`, titulo_oficial: "", validado_mte: false }; }
        const oficial = await mte.json();
        if (!oficial?.titulo_oficial) return null;
        return { ...s, cbo: `${s.cbo.slice(0, 4)}-${s.cbo.slice(4)}`, titulo_oficial: String(oficial.titulo_oficial), validado_mte: true };
      } catch {
        mteIndisponivel = true;
        return { ...s, cbo: `${s.cbo.slice(0, 4)}-${s.cbo.slice(4)}`, titulo_oficial: "", validado_mte: false };
      }
    }));
    return json({ sugestoes: checked.filter(Boolean), aviso: mteIndisponivel ? "Não foi possível confirmar no site do MTE" : "" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Erro ao sugerir CBO" }, 500);
  }
});
