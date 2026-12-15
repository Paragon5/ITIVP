const { chromium } = require('C:/Users/endsk/AppData/Local/Temp/kilo/pw/node_modules/playwright-core');
const path = require('path');
const OUT = 'C:/Users/endsk/node-lab1/coursework/images';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
  console.log('shot', name);
}

async function login(page, email, password, profile) {
  await page.goto('http://localhost/login', { waitUntil: 'networkidle' });
  if (profile) {
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
      key: `lottery_profile_${email}`,
      value: JSON.stringify(profile)
    });
  }
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await Promise.all([
    page.waitForURL('**/'),
    page.click('button[type="submit"]')
  ]);
  await page.waitForLoadState('networkidle');
}

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const opts = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: 'ru-RU', acceptDownloads: true };

  const userCtx = await browser.newContext(opts);
  const adminCtx = await browser.newContext(opts);
  const user = await userCtx.newPage();
  const admin = await adminCtx.newPage();
  const errors = [];
  for (const [name, p] of [['user', user], ['admin', admin]]) {
    p.on('console', m => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
    p.on('pageerror', e => errors.push(`${name} pageerror: ${e.message}`));
  }

  // 1. Login and register screens
  await user.goto('http://localhost/login', { waitUntil: 'networkidle' });
  await shot(user, '01_login.png');
  await user.click('.login-panel .switch-link');
  await shot(user, '02_register.png');
  await user.click('.login-panel .switch-link');

  // 2. User login
  await user.evaluate(() => localStorage.setItem('lottery_profile_student@bsuir.by', JSON.stringify({ firstName: 'Александр', lastName: 'Гаркович' })));
  await user.fill('input[type="email"]', 'student@bsuir.by');
  await user.fill('input[type="password"]', 'Demo1234');
  await Promise.all([user.waitForURL('**/'), user.click('button[type="submit"]')]);
  await user.waitForSelector('.tickets');
  await user.waitForTimeout(600);
  await shot(user, '03_tickets_user.png');

  // Edit form
  await user.click('.ticket-actions button:has-text("Изменить")');
  await user.waitForSelector('.ticket-form');
  await user.waitForTimeout(300);
  await shot(user, '04_ticket_edit.png');
  await user.click('.ticket-form button:has-text("Отмена")');

  // Checkout modal
  await user.click('button.btn-create');
  await user.waitForSelector('.modal');
  await user.waitForTimeout(300);
  await shot(user, '05_checkout_modal.png');
  await user.click('.modal .btn:has-text("Отмена")');

  // Payment page (pending ticket id 12)
  await user.goto('http://localhost/payment/12', { waitUntil: 'networkidle' });
  await user.waitForSelector('.payment-card');
  await user.waitForTimeout(500);
  await shot(user, '06_payment_pending.png');
  await user.click('.payment-card button:has-text("Оплатить")');
  await user.waitForSelector('.msg-success');
  await user.waitForTimeout(400);
  await shot(user, '07_payment_success.png');

  // Refresh main page after payment
  await user.goto('http://localhost/', { waitUntil: 'networkidle' });
  await user.waitForSelector('.tickets');
  await user.waitForTimeout(400);
  await shot(user, '08_tickets_after_pay.png');

  // Admin login and admin panel
  await login(admin, 'admin@test.ru', 'Admin123!', { firstName: 'Администратор', lastName: '' });
  await admin.goto('http://localhost/admin', { waitUntil: 'networkidle' });
  await admin.waitForSelector('.stats-grid');
  await admin.waitForTimeout(700);
  await shot(admin, '09_admin_panel.png');

  // Admin export CSV
  const [download] = await Promise.all([
    admin.waitForEvent('download'),
    admin.click('.admin-filters button:has-text("Экспорт CSV")')
  ]);
  await download.saveAs('C:/Users/endsk/node-lab1/coursework/data/tickets_export.csv');
  console.log('downloaded', download.suggestedFilename());

  // Chat flow: admin creates poll and sends message
  await admin.goto('http://localhost/chat', { waitUntil: 'networkidle' });
  await admin.waitForSelector('.chat-form');
  await admin.waitForTimeout(600);
  await admin.click('button:has-text("Создать опрос")');
  await admin.waitForSelector('.create-poll-form');
  const pollInputs = admin.locator('.create-poll-form input[type="text"]');
  await pollInputs.nth(0).fill('Какую лотерею запустить следующей?');
  await pollInputs.nth(1).fill('6 из 49');
  await admin.click('button:has-text("Добавить вариант")');
  await pollInputs.nth(2).fill('5 из 36');
  await admin.click('button:has-text("Добавить вариант")');
  await pollInputs.nth(3).fill('5 из 50');
  await admin.click('.create-poll-form button[type="submit"]');
  await admin.waitForSelector('.poll-widget');
  await admin.fill('.chat-form input', 'Добро пожаловать в чат лотереи!');
  await admin.click('.chat-form button[type="submit"]');
  await admin.waitForTimeout(500);

  // User joins chat and votes
  await user.goto('http://localhost/chat', { waitUntil: 'networkidle' });
  await user.waitForSelector('.chat-form');
  await user.waitForSelector('.poll-widget', { timeout: 10000 });
  await user.waitForTimeout(500);
  await shot(user, '11_chat_user_poll.png');
  await user.click('.poll-widget button:has-text("●")');
  await user.waitForTimeout(400);
  await user.fill('.chat-form input', 'Голосую за классический формат 6 из 49.');
  await user.click('.chat-form button[type="submit"]');
  await user.waitForTimeout(600);
  await shot(user, '12_chat_user_voted.png');

  // Admin sees updated poll and user message
  await admin.waitForTimeout(1200);
  await shot(admin, '10_chat_admin_poll.png');

  console.log('ERRORS', JSON.stringify(errors, null, 2));
  await browser.close();
})();
