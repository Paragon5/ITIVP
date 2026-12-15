const { Op } = require('sequelize');
const { Ticket } = require('../models');
const {
  generateNumbers,
  checkNumbers,
  evaluateTicket,
  generateWeightedTicket
} = require('../utils/ticket');

const STATUSES = ['active', 'winner', 'expired'];
const PRICE_PER_TICKET = 5;

// Формирует условия фильтрации с учётом роли пользователя и параметров запроса
function buildTicketWhere(req) {
  const { status, search } = req.query;
  const isAdmin = req.user.role === 'admin';
  const conditions = [];

  if (status && status !== 'all') {
    conditions.push({ status });
  }

  if (!isAdmin) {
    conditions.push({
      [Op.or]: [
        { userId: req.user.id },
        { owner: req.user.email }
      ]
    });
  }

  if (search && String(search).trim()) {
    conditions.push({
      owner: { [Op.iLike]: `%${String(search).trim()}%` }
    });
  }

  return conditions.length > 0 ? { [Op.and]: conditions } : {};
}

function isOwnerOrAdmin(req, ticket) {
  return (
    req.user.role === 'admin' ||
    ticket.userId === req.user.id ||
    ticket.owner === req.user.email
  );
}

async function listTickets(req, res) {
  const status = req.query.status;

  if (status && status !== 'all' && !STATUSES.includes(status)) {
    return res.status(200).json([]);
  }

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

  const tickets = await Ticket.findAll({
    where: buildTicketWhere(req),
    order: [['id', 'DESC']],
    limit,
    offset
  });

  return res.status(200).json(tickets);
}

async function getTicket(req, res) {
  const id = parseInt(req.params.id, 10);
  const ticket = Number.isNaN(id) ? null : await Ticket.findByPk(id);

  if (!ticket) {
    return res.status(404).json({ error: 'Билет не найден' });
  }

  if (!isOwnerOrAdmin(req, ticket)) {
    return res.status(403).json({ error: 'Нет прав на просмотр этого билета' });
  }

  return res.status(200).json(ticket);
}

// Создание билета с серверной проверкой набора чисел и расчётом статуса
async function createTicket(req, res) {
  const body = req.body ? req.body : {};
  const owner = typeof body.owner === 'string' && body.owner.trim()
    ? body.owner.trim()
    : req.user.email;
  const numbers = body.numbers;

  if (!owner) {
    return res.status(400).json({ error: "Поле 'owner' обязательно и должно быть строкой" });
  }
  if (owner.length > 120) {
    return res.status(400).json({ error: "Поле 'owner' не должно превышать 120 символов" });
  }

  if (numbers !== undefined && checkNumbers(numbers) !== true) {
    return res.status(400).json({ error: "Поле 'numbers' должно содержать 6 разных чисел от 1 до 49" });
  }

  const ticketNumbers = numbers !== undefined ? numbers : (() => { const { numbers: n } = generateWeightedTicket(); return n; })();
  const purchaseDate = new Date();
  const evaluated = evaluateTicket(ticketNumbers, purchaseDate);

  const ticket = await Ticket.create({
    owner,
    userId: req.user.id,
    numbers: ticketNumbers,
    purchaseDate,
    status: evaluated.status,
    prizeAmount: evaluated.prizeAmount
  });

  return res.status(201).json(ticket);
}

async function purchaseTickets(req, res) {
  const body = req.body ? req.body : {};
  const quantity = Math.min(Math.max(parseInt(body.quantity, 10) || 1, 1), 50);
  const owner = typeof body.owner === 'string' && body.owner.trim()
    ? body.owner.trim()
    : req.user.email;
  const now = new Date();
  const rows = [];

  for (let i = 0; i < quantity; i += 1) {
    const { numbers, prize } = generateWeightedTicket();
    const evaluated = evaluateTicket(numbers, now);
    rows.push({
      owner,
      userId: req.user.id,
      numbers,
      purchaseDate: now,
      status: evaluated.status,
      prizeAmount: prize,
      paymentStatus: 'paid',
      paymentAmount: PRICE_PER_TICKET,
      paymentDate: now
    });
  }

  const tickets = await Ticket.bulkCreate(rows);

  return res.status(201).json({
    tickets,
    total: PRICE_PER_TICKET * quantity,
    message: `Куплено билетов: ${quantity} на сумму ${PRICE_PER_TICKET * quantity} BYN`
  });
}

