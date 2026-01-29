#!/bin/bash

echo "========================================"
echo "   FrostByte Automated Verification"
echo "========================================"

# Check if services are running
echo "Checking service health..."
STATUS_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/health)

if [ "$STATUS_CODE" != "200" ]; then
    echo "Services not reachable (Status: $STATUS_CODE). Please run 'docker-compose up -d' first."
    exit 1
fi
echo "Services are UP."

# Run Load Test
echo "Running Load Test..."
cd testing
if [ ! -d "node_modules" ]; then
    npm install > /dev/null 2>&1
fi

npm run test:load

echo "========================================"
echo "Verification Complete."
