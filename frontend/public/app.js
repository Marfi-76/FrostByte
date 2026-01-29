const ORDER_SERVICE_URL = 'http://localhost:3001/api/orders';

function uuidv4() {
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
        (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
    );
}

function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = isError ? 'toast error show' : 'toast show';

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

async function placeOrder(product) {
    const idempotencyKey = uuidv4();
    const customerName = "Demo User";

    // Disable buttons
    const buttons = document.querySelectorAll('button');
    buttons.forEach(btn => btn.disabled = true);

    try {
        const response = await fetch(ORDER_SERVICE_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                customerName,
                productName: product,
                quantity: 1,
                idempotencyKey
            })
        });

        const data = await response.json();

        if (response.ok) {
            showToast(`Order Placed: ${data.order_id.slice(0, 8)}`);
            addOrderToHistory(data);
        } else {
            showToast(`Order Failed: ${data.details || data.error}`, true);
            // Even if failed, if we have order data (e.g. failed status), show it
            if (data.order_id) addOrderToHistory(data);
        }
    } catch (error) {
        showToast('Network Error: Could not reach Order Service', true);
        console.error(error);
    } finally {
        buttons.forEach(btn => btn.disabled = false);
    }
}

function addOrderToHistory(order) {
    const list = document.getElementById('order-list');
    const empty = list.querySelector('.empty-state');
    if (empty) empty.remove();

    const item = document.createElement('div');
    item.className = 'order-item';
    item.innerHTML = `
        <div>
            <strong>${order.product_name}</strong>
            <div style="font-size: 0.8em; color: gray;">${new Date().toLocaleTimeString()}</div>
        </div>
        <div class="order-status status-${order.status}">${order.status}</div>
    `;

    list.prepend(item);
}
