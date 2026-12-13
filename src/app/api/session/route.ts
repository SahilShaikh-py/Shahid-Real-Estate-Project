import {
  accessReady,
  authenticate,
  issueSession,
  privateAccessEnabled,
} from "@/lib/access";
import { ensureWorkspace } from "@/lib/workspace";
import { NextRequest, NextResponse } from "next/server";
const attempts = new Map<string, { n: number; until: number }>();
function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  return (
    !origin ||
    [req.headers.get("host"), req.headers.get("x-forwarded-host")].includes(
      new URL(origin).host,
    )
  );
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req))
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  if (!privateAccessEnabled() || !accessReady())
    return NextResponse.json(
      {
        error:
          "Private access is not configured. Contact your workspace administrator.",
      },
      { status: 503 },
    );
  const input = await req.json().catch(() => ({}));
  const email = String(input.email || "")
    .slice(0, 250)
    .trim()
    .toLowerCase();
  const password = String(input.password || "");
  if (!email || !password || password.length > 512)
    return NextResponse.json(
      { error: "Enter a valid email and password." },
      { status: 400 },
    );
  const now = Date.now();
  for (const [key, v] of attempts) if (v.until < now) attempts.delete(key);
  const scope = [
    `email:${email}`,
    `ip:${req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}`,
  ];
  if (scope.some((key, i) => (attempts.get(key)?.n || 0) >= (i ? 30 : 8)))
    return NextResponse.json(
      { error: "Too many attempts. Please try again in 15 minutes." },
      { status: 429, headers: { "Retry-After": "900" } },
    );
  for (const key of scope) {
    const previous = attempts.get(key);
    attempts.set(key, {
      n: (previous?.n || 0) + 1,
      until: previous?.until || now + 900000,
    });
  }
  await ensureWorkspace();
  const verified = await authenticate(email, password);
  if (!verified)
    return NextResponse.json(
      { error: "The email or password is incorrect." },
      { status: 401 },
    );
  attempts.delete(scope[0]);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("estateflow-session", issueSession(verified), {
    httpOnly: true,
    sameSite: "strict",
    secure:
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: 43200,
  });
  return res;
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req))
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("estateflow-session");
  res.cookies.delete("estateflow-view");
  return res;
}
