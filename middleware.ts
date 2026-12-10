import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { DC_V4 } from "./lib/datacenter-ipv4";
import { DC_V6 } from "./lib/datacenter-ipv6";

// 1) 중국(CN) 접속 차단
const BLOCKED_COUNTRIES = new Set(["CN"]);

// 2) 사람인 척하는 자동화 브라우저·스크립트 차단
const BAD_UA = /HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|webdriver|python-requests|python-urllib|aiohttp|httpx|curl\/|Wget|Go-http-client|axios|node-fetch|undici|Java\/|okhttp|libwww|Scrapy/i;

// 자기 이름을 밝히는 검색·AI·링크미리보기 로봇은 통과
const GOOD_BOT = /bot|crawler|spider|slurp|Yeti|Daum|kakao|facebookexternalhit|meta-|Slack|Twitter|WhatsApp|Telegram|Line\/|GPT|ChatGPT|OAI-|Claude|Perplexity|Lighthouse|PageSpeed|Google-|Bing|vercel/i;

// IPv4가 데이터센터(클라우드) 대역인지 확인 (이진 탐색)
function isDatacenter(ip: string): boolean {
  const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const n = ((+m[1] << 24) >>> 0) + (+m[2] << 16) + (+m[3] << 8) + +m[4];
  let lo = 0, hi = DC_V4.length / 2 - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const a = DC_V4[mid * 2], b = DC_V4[mid * 2 + 1];
    if (n < a) hi = mid - 1;
    else if (n > b) lo = mid + 1;
    else return true;
  }
  return false;
}

// IPv6 앞 64비트를 16진수 16자리로
function v6Prefix(ip: string): string | null {
  if (!ip.includes(":")) return null;
  let [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const parts = tail !== undefined ? [...h, ...Array(8 - h.length - t.length).fill("0"), ...t] : h;
  if (parts.length < 4) return null;
  return parts.slice(0, 4).map((x) => x.padStart(4, "0").toLowerCase()).join("");
}

function isDatacenterV6(ip: string): boolean {
  const p = v6Prefix(ip);
  if (!p) return false;
  const count = DC_V6.length / 32;
  let lo = 0, hi = count - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const a = DC_V6.slice(mid * 32, mid * 32 + 16), b = DC_V6.slice(mid * 32 + 16, mid * 32 + 32);
    if (p < a) hi = mid - 1;
    else if (p > b) lo = mid + 1;
    else return true;
  }
  return false;
}

// 클라우드플레어 서버(Workers 등)에서 오는 봇 차단
// 104.24.0.0/14는 WARP(일반 사용자 VPN)가 쓰는 대역이라 제외
const CF_V4: [number, number][] = [[1729491968, 1729492991], [1729546240, 1729547263], [1730085888, 1730086911], [1745879040, 1746403327], [1822605312, 1822621695], [2197833728, 2197834751], [2372222976, 2372239359], [2728263680, 2728394751], [2889875456, 2890399743], [2918526976, 2918531071], [3161612288, 3161616383], [3193827328, 3193831423], [3320508416, 3320509439], [3324608512, 3324641279]];
const CF_V6: [string, string][] = [["2a0698c000000000", "2a0698c7ffffffff"], ["2c0ff24800000000", "2c0ff248ffffffff"], ["2400cb0000000000", "2400cb00ffffffff"], ["2405810000000000", "24058100ffffffff"], ["2405b50000000000", "2405b500ffffffff"], ["2606470000000000", "26064700ffffffff"], ["2803f80000000000", "2803f800ffffffff"]];

function isCloudflare(ip: string): boolean {
  const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const n = ((+m[1] << 24) >>> 0) + (+m[2] << 16) + (+m[3] << 8) + +m[4];
    return CF_V4.some(([a, b]) => n >= a && n <= b);
  }
  const p = v6Prefix(ip);
  return !!p && CF_V6.some(([a, b]) => p >= a && p <= b);
}

// 일반 사용자가 쓰는 구글 프록시 대역(크롬 등) — 데이터센터 목록에 있지만 사람이라 허용
function isUserProxy(ip: string): boolean {
  // 162.120.128.0/17
  const m = ip.match(/^162\.120\.(\d+)\./);
  return !!m && +m[1] >= 128;
}

// 원인 확인용 코드를 페이지 소스 끝에 숨겨둠 (화면엔 안 보임)
const page503 = (code = "") =>
  new NextResponse(
    "<html><head><title>503 Service Temporarily Unavailable</title></head>" +
      "<body><center><h1>503 Service Temporarily Unavailable</h1></center><hr><center>nginx</center></body></html>" +
      (code ? `<!-- ${code} -->` : ""),
    {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "retry-after": "3600", "cache-control": "no-store" },
    }
  );

// 방문 기록을 Supabase에 저장 (Vercel 무료는 로그가 1시간만 남아서)
function saveVisit(ev: NextFetchEvent, row: Record<string, string>) {
  const url = (process.env.SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key) return;
  ev.waitUntil(
    fetch(`${url}/rest/v1/site_visits`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "return=minimal" },
      body: JSON.stringify(row),
    }).catch(() => {})
  );
}

export function middleware(req: NextRequest, ev: NextFetchEvent) {
  const country = (req.headers.get("x-vercel-ip-country") || "").toUpperCase();
  const ua = req.headers.get("user-agent") || "";
  const ip = (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "").trim();

  // 결과 판정: ok(사람 통과) / bot(정식 로봇 통과) / block-...(차단)
  let result = "ok";
  if (BLOCKED_COUNTRIES.has(country)) result = "block-country";
  else if (GOOD_BOT.test(ua)) result = "bot";
  else if (BAD_UA.test(ua)) result = "block-tool"; // 자동화 도구 이름
  else if (!ua || !req.headers.get("accept-language")) result = "block-nolang"; // 브라우저·언어 정보 없음
  else if (ip && !isUserProxy(ip) && (isDatacenter(ip) || isDatacenterV6(ip) || isCloudflare(ip))) result = "block-datacenter"; // 클라우드 서버 IP

  // 통과한 방문만 기록, 차단된 건 저장 안 함 (페이지 안 이동·미리 불러오기·API 요청은 중복이라 제외)
  // (브라우저는 페이지 직접 열 때 sec-fetch-dest=document, 내부 이동은 empty로 보냄)
  const dest = req.headers.get("sec-fetch-dest");
  if (!result.startsWith("block") && (!dest || dest === "document") && !req.nextUrl.pathname.startsWith("/api")) {
    let city = req.headers.get("x-vercel-ip-city") || "";
    try { city = decodeURIComponent(city); } catch {}
    console.log(`[visit] ${result} ${country} ${city} ${ip} ${req.nextUrl.pathname} | ${ua}`);
    saveVisit(ev, {
      result, country, city, ip,
      path: req.nextUrl.pathname + req.nextUrl.search,
      ua,
      referer: req.headers.get("referer") || "",
      lang: req.headers.get("accept-language") || "",
    });
  }

  if (result.startsWith("block")) {
    console.log(`[block] ${result} ${country} ${ip} ${req.nextUrl.pathname} | ${ua}`);
    return page503(`${result.replace("block-", "")} ${ip}`);
  }
  return NextResponse.next();
}

export const config = {
  // 이미지·정적 파일 제외, 페이지와 API에 적용
  matcher: ["/((?!_next/static|_next/image|favicon.ico|assets|assets_webp|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml)$).*)"],
};
