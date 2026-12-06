import { NextRequest, NextResponse } from "next/server";

interface PiMeApiResponse {
  uid?: string;
  username?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { accessToken?: string };
    const accessToken = body.accessToken?.trim();

    if (!accessToken) {
      return NextResponse.json(
        { authenticated: false, error: "رمز الوصول (accessToken) مطلوب." },
        { status: 400 }
      );
    }

    const piResponse = await fetch("https://api.minepi.com/v2/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!piResponse.ok) {
      return NextResponse.json(
        { authenticated: false, error: "فشل التحقق من هوية Pi على السيرفر." },
        { status: 401 }
      );
    }

    const data = (await piResponse.json()) as PiMeApiResponse;

    if (!data.uid || !data.username) {
      return NextResponse.json(
        { authenticated: false, error: "بيانات المستخدم غير مكتملة من Pi API." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        uid: data.uid,
        username: data.username,
      },
    });
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "حدث خطأ أثناء التحقق من الجلسة." },
      { status: 500 }
    );
  }
}
