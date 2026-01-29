const express = require('express');
const cors = require('cors');
const client = require('prom-client');
const config = require('./config');
const db = require('./database');

const app = express();
app.use(cors());
app.use(express.json());

// Metrics
const collectDefaultMetrics = client.collectDefaultMetrics;
collectDefaultMetrics();

// Gremlin State
let requestCounter = 0;

// Retry utility
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Routes
app.get('/health', async (req, res) => {
    try {
        // Check DB connection
        await db.query('SELECT 1');
        res.json({ status: 'healthy', db: 'connected' });
    } catch (error) {
        res.status(503).json({ status: 'unhealthy', error: error.message });
    }
});

app.get('/metrics', async (req, res) => {
    res.set('Content-Type', client.register.contentType);
    res.end(await client.register.metrics());
});

app.get('/api/inventory', async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM inventory');
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/inventory/update', async (req, res) => {
    const { product, quantity, idempotencyKey } = req.body;
    requestCounter++;

    console.log(`Inventory request #${requestCounter}: ${product} (${quantity})`);

    // 1. GREMLIN LATENCY: Simulate delay every Nth request
    if (requestCounter % config.LATENCY_FREQUENCY === 0) {
        console.log(`[GREMLIN] Introducing latency of ${config.GREMLIN_LATENCY_MS}ms...`);
        await sleep(config.GREMLIN_LATENCY_MS);
    }

    try {
        // 2. CHECK IDEMPOTENCY
        if (idempotencyKey) {
            const keyCheck = await db.query('SELECT created_at FROM idempotency_keys WHERE key_id = $1', [idempotencyKey]);
            if (keyCheck.rows.length > 0) {
                console.log(`[IDEMPOTENCY] Request ${idempotencyKey} already processed. Returning success.`);
                const stockRes = await db.query('SELECT stock_count FROM inventory WHERE product_name = $1', [product]);
                return res.json({ success: true, product, newStock: stockRes.rows[0].stock_count, idempotent: true });
            }
        }

        // 3. Update stock
        const check = await db.query('SELECT stock_count FROM inventory WHERE product_name = $1', [product]);

        if (check.rows.length === 0) {
            return res.status(404).json({ error: 'Product not found' });
        }

        const currentStock = check.rows[0].stock_count;
        if (currentStock + quantity < 0) {
            return res.status(400).json({ error: 'Insufficient stock' });
        }

        // 4. TRANSACTION: Update stock AND save idempotency key
        await db.query(
            'UPDATE inventory SET stock_count = stock_count + $1, last_updated = CURRENT_TIMESTAMP WHERE product_name = $2',
            [quantity, product]
        );

        if (idempotencyKey) {
            await db.query('INSERT INTO idempotency_keys (key_id) VALUES ($1)', [idempotencyKey]);
        }

        // Simulate crash AFTER db commit but BEFORE response
        // Only do this if we haven't already crashed closely recently (simplified probability)
        /* 
           Note: In a real server crash, the process exits. 
           Here we will simulate a network failure or 500 error to the client 
           even though the DB operation succeeded.
        */
        if (Math.random() < config.CRASH_PROBABILITY) {
            console.log('[GREMLIN] Simulating partial failure (DB committed, response failed)');
            // In a real scenario, we might process.exit(1), but to keep the demo running we send 500
            // or simply don't send a response (timeout on client side).
            // Let's send a 500 to represent "Internal Server Error" where client doesn't know status
            return res.status(500).json({ error: 'Internal Server Error (Simulated Crash)' });
        }

        res.json({ success: true, product, newStock: currentStock + quantity });
    } catch (error) {
        console.error('Inventory update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Start server
app.listen(config.PORT, async () => {
    await db.initDb();
    console.log(`Inventory Service running on port ${config.PORT}`);
});
