require('dotenv').config();

module.exports = {
    PORT: process.env.PORT || 3001,
    DB_CONNECTION_STRING: process.env.DATABASE_URL || 'postgresql://postgres:postgres@order-db:5432/order_db',
    INVENTORY_SERVICE_URL: process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:3002',
    TIMEOUT_MS: 2000,
    MAX_RETRIES: 3,
    RETRY_DELAY_MS: 500
};
