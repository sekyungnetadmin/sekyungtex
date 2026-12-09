// 방문 기록 엑셀(CSV) 다운로드
// 주소: /api/visits?key=비밀번호&days=7  (days 생략 시 7일)
export const dynamic = "force-dynamic";

const COLS: [string, string][] = [
  ["created_at", "시간"], ["result", "결과"], ["country", "국가"], ["city", "도시"], ["ip", "IP"],
  ["path", "페이지"], ["referer", "유입경로/이전페이지"], ["ua", "브라우저"], ["lang", "언어"],
];

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// 한국 시간으로 표시
const kst = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 19).replace("T", " ");
};

export async function GET(req: Request) {
  const env = (k: string) => (process.env[k] || "").trim();
  const q = new URL(req.url).searchParams;
  const pass = env("VISITS_KEY");
  if (!pass || q.get("key") !== pass) return new Response("Not Found", { status: 404 });

  const url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_KEY");
  if (!url || !key) return new Response("설정 필요: SUPABASE_URL, SUPABASE_SERVICE_KEY", { status: 500 });

  const days = Math.min(Math.max(parseInt(q.get("days") || "7", 10) || 7, 1), 365);
  const since = new Date(Date.now() - days * 86400 * 1000).toISOString();

  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const r = await fetch(
      `${url}/rest/v1/site_visits?select=*&created_at=gte.${encodeURIComponent(since)}&order=created_at.desc`,
      { headers: { apikey: key, authorization: `Bearer ${key}`, range: `${from}-${from + 999}` }, cache: "no-store" }
    );
    if (!r.ok) return new Response(`불러오기 실패 (${r.status})`, { status: 500 });
    const part = (await r.json()) as Record<string, unknown>[];
    rows.push(...part);
    if (part.length < 1000) break;
  }

  const lines = [COLS.map((c) => c[1]).join(",")];
  for (const row of rows) {
    lines.push(COLS.map(([k]) => cell(k === "created_at" ? kst(String(row[k])) : row[k])).join(","));
  }
  const today = kst(new Date().toISOString()).slice(0, 10);
  // 앞에 BOM을 넣어야 엑셀에서 한글이 안 깨짐
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="visits_${today}_${days}d.csv"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
