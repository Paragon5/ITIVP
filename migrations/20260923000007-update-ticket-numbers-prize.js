'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'UPDATE "Tickets" SET numbers = ARRAY[7, 14, 21, 28, 35, 42]::integer[], "prizeAmount" = 100, status = "winner" WHERE id = 121'
    );
    await queryInterface.sequelize.query(
      'UPDATE "Tickets" SET numbers = ARRAY[1, 2, 3, 4, 5, 6]::integer[], "prizeAmount" = 10000, status = "winner" WHERE id = 52'
    );
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'UPDATE "Tickets" SET numbers = ARRAY[1,3,10,29,30,33]::integer[], "prizeAmount" = 5.00, status = "active" WHERE id = 121'
    );
    await queryInterface.sequelize.query(
      'UPDATE "Tickets" SET numbers = ARRAY[2,13,17,18,36,44]::integer[], "prizeAmount" = 5.00, status = "active" WHERE id = 52'
    );
  }
};