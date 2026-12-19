// 07-verify/build-config.mjs — 汇总 01-config/*.json 为浏览器/Node 共用的 01-config/index.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILES, validateConfig } from '../00-contracts/config-loader.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = {};
for (const f of CONFIG_FILES) {
  const p = path.join(root, '01-config', f);
  if (!fs.existsSync(p)) { console.error(`缺少 ${f}`); continue; }
  try {
    cfg[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) { console.error(`${f} JSON 解析失败: ${e.message}`); }
}
const res = validateConfig(cfg);
if (!res.ok) {
  console.error('配置校验未通过:\n' + res.errors.join('\n'));
  process.exit(1);
}
const out = `// 自动由 07-verify/build-config.mjs 生成，勿手工编辑\nexport const CONFIG = ${JSON.stringify(cfg, null, 2)};\n`;
fs.writeFileSync(path.join(root, '01-config', 'index.js'), out, 'utf8');
console.log(`CONFIG OK: ${CONFIG_FILES.length} 文件, ${res.ids.length} 个规范 ID`);
