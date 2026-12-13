import { db } from "@/db";
import { members } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { createHmac, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
export type Account = {
  email: string;
  name: string;
  role: string;
  passwordHash: string;
};
export function privateAccessEnabled() {
  return !!(
    process.env.CRM_AUTH_ACCOUNTS ||
    process.env.CRM_PRIVATE_WORKSPACE === "true" ||
    process.env.META_ACCESS_TOKEN ||
    process.env.GOOGLE_LEAD_KEY ||
    process.env.LEAD_WEBHOOK_SECRET ||
    process.env.WHATSAPP_TOKEN
  );
}
export function accounts(): Account[] {
  try {
    const rows: unknown = JSON.parse(process.env.CRM_AUTH_ACCOUNTS || "[]");
    if (!Array.isArray(rows)) return [];
    return rows
      .filter(
        (a): a is Account =>
          typeof a?.email === "string" &&
          typeof a.name === "string" &&
          ["Admin", "Staff", "Channel Partner"].includes(a.role) &&
          /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(a.passwordHash),
      )
      .map((a) => ({ ...a, email: a.email.trim().toLowerCase() }));
  } catch {
    return [];
  }
}
export const accessReady = () =>
  (process.env.CRM_SESSION_SECRET || "").length >= 32 && accounts().length > 0;
function signature(value: string) {
  return createHmac("sha256", process.env.CRM_SESSION_SECRET!)
    .update(value)
    .digest("base64url");
}
export function issueSession(email: string) {
  if (!accessReady())
    throw new Error("Private access has not been configured.");
  const payload = Buffer.from(
    JSON.stringify({ email, expires: Date.now() + 12 * 60 * 60 * 1000 }),
  ).toString("base64url");
  return `${payload}.${signature(payload)}`;
}
type CookieReader = { get: (name: string) => { value: string } | undefined };
export async function resolveViewer(jar: CookieReader) {
  if (!privateAccessEnabled())
    return Number(jar.get("estateflow-view")?.value || 0);
  if (!accessReady()) return null;
  const token = jar.get("estateflow-session")?.value || "";
  if (token.length > 1800) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const check = signature(payload);
  if (
    Buffer.byteLength(check) !== Buffer.byteLength(mac) ||
    !timingSafeEqual(Buffer.from(check), Buffer.from(mac))
  )
    return null;
  try {
    const claim = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    const account = accounts().find((a) => a.email === claim.email);
    if (
      !account ||
      !Number.isFinite(claim.expires) ||
      claim.expires <= Date.now()
    )
      return null;
    const [member] = await db
      .select()
      .from(members)
      .where(eq(members.email, account.email))
      .limit(1);
    if (!member || member.role !== account.role) return null;
    return member.id;
  } catch {
    return null;
  }
}
/** Resolve the active member for API routes that need role and scope checks. */
export async function viewerMember(id: number | null) {
  if (id === null) return null;
  const [member] = await db.select().from(members).where(eq(members.id, id)).limit(1);
  if (member) return member;
  if (!privateAccessEnabled()) {
    const [first] = await db.select().from(members).orderBy(members.id).limit(1);
    return first || null;
  }
  return null;
}
export async function authenticate(email: string, password: string) {
  if (!accessReady() || password.length > 512) return null;
  const account = accounts().find(
    (a) => a.email === email.trim().toLowerCase(),
  );
  const [salt, hash] = (
    account?.passwordHash || `${"0".repeat(32)}:${"0".repeat(128)}`
  ).split(":");
  const candidate = (await derive(password, salt, 64)) as Buffer;
  if (!timingSafeEqual(candidate, Buffer.from(hash, "hex")) || !account)
    return null;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(851935)`);
    const [existing] = await tx
      .select()
      .from(members)
      .where(eq(members.email, account.email))
      .limit(1);
    if (existing)
      await tx
        .update(members)
        .set({ name: account.name, role: account.role })
        .where(eq(members.id, existing.id));
    else
      await tx
        .insert(members)
        .values({
          name: account.name,
          email: account.email,
          role: account.role,
        });
  });
  return account.email;
}
