const { Sequelize } = require('sequelize');
require('dotenv').config();

const sequelize = new Sequelize(process.env.DATABASE_URL, { dialect: 'postgres' });

async function runMigrations() {
  try {
    // Create Users table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "Users" (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        "passwordHash" VARCHAR(255) NOT NULL,
        "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
        "lockUntil" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL,
        "updatedAt" TIMESTAMP NOT NULL
      );
    `);
    console.log('Users table created');
    
    // Create Tickets table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "Tickets" (
        id SERIAL PRIMARY KEY,
        owner VARCHAR(120) NOT NULL,
        numbers INTEGER[] NOT NULL,
        "purchaseDate" TIMESTAMP NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        "createdAt" TIMESTAMP NOT NULL,
        "updatedAt" TIMESTAMP NOT NULL
      );
    `);
    console.log('Tickets table created');
    
    // Add userId column to Tickets
    await sequelize.query(`
      ALTER TABLE "Tickets" ADD COLUMN IF NOT EXISTS "userId" INTEGER REFERENCES "Users"(id);
    `);
    console.log('userId column added to Tickets');
    
    // Add role to Users
    await sequelize.query(`
      ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';
    `);
    console.log('role column added to Users');
    
    // Add prizeAmount to Tickets
    await sequelize.query(`
      ALTER TABLE "Tickets" ADD COLUMN IF NOT EXISTS "prizeAmount" DECIMAL(10,2) DEFAULT 0;
    `);
    console.log('prizeAmount column added to Tickets');
    
    // Add payment fields to Tickets
    await sequelize.query(`
      ALTER TABLE "Tickets" 
      ADD COLUMN IF NOT EXISTS "paymentStatus" VARCHAR(20) DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS "paymentAmount" DECIMAL(10,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "paymentDate" TIMESTAMP;
    `);
    console.log('payment fields added to Tickets');
    
    // Create Polls table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "Polls" (
        id SERIAL PRIMARY KEY,
        room VARCHAR(50) NOT NULL,
        question TEXT NOT NULL,
        options JSONB NOT NULL,
        active BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL,
        "updatedAt" TIMESTAMP NOT NULL
      );
    `);
    console.log('Polls table created');
    
    // Create Messages table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "Messages" (
        id SERIAL PRIMARY KEY,
        room VARCHAR(50) NOT NULL,
        text TEXT NOT NULL,
        user VARCHAR(120) NOT NULL,
        system BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL,
        "updatedAt" TIMESTAMP NOT NULL
      );
    `);
    console.log('Messages table created');
    
    console.log('All migrations completed successfully!');
  } catch (error) {
    console.error('Migration error:', error);
  } finally {
    await sequelize.close();
  }
}

runMigrations();