import { strict as assert } from "node:assert";
import { pack, sandbox } from "../api/myinvois";
const bytes = Buffer.from('{"Invoice":[{"ID":[{"_":"TEST"}]}]}');
const payload = pack(bytes, "JSON", "TEST");
assert.deepEqual(Buffer.from(payload.documents[0].document, "base64"), bytes);
assert.throws(() => pack(Buffer.from("{}"), "JSON", "TEST"));
const auth = { clientId: "test", secret: "fixture" };
async function run() {
  const send: typeof fetch = async (url, options) => {
    assert.equal(
      new URL(String(url)).host,
      "preprod-api.myinvois.hasil.gov.my",
    );
    if (String(url).endsWith("/connect/token"))
      return Response.json({ access_token: "fixture" });
    assert.equal(
      new Headers(options?.headers).get("authorization"),
      "Bearer fixture",
    );
    assert.equal(options?.body, JSON.stringify(payload));
    return Response.json(
      {
        submissionUID: "test",
        acceptedDocuments: [{ invoiceCodeNumber: "TEST", uuid: "mock" }],
      },
      { status: 202 },
    );
  };
  await assert.rejects(sandbox(payload, { clientId: "", secret: "" }, send));
  assert.equal((await sandbox(payload, auth, send)).state, "PENDING");
  await assert.rejects(
    sandbox(payload, auth, async () => Response.json({}, { status: 401 })),
  );
  await assert.rejects(
    sandbox(payload, auth, async () =>
      Response.json(
        { access_token: "test", rejectedDocuments: [{}] },
        { status: 202 },
      ),
    ),
  );
  console.log("PASS MyInvois sandbox transport mocks only");
}
run();
