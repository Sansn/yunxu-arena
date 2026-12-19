// 07-verify/browser-e2e.mjs — Edge 无头实机 E2E + 截图（零第三方依赖，CDP 直连）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9223;
const URL = 'http://127.0.0.1:4173/';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PROFILE = path.join(ROOT, '07-verify', '.edge-profile');
fs.mkdirSync(PROFILE, { recursive: true });

const child = spawn(EDGE, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--window-size=1280,720', 'about:blank'
], { stdio: 'ignore' });

const wait = ms => new Promise(r => setTimeout(r, ms));
async function getTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch {}
    await wait(250);
  }
  throw new Error('无法连接无头浏览器');
}

const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    errors.push('EXCEPTION: ' + (msg.params.exceptionDetails?.text || '') + ' ' + (msg.params.exceptionDetails?.exception?.description || ''));
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push('CONSOLE: ' + msg.params.args.map(a => a.value || a.description || '').join(' '));
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const mid = ++id;
  pending.set(mid, { resolve, reject });
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evalJs = async expression => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result.value;
};

try {
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Page.navigate', { url: URL });
  for (let i = 0; i < 40; i++) {
    if (await evalJs(`!!document.querySelector('.yx-shell') && document.querySelectorAll('button').length > 3`)) break;
    await wait(250);
  }
  await wait(800);
  const menu = await evalJs(`({
    title: document.title,
    buttons: [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean).slice(0, 40),
    text: (document.querySelector('.yx-shell')?.innerText || '').slice(0, 600),
    hasApp: !!window.__YUNXU__
  })`);
  console.log('MENU', JSON.stringify(menu, null, 2));

  const click = async keyword => evalJs(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(${JSON.stringify(keyword)}) && !x.disabled);
    if (!b) return false; b.click(); return true;
  })()`);

  // 进入单人/配队
  let entered = await click('单人擂台') || await click('配队') || await click('开始');
  await wait(900);
  let state = await evalJs(`({
    view: document.querySelector('.yx-shell')?.dataset?.view,
    buttons: [...document.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(Boolean).slice(0,40),
    text: (document.querySelector('.yx-stage')?.innerText || '').slice(0, 800)
  })`);
  console.log('AFTER_ENTER', entered, JSON.stringify(state, null, 2));

  // 战前公示
  const gen = await click('生成对手并公示阵容');
  await wait(1000);
  const pre = await evalJs(`({
    buttons: [...document.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(Boolean).slice(0,40),
    text: (document.querySelector('.yx-stage')?.innerText || '').slice(0, 900)
  })`);
  console.log('PRE_BATTLE', gen, JSON.stringify(pre, null, 2));

  // 尝试开始战斗
  const started = await click('开战') || await click('开始战斗') || await click('进入战斗') || await click('开始对战')
    || await click('进入擂台') || await click('确认开战');
  await wait(2500);
  const battle = await evalJs(`({
    view: document.querySelector('.yx-shell')?.dataset?.view,
    units: document.querySelectorAll('.yx-unit, .yx-unit-card, [data-unit-id], .yx-unit-tile').length,
    buttons: [...document.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(Boolean).slice(0,40),
    text: (document.querySelector('.yx-stage')?.innerText || '').slice(0, 1200)
  })`);
  console.log('BATTLE', started, JSON.stringify(battle, null, 2));

  // 遍历全部功能页，确保无白屏 / 异常
  await click('退出本局');
  await wait(400);
  const screens = [];
  for (const label of ['配队', '实时 PVP', '云墟秘境', '灵波·征召', '养成经济', '战报回放', '主菜单']) {
    await click(label);
    await wait(450);
    const s = await evalJs(`({ view: document.querySelector('.yx-shell')?.dataset?.view, len: (document.querySelector('.yx-stage')?.innerText || '').length, btns: document.querySelectorAll('.yx-stage button').length })`);
    screens.push({ label, ...s });
  }
  console.log('SCREENS', JSON.stringify(screens, null, 2));

  const flows = [];
  await click('实时 PVP'); await wait(300);
  flows.push({ name: 'PVP匹配', ok: await click('开始匹配') || await click('进入 PVP 匹配') });
  await wait(2200);
  flows.push({ name: 'PVP状态', view: await evalJs(`document.querySelector('.yx-shell')?.dataset?.view`), text: (await evalJs(`(document.querySelector('.yx-stage')?.innerText||'').slice(0,260)`)) });
  await click('主菜单'); await wait(300);
  await click('云墟秘境'); await wait(300);
  flows.push({ name: '秘境进入', ok: await click('进入秘境') });
  await wait(900);
  flows.push({ name: '秘境状态', view: await evalJs(`document.querySelector('.yx-shell')?.dataset?.view`), text: (await evalJs(`(document.querySelector('.yx-stage')?.innerText||'').slice(0,260)`)) });
  console.log('FLOWS', JSON.stringify(flows, null, 2));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, '07-verify', 'e2e-screen.png'), Buffer.from(shot.data, 'base64'));
  console.log('SCREENSHOT', path.join(ROOT, '07-verify', 'e2e-screen.png'));
  console.log('ERRORS', errors.length, JSON.stringify(errors.slice(0, 15), null, 2));
} finally {
  ws.close();
  child.kill('SIGTERM');
}
