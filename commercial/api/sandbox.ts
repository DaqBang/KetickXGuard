import { readFileSync } from "node:fs";
import { pack, sandbox } from "./myinvois";
const [file, code, flag] = process.argv.slice(2);
if (!file || !code || !/[.](xml|json)$/i.test(file))
  throw Error("Expected UBL file and invoice code");
const payload = pack(
  readFileSync(file),
  file.toLowerCase().endsWith(".xml") ? "XML" : "JSON",
  code,
);
if (flag === "--submit-sandbox") {
  sandbox(payload, {
    clientId: process.env.MYINVOIS_SANDBOX_ID || "",
    secret: process.env.MYINVOIS_SANDBOX_SECRET || "",
  })
    .then(console.log)
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
} else
  console.log(
    "DRY RUN. No submission. UBL validation still required.",
    payload.documents[0].format,
  );
