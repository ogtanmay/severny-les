import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, extname, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const outputDirectory = resolve(projectRoot, "dist")
const appFiles = [
  "index.html",
  "minus-34.html",
  "loop-circuit.html",
  "drive-v87.jpg",
  "rave34-ui.css",
  "rave34-upgrade.js",
]
const appDirs = ["styles", "js", "assets"]

// Files wrapped in IIFEs where full identifier minification is safe
const iifeFiles = new Set([
  "js/game-bundle.js",
  "js/loop-circuit.js",
  "rave34-upgrade.js",
])

let esbuild = null
try {
  esbuild = await import("esbuild")
} catch {
  console.warn("[build] esbuild not available; copying JS/CSS unminified.")
}

async function copyOrMinify(srcPath, destPath) {
  const ext = extname(srcPath).toLowerCase()
  const rel = relative(projectRoot, srcPath).replaceAll("\\", "/")

  if (esbuild && (ext === ".js" || ext === ".css")) {
    const source = readFileSync(srcPath, "utf8")
    const fullMinify = ext === ".css" || iifeFiles.has(rel)
    const result = await esbuild.transform(source, {
      loader: ext === ".css" ? "css" : "js",
      ...(fullMinify
        ? { minify: true }
        : { minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false }),
      legalComments: "none",
      target: "es2020",
    })
    mkdirSync(dirname(destPath), { recursive: true })
    writeFileSync(destPath, result.code, "utf8")
    return
  }

  mkdirSync(dirname(destPath), { recursive: true })
  copyFileSync(srcPath, destPath)
}

async function processDir(srcDir, destDir) {
  const { readdirSync, statSync } = await import("node:fs")
  mkdirSync(destDir, { recursive: true })
  for (const entry of readdirSync(srcDir)) {
    const srcPath = resolve(srcDir, entry)
    const destPath = resolve(destDir, entry)
    if (statSync(srcPath).isDirectory()) {
      await processDir(srcPath, destPath)
    } else {
      await copyOrMinify(srcPath, destPath)
    }
  }
}

rmSync(outputDirectory, { recursive: true, force: true })
mkdirSync(outputDirectory, { recursive: true })

for (const file of appFiles) {
  await copyOrMinify(resolve(projectRoot, file), resolve(outputDirectory, file))
}

for (const dir of appDirs) {
  const src = resolve(projectRoot, dir)
  if (existsSync(src)) {
    await processDir(src, resolve(outputDirectory, dir))
  }
}
