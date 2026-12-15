import { db } from "@/db";
import { vaultDocuments } from "@/db/schema";
import { privateAccessEnabled } from "@/lib/access";
import {
  financeContext,
  financeEvent,
  financeFailure,
  numberInput,
  requireCondition,
} from "@/lib/finance-service";
import { documentColumns } from "@/lib/finance-store";
import { checksum, decryptFile, vaultConfigured } from "@/lib/vault";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await financeContext(req);
    ctx.allow("viewVault");
    const { id } = await context.params;
    const [doc] = await db
      .select(documentColumns)
      .from(vaultDocuments)
      .where(eq(vaultDocuments.id, numberInput(id, "Document", 1)))
      .limit(1);
    requireCondition(doc, "Document not found.", 404);
    await ctx.client(doc.clientId);
    requireCondition(
      doc.demo || privateAccessEnabled(),
      "A private workspace is required for this document.",
      403,
    );
    requireCondition(
      !doc.encrypted || vaultConfigured(),
      "The vault encryption key is unavailable. Contact your administrator.",
      503,
    );
    const [stored] = await db
      .select({
        payload: vaultDocuments.payload,
        checksum: vaultDocuments.checksum,
      })
      .from(vaultDocuments)
      .where(eq(vaultDocuments.id, doc.id))
      .limit(1);
    const bytes = doc.encrypted
      ? decryptFile(stored.payload)
      : Buffer.from(stored.payload, "base64");
    requireCondition(
      checksum(bytes) === stored.checksum,
      "Document integrity check failed. Contact an administrator.",
      500,
    );
    await financeEvent(
      doc.clientId,
      ctx.user,
      "download",
      `${doc.category} downloaded from the ${doc.demo ? "sample" : "private"} vault.`,
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `attachment; filename="document-${doc.id}.${doc.mimeType === "application/pdf" ? "pdf" : doc.mimeType === "image/png" ? "png" : "jpg"}"; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    return financeFailure(error);
  }
}
