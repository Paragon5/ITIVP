'use strict';

const now = new Date();
const { generateWeightedTicket } = require('../utils/ticket');

const NAMES = [
  'Александр Гаркович',
  'НеАлександр НеГаркович',
  'Алекс Алекс',
  'Иван Петров',
  'Мария Сидорова',
  'Дмитрий Волков',
  'Елена Козлова',
  'Сергей Новиков',
  'Анна Морозова',
  'Андрей Соколов',
  'Ольга Васильева',
  'Михаил Попов',
  'Наталья Смирнова',
  'Алексей Егоров',
  'Татьяна Лебедева',
];

const TICKETS = [];

for (let i = 0; i < 15; i++) {
  const { numbers, prize } = generateWeightedTicket();
  const status = prize > 0 ? 'winner' : 'active';
  
  TICKETS.push({
    id: i + 1,
    owner: NAMES[i],
    numbers,
    purchaseDate: new Date(now.getTime() - Math.floor(Math.random() * 24 * 60 * 60 * 1000)), // в течение последних суток
    status,
    prizeAmount: prize,
    paymentStatus: 'paid',
    paymentAmount: 5,
    paymentDate: new Date(now.getTime() - Math.floor(Math.random() * 24 * 60 * 60 * 1000)),
    createdAt: now,
    updatedAt: now,
  });
}

module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkDelete('Tickets', null, {});
    await queryInterface.bulkInsert('Tickets', TICKETS, {});
    await queryInterface.sequelize.query(
      `SELECT setval(pg_get_serial_sequence('"Tickets"', 'id'), COALESCE((SELECT MAX(id) FROM "Tickets"), 1));`
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('Tickets', { id: TICKETS.map(t => t.id) }, {});
  }
};