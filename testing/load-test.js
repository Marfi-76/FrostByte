const axios = require('axios');
const chalk = require('chalk');

const ORDER_SERVICE_URL = process.env.ORDER_SERVICE || 'http://localhost:3001';
const TOTAL_REQUESTS = 50;
const CONCURRENCY = 5;

const results = {
    success: 0,
    failed: 0,
    delays: 0
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function sendRequest(id) {
    const start = Date.now();
    try {
        const idempotencyKey = `test-${Date.now()}-${id}`;
        await axios.post(`${ORDER_SERVICE_URL}/api/orders`, {
            customerName: `Test User ${id}`,
            productName: 'Laptop',
            quantity: 1,
            idempotencyKey
        });
        const duration = Date.now() - start;

        if (duration > 2000) {
            console.log(chalk.yellow(`Req #${id}: Slow (${duration}ms) - Handled!`));
            results.delays++;
        } else {
            console.log(chalk.green(`Req #${id}: Success (${duration}ms)`));
        }
        results.success++;
    } catch (error) {
        const duration = Date.now() - start;
        console.log(chalk.red(`Req #${id}: Failed (${duration}ms) - ${error.message}`));
        if (error.response && error.response.data) {
            console.log(chalk.red(`   Reason: ${JSON.stringify(error.response.data)}`));
        }
        results.failed++;
    }
}

async function runLoadTest() {
    console.log(chalk.blue.bold('Starting Load Test...'));

    const batches = Math.ceil(TOTAL_REQUESTS / CONCURRENCY);

    for (let i = 0; i < batches; i++) {
        const promises = [];
        for (let j = 0; j < CONCURRENCY; j++) {
            const id = i * CONCURRENCY + j + 1;
            if (id <= TOTAL_REQUESTS) {
                promises.push(sendRequest(id));
            }
        }
        await Promise.all(promises);
        // Small delay between batches
        await sleep(200);
    }

    console.log('\n' + chalk.bold.underline('Test Results:'));
    console.log(chalk.green(`Success: ${results.success}`));
    console.log(chalk.red(`Failed: ${results.failed}`));
    console.log(chalk.yellow(`Delayed responses handled: ${results.delays}`));

    // Basic assertion
    if (results.success + results.failed === TOTAL_REQUESTS) {
        if (results.failed > TOTAL_REQUESTS * 0.2) {
            console.log(chalk.bgRed('\nTEST FAILED: Too many errors (>20%)'));
            process.exit(1);
        } else {
            console.log(chalk.bgGreen('\nTEST PASSED: System resilient'));
            process.exit(0);
        }
    }
}

runLoadTest();
