const { chromium, devices } = require('C:/Users/endsk/AppData/Local/Temp/kilo/pw/node_modules/playwright-core');
const OUT='C:/Users/endsk/node-lab1/coursework/mobile_before';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:true});
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ru-RU'});
 const page=await ctx.newPage();
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 async function info(name){
   const m=await page.evaluate(()=>({sw:document.documentElement.scrollWidth, iw:window.innerWidth, overflow:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect(); return r.right>window.innerWidth+1 && r.width>0;}).slice(0,8).map(el=>el.tagName+'.'+el.className+':'+Math.round(el.getBoundingClientRect().right))}));
   console.log(name, JSON.stringify(m));
   await page.screenshot({path:`${OUT}/${name}.png`, fullPage:true});
 }
 await page.goto('http://localhost/login',{waitUntil:'networkidle'});
 await info('01_login');
 await page.click('.login-panel .switch-link');
 await info('02_register');
 await page.click('.login-panel .switch-link');
 await page.evaluate(()=>localStorage.setItem('lottery_profile_student@bsuir.by', JSON.stringify({firstName:'Александр',lastName:'Гаркович'})));
 await page.fill('input[type="email"]','student@bsuir.by');
 await page.fill('input[type="password"]','Demo1234');
 await Promise.all([page.waitForURL('**/'), page.click('button[type="submit"]')]);
 await page.waitForSelector('.tickets'); await page.waitForTimeout(500);
 await info('03_tickets');
 await page.click('button.btn-create'); await page.waitForSelector('.modal'); await page.waitForTimeout(200);
 await info('04_checkout');
 await page.click('.modal .btn:has-text("Отмена")');
 await page.click('.ticket-actions button:has-text("Изменить")'); await page.waitForSelector('.ticket-form'); await page.waitForTimeout(200);
 await info('05_edit');
 await page.click('.ticket-form button:has-text("Отмена")');
 await page.goto('http://localhost/payment/12',{waitUntil:'networkidle'}); await page.waitForSelector('.payment-card'); await page.waitForTimeout(300);
 await info('06_payment');
 await page.goto('http://localhost/chat',{waitUntil:'networkidle'}); await page.waitForSelector('.chat-form'); await page.waitForTimeout(1000);
 await info('07_chat');
 console.log('errors', errors);
 await browser.close();
})();
