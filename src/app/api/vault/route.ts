import { db } from "@/db";
import { loanProfiles, vaultDocuments } from "@/db/schema";
import { privateAccessEnabled } from "@/lib/access";
import {
  clean,
  financeContext,
  financeEvent,
  financeFailure,
  guardOrigin,
  numberInput,
  requireCondition,
} from "@/lib/finance-service";
import { DOCUMENT_TYPES } from "@/lib/loan-model";
import {
  checksum,
  detectMime,
  encryptFile,
  MAX_FILE_SIZE,
  samplePdf,
  vaultConfigured,
} from "@/lib/vault";
import { loadWorkspace } from "@/lib/workspace";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
export const runtime = "nodejs";
async function boundedForm(req: NextRequest) {
  const max = MAX_FILE_SIZE + 262144;
  requireCondition(
    Number(req.headers.get("content-length") || 0) <= max,
    "File is too large. Maximum size is 5 MB.",
    413,
  );
  const reader = req.body?.getReader();
  requireCondition(reader, "No file received.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        requireCondition(
          false,
          "File is too large. Maximum size is 5 MB.",
          413,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Uint8Array(Buffer.concat(chunks)), {
    headers: { "Content-Type": req.headers.get("content-type") || "" },
  }).formData();
}
export async function POST(req: NextRequest) {
  try {
    guardOrigin(req);
    const ctx = await financeContext(req);
    ctx.allow("viewVault");
    ctx.allow("uploadDocuments");
    const form = await boundedForm(req);
    const client = await ctx.client(
      numberInput(form.get("clientId"), "Client", 1),
    );
    const category = clean(form.get("category"), 80);
    requireCondition(
      DOCUMENT_TYPES.includes(category as never),
      "Choose a valid document category.",
    );
    requireCondition(
      client.homeLoan,
      "Enable home-loan assistance for this client first.",
    );
    const [profile] = await db
      .select({ consent: loanProfiles.consent })
      .from(loanProfiles)
      .where(eq(loanProfiles.clientId, client.id));
    requireCondition(
      profile?.consent,
      "Record the client’s loan-processing consent before adding documents.",
    );
    const isSample = form.get("sample") === "true";
    let bytes: Buffer, name: string, mimeType: string;
    if (isSample) {
      requireCondition(
        client.demo,
        "Generated samples are available only for demo clients.",
        403,
      );
      bytes = samplePdf(category);
      name = `Sample - ${category}.pdf`;
      mimeType = "application/pdf";
    } else {
      requireCondition(
        privateAccessEnabled(),
        "Real financial documents require a private signed-in workspace. Do not upload personal data in the open demo.",
        403,
      );
      requireCondition(
        vaultConfigured(),
        "Set CRM_VAULT_KEY in your server environment to enable encrypted uploads.",
        503,
      );
      const file = form.get("file");
      requireCondition(file instanceof File, "Choose a PDF, JPG or PNG file.");
      requireCondition(
        file.size > 0 && file.size <= MAX_FILE_SIZE,
        "File must be non-empty and no larger than 5 MB.",
        413,
      );
      bytes = Buffer.from(await file.arrayBuffer());
      const detected = detectMime(bytes);
      requireCondition(
        detected,
        "Only genuine PDF, JPG and PNG files are supported.",
      );
      mimeType = detected;
      name =
        file.name.replace(/[\x00-\x1f<>:"/\\|?*]/g, "_").slice(0, 160) ||
        "document";
      requireCondition(
        (mimeType === "application/pdf" && /\.pdf$/i.test(name)) ||
          (mimeType === "image/png" && /\.png$/i.test(name)) ||
          (mimeType === "image/jpeg" && /\.jpe?g$/i.test(name)),
        "File extension does not match its contents.",
      );
    }
    const existing = await db
      .select({ id: vaultDocuments.id })
      .from(vaultDocuments)
      .where(eq(vaultDocuments.clientId, client.id));
    requireCondition(
      existing.length < 100,
      "This client has reached the 100-file limit. Remove obsolete documents first.",
    );
    const expiry = clean(form.get("expiresAt"), 40);
    let expiresAt: string | null = null;
    if (expiry) {
      const date = new Date(`${expiry}T23:59:59.999Z`);
      requireCondition(
        Number.isFinite(+date) && +date > Date.now(),
        "Choose an expiry date in the future.",
      );
      expiresAt = date.toISOString();
    }
    const [doc] = await db
      .insert(vaultDocuments)
      .values({
        clientId: client.id,
        category,
        name,
        mimeType,
        size: bytes.length,
        payload: isSample ? bytes.toString("base64") : encryptFile(bytes),
        encrypted: !isSample,
        checksum: checksum(bytes),
        demo: isSample,
        status: "Pending review",
        note: clean(form.get("note"), 1500),
        expiresAt,
        uploadedById: ctx.user.id,
      })
      .returning({ id: vaultDocuments.id });
    await financeEvent(
      client.id,
      ctx.user,
      "document",
      `${category} added to the ${isSample ? "sample" : "encrypted"} document vault; awaiting review.`,
    );
    return Response.json({
      ok: true,
      id: doc.id,
      message: isSample
        ? "Sample PDF added — ready for review"
        : "Document uploaded and encrypted",
      data: await loadWorkspace(ctx.user.id),
    });
  } catch (error) {
    return financeFailure(error);
  }
}
