const { Sequelize } = require('sequelize');
const DATABASE_URL = 'postgres://lab_user:lab_password@127.0.0.1:5433/lab22';
const sequelize = new Sequelize(DATABASE_URL);

async function main() {
  try {
    const results = await sequelize.query(
      'SELECT id, status, numbers, "prizeAmount" FROM "Tickets" WHERE id IN (121, 52)',
      { type: Sequelize.QueryTypes.SELECT }
    );
    console.log('All tickets with status:', JSON.stringify(results, null, 2));
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

main();