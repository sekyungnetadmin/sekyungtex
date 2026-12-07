import { NextResponse, type NextRequest } from "next/server";

// 1) 중국(CN) 접속 차단
const BLOCKED_COUNTRIES = new Set(["CN"]);

// 2) 사람인 척하는 자동화 브라우저·스크립트 차단
const BAD_UA = /HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|webdriver|python-requests|python-urllib|aiohttp|httpx|curl\/|Wget|Go-http-client|axios|node-fetch|undici|Java\/|okhttp|libwww|Scrapy/i;

// 자기 이름을 밝히는 검색·AI·링크미리보기 로봇은 통과
const GOOD_BOT = /bot|crawler|spider|slurp|Yeti|Daum|kakao|facebookexternalhit|meta-|Slack|Twitter|WhatsApp|Telegram|Line\/|GPT|ChatGPT|OAI-|Claude|Perplexity|Lighthouse|PageSpeed|Google-|Bing|vercel/i;

const page503 = () =>
  new NextResponse(
    "<html><head><title>503 Service Temporarily Unavailable</title></head>" +
      "<body><center><h1>503 Service Temporarily Unavailable</h1></center><hr><center>nginx</center></body></html>",
    {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "retry-after": "3600", "cache-control": "no-store" },
    }
  );

export function middleware(req: NextRequest) {
  const country = (req.headers.get("x-vercel-ip-country") || "").toUpperCase();
  if (BLOCKED_COUNTRIES.has(country)) return page503();

  const ua = req.headers.get("user-agent") || "";
  const isGoodBot = GOOD_BOT.test(ua);
  if (!isGoodBot) {
    // 자동화 도구 이름이 보이면 차단
    if (BAD_UA.test(ua)) return page503();
    // 브라우저 정보가 아예 없거나, 사람 브라우저가 항상 보내는 언어 정보가 없으면 차단
    if (!ua || !req.headers.get("accept-language")) return page503();
  }
  return NextResponse.next();
}

export const config = {
  // 이미지·정적 파일 제외, 페이지와 API에 적용
  matcher: ["/((?!_next/static|_next/image|favicon.ico|assets|assets_webp|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml)$).*)"],
};
