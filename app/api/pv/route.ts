import { headers } from "next/headers";

// 사이트 안 페이지 이동 기록 → Supabase site_visits (result = "move")
export async function POST(req: Request) {
  const url = (process.env.SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key) return new Response(null, { status: 204 });
  let data: { path?: string; from?: string } = {};
  try { data = JSON.parse(await req.text()); } catch {}
  const h = headers();
  let city = h.get("x-vercel-ip-city") || "";
  try { city = decodeURIComponent(city); } catch {}
  const row = {
    result: "move",
    country: (h.get("x-vercel-ip-country") || "").toUpperCase(),
    city,
    ip: (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "").trim(),
    path: String(data.path || "").slice(0, 300),
    ua: h.get("user-agent") || "",
    referer: String(data.from || "").slice(0, 300), // 직전에 보던 페이지
    lang: h.get("accept-language") || "",
  };
  await fetch(`${url}/rest/v1/site_visits`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify(row),
  }).catch(() => {});
  return new Response(null, { status: 204 });
}
