const { Sequelize } = require('sequelize');
const DATABASE_URL = 'postgres://lab_user:lab_password@127.0.0.1:5433/lab22';
const sequelize = new Sequelize(DATABASE_URL);

async function update() {
  try {
    // Update status to winner for both tickets
    await sequelize.query(
      'UPDATE "Tickets" SET status = \'winner\' WHERE id IN (121, 52)',
      { type: Sequelize.QueryTypes.UPDATE }
    );
    console.log('Updated status to winner for tickets 121 and 52');
    
    // Verify the update
    const [results] = await sequelize.query(
      'SELECT id, status, numbers, "prizeAmount" FROM "Tickets" WHERE id IN (121, 52)',
      { type: Sequelize.QueryTypes.SELECT }
    );
    console.log('Verification:', JSON.stringify(results, null, 2));
    
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

update();