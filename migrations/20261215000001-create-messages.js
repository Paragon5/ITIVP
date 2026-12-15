'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    if (tables.some((table) => String(table) === 'Messages')) {
      return;
    }

    await queryInterface.createTable('Messages', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },
      room: {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'general'
      },
      text: {
        type: Sequelize.TEXT,
        allowNull: false
      },
      user: {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'Аноним'
      },
      supportKey: {
        type: Sequelize.STRING(190),
        allowNull: true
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
    await queryInterface.dropTable('Messages');
  }
};
