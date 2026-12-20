#!/usr/bin/env node
/**
 * Empacotamento reproduzível, sem dependências:
 * - dist/linkedin-network-search-v<VERSAO>.zip        (Chrome e Edge)
 * - dist/linkedin-network-search-firefox-v<VERSAO>.zip (Firefox/AMO)
 * Só arquivos de runtime entram no zip. O zip é gerado com o
 * zipfile do Python 3 (presente no notebook e no CI).
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const rootDir = __dirname;
const distDir = path.join(rootDir, "dist");
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"));
const version = manifest.version;

const runtimeFiles = [
  "background.js",
  "shared.js",
  "contentScript.js",
  "contentScript.css",
  "icon16.png",
  "icon48.png",
  "icon128.png",
  "LICENSE",
  "README.md",
  "README-ptbr.md",
  "_locales/pt_BR/messages.json",
  "_locales/en/messages.json",
  "_locales/es/messages.json",
];

function firefoxManifest() {
  const ff = { ...manifest };
  // Firefox MV3: event page em vez de service worker, id do Gecko e
  // declaração de coleta de dados (nenhuma: tudo fica no navegador).
  ff.background = { scripts: ["background.js"] };
  delete ff.minimum_chrome_version;
  delete ff.update_url;
  ff.browser_specific_settings = {
    gecko: {
      id: "linkedin-network-search@perciocastelo.com.br",
      strict_min_version: "128.0",
      data_collection_permissions: { required: ["none"] },
    },
  };
  return ff;
}

function writeZip(outputZip, manifestObject) {
  const manifestJson = JSON.stringify(manifestObject, null, 2) + "\n";
  const py = [
    "import zipfile, os, sys",
    "out, root = sys.argv[1], sys.argv[2]",
    "manifest_json = sys.stdin.read()",
    "files = sys.argv[3:]",
    "with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:",
    "    zf.writestr('manifest.json', manifest_json)",
    "    print('  + manifest.json')",
    "    for f in files:",
    "        p = os.path.join(root, f)",
    "        if not os.path.exists(p):",
    "            raise SystemExit('arquivo faltando: ' + f)",
    "        zf.write(p, arcname=f)",
    "        print('  +', f)",
  ].join("\n");
  if (fs.existsSync(outputZip)) {
    fs.unlinkSync(outputZip);
  }
  execFileSync("python3", ["-c", py, outputZip, rootDir, ...runtimeFiles], {
    cwd: rootDir,
    input: manifestJson,
    stdio: ["pipe", "inherit", "inherit"],
  });
  const kb = (fs.statSync(outputZip).size / 1024).toFixed(1);
  console.log(`OK ${path.relative(rootDir, outputZip)} (${kb} KB)`);
}

fs.mkdirSync(distDir, { recursive: true });

console.log(`Chrome/Edge v${version}:`);
writeZip(path.join(distDir, `linkedin-network-search-v${version}.zip`), manifest);

const ff = firefoxManifest();
fs.writeFileSync(
  path.join(distDir, "manifest-firefox.json"),
  JSON.stringify(ff, null, 2) + "\n"
);
console.log(`Firefox v${version}:`);
writeZip(path.join(distDir, `linkedin-network-search-firefox-v${version}.zip`), ff);
