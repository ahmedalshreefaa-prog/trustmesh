import { NextResponse } from "next/server";

interface AuthVerifyPayload {
  accessToken?: string;
}

interface PiPlatformMeResponse {
  uid?: string;
  username?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as AuthVerifyPayload;
    const accessToken = (body.accessToken ?? "").trim();

    if (!accessToken || accessToken.length < 10) {
      return NextResponse.json(
        { verified: false, error: "Valid Pi accessToken is required" },
        { status: 401 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
      const piMeRes = await fetch("https://api.minepi.com/v2/me", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
      });

      clearTimeout(timer);

      if (!piMeRes.ok) {
        return NextResponse.json(
          { verified: false, error: "Pi platform rejected accessToken" },
          { status: 401 }
        );
      }

      const piProfile = (await piMeRes.json()) as PiPlatformMeResponse;
      const verifiedUid = (piProfile.uid ?? "").trim();
      const verifiedUsername = (piProfile.username ?? "").trim();

      if (!verifiedUid || !verifiedUsername) {
        return NextResponse.json(
          { verified: false, error: "Incomplete Pi account profile" },
          { status: 401 }
        );
      }

      return NextResponse.json(
        {
          verified: true,
          source: "pi-platform-api",
          user: {
            uid: verifiedUid,
            username: verifiedUsername,
          },
        },
        { status: 200 }
      );
    } catch {
      clearTimeout(timer);
      return NextResponse.json(
        { verified: false, error: "Unable to verify session with Pi platform API" },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json(
      { verified: false, error: "Invalid verification request payload" },
      { status: 400 }
    );
  }
}
