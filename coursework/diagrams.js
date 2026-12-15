const { chromium } = require('C:/Users/endsk/AppData/Local/Temp/kilo/pw/node_modules/playwright-core');
const path = require('path');
const OUT = 'C:/Users/endsk/node-lab1/coursework/images';

function html(svg, w, h, styles) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box} body{margin:0;background:#fff;font-family:'Segoe UI',Arial,sans-serif;color:#111827}
  svg{display:block}
  ${styles}
  </style></head><body><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg></body></html>`;
}

// 1. Use case compact with larger relative fonts
let uc = `<rect width="1000" height="860" fill="#fff"/>
<rect x="150" y="35" width="700" height="800" rx="10" fill="#f8fafc" stroke="#334155" stroke-width="2"/>
<text x="500" y="78" font-size="21" font-weight="700" text-anchor="middle">Веб-приложение «Лотерейные билеты»</text>`;
function actor(x,y,label){
  return `<circle cx="${x}" cy="${y}" r="17" fill="#eef2ff" stroke="#1f2937" stroke-width="2.2"/>
  <line x1="${x}" y1="${y+17}" x2="${x}" y2="${y+68}" stroke="#1f2937" stroke-width="2.2"/>
  <line x1="${x-30}" y1="${y+36}" x2="${x+30}" y2="${y+36}" stroke="#1f2937" stroke-width="2.2"/>
  <line x1="${x}" y1="${y+68}" x2="${x-26}" y2="${y+110}" stroke="#1f2937" stroke-width="2.2"/>
  <line x1="${x}" y1="${y+68}" x2="${x+26}" y2="${y+110}" stroke="#1f2937" stroke-width="2.2"/>
  <text x="${x}" y="${y+138}" font-size="18" font-weight="700" text-anchor="middle">${label}</text>`;
}
uc += actor(70, 360, 'Пользователь');
uc += actor(930, 360, 'Администратор');
const cases = [
  ['Регистрация и вход', 'user'],
  ['Просмотр, поиск и фильтрация билетов', 'user'],
  ['Покупка билетов (рандомизатор)', 'user'],
  ['Оплата лотерейного билета', 'user'],
  ['Редактирование и удаление билета', 'user'],
  ['Экспорт билетов в CSV', 'both'],
  ['Чат и опросы', 'both'],
  ['Управление всеми билетами', 'admin'],
  ['Пользователи и статистика', 'admin'],
  ['Управление опросами', 'admin']
];
const ucY = i => 120 + i * 68;
cases.forEach(([txt, who], i) => {
  const cy = ucY(i);
  if (who === 'user' || who === 'both') {
    uc += `<line x1="105" y1="405" x2="250" y2="${cy}" stroke="#64748b" stroke-width="1.8"/>`;
  }
  if (who === 'admin' || who === 'both') {
    uc += `<line x1="895" y1="405" x2="750" y2="${cy}" stroke="#64748b" stroke-width="1.8"/>`;
  }
  uc += `<ellipse cx="500" cy="${cy}" rx="250" ry="26" fill="#e0f2fe" stroke="#0369a1" stroke-width="2"/>
  <text x="500" y="${cy+7}" font-size="18" text-anchor="middle">${txt}</text>`;
});
uc += `<text x="500" y="820" font-size="14" fill="#475569" text-anchor="middle">Администратор обладает правами пользователя и дополнительно управляет системой</text>`;

// 2. Architecture compact
let arch = `<rect width="920" height="520" fill="#fff"/>
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#334155"/></marker>
<marker id="ab" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#0369a1"/></marker></defs>
<rect x="15" y="150" width="185" height="180" rx="9" fill="#eff6ff" stroke="#1d4ed8" stroke-width="2.2"/>
<text x="107" y="182" font-size="19" font-weight="700" text-anchor="middle">Браузер</text>
<text x="107" y="210" font-size="16" text-anchor="middle">React SPA</text>
<text x="107" y="238" font-size="14" text-anchor="middle">React Router</text>
<text x="107" y="262" font-size="14" text-anchor="middle">Context API</text>
<text x="107" y="286" font-size="14" text-anchor="middle">Axios, Socket.IO</text>
<rect x="245" y="35" width="660" height="430" rx="10" fill="#f8fafc" stroke="#475569" stroke-width="1.8" stroke-dasharray="9 6"/>
<text x="890" y="60" font-size="14" fill="#475569" text-anchor="end">Docker Compose</text>
<rect x="270" y="180" width="145" height="115" rx="9" fill="#f0fdf4" stroke="#15803d" stroke-width="2.2"/>
<text x="342" y="212" font-size="19" font-weight="700" text-anchor="middle">Nginx</text>
<text x="342" y="238" font-size="14" text-anchor="middle">статика</text>
<text x="342" y="260" font-size="14" text-anchor="middle">reverse proxy</text>
<rect x="455" y="85" width="240" height="155" rx="9" fill="#fff7ed" stroke="#c2410c" stroke-width="2.2"/>
<text x="575" y="116" font-size="18" font-weight="700" text-anchor="middle">Express REST API</text>
<text x="575" y="143" font-size="14" text-anchor="middle">/auth, /tickets, /admin</text>
<text x="575" y="166" font-size="14" text-anchor="middle">JWT, роли, валидация</text>
<text x="575" y="189" font-size="14" text-anchor="middle">контроллеры билетов</text>
<text x="575" y="212" font-size="14" text-anchor="middle">helmet, cors, экспорт CSV</text>
<rect x="455" y="280" width="240" height="115" rx="9" fill="#fdf4ff" stroke="#a21caf" stroke-width="2.2"/>
<text x="575" y="312" font-size="18" font-weight="700" text-anchor="middle">Socket.IO</text>
<text x="575" y="339" font-size="14" text-anchor="middle">комнаты и сообщения</text>
<text x="575" y="362" font-size="14" text-anchor="middle">опросы и голосование</text>
<path d="M735 120 v150 a60 25 0 0 0 120 0 v-150" fill="#f5f3ff" stroke="#5b21b6" stroke-width="2.2"/>
<ellipse cx="795" cy="120" rx="60" ry="25" fill="#ede9fe" stroke="#5b21b6" stroke-width="2.2"/>
<text x="795" y="185" font-size="18" font-weight="700" text-anchor="middle">PostgreSQL</text>
<text x="795" y="212" font-size="14" text-anchor="middle">Users, Tickets</text>
<text x="795" y="234" font-size="14" text-anchor="middle">Messages, Polls</text>
<line x1="200" y1="240" x2="268" y2="240" stroke="#334155" stroke-width="2.2" marker-end="url(#a)"/>
<text x="234" y="222" font-size="13" text-anchor="middle">HTTP</text>
<text x="234" y="262" font-size="13" text-anchor="middle">HTTPS</text>
<line x1="415" y1="215" x2="453" y2="178" stroke="#334155" stroke-width="2.2" marker-end="url(#a)"/>
<text x="438" y="180" font-size="13" text-anchor="middle">REST</text>
<line x1="415" y1="270" x2="453" y2="320" stroke="#334155" stroke-width="2.2" marker-end="url(#a)"/>
<text x="432" y="318" font-size="13" text-anchor="middle">WS</text>
<line x1="695" y1="165" x2="733" y2="165" stroke="#0369a1" stroke-width="2.2" marker-end="url(#ab)"/>
<text x="714" y="152" font-size="13" text-anchor="middle">SQL</text>
<line x1="695" y1="330" x2="733" y2="285" stroke="#0369a1" stroke-width="2.2" marker-end="url(#ab)"/>
<text x="714" y="320" font-size="13" text-anchor="middle">опросы</text>
<text x="460" y="485" font-size="13" fill="#374151" text-anchor="middle">Клиент и сервер обмениваются JSON по REST, JWT передаётся в заголовке Authorization</text>`;

// 3. ER compact
let er = `<rect width="940" height="600" fill="#fff"/>`;
function entity(x,y,w,title,rows,fs=16){
  const rowH=24, h=42+rows.length*rowH+8;
  let s=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fff" stroke="#0f766e" stroke-width="2.2"/>
  <rect x="${x}" y="${y}" width="${w}" height="36" rx="6" fill="#ccfbf1" stroke="#0f766e" stroke-width="2.2"/>
  <text x="${x+w/2}" y="${y+25}" font-size="19" font-weight="700" text-anchor="middle">${title}</text>`;
  rows.forEach((r,i)=>{
    const yy=y+60+i*rowH;
    s+=`<text x="${x+12}" y="${yy}" font-size="${fs}" ${r.b?'font-weight="700"':''}>${r.t}</text>`;
  });
  return s;
}
er += entity(35,60,285,'Users',[
  {t:'id  PK  SERIAL',b:1},{t:'email  UNIQUE'},{t:'passwordHash'},{t:'role  ENUM'},{t:'failedLoginAttempts'},{t:'lockUntil'}
]);
er += entity(420,50,325,'Tickets',[
  {t:'id  PK  SERIAL',b:1},{t:'owner  VARCHAR(120)'},{t:'userId  FK → Users.id'},{t:'numbers  INTEGER[]'},{t:'purchaseDate  TIMESTAMP'},
  {t:'status  ENUM'},{t:'prizeAmount  DECIMAL'},{t:'paymentStatus  ENUM'},{t:'paymentAmount  DECIMAL'}
]);
er += entity(35,350,285,'Messages',[
  {t:'id  PK  SERIAL',b:1},{t:'room  VARCHAR'},{t:'user  VARCHAR'},{t:'text  TEXT'},{t:'createdAt  TIMESTAMP'}
]);
er += entity(420,400,325,'Polls',[
  {t:'id  PK  SERIAL',b:1},{t:'room  VARCHAR(50)'},{t:'question  VARCHAR(300)'},{t:'options  JSONB'},{t:'active  BOOLEAN'},{t:'createdAt  TIMESTAMP'}
]);
er += `<line x1="320" y1="180" x2="420" y2="180" stroke="#0f766e" stroke-width="2.2"/>
<text x="335" y="168" font-size="16" font-weight="700">1</text>
<text x="398" y="168" font-size="16" font-weight="700">N</text>
<line x1="410" y1="180" x2="420" y2="166" stroke="#0f766e" stroke-width="1.8"/>
<line x1="410" y1="180" x2="420" y2="194" stroke="#0f766e" stroke-width="1.8"/>
<text x="368" y="205" font-size="14" fill="#374151" text-anchor="middle">userId</text>
<text x="780" y="160" font-size="14" fill="#374151">Один пользователь</text>
<text x="780" y="182" font-size="14" fill="#374151">владеет многими</text>
<text x="780" y="204" font-size="14" fill="#374151">билетами</text>
<text x="780" y="455" font-size="14" fill="#374151">Messages и Polls</text>
<text x="780" y="477" font-size="14" fill="#374151">относятся к модулю</text>
<text x="780" y="499" font-size="14" fill="#374151">чата и опросов</text>`;

