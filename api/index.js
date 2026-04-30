export const config = { runtime: "edge" };

const TARGET_BASE = (process.env.TARGET_DOMAIN || "").replace(/\/$/, "");

// استفاده از Set برای جستجوی فوق‌سریع در زمان فیلتر کردن هدرها
const STRIP_HEADERS = new Set([
  "host", "connection", "keep-alive", "proxy-authenticate",
  "proxy-authorization", "te", "trailer", "transfer-encoding",
  "upgrade", "forwarded", "x-forwarded-host", "x-forwarded-proto",
  "x-forwarded-port", "x-real-ip"
]);

export default async function handler(req) {
  if (!TARGET_BASE) {
    return new Response("Configuration Error: TARGET_DOMAIN is not set", { status: 500 });
  }

  try {
    // روش استاندارد، امن‌تر و سریع‌تر برای ساخت URL هدف به‌جای برش رشته‌ها
    const url = new URL(req.url);
    const targetUrl = new URL(url.pathname + url.search, TARGET_BASE).toString();

    const outHeaders = new Headers();
    // استخراج بهینه IP کلاینت
    let clientIp = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip");

    // پیمایش استاندارد هدرها که از حلقه for...of سریع‌تر و بهینه‌تر است
    req.headers.forEach((value, key) => {
      if (!STRIP_HEADERS.has(key) && !key.startsWith("x-vercel-")) {
        outHeaders.set(key, value);
      }
    });

    if (clientIp) {
      outHeaders.set("x-forwarded-for", clientIp);
    }

    const method = req.method;
    const requestInit = {
      method,
      headers: outHeaders,
      redirect: "manual",
    };

    // متصل کردن مستقیم بدنه درخواست (Stream) بدون پردازش اضافه
    if (method !== "GET" && method !== "HEAD") {
      requestInit.body = req.body;
      requestInit.duplex = "half";
    }

    // بازگرداندن مستقیم خروجی fetch (Stream) بدون مسدود کردن ترد (Thread)
    return await fetch(targetUrl, requestInit);

  } catch (err) {
    return new Response("Bad Gateway: Tunnel Failed", { status: 502 });
  }
}
