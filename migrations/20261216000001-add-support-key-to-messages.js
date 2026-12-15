'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('Messages');
    if (table.supportKey) {
      return;
    }

    await queryInterface.addColumn('Messages', 'supportKey', {
      type: Sequelize.STRING(190),
      allowNull: true
    });
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('Messages');
    if (!table.supportKey) {
      return;
    }

    await queryInterface.removeColumn('Messages', 'supportKey');
  }
};
