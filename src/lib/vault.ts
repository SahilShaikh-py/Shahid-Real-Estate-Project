import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
export const MAX_FILE_SIZE = 5 * 1024 * 1024;
export const vaultConfigured = () =>
  /^[a-fA-F0-9]{64}$/.test(process.env.CRM_VAULT_KEY || "");
export const checksum = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
export function encryptFile(bytes: Buffer) {
  if (!vaultConfigured())
    throw new Error(
      "Configure a 32-byte CRM_VAULT_KEY to enable private uploads.",
    );
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.CRM_VAULT_KEY!, "hex"),
      iv,
    );
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return [
    "v1",
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    data.toString("base64"),
  ].join(".");
}
export function decryptFile(payload: string) {
  if (!vaultConfigured())
    throw new Error("Vault encryption key is unavailable.");
  const [version, iv, tag, data] = payload.split(".");
  if (version !== "v1" || !iv || !tag || !data)
    throw new Error("Invalid vault content.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(process.env.CRM_VAULT_KEY!, "hex"),
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64")),
    decipher.final(),
  ]);
}
export function detectMime(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-")
    return "application/pdf";
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return "image/jpeg";
  return null;
}
export function samplePdf(category: string) {
  const safe = category.replace(/[^A-Za-z0-9 -]/g, "").slice(0, 60);
  const stream = `BT /F1 22 Tf 55 760 Td (EstateFlow - SAMPLE DOCUMENT) Tj /F1 14 Tf 0 -45 Td (${safe}) Tj /F1 11 Tf 0 -35 Td (Illustrative document for the demo workspace only.) Tj 0 -20 Td (No identification, income, or bank details are present.) Tj 0 -20 Td (Do not use for a real loan application.) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out +=
    `xref\n0 6\n0000000000 65535 f \n` +
    offsets
      .slice(1)
      .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
      .join("") +
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "utf8");
}
