const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
const client = require('prom-client');
const config = require('./config');
const db = require('./database');

const app = express();
app.use(cors());
app.use(express.json());

// Metrics
const collectDefaultMetrics = client.collectDefaultMetrics;
collectDefaultMetrics();

const orderProcessingDuration = new client.Histogram({
    name: 'order_processing_duration_seconds',
    help: 'Duration of order processing in seconds',
    labelNames: ['status'],
    buckets: [0.1, 0.5, 1, 2, 5]
});

const recentLatencies = [];

// Middleware to track request duration
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        // Only track latency for order creation requests
        if (req.path === '/api/orders' && req.method === 'POST') {
            recentLatencies.push(duration);
            if (recentLatencies.length > 20) recentLatencies.shift();
        }
    });
    next();
});

app.get('/api/stats', (req, res) => {
    const avg = recentLatencies.length > 0
        ? recentLatencies.reduce((a, b) => a + b, 0) / recentLatencies.length
        : 0;
    res.json({ avgLatency: avg });
});

// Retry utility
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const callInventoryWithRetry = async (product, quantity, idempotencyKey) => {
    let retries = 0;
    while (retries < config.MAX_RETRIES) {
        try {
            const response = await axios.post(`${config.INVENTORY_SERVICE_URL}/api/inventory/update`, {
                product,
                quantity: -quantity,
                idempotencyKey
            }, {
                timeout: config.TIMEOUT_MS
            });
            return response.data;
        } catch (error) {
            retries++;
            console.error(`Attempt ${retries} failed: ${error.message}`);

            if (retries >= config.MAX_RETRIES) {
                throw error;
            }

            // Exponential backoff
            await sleep(config.RETRY_DELAY_MS * Math.pow(2, retries - 1));
        }
    }
};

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

app.post('/api/orders', async (req, res) => {
    const { customerName, productName, quantity, idempotencyKey } = req.body;
    const orderId = uuidv4();
    const start = Date.now();

    try {
        // 1. Create Order in PENDING state
        const result = await db.query(
            'INSERT INTO orders (order_id, customer_name, product_name, quantity, status, idempotency_key) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
            [orderId, customerName, productName, quantity, 'PENDING', idempotencyKey]
        );
        const order = result.rows[0];

        // 2. Call Inventory Service
        try {
            await callInventoryWithRetry(productName, quantity, idempotencyKey);

            // 3. Update Order to COMPLETED
            await db.query('UPDATE orders SET status = $1 WHERE id = $2', ['COMPLETED', order.id]);

            const duration = (Date.now() - start) / 1000;
            orderProcessingDuration.observe({ status: 'success' }, duration);

            res.status(201).json({ ...order, status: 'COMPLETED' });
        } catch (inventoryError) {
            console.error('Inventory update failed:', inventoryError.message);

            // 4. Update Order to FAILED
            await db.query('UPDATE orders SET status = $1 WHERE id = $2', ['FAILED', order.id]);

            const duration = (Date.now() - start) / 1000;
            orderProcessingDuration.observe({ status: 'failed' }, duration);

            res.status(503).json({
                error: 'Order failed due to inventory service unavailable',
                details: inventoryError.message
            });
        }
    } catch (error) {
        if (error.code === '23505') { // Unique violation for idempotency key
            // Retrieve existing order
            const existing = await db.query('SELECT * FROM orders WHERE idempotency_key = $1', [idempotencyKey]);
            return res.status(200).json(existing.rows[0]);
        }
        console.error('Order creation error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/orders', async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 100');
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Start server
app.listen(config.PORT, async () => {
    await db.initDb();
    console.log(`Order Service running on port ${config.PORT}`);
});
