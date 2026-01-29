const express = require('express');
const axios = require('axios');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors());
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// Configuration
const SERVICES = {
    order: process.env.ORDER_SERVICE_URL || 'http://order-service:3001',
    inventory: process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:3002'
};

// Rolling window data
const responseTimes = [];
const WINDOW_SIZE_MS = 30000; // 30 seconds

// Endpoint to get aggregated status
app.get('/api/status', async (req, res) => {
    const status = {
        order: { status: 'unknown', latency: 0 },
        inventory: { status: 'unknown', latency: 0 },
        system: { alert: false, avgResponseTime: 0 }
    };

    try {
        // Check Order Service
        const orderStart = Date.now();
        try {
            await axios.get(`${SERVICES.order}/health`, { timeout: 1000 });
            status.order.status = 'up';
        } catch (e) {
            status.order.status = 'down';
        }
        status.order.latency = Date.now() - orderStart;

        // Check Inventory Service
        const invStart = Date.now();
        try {
            await axios.get(`${SERVICES.inventory}/health`, { timeout: 1000 });
            status.inventory.status = 'up';
        } catch (e) {
            status.inventory.status = 'down';
        }
        status.inventory.latency = Date.now() - invStart;

        // Track response times for rolling window
        // In a real system, we'd fetch this from Prometheus. 
        // Here we'll just use the health check latency as a proxy for simpler demo, 
        // OR ideally we should expose an endpoint in Order Service to get its internal metrics.
        // Let's just pass through the fetch latency for now as a simple proxy.

        // Better: Fetch metrics from Order Service
        // Fetch metrics from Order Service
        try {
            const stats = await axios.get(`${SERVICES.order}/api/stats`, { timeout: 1000 });
            const realAvgLatency = stats.data.avgLatency; // ms

            // Update system status with REAL processing latency
            status.system.avgResponseTime = realAvgLatency;

            // Alert logic
            if (status.system.avgResponseTime > 1000) { // > 1s Requirement met!
                status.system.alert = true;
            }

        } catch (e) {
            console.error('Error fetching metrics', e.message);
        }

    } catch (error) {
        console.error('Monitoring error:', error);
    }

    res.json(status);
});

app.listen(PORT, () => {
    console.log(`Monitoring Dashboard running on port ${PORT}`);
});
