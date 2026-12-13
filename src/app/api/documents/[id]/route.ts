import { db } from "@/db";
import { clients, loanDocuments, permissions } from "@/db/schema";
import { resolveViewer, viewerMember } from "@/lib/access";
import { adminPermission, defaultPermission } from "@/lib/permissions";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(req: NextRequest, ctx: Context) {
  const viewer = await resolveViewer(req.cookies);
  if (viewer === null) return Response.json({ error: "Please sign in." }, { status: 401 });
  const member = await viewerMember(viewer);
  if (!member) return Response.json({ error: "Account not found." }, { status: 403 });
  const perms = member.role === "Admin" ? adminPermission() : (await db.select().from(permissions).where(eq(permissions.role, member.role)).limit(1))[0] || defaultPermission(member.role);
  if (!perms.viewDocuments) return Response.json({ error: `Your ${member.role} access does not include the document vault.` }, { status: 403 });
  const { id } = await ctx.params;
  const documentId = Number(id);
  if (!Number.isInteger(documentId) || documentId <= 0) return Response.json({ error: "Invalid document." }, { status: 400 });
  const [document] = await db.select().from(loanDocuments).where(eq(loanDocuments.id, documentId)).limit(1);
  if (!document) return Response.json({ error: "Document not found." }, { status: 404 });
  const [client] = await db.select().from(clients).where(eq(clients.id, document.clientId)).limit(1);
  if (!client) return Response.json({ error: "Client not found." }, { status: 404 });
  if (!perms.viewAllClients && client.ownerId !== member.id) return Response.json({ error: "This client is outside your assigned book." }, { status: 403 });
  if (!document.data) return Response.json({ error: "No file has been uploaded for this document yet." }, { status: 404 });
  const safeName = (document.fileName || `${document.category}.txt`).replace(/["\r\n]/g, "");
  return new Response(Buffer.from(document.data, "base64"), {
    headers: {
      "Content-Type": document.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Content-Length": String(document.size || 0),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
