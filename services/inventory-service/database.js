const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({
    connectionString: config.DB_CONNECTION_STRING,
});

const initDb = async () => {
    const client = await pool.connect();
    try {
        await client.query(`
      CREATE TABLE IF NOT EXISTS inventory (
        id SERIAL PRIMARY KEY,
        product_name VARCHAR(100) UNIQUE NOT NULL,
        stock_count INTEGER NOT NULL DEFAULT 100,
        last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key_id VARCHAR(100) PRIMARY KEY,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

        // Seed initial data
        const res = await client.query('SELECT count(*) FROM inventory');
        if (res.rows[0].count === '0') {
            await client.query(`
        INSERT INTO inventory (product_name, stock_count) VALUES 
        ('Laptop', 5000),
        ('Mouse', 2000),
        ('Keyboard', 1500),
        ('Monitor', 750);
      `);
            console.log('Seeded initial inventory data');
        }

        console.log('Inventory table initialized');
    } catch (err) {
        console.error('Error initializing database:', err);
    } finally {
        client.release();
    }
};

module.exports = {
    query: (text, params) => pool.query(text, params),
    initDb,
    pool
};
