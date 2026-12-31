// Sandbox transport only. Input must already be a reviewed UBL document.
// The ERP quote/receipt format is deliberately not submitted as UBL.
import { createHash } from "node:crypto";
const base = "https://preprod-api.myinvois.hasil.gov.my";
export function pack(
  bytes: Buffer,
  format: "JSON" | "XML",
  codeNumber: string,
) {
  if (
    !bytes.length ||
    bytes.length > 300000 ||
    !codeNumber.trim() ||
    codeNumber.length > 50
  )
    throw Error("Invalid document");
  if (format === "JSON" && !JSON.parse(bytes.toString("utf8"))?.Invoice?.length)
    throw Error("Invoice required");
  if (
    format === "XML" &&
    !/<(?:\w+:)?Invoice[\s>]/.test(bytes.toString("utf8"))
  )
    throw Error("Invoice required");
  return {
    documents: [
      {
        codeNumber,
        format,
        document: bytes.toString("base64"),
        documentHash: createHash("sha256").update(bytes).digest("hex"),
      },
    ],
  };
}
export async function sandbox(
  payload: ReturnType<typeof pack>,
  auth: { clientId: string; secret: string },
  send: typeof fetch = fetch,
) {
  if (!auth.clientId || !auth.secret)
    throw Error("Missing sandbox credentials");
  const token = await send(base + "/connect/token", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: auth.clientId,
      client_secret: auth.secret,
      grant_type: "client_credentials",
    }),
  });
  if (!token.ok) throw Error("Sandbox authentication failed");
  const bearer = (await token.json()).access_token;
  if (typeof bearer !== "string" || !bearer)
    throw Error("Missing access token");
  const r = await send(base + "/api/v1.0/documentsubmissions/", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "Bearer " + bearer,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (r.status !== 202)
    throw Error("Check sandbox status before retrying: " + r.status);
  const result = await r.json();
  const match = result.acceptedDocuments?.find(
    (d: { invoiceCodeNumber: string }) =>
      d.invoiceCodeNumber === payload.documents[0].codeNumber,
  );
  if (!match?.uuid || !result.submissionUID || result.rejectedDocuments?.length)
    throw Error("Document not accepted for processing");
  return { state: "PENDING", uid: result.submissionUID, uuid: match.uuid };
}
