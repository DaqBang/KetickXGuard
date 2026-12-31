import { readFileSync, writeFileSync } from "node:fs";
const read = (p) => readFileSync("app/" + p, "utf8");
const code =
  read("domain.js").split("export {")[0] +
  read("ui.js").replace(/^import .*\n/, "");
writeFileSync(
  process.argv[2] || "KetickXGuard-Demo.html",
  read("index.html").replace("<html ", "<html data-demo ")
    .replace(/<link .*>/, "<style>" + read("style.css") + "</style>")
    .replace(/<script .*<\/script>/, () => "<script>" + code + "</script>"),
);
