const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const express = require("express");

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const distDir = path.join(__dirname, "dist");
const prepareScript = path.join(__dirname, "scripts", "prepare-web.mjs");

if (!fs.existsSync(path.join(distDir, "minus-34.html")) && fs.existsSync(prepareScript)) {
  execFileSync(process.execPath, [prepareScript], { stdio: "inherit" });
}

const app = express();
app.disable("x-powered-by");

app.use(express.static(distDir, {
  index: "index.html",
  extensions: ["html"],
}));

app.use((req, res) => {
  if (req.method === "GET" && !path.extname(req.path)) {
    return res.sendFile(path.join(distDir, "index.html"));
  }
  return res.status(404).type("text/plain").send("Not found");
});

app.listen(PORT, HOST, () => {
  console.log(`−34° server listening on http://${HOST}:${PORT}`);
});
