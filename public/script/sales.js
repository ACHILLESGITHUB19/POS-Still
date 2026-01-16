let inventoryData = [];

function processSale(items) {
    let total = 0;
    items.forEach(item => {
        total += item.quantity * item.price;
    });
    
    if (window.recordSaleFromPOS) {
        window.recordSaleFromPOS({
            items: items,
            total: total,
            timestamp: new Date().toISOString()
        });
    } else {
        console.error('Sales integration not loaded');
    }
    
    return total;
}

function getInventoryForPOS() {
    return inventoryData.filter(item => item.currentStock > 0);
}