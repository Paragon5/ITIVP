const { chromium } = require('C:/Users/endsk/AppData/Local/Temp/kilo/pw/node_modules/playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:true});
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ru-RU'});
 const page=await ctx.newPage();
 const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
 await page.goto('http://localhost/login',{waitUntil:'networkidle'});
 await page.evaluate(()=>localStorage.setItem('lottery_profile_student@bsuir.by', JSON.stringify({firstName:'Александр',lastName:'Гаркович'})));
 await page.fill('input[type="email"]','student@bsuir.by');
 await page.fill('input[type="password"]','Demo1234');
 await Promise.all([page.waitForURL('**/'), page.click('button[type="submit"]')]);
 await page.waitForSelector('.tickets');
 // purchase one ticket via modal
 await page.click('button.btn-create');
 await page.waitForSelector('.modal');
 await page.fill('.modal input[type="number"]','1');
 await page.click('.modal button.btn-create');
 await page.waitForTimeout(1500);
 console.log('modal closed', await page.locator('.modal').count()===0, 'tickets', await page.locator('.ticket-item').count());
 // edit form open/cancel
 await page.click('.ticket-actions button:has-text("Изменить")');
 await page.waitForSelector('.ticket-form');
 await page.click('.ticket-form button:has-text("Отмена")');
 // chat send and hide poll
 await page.goto('http://localhost/chat',{waitUntil:'networkidle'});
 await page.waitForSelector('.chat-form'); await page.waitForTimeout(1200);
 if (await page.locator('button:has-text("Убрать опрос")').count()) { await page.click('button:has-text("Убрать опрос")'); }
 console.log('poll hidden', await page.locator('.poll-widget').count()===0);
 await page.fill('.chat-form input','Сообщение с телефона');
 await page.click('.chat-form button[type="submit"]');
 await page.waitForTimeout(800);
 const hasMsg = await page.locator('.message-own', {hasText:'Сообщение с телефона'}).count();
 const dims = await page.evaluate(()=>({sw:document.documentElement.scrollWidth, iw:window.innerWidth}));
 console.log('sent message', hasMsg, 'viewport', dims, 'errors', errors.slice(0,5));
 await page.screenshot({path:'C:/Users/endsk/node-lab1/coursework/mobile_after/10_chat_message.png', fullPage:false});
 await browser.close();
})();
