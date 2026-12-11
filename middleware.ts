import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// مخزن مؤقت للحدود (in-memory). للهاكاثون كافي، لكن في الإنتاج يفضل Upstash Redis.
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

// حدود مخصصة لكل مسار حسب حساسيته
const LIMITS: Record<string, { max: number; windowMs: number }> = {
  "/api/scan":       { max: 10, windowMs: 60_000 }, // فحص محافظ: 10 طلبات/دقيقة
  "/api/reports":    { max: 20, windowMs: 60_000 }, // تقارير: 20/دقيقة
  "/api/memo-guard": { max: 15, windowMs: 60_000 }, // فحص الميمو: 15/دقيقة
  "/api/reputation": { max: 30, windowMs: 60_000 }, // سمعة: 30/دقيقة
  "/api/apps":       { max: 30, windowMs: 60_000 }, // تطبيقات: 30/دقيقة
  default:           { max: 60, windowMs: 60_000 }, // أي مسار آخر: 60/دقيقة
};

// تنظيف دوري للمخزن عشان مايتضخمش
setInterval(() => {
  const now = Date.now();
  for (const [key, rec] of rateLimitStore.entries()) {
    if (now > rec.resetAt) rateLimitStore.delete(key);
  }
}, 5 * 60_000);

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!pathname.startsWith("/api/")) return NextResponse.next();

  const limit = LIMITS[pathname] ?? LIMITS.default;

  // تحديد هوية الطالب (IP)
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const key = `${pathname}:${ip}`;
  const now = Date.now();
  const record = rateLimitStore.get(key);

  // أول طلب أو انتهت النافذة الزمنية → نبدأ عد جديد
  if (!record || now > record.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + limit.windowMs });
    return NextResponse.next();
  }

  // تجاوز الحد → نرفض الطلب
  if (record.count >= limit.max) {
    const retryAfter = Math.ceil((record.resetAt - now) / 1000);
    return new NextResponse(
      JSON.stringify({
        error: "Too many requests. Please try again later.",
        retryAfter,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(retryAfter),
        },
      }
    );
  }

  // ضمن الحد → نزيد العد ونكمل
  record.count += 1;
  return NextResponse.next();
}

// نخلي الـ middleware يشتغل على مسارات الـ API فقط
export const config = {
  matcher: "/api/:path*",
};
