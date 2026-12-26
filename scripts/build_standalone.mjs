// Сборка полностью автономного одного HTML-файла (без внешних ссылок и CORS при открытии с диска)
import fs from 'node:fs';
import path from 'node:path';

const root = '/home/antigravity/ne-otkryvai';
const outPath = path.join(root, 'dist', 'ne-otkryvai.html');

// Порядок топологической сборки модулей
const moduleOrder = [
  'src/state.js',
  'src/story.js',
  'src/map.js',
  'src/lighting.js',
  'src/ai.js',
  'src/audio.js',
  'src/renderer.js',
  'src/ui.js',
  'src/game.js',
  'src/main.js',
];

function stripImportsAndExports(code) {
  // Убираем многострочные и однострочные import ... from '...';
  let out = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '');
  out = out.replace(/^\s*import\s+['"][^'"]+['"];\s*$/gm, '');
  // Убираем export { ... };
  out = out.replace(/^\s*export\s*\{[\s\S]*?\};\s*$/gm, '');
  // Убираем export перед объявлениями
  out = out.replace(/^(\s*)export\s+(default\s+)?(?=(const|let|var|function|class)\b)/gm, '$1');
  return out;
}

const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const bundledJsParts = moduleOrder.map((rel) => {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  return `/* ===== ${rel} ===== */\n${stripImportsAndExports(src)}\n`;
});

const bundledJs = `(() => {\n'use strict';\n${bundledJsParts.join('\n')}\n})();`;

// Вставляем CSS инлайн
html = html.replace(
  /<link\s+rel="stylesheet"\s+href="styles\.css"\s*\/?>/,
  `<style>\n${css}\n</style>`
);

// Вставляем JS инлайн (без type="module", чтобы работало даже через file://)
html = html.replace(
  /<script\s+type="module"\s+src="src\/main\.js"><\/script>/,
  `<script>\n${bundledJs.replace(/<\/script>/gi, '<\\/script>')}\n</script>`
);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built standalone file: ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