async function updateTicket(req, res) {
  const id = parseInt(req.params.id, 10);
  const body = req.body ? req.body : {};
  const ticket = Number.isNaN(id) ? null : await Ticket.findByPk(id);

  if (!ticket) {
    return res.status(404).json({ error: 'Билет не найден' });
  }

  if (!isOwnerOrAdmin(req, ticket)) {
    return res.status(403).json({ error: 'Нет прав на редактирование этого билета' });
  }

  const { owner, numbers, status } = body;

  if (owner !== undefined && (typeof owner !== 'string' || !owner.trim())) {
    return res.status(400).json({ error: "Поле 'owner' должно быть непустой строкой" });
  }
  if (owner !== undefined && owner.trim().length > 120) {
    return res.status(400).json({ error: "Поле 'owner' не должно превышать 120 символов" });
  }
  if (numbers !== undefined && checkNumbers(numbers) !== true) {
    return res.status(400).json({ error: "Поле 'numbers' должно содержать 6 разных чисел от 1 до 49" });
  }
  if (status !== undefined && !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Недопустимый статус билета' });
  }

  const nextNumbers = numbers !== undefined ? numbers : ticket.numbers;
  const evaluated = evaluateTicket(nextNumbers, ticket.purchaseDate);

  await ticket.update({
    owner: owner !== undefined ? owner.trim() : ticket.owner,
    numbers: nextNumbers,
    status: evaluated.status,
    prizeAmount: evaluated.prizeAmount
  });

  return res.status(200).json(ticket);
}

async function deleteTicket(req, res) {
  const id = parseInt(req.params.id, 10);
  const ticket = Number.isNaN(id) ? null : await Ticket.findByPk(id);

  if (!ticket) {
    return res.status(404).json({ error: 'Билет не найден' });
  }

  if (!isOwnerOrAdmin(req, ticket)) {
    return res.status(403).json({ error: 'Нет прав на удаление этого билета' });
  }

  await ticket.destroy();
  return res.status(200).json({ message: 'Билет удалён', id });
}

async function payTicket(req, res) {
  const id = parseInt(req.params.id, 10);
  const body = req.body ? req.body : {};
  const ticket = Number.isNaN(id) ? null : await Ticket.findByPk(id);

  if (!ticket) {
    return res.status(404).json({ error: 'Билет не найден' });
  }

  if (!isOwnerOrAdmin(req, ticket)) {
    return res.status(403).json({ error: 'Нет прав на оплату этого билета' });
  }

  if (ticket.paymentStatus === 'paid') {
    return res.status(400).json({ error: 'Билет уже оплачен' });
  }

  const paymentAmount = body.paymentAmount !== undefined
    ? Number(body.paymentAmount)
    : PRICE_PER_TICKET;

  if (!Number.isFinite(paymentAmount) || paymentAmount < 0) {
    return res.status(400).json({ error: 'Некорректная сумма оплаты' });
  }

  await ticket.update({
    paymentStatus: 'paid',
    paymentAmount,
    paymentDate: new Date()
  });

  return res.status(200).json({
    message: 'Оплата прошла успешно',
    ticket
  });
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatCsvDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Дополнительная функция: выгрузка отфильтрованного списка билетов в CSV
async function exportTickets(req, res) {
  const status = req.query.status;

  if (status && status !== 'all' && !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Недопустимый статус для экспорта' });
  }

  const tickets = await Ticket.findAll({
    where: buildTicketWhere(req),
    order: [['id', 'ASC']]
  });

  const statusLabels = {
    active: 'Активен',
    winner: 'Выигрышный',
    expired: 'Истёк'
  };
  const paymentLabels = {
    pending: 'Ожидает оплаты',
    paid: 'Оплачено',
    cancelled: 'Отменён'
  };

  const header = [
    'ID',
    'Владелец',
    'Числа',
    'Дата покупки',
    'Статус',
    'Сумма приза',
    'Статус оплаты',
    'Сумма оплаты'
  ];

  const rows = tickets.map((ticket) => [
    ticket.id,
    ticket.owner,
    ticket.numbers.join(' '),
    formatCsvDate(ticket.purchaseDate),
    statusLabels[ticket.status] || ticket.status,
    Number(ticket.prizeAmount || 0).toFixed(2).replace('.', ','),
    paymentLabels[ticket.paymentStatus] || ticket.paymentStatus,
    Number(ticket.paymentAmount || 0).toFixed(2).replace('.', ',')
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map(csvCell).join(';'))
    .join('\r\n');

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="tickets_${stamp}.csv"`);
  return res.send(`\uFEFF${csv}`);
}

module.exports = {
  listTickets,
  getTicket,
  createTicket,
  purchaseTickets,
  updateTicket,
  deleteTicket,
  payTicket,
  exportTickets
};
