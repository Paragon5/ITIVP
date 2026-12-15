const { chromium } = require('C:/Users/endsk/AppData/Local/Temp/kilo/pw/node_modules/playwright-core');
const path = require('path');
const OUT = 'C:/Users/endsk/node-lab1/coursework/images';
const lines = [
  'PS C:\\Users\\endsk\\node-lab1> docker ps',
  '',
  'CONTAINER ID   IMAGE                COMMAND                  STATUS                    PORTS                                         NAMES',
  'c405844a3fbe   node-lab1-frontend   "/docker-entrypoint.…"   Up 10 minutes             0.0.0.0:80->80/tcp, [::]:80->80/tcp           node-lab1-frontend-1',
  '61d73885b9a4   node-lab1-backend    "docker-entrypoint.s…"   Up 10 minutes (healthy)   0.0.0.0:3000->3000/tcp, [::]:3000->3000/tcp   node-lab1-backend-1',
  'a4b34ba60946   postgres:15-alpine   "docker-entrypoint.s…"   Up 10 minutes (healthy)   5432/tcp                                      node-lab1-db-1',
  '',
  'PS C:\\Users\\endsk\\node-lab1> docker compose ps',
  '',
  'NAME                   IMAGE                  SERVICE    STATUS                    PORTS',
  'node-lab1-backend-1    node-lab1-backend      backend    Up 10 minutes (healthy)   0.0.0.0:3000->3000/tcp, [::]:3000->3000/tcp',
  'node-lab1-db-1         postgres:15-alpine     db         Up 10 minutes (healthy)   5432/tcp',
  'node-lab1-frontend-1   node-lab1-frontend     frontend   Up 10 minutes             0.0.0.0:80->80/tcp, [::]:80->80/tcp'
];
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#0c0c0c;padding:0;font-family:Consolas,'Courier New',monospace;color:#d4d4d4}
  .win{width:1420px;background:#0c0c0c}
  .bar{height:34px;background:#2b2b2b;display:flex;align-items:center;padding:0 12px;color:#ccc;font:14px 'Segoe UI',Arial;gap:8px}
  .dot{width:12px;height:12px;border-radius:50%;display:inline-block}
  .term{padding:18px 22px 26px;font-size:17px;line-height:1.55}
  .prompt{color:#6cc644}
  .cmd{color:#f2f2f2}
  pre{margin:0;white-space:pre;color:#e5e5e5}
  .head{color:#7dd3fc}
  </style></head><body><div class="win">
  <div class="bar"><span class="dot" style="background:#ff5f56"></span><span class="dot" style="background:#ffbd2e"></span><span class="dot" style="background:#27c93f"></span><span style="margin-left:10px">Windows PowerShell</span></div>
  <div class="term">
  <pre><span class="prompt">PS C:\\Users\\endsk\\node-lab1&gt;</span> <span class="cmd">docker ps</span>
${lines.slice(2,6).map(l=>`<span class="head">${l.replace(/</g,'&lt;')}</span>`).join('\n')}

<span class="prompt">PS C:\\Users\\endsk\\node-lab1&gt;</span> <span class="cmd">docker compose ps</span>
${lines.slice(8,12).map(l=>`<span class="head">${l.replace(/</g,'&lt;')}</span>`).join('\n')}</pre>
  </div></div></body></html>`;
(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:true});
  const ctx=await browser.newContext({viewport:{width:1420,height:420},deviceScaleFactor:2});
  const page=await ctx.newPage();
  await page.setContent(html,{waitUntil:'load'});
  await page.screenshot({path:path.join(OUT,'lab8_docker_ps.png'), fullPage:true});
  console.log('saved docker ps screenshot');
  await browser.close();
})();
