import { requireInternalUser } from "../_shared/internalAuth.ts";
import { processarExtracaoDocumento } from "../_shared/asoDocumento.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

const PROMPT = `Você recebe o documento de identificação de um trabalhador brasileiro (RG, CIN, CNH, CTPS digital ou similar), em PDF, foto ou scan.
Extraia exatamente como impresso, sem inventar, completar ou corrigir:
- nome: nome civil completo
- data_nascimento: formato DD/MM/AAAA
- rg: número do RG/registro geral (na CIN, o número do documento) ou ""
- rg_orgao: órgão emissor e UF (ex.: "SSP/MG") ou ""
- cpf: CPF com 11 dígitos ou ""
- tipo_documento: "RG" | "CIN" | "CNH" | "CTPS" | "OUTRO"
- confianca: objeto com "alta" | "media" | "baixa" para cada campo acima
Se um campo não estiver legível, devolva "" e confianca "baixa". Não use o CPF no lugar do RG nem o RG no lugar do CPF.
Responda SOMENTE JSON: {"nome":"","data_nascimento":"","rg":"","rg_orgao":"","cpf":"","tipo_documento":"","confianca":{}}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const denied = await requireInternalUser(req, corsHeaders);
  if (denied) return denied;
  try {
    const uc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData } = await uc.auth.getUser();
    if (!authData.user) return json({ error: "Não autenticado" }, 401);
    const body = await req.json().catch(() => ({}));
    const arquivos = Array.isArray(body?.arquivos) ? body.arquivos.slice(0, 2) : [];
    const parts = arquivos.map((a: any) => String(a?.dataUrl || "").match(/^data:(application\/pdf|image\/jpeg|image\/png);base64,(.+)$/))
      .filter(Boolean) as RegExpMatchArray[];
    if (!parts.length || parts.length !== arquivos.length) return json({ error: "Envie até 2 arquivos PDF, JPG ou PNG." }, 400);
    if (parts.reduce((sum, m) => sum + m[2].length, 0) > 25_000_000) return json({ error: "Arquivos muito grandes" }, 400);
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) throw new Error("LOVABLE_API_KEY missing");
    const response = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", store: false, reasoning: { effort: "medium" },
        input: [{ role: "user", content: [
          { type: "input_text", text: PROMPT },
          ...parts.map((m, i) => m[1] === "application/pdf"
            ? { type: "input_file", filename: `documento${i + 1}.pdf`, file_data: m[0] }
            : { type: "input_image", image_url: m[0] }),
        ] }],
        text: { format: { type: "json_schema", name: "aso_documento", strict: true, schema: {
          type: "object", additionalProperties: false,
          properties: {
            nome: { type: "string" }, data_nascimento: { type: "string" }, rg: { type: "string" },
            rg_orgao: { type: "string" }, cpf: { type: "string" },
            tipo_documento: { type: "string", enum: ["RG", "CIN", "CNH", "CTPS", "OUTRO"] },
            confianca: { type: "object", additionalProperties: false, properties: {
              nome: { type: "string", enum: ["alta", "media", "baixa"] },
              data_nascimento: { type: "string", enum: ["alta", "media", "baixa"] },
              rg: { type: "string", enum: ["alta", "media", "baixa"] },
              rg_orgao: { type: "string", enum: ["alta", "media", "baixa"] },
              cpf: { type: "string", enum: ["alta", "media", "baixa"] },
              tipo_documento: { type: "string", enum: ["alta", "media", "baixa"] },
            }, required: ["nome", "data_nascimento", "rg", "rg_orgao", "cpf", "tipo_documento"] },
          }, required: ["nome", "data_nascimento", "rg", "rg_orgao", "cpf", "tipo_documento", "confianca"],
        } } },
      }),
    });
    if (response.status === 429) return json({ error: "Limite de requisições atingido. Tente em instantes." }, 429);
    if (response.status === 402) return json({ error: "Créditos de IA esgotados." }, 402);
    const data = await response.json();
    if (!response.ok) return json({ error: data?.error?.message || "Falha na leitura" }, 500);
    const raw = data?.output_text || (data?.output || []).flatMap((o: any) => o?.content || []).map((c: any) => c?.text || "").join("");
    let parsed: any = {};
    try { parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); } catch { parsed = {}; }
    const result = processarExtracaoDocumento(parsed);
    await uc.from("ai_usage_log").insert({
      client_id: typeof body?.client_id === "string" ? body.client_id : null,
      function_name: "aso-extrair-documento", model: "openai/gpt-6-astra",
      prompt_tokens: Number(data?.usage?.input_tokens || 0), completion_tokens: Number(data?.usage?.output_tokens || 0),
      total_tokens: Number(data?.usage?.total_tokens || 0), meta: { user_id: authData.user.id, tipo_documento: result.tipo_documento },
    });
    return json({ ...result, ia_extracao: parsed });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Erro ao ler documento" }, 500);
  }
});
