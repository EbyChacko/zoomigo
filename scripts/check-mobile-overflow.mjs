import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromePath =
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const userDataDir = mkdtempSync(join(tmpdir(), 'schoolrun-chrome-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--no-first-run',
  '--no-default-browser-check',
  '--remote-debugging-address=127.0.0.1',
  '--remote-debugging-port=9333',
  `--user-data-dir=${userDataDir}`,
  'about:blank',
]);
let chromeError = '';
chrome.stderr.on('data', (chunk) => {
  chromeError += String(chunk);
});

async function waitForJson(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(url);
      if (response.ok) return response.json();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}\n${chromeError}`);
}

await waitForJson('http://127.0.0.1:9333/json/version');
const targets = await waitForJson('http://127.0.0.1:9333/json/list');
const target = targets.find((item) => item.type === 'page') ?? targets[0];
const ws = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  }
});

await new Promise((resolve) =>
  ws.addEventListener('open', resolve, { once: true }),
);

function cdp(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  return result.result.value;
}

await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', {
  width: 375,
  height: 812,
  deviceScaleFactor: 2,
  mobile: true,
});
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
await cdp('Page.navigate', { url: 'http://localhost:5174/' });
for (let attempt = 0; attempt < 80; attempt++) {
  const ready = await evaluate('document.readyState');
  if (ready === 'complete' || ready === 'interactive') break;
  await new Promise((resolve) => setTimeout(resolve, 250));
}
await new Promise((resolve) => setTimeout(resolve, 2200));

async function measure(label) {
  return evaluate(`(() => {
    const doc = document.documentElement;
    const body = document.body;
    return {
      label: ${JSON.stringify(label)},
      width: window.innerWidth,
      documentScrollWidth: doc.scrollWidth,
      bodyScrollWidth: body.scrollWidth,
      overflowing: Math.max(doc.scrollWidth, body.scrollWidth) > window.innerWidth + 1
    };
  })()`);
}

async function clickWorkspace(text) {
  await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes(${JSON.stringify(text)}));
    if (button) button.click();
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 500));
}

const results = [];
results.push(await measure('admin'));
await clickWorkspace('Driver workspace');
results.push(await measure('driver'));
await clickWorkspace('Parent workspace');
results.push(await measure('parent'));

console.log(JSON.stringify(results, null, 2));
ws.close();
chrome.kill();
await Promise.race([
  new Promise((resolve) => chrome.once('exit', resolve)),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]);
if (chrome.exitCode === null) chrome.kill('SIGKILL');
rmSync(userDataDir, {
  recursive: true,
  force: true,
  maxRetries: 3,
  retryDelay: 100,
});
