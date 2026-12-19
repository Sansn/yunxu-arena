// 07-verify/run-tests.mjs — 机制/技能断言测试运行器（自动发现 tests/*.test.mjs）
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { getTests } from './tests/harness.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'tests');
const files = readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort();
for (const f of files) await import(pathToFileURL(join(dir, f)).href);

const tests = getTests();
let pass = 0; const fails = [];
for (const t of tests) {
  try {
    const info = t.fn();
    pass += 1;
    console.log(`PASS ${t.name}${info ? ` — ${info}` : ''}`);
  } catch (e) {
    fails.push({ name: t.name, error: e && e.message ? e.message : String(e) });
    console.log(`FAIL ${t.name} — ${e && e.message ? e.message : e}`);
  }
}
console.log(`\n=== 机制/技能断言测试: ${pass}/${tests.length} 通过，${fails.length} 失败 ===`);
if (fails.length) {
  for (const f of fails) console.log(`  ✗ ${f.name}: ${f.error}`);
  process.exitCode = 1;
}
