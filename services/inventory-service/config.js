require('dotenv').config();

module.exports = {
    PORT: process.env.PORT || 3002,
    DB_CONNECTION_STRING: process.env.DATABASE_URL || 'postgresql://postgres:postgres@inventory-db:5432/inventory_db',
    GREMLIN_LATENCY_MS: 3000,
    LATENCY_FREQUENCY: 5, // Every 5th request
    CRASH_PROBABILITY: 0.1 // 10% chance of crash after update
};
