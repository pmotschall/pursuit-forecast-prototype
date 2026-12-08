/* Render the film to PNG frames with headless Chrome over the DevTools
   protocol. Software rendering only: this machine must never be asked to put
   Chrome on the discrete GPU. */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), http = require('http');
const WebSocket = require('ws');

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
/* Resolved from this file's location, so a clone anywhere renders. */
const PAGE = 'file://' + require('path').resolve(__dirname, '..', 'index.html') + '#shot';
const OUT = '/tmp/claude-1000/s/092915994352/scratchpad/frames';
const PORT = 9333;
const W = 1920, H = 1080;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = url => new Promise((res, rej) => {
  http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try{res(JSON.parse(d))}catch(e){rej(e)} }); }).on('error', rej);
});

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=' + PORT,
    '--disable-gpu', '--use-gl=swiftshader', '--disable-software-rasterizer',
    '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none',
    '--window-size=' + W + ',' + H, '--allow-file-access-from-files',
    '--no-sandbox', '--disable-dev-shm-usage', '--user-data-dir=/tmp/claude-1000/s/092915994352/scratchpad/cprof',
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.stderr.on('data', d => { const t = String(d); if(/ERROR|FATAL/.test(t)) process.stderr.write(t); });

  let tabs = null;
  for (let k = 0; k < 40; k++) { try { tabs = await getJSON('http://127.0.0.1:' + PORT + '/json'); break; } catch(e) { await sleep(400); } }
  if (!tabs) { console.error('chrome did not come up'); process.exit(1); }
  const target = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256*1024*1024 });
  await new Promise(r => ws.on('open', r));

  let id = 0; const waiting = new Map();
  ws.on('message', m => { const o = JSON.parse(m);
    if (o.id && waiting.has(o.id)) { waiting.get(o.id)(o); waiting.delete(o.id); } });
  const cmd = (method, params) => new Promise((res, rej) => {
    const myId = ++id; waiting.set(myId, o => o.error ? rej(new Error(method + ': ' + JSON.stringify(o.error))) : res(o.result));
    ws.send(JSON.stringify({ id: myId, method, params: params || {} }));
  });
  const evalJS = async expr => {
    const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(expr.slice(0,60) + ' -> ' + JSON.stringify(r.exceptionDetails.exception));
    return r.result.value;
  };

  await cmd('Page.enable');
  await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cmd('Page.navigate', { url: PAGE });
  await sleep(2500);                       // fonts and first paint

  const ready = await evalJS('!!window.__film && document.body.classList.contains("shot")');
  if (!ready) { console.error('shot mode did not initialise'); process.exit(1); }
  const nScenes = await evalJS('window.__film.scenes');
  const lines = await evalJS('JSON.stringify(window.__film.lines)').then(JSON.parse);
  console.log('scenes', nScenes, 'frames', lines.reduce((a,b)=>a+b,0));

  const list = [];
  for (let k = 0; k < nScenes; k++) {
    for (let j = 0; j < lines[k]; j++) {
      await evalJS('window.__film.shot(' + k + ',' + j + ')');
      await sleep(170);
      const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, optimizeForSpeed: false });
      const file = 'f' + String(list.length).padStart(3, '0') + '.png';
      fs.writeFileSync(path.join(OUT, file), Buffer.from(shot.data, 'base64'));
      const ms = await evalJS('window.__film.msFor(' + k + ',' + j + ')');
      list.push({ file, ms });
      if (j === 0) process.stdout.write('\r  scene ' + (k+1) + '/' + nScenes + '   ');
    }
  }
  fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify(list, null, 1));
  const total = list.reduce((a,f) => a + f.ms, 0);
  console.log('\ndone:', list.length, 'frames,', (total/1000).toFixed(1), 's of video');
  ws.close(); chrome.kill('SIGTERM');
  setTimeout(() => process.exit(0), 600);
})();
