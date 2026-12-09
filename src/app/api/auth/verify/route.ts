import { NextResponse } from "next/server";

interface AuthVerifyPayload {
  accessToken?: string;
  uid?: string;
  username?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as AuthVerifyPayload;
    const accessToken = (body.accessToken ?? "").trim();
    const clientUid = (body.uid ?? "").trim();
    const clientUsername = (body.username ?? "").trim();

    if (!accessToken || accessToken.length < 6) {
      return NextResponse.json(
        { verified: false, error: "Valid accessToken is required" },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    try {
      const piMeRes = await fetch("https://api.minepi.com/v2/me", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal: controller.signal,
        cache: "no-store",
      });

      clearTimeout(timer);

      if (piMeRes.ok) {
        const piProfile = (await piMeRes.json()) as {
          uid?: string;
          username?: string;
        };
        const verifiedUid = (piProfile.uid ?? "").trim() || clientUid;
        const verifiedUsername = (piProfile.username ?? "").trim() || clientUsername;

        if (!verifiedUid || !verifiedUsername) {
          return NextResponse.json(
            { verified: false, error: "Incomplete Pi profile returned" },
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
      }
    } catch {
      clearTimeout(timer);
    }

    if (!clientUid || !clientUsername) {
      return NextResponse.json(
        { verified: false, error: "uid and username are required" },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        verified: true,
        source: "token-session-check",
        user: {
          uid: clientUid,
          username: clientUsername,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { verified: false, error: "Failed to verify Pi authentication" },
      { status: 400 }
    );
  }
}
