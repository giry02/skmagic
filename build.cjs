const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const vm = require("node:vm");

const sourceDir = path.join(__dirname, "src");
const { values, positionals: [output, ...extraPaths] } = parseArgs({
  options: { phase: { type: "string" }, "phase-one": { type: "boolean" }, standalone: { type: "boolean" }, drawio: { type: "boolean" } },
  allowPositionals: true,
});
const { phase: requestedPhase, "phase-one": phaseOneAlias, standalone, drawio } = values;
if (requestedPhase !== undefined && !/^[1-4]$/.test(requestedPhase)) throw new Error("--phase must be 1, 2, 3, or 4");
if (phaseOneAlias && requestedPhase && requestedPhase !== "1") throw new Error("--phase-one selects phase 1");
if (extraPaths.length) throw new Error("Provide only one output path");
const phase = phaseOneAlias ? "1" : requestedPhase;
if (drawio && (phase || standalone)) throw new Error("--drawio builds its own standalone edition");
const defaultFile = drawio ? "drawio.html" : phase ? "phase-" + phase + ".html" : standalone ? "standalone.html" : "index.html";
const target = path.resolve(output || path.join(__dirname, defaultFile));
const read = (file) => fs.readFileSync(path.join(sourceDir, file), "utf8");
const sharedPhaseOneFlows = new Set([34, 39, 41]);
const scripts = [
  "scenarios.js", "partner-cards.js", "audit-01-17.js", "audit-18-36.js", "audit-37-50.js",
  "engine.js", "conversation.js",
];

function replaceOnce(html, token, value) {
  if (html.split(token).length !== 2) throw new Error("Expected exactly one template marker: " + token);
  return html.replace(token, () => value);
}

function inlineStyle(html, file, css = read(file)) {
  if (/<\/style\b/i.test(css)) throw new Error("Unexpected closing style tag in " + file);
  return replaceOnce(html, `  <link rel="stylesheet" href="${file}">`, `  <style>\n${css.trimEnd()}\n  </style>`);
}

function inlineScript(html, file, script = read(file)) {
  if (/<\/script\b/i.test(script)) throw new Error("Unexpected closing script tag in " + file);
  return replaceOnce(html, `  <script src="${file}"></script>`, `  <script>\n${script.trimEnd()}\n  </script>`);
}

function buildConversation() {
  let html = read("conversation.html");
  const appAttributes = ['id="app"'];
  if (phase === "1") appAttributes.push("data-phase-one");
  if (phase) {
    appAttributes.push('data-edition-phase="' + phase + '"');
    html = replaceOnce(html, "상담봇 델리 | SK매직", "상담봇 델리 | " + phase + "차 시나리오");
  }
  if (standalone) appAttributes.push("data-standalone");
  html = replaceOnce(html, 'id="app"', appAttributes.join(" "));
  const css = read("conversation.css").replace(/url\("concept-c\/([a-z-]+\.png)"\)/g, (_, file) => {
    const image = fs.readFileSync(path.join(sourceDir, "concept-c", file)).toString("base64");
    return `url("data:image/png;base64,${image}")`;
  });
  html = inlineStyle(html, "conversation.css", css);
  for (const file of scripts) {
    if (phase === "1" && file === "scenarios.js") {
      const window = {};
      vm.runInNewContext(read(file), { window }, { timeout: 1000 });
      const included = window.SKIX_SCENARIOS.filter(({ phase, no }) => phase === "1차" || sharedPhaseOneFlows.has(no));
      const script = "window.SKIX_SCENARIOS = " + JSON.stringify(included).replace(/</g, "\\u003c") + ";";
      html = inlineScript(html, file, script);
    } else {
      html = inlineScript(html, file);
    }
  }
  return html;
}

function buildDrawio() {
  let html = inlineStyle(read("drawio-chat.html"), "drawio-chat.css");
  const scenarios = JSON.stringify(JSON.parse(read("drawio-scenarios.json"))).replace(/</g, "\\u003c");
  html = replaceOnce(html, '  <script id="drawio-source" type="application/json"></script>',
    `  <script id="drawio-source" type="application/json">${scenarios}</script>`);
  for (const file of ["drawio-chat-engine.js", "drawio-chat.js"]) {
    html = inlineScript(html, file);
  }
  return html;
}

let html = drawio ? buildDrawio() : buildConversation();
const logo = fs.readFileSync(path.join(sourceDir, "sk-magic-logo.png")).toString("base64");
html = replaceOnce(html, 'src="sk-magic-logo.png"', `src="data:image/png;base64,${logo}"`);
fs.writeFileSync(target, html, "utf8");
console.log(`Built ${target}`);
