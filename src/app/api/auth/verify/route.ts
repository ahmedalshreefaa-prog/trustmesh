import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      accessToken?: string;
    };

    const token = (body.accessToken ?? "").trim();
    if (!token) {
      return NextResponse.json(
        { authenticated: false, error: "Missing Pi accessToken" },
        { status: 400 }
      );
    }

    // استدعاء واجهة Pi Platform الرسمية للتحقق من صلاحية accessToken
    const piRes = await fetch("https://api.minepi.com/v2/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (!piRes.ok) {
      return NextResponse.json(
        { authenticated: false, error: "Invalid or expired Pi accessToken" },
        { status: 401 }
      );
    }

    const piUser = (await piRes.json()) as {
      uid?: string;
      username?: string;
    };

    if (!piUser.uid || !piUser.username) {
      return NextResponse.json(
        { authenticated: false, error: "Incomplete Pi profile response" },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          uid: piUser.uid,
          username: piUser.username,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "Auth verification request failed" },
      { status: 500 }
    );
  }
}