// 4. JWT compact
let jwt = `<rect width="980" height="640" fill="#fff"/>
<defs><marker id="j" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#1f2937"/></marker>
<marker id="jg" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#15803d"/></marker></defs>`;
const lifelines=[{x:110,n:'Клиент (React)'},{x:380,n:'Express API'},{x:650,n:'JWT middleware'},{x:895,n:'PostgreSQL'}];
lifelines.forEach(l=>{
  jwt+=`<rect x="${l.x-97}" y="25" width="194" height="46" rx="8" fill="#eef2ff" stroke="#3730a3" stroke-width="2"/>
  <text x="${l.x}" y="54" font-size="16" font-weight="700" text-anchor="middle">${l.n}</text>
  <line x1="${l.x}" y1="71" x2="${l.x}" y2="590" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="7 6"/>`;
});
function seq(y,x1,x2,label,color='#1f2937',marker='j',dashed=false){
  const line=`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="2" ${dashed?'stroke-dasharray="6 4"':''} marker-end="url(#${marker})"/>`;
  return line+`<text x="${(x1+x2)/2}" y="${y-8}" font-size="14" fill="#374151" text-anchor="middle">${label}</text>`;
}
jwt += seq(115,110,380,'POST /auth/login');
jwt += seq(160,380,895,'SELECT по email');
jwt += seq(205,895,380,'passwordHash, role','#15803d','jg',true);
jwt += `<rect x="290" y="235" width="180" height="30" rx="6" fill="#fff7ed" stroke="#c2410c" stroke-width="1.5"/><text x="380" y="255" font-size="14" text-anchor="middle">bcrypt.compare, jwt.sign</text>`;
jwt += seq(305,380,110,'JWT token, role','#15803d','jg',true);
jwt += `<rect x="18" y="318" width="184" height="27" rx="5" fill="#f0fdf4" stroke="#15803d" stroke-width="1.4"/><text x="110" y="336" font-size="12" text-anchor="middle">localStorage.setItem(token)</text>`;
jwt += seq(380,110,380,'GET /tickets + Bearer');
jwt += seq(425,380,650,'jwt.verify(token)');
jwt += seq(470,650,380,'req.user {id, role}','#15803d','jg',true);
jwt += seq(515,380,895,'SELECT с фильтром');
jwt += seq(560,895,380,'строки Tickets','#15803d','jg',true);
jwt += `<text x="490" y="615" font-size="14" fill="#374151" text-anchor="middle">При недействительном или просроченном токене middleware возвращает HTTP 401</text>`;

const list = [
  ['diagram_usecase.png',1000,860,uc],
  ['diagram_architecture.png',920,520,arch],
  ['diagram_er.png',940,600,er],
  ['diagram_jwt.png',980,640,jwt],
];
(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:true});
  for(const [name,w,h,svg] of list){
    const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:2.5});
    const page=await ctx.newPage();
    await page.setContent(html(svg,w,h,''),{waitUntil:'load'});
    await page.screenshot({path:path.join(OUT,name)});
    console.log('diagram',name);
    await ctx.close();
  }
  await browser.close();
})();
