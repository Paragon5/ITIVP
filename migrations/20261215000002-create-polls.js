'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    if (tables.some((table) => String(table) === 'Polls')) {
      return;
    }

    await queryInterface.createTable('Polls', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },
      room: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'general'
      },
      question: {
        type: Sequelize.STRING(300),
        allowNull: false
      },
      options: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: []
      },
      active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Polls');
  }
};
