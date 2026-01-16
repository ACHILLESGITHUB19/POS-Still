let inventoryData = [];
let filteredInventory = [];
let currentRestockItem = null;
let salesData = {};
let weeklySales = {};
let dailySales = {};
let searchTimeout;

document.addEventListener('DOMContentLoaded', function() {
    console.log('Inventory page loaded');
    loadInventoryData();
    setupModalEvents();
    const dashboardElements = document.getElementById('salesChart');
    if (dashboardElements) {
        loadSalesData();
        initializeWeeklyChart();
        updateDashboard();
        setInterval(updateDashboard, 300000);
    }
});

function setupModalEvents() {
    const modal = document.getElementById('restockModal');
    if (modal) {
        modal.addEventListener('click', function(e) {
            if (e.target === this) {
                closeRestockModal();
            }
        });
    }
}

async function loadInventoryData() {
    console.log('Loading inventory data...');
    try {
        const response = await fetch('/api/inventory');
        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data)) {
                inventoryData = data;
            } else if (typeof data === 'object') {
                inventoryData = convertInventoryObjectToArray(data);
            }
            console.log('Inventory data loaded:', inventoryData.length, 'items');
        } else {
            console.warn('API not available, using empty inventory');
            inventoryData = [];
        }
    } catch (error) {
        console.error('Error loading inventory:', error);
        inventoryData = [];
    }
    updateInventorySummary();
    renderInventoryGrid();
}

function convertInventoryObjectToArray(objData) {
    return Object.entries(objData).map(([name, data], index) => ({
        id: `item_${index}_${Date.now()}`,
        name: name,
        category: 'Uncategorized',
        currentStock: data.stock || 0,
        minStock: 10,
        price: data.price || 0,
        lastRestock: new Date().toISOString().split('T')[0],
        status: 'sufficient'
    }));
}

function calculateStatus(item) {
    if (item.currentStock === 0) return "out";
    if (item.currentStock <= item.minStock * 0.3) return "critical";
    if (item.currentStock <= item.minStock * 0.7) return "low";
    return "sufficient";
}

function updateInventorySummary() {
    const totalItems = inventoryData.length;
    let lowStock = 0;
    let outOfStock = 0;
    let totalValue = 0;

    inventoryData.forEach(item => {
        if (!item.status) {
            item.status = calculateStatus(item);
        }
        if (item.status === "low" || item.status === "critical") {
            lowStock++;
        }
        if (item.status === "out") {
            outOfStock++;
        }
        if (item.price && item.currentStock) {
            totalValue += item.currentStock * item.price;
        }
    });

    const totalEl = document.getElementById('totalInventoryItems');
    const lowEl = document.getElementById('lowStockCount');
    const outEl = document.getElementById('outOfStockCount');
    const valueEl = document.getElementById('inventoryValue');
    
    if (totalEl) totalEl.textContent = totalItems;
    if (lowEl) lowEl.textContent = lowStock;
    if (outEl) outEl.textContent = outOfStock;
    if (valueEl) valueEl.textContent = `₱${totalValue.toFixed(2)}`;
}

function renderInventoryGrid() {
    const inventoryGrid = document.getElementById('inventoryGrid');
    if (!inventoryGrid) return;
    
    inventoryGrid.innerHTML = '';
    
    const displayData = filteredInventory.length > 0 ? filteredInventory : inventoryData;
    
    if (displayData.length === 0) {
        inventoryGrid.innerHTML = `
            <div class="empty-state">
                <p>No inventory items found.</p>
                <button class="btn-primary" onclick="showRestockModal()">Add First Item</button>
            </div>
        `;
        return;
    }
    
    displayData.forEach(item => {
        const card = document.createElement('div');
        card.className = 'inventory-card';
        
        const statusInfo = getStatusInfo(item.status);
        
        card.innerHTML = `
            <div class="inventory-card-header">
                <h4>${item.name || 'Unnamed Item'}</h4>
                <span class="status-badge ${statusInfo.class}">${statusInfo.text}</span>
            </div>
            <div class="inventory-card-body">
                <div class="inventory-detail">
                    <span>Category:</span>
                    <span>${item.category || 'Uncategorized'}</span>
                </div>
                <div class="inventory-detail">
                    <span>Current Stock:</span>
                    <span class="stock-value ${item.currentStock <= item.minStock ? 'warning' : ''}">
                        ${item.currentStock || 0}
                    </span>
                </div>
                <div class="inventory-detail">
                    <span>Min Stock:</span>
                    <span>${item.minStock || 0}</span>
                </div>
                <div class="inventory-detail">
                    <span>Price per:</span>
                    <span>₱${(item.price || 0).toFixed(2)}</span>
                </div>
                <div class="inventory-detail">
                    <span>Last Restock:</span>
                    <span>${formatDate(item.lastRestock)}</span>
                </div>
            </div>
            <div class="inventory-card-footer">
                <button class="btn-small btn-primary" onclick="showRestockForm('${item.id}')">
                    <i class="fas fa-plus"></i> Restock
                </button>
                <button class="btn-small btn-secondary" onclick="editItem('${item.id}')">
                    <i class="fas fa-edit"></i> Edit
                </button>
            </div>
        `;
        
        inventoryGrid.appendChild(card);
    });
}

function getStatusInfo(status) {
    const statusMap = {
        'sufficient': { text: 'Sufficient', class: 'status-sufficient' },
        'low': { text: 'Low Stock', class: 'status-low' },
        'critical': { text: 'Critical', class: 'status-critical' },
        'out': { text: 'Out of Stock', class: 'status-out' }
    };
    
    return statusMap[status] || { text: 'Unknown', class: 'status-unknown' };
}

function showRestockModal() {
    const modal = document.getElementById('restockModal');
    const restockContent = document.getElementById('restockContent');
    
    if (!modal || !restockContent) return;
    
    restockContent.innerHTML = `
        <form id="addItemForm" onsubmit="event.preventDefault(); addNewItem();">
            <div class="form-group">
                <label for="itemName">Item Name *</label>
                <input type="text" id="itemName" placeholder="Enter item name" required>
            </div>
            <div class="form-group">
                <label for="itemCategory">Category *</label>
                <select id="itemCategory" required>
                    <option value="">Select Category</option>
                    <option value="Meal">Rice Bowl Meals</option>
                    <option value="Hot Sizzlers">Hot Sizzlers</option>
                    <option value="Party Tray">Party Tray</option>
                    <option value="Drinks">Drinks</option>
                    <option value="Coffee">Coffee</option>
                    <option value="Milk Tea">Milk Tea</option>
                    <option value="Frappe">Frappe</option>
                    <option value="Snacks & Appetizer">Snacks & Appetizer</option>
                    <option value="Budget Meals Served with Rice">Budget Meals Served with Rice</option>
                    <option value="Specialties">Specialties</option>
                </select>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label for="initialStock">Initial Stock *</label>
                    <input type="number" id="initialStock" min="0" value="0" required>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label for="minStock">Minimum Stock Level *</label>
                    <input type="number" id="minStock" min="1" value="10" required>
                </div>
                <div class="form-group">
                    <label for="price">Price (₱) *</label>
                    <input type="number" id="price" min="0" step="0.01" value="0.00" required>
                </div>
            </div>
            <div class="modal-actions">
                <button type="button" class="btn-secondary" onclick="closeRestockModal()">Cancel</button>
                <button type="submit" class="btn-primary">Add Item</button>
            </div>
        </form>
    `;
    
    modal.style.display = 'block';
    currentRestockItem = null;
    
    setTimeout(() => {
        const firstInput = document.getElementById('itemName');
        if (firstInput) firstInput.focus();
    }, 100);
}

function showRestockForm(itemId) {
    const item = inventoryData.find(i => i.id == itemId);
    if (!item) {
        alert('Item not found');
        return;
    }
    
    currentRestockItem = item;
    const modal = document.getElementById('restockModal');
    const restockContent = document.getElementById('restockContent');
    
    if (!modal || !restockContent) return;
    
    restockContent.innerHTML = `
        <form id="restockForm" onsubmit="event.preventDefault(); submitRestock();">
            <div class="restock-header">
                <h4>Restock: ${item.name}</h4>
                <p>Current Stock: ${item.currentStock || 0}</p>
                <p>Minimum Required: ${item.minStock || 0}</p>
            </div>
            <div class="form-group">
                <label for="restockQuantity">Quantity to Add *</label>
                <div class="input-with-unit">
                    <input type="number" id="restockQuantity" min="1" value="10" required>
                </div>
            </div>
            <div class="form-group">
                <label for="restockCost">Cost of Restock (₱) *</label>
                <input type="number" id="restockCost" min="0" step="0.01" value="0.00" required>
            </div>
            <div class="form-group">
                <label for="restockNotes">Notes (Optional)</label>
                <textarea id="restockNotes" rows="3" placeholder="Add any notes about this restock..."></textarea>
            </div>
            <div class="modal-actions">
                <button type="button" class="btn-secondary" onclick="closeRestockModal()">Cancel</button>
                <button type="submit" class="btn-primary">Submit Restock</button>
            </div>
        </form>
    `;
    
    modal.style.display = 'block';
    
    setTimeout(() => {
        const quantityInput = document.getElementById('restockQuantity');
        if (quantityInput) quantityInput.focus();
    }, 100);
}

function closeRestockModal() {
    const modal = document.getElementById('restockModal');
    if (modal) {
        modal.style.display = 'none';
    }
    currentRestockItem = null;
}

async function addNewItem() {
    const itemName = document.getElementById('itemName').value.trim();
    const category = document.getElementById('itemCategory').value;
    const initialStock = parseInt(document.getElementById('initialStock').value);
    const minStock = parseInt(document.getElementById('minStock').value);
    const price = parseFloat(document.getElementById('price').value);
    
    if (!itemName || !category || isNaN(initialStock) || isNaN(minStock) || isNaN(price)) {
        alert('Please fill in all required fields with valid values');
        return;
    }
    
    if (minStock <= 0) {
        alert('Minimum stock must be greater than 0');
        return;
    }
    
    const newItem = {
        id: generateId(),
        name: itemName,
        category: category,
        currentStock: initialStock,
        minStock: minStock,
        price: price,
        lastRestock: new Date().toISOString().split('T')[0],
        status: calculateStatus({ currentStock: initialStock, minStock: minStock })
    };
    
    try {
        const savedItem = await saveItemToDatabase(newItem);
        inventoryData.push(savedItem);
        
        // Update sales data with new item (if needed for tracking)
        updateSalesDataWithNewItem(savedItem);
        
        updateInventorySummary();
        renderInventoryGrid();
        closeRestockModal();
        alert('Item added successfully!');
    } catch (error) {
        console.error('Error adding item:', error);
        alert('Error adding item. Please try again.');
    }
}

async function submitRestock() {
    if (!currentRestockItem) {
        alert('No item selected for restocking');
        return;
    }
    
    const restockQuantity = parseInt(document.getElementById('restockQuantity').value);
    const restockCost = parseFloat(document.getElementById('restockCost').value);
    const notes = document.getElementById('restockNotes').value.trim();
    
    if (isNaN(restockQuantity) || restockQuantity <= 0) {
        alert('Please enter a valid quantity');
        return;
    }
    
    if (isNaN(restockCost) || restockCost < 0) {
        alert('Please enter a valid cost');
        return;
    }
    
    try {
        const itemIndex = inventoryData.findIndex(i => i.id == currentRestockItem.id);
        if (itemIndex === -1) {
            alert('Item not found in inventory');
            return;
        }
        
        inventoryData[itemIndex].currentStock += restockQuantity;
        inventoryData[itemIndex].lastRestock = new Date().toISOString().split('T')[0];
        inventoryData[itemIndex].status = calculateStatus(inventoryData[itemIndex]);
        
        const restockRecord = {
            itemId: currentRestockItem.id,
            itemName: currentRestockItem.name,
            quantity: restockQuantity,
            cost: restockCost,
            notes: notes,
            date: new Date().toISOString(),
            userId: getCurrentUserId()
        };
        
        await saveRestockRecord(restockRecord);
        
        // Update inventory cost tracking in sales data
        updateInventoryCostTracking(currentRestockItem.name, restockCost, restockQuantity);
        
        updateInventorySummary();
        renderInventoryGrid();
        closeRestockModal();
        
        alert(`Successfully added ${restockQuantity} to ${currentRestockItem.name}`);
    } catch (error) {
        console.error('Error submitting restock:', error);
        alert('Error submitting restock. Please try again.');
    }
}

function filterInventory() {
    const statusFilter = document.getElementById('statusFilter');
    const categoryFilter = document.getElementById('categoryFilter');
    
    if (!statusFilter || !categoryFilter) return;
    
    const statusValue = statusFilter.value;
    const categoryValue = categoryFilter.value;
    
    filteredInventory = inventoryData.filter(item => {
        if (statusValue !== 'all') {
            if (!item.status || item.status !== statusValue) {
                return false;
            }
        }
        
        if (categoryValue !== 'all') {
            if (!item.category || item.category !== categoryValue) {
                return false;
            }
        }
        
        return true;
    });
    
    renderInventoryGrid();
}

function searchInventory(searchTerm) {
    clearTimeout(searchTimeout);
    
    searchTimeout = setTimeout(() => {
        const term = searchTerm.toLowerCase().trim();
        
        if (!term) {
            filteredInventory = [];
            renderInventoryGrid();
            return;
        }
        
        filteredInventory = inventoryData.filter(item => {
            return (
                (item.name && item.name.toLowerCase().includes(term)) ||
                (item.category && item.category.toLowerCase().includes(term))
            );
        });
        
        renderInventoryGrid();
    }, 300);
}

function exportInventory() {
    const dataToExport = filteredInventory.length > 0 ? filteredInventory : inventoryData;
    
    if (dataToExport.length === 0) {
        alert('No data to export');
        return;
    }
    
    const headers = ['Name', 'Category', 'Current Stock', 'Min Stock', 'Price', 'Status', 'Last Restock', 'Total Value'];
    const rows = dataToExport.map(item => {
        const totalValue = (item.currentStock || 0) * (item.price || 0);
        return [
            `"${item.name || ''}"`,
            `"${item.category || ''}"`,
            item.currentStock || 0,
            item.minStock || 0,
            (item.price || 0).toFixed(2),
            `"${item.status || ''}"`,
            `"${item.lastRestock || ''}"`,
            totalValue.toFixed(2)
        ];
    });
    
    const csvContent = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `inventory_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function editItem(itemId) {
    alert('Edit functionality coming soon! For now, you can delete and re-add the item.');
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function formatDate(dateString) {
    if (!dateString) return 'Never';
    
    try {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    } catch (error) {
        return 'Invalid date';
    }
}

function getCurrentUserId() {
    return localStorage.getItem('userId') || 'admin';
}

function handleLogout() {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = '/login';
    }
}

async function saveItemToDatabase(item) {
    await new Promise(resolve => setTimeout(resolve, 500));
    return { ...item, id: item.id || generateId() };
}

async function saveRestockRecord(record) {
    await new Promise(resolve => setTimeout(resolve, 300));
    console.log('Restock record saved:', record);
    return record;
}

function loadSalesData() {
    const savedSales = localStorage.getItem('cafeSales');
    const savedWeeklySales = localStorage.getItem('cafeWeeklySales');
    const savedDailySales = localStorage.getItem('cafeDailySales');
    
    if (savedSales) salesData = JSON.parse(savedSales);
    if (savedWeeklySales) weeklySales = JSON.parse(savedWeeklySales);
    if (savedDailySales) dailySales = JSON.parse(savedDailySales);
    
    if (!Object.keys(weeklySales).length) {
        initializeWeeklySales();
    }
}

function initializeWeeklySales() {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const today = new Date().getDay();
    const adjustedToday = today === 0 ? 6 : today - 1;
    
    days.forEach((day, index) => {
        weeklySales[day] = {
            total: index <= adjustedToday ? Math.floor(Math.random() * 5000) + 1000 : 0,
            date: getDateForDay(index),
            items: {}
        };
    });
    
    saveSalesData();
}

function initializeWeeklyChart() {
    const chartBars = document.querySelector('.chart-bars');
    if (!chartBars) return;
    
    chartBars.innerHTML = '';
    const days = ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'];
    const maxValue = Math.max(...Object.values(weeklySales).map(day => day.total));
    
    days.forEach(day => {
        const dayData = weeklySales[day];
        const height = maxValue > 0 ? (dayData.total / maxValue * 100) : 0;
        
        const barContainer = document.createElement('div');
        barContainer.className = 'chart-bar-container';
        barContainer.onclick = () => showDaySales(day);
        
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        bar.style.height = `${height}%`;
        bar.setAttribute('data-day', day);
        bar.setAttribute('data-sales', dayData.total);
        
        const barLabel = document.createElement('div');
        barLabel.className = 'chart-bar-label';
        barLabel.textContent = `₱${dayData.total.toLocaleString()}`;
        
        barContainer.appendChild(bar);
        barContainer.appendChild(barLabel);
        chartBars.appendChild(barContainer);
    });
}

function updateDashboard() {
    calculateTotalRevenue();
    updateSalesChart();
    saveAllData();
}

function calculateTotalRevenue() {
    const totalRevenueEl = document.querySelector('.total-revenue');
    const chartFooterSales = document.querySelector('.chart-footer p');
    const updatedTimeEl = document.querySelector('.updated-time');
    
    let totalRevenue = 0;
    Object.values(weeklySales).forEach(day => {
        totalRevenue += day.total;
    });
    
    if (totalRevenueEl) {
        totalRevenueEl.innerHTML = `<strong>Total Revenue:</strong> ₱${totalRevenue.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
    }
    if (chartFooterSales) {
        chartFooterSales.innerHTML = `<strong>Total Sales This Week:</strong> ₱${totalRevenue.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
    }
    if (updatedTimeEl) {
        const now = new Date();
        updatedTimeEl.textContent = `Updated: ${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
    }
}

function updateSalesChart() {
    const bars = document.querySelectorAll('.chart-bar');
    const maxValue = Math.max(...Object.values(weeklySales).map(day => day.total));
    
    bars.forEach(bar => {
        const day = bar.getAttribute('data-day');
        const dayData = weeklySales[day];
        const height = maxValue > 0 ? (dayData.total / maxValue * 100) : 0;
        bar.style.height = `${height}%`;
        
        const container = bar.parentElement;
        const label = container.querySelector('.chart-bar-label');
        if (label) {
            label.textContent = `₱${dayData.total.toLocaleString()}`;
        }
    });
}

function showDaySales(day) {
    const modalDayTitle = document.getElementById('modalDayTitle');
    const salesDetailsEl = document.getElementById('salesDetails');
    const daySalesModal = document.getElementById('daySalesModal');
    
    if (!modalDayTitle || !salesDetailsEl || !daySalesModal) return;
    
    const dayData = weeklySales[day];
    modalDayTitle.textContent = `Sales Details - ${day} (${dayData.date})`;
    
    let html = '';
    if (Object.keys(dayData.items).length > 0) {
        html = '<table class="sales-table"><tr><th>Item</th><th>Quantity</th><th>Price</th><th>Total</th></tr>';
        
        Object.entries(dayData.items).forEach(([item, data]) => {
            html += `<tr>
                <td>${item}</td>
                <td>${data.quantity}</td>
                <td>₱${data.price.toFixed(2)}</td>
                <td>₱${(data.quantity * data.price).toFixed(2)}</td>
            </tr>`;
        });
        
        html += `<tr class="total-row">
            <td colspan="3"><strong>Total</strong></td>
            <td><strong>₱${dayData.total.toFixed(2)}</strong></td>
        </tr>`;
        html += '</table>';
    } else {
        html = '<p class="no-sales">No sales recorded for this day.</p>';
    }
    
    salesDetailsEl.innerHTML = html;
    daySalesModal.style.display = 'block';
}

function closeModal() {
    const daySalesModal = document.getElementById('daySalesModal');
    if (daySalesModal) {
        daySalesModal.style.display = 'none';
    }
}

function addSale(items) {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const todayIndex = new Date().getDay();
    const today = todayIndex === 0 ? 'Sun' : days[todayIndex - 1];
    
    if (!weeklySales[today]) {
        weeklySales[today] = {
            total: 0,
            date: new Date().toLocaleDateString(),
            items: {}
        };
    }
    
    let totalSale = 0;
    
    items.forEach(item => {
        const { name, quantity, price } = item;
        
        if (!weeklySales[today].items[name]) {
            weeklySales[today].items[name] = { quantity: 0, price };
        }
        weeklySales[today].items[name].quantity += quantity;
        totalSale += quantity * price;
    });
    
    weeklySales[today].total += totalSale;
    
    saveAllData();
    updateDashboard();
    
    return totalSale;
}

function getDateForDay(dayIndex) {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const diff = dayIndex - (dayOfWeek === 0 ? 6 : dayOfWeek - 1);
    const date = new Date(today);
    date.setDate(today.getDate() + diff);
    return date.toLocaleDateString();
}

function saveAllData() {
    localStorage.setItem('cafeWeeklySales', JSON.stringify(weeklySales));
    localStorage.setItem('cafeDailySales', JSON.stringify(dailySales));
}

function saveSalesData() {
    localStorage.setItem('cafeWeeklySales', JSON.stringify(weeklySales));
    localStorage.setItem('cafeDailySales', JSON.stringify(dailySales));
}

// ==================== SALES INTEGRATION FUNCTIONS ====================

// Update sales data when new inventory item is added
function updateSalesDataWithNewItem(item) {
    // Load existing sales data
    loadSalesData();
    
    // Initialize item in sales tracking if it doesn't exist
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const today = new Date();
    const todayIndex = today.getDay();
    const currentDay = todayIndex === 0 ? 'Sun' : days[todayIndex - 1];
    
    // Ensure the item exists in today's sales data (initialize with zero sales)
    if (!weeklySales[currentDay]) {
        weeklySales[currentDay] = {
            total: 0,
            date: today.toLocaleDateString(),
            items: {}
        };
    }
    
    // Initialize the item in sales tracking with zero quantity
    if (!weeklySales[currentDay].items[item.name]) {
        weeklySales[currentDay].items[item.name] = {
            quantity: 0,
            price: item.price
        };
    }
    
    // Save inventory data for sales reports
    const inventoryStats = {
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        currentStock: item.currentStock,
        price: item.price,
        lastUpdated: new Date().toISOString()
    };
    
    // Save to inventory tracking in localStorage
    let inventoryTracking = localStorage.getItem('inventoryTracking');
    if (!inventoryTracking) {
        inventoryTracking = {};
    } else {
        inventoryTracking = JSON.parse(inventoryTracking);
    }
    
    inventoryTracking[item.id] = inventoryStats;
    localStorage.setItem('inventoryTracking', JSON.stringify(inventoryTracking));
    
    // Update sales data
    saveSalesData();
}

// Update inventory cost tracking for reports
function updateInventoryCostTracking(itemName, cost, quantity) {
    // Load cost tracking data
    let costTracking = localStorage.getItem('inventoryCostTracking');
    if (!costTracking) {
        costTracking = {};
    } else {
        costTracking = JSON.parse(costTracking);
    }
    
    // Get current date
    const today = new Date();
    const dateKey = today.toISOString().split('T')[0]; // YYYY-MM-DD
    
    // Initialize date entry if it doesn't exist
    if (!costTracking[dateKey]) {
        costTracking[dateKey] = {
            totalCost: 0,
            items: {}
        };
    }
    
    // Add restock cost to tracking
    costTracking[dateKey].totalCost += cost;
    
    // Track individual item cost
    if (!costTracking[dateKey].items[itemName]) {
        costTracking[dateKey].items[itemName] = {
            quantity: 0,
            totalCost: 0,
            unitCost: cost / quantity
        };
    }
    
    costTracking[dateKey].items[itemName].quantity += quantity;
    costTracking[dateKey].items[itemName].totalCost += cost;
    
    // Save updated cost tracking
    localStorage.setItem('inventoryCostTracking', JSON.stringify(costTracking));
    
    // Also update the daily sales data with inventory costs
    updateDailySalesWithCosts(dateKey, cost);
}

// Update daily sales with inventory costs
function updateDailySalesWithCosts(dateKey, cost) {
    // Load daily sales
    const savedDailySales = localStorage.getItem('cafeDailySales');
    if (savedDailySales) {
        dailySales = JSON.parse(savedDailySales);
    }
    
    // Initialize daily sales entry for this date if it doesn't exist
    if (!dailySales[dateKey]) {
        dailySales[dateKey] = {
            totalSales: 0,
            totalCosts: 0,
            profit: 0,
            itemsSold: {},
            inventoryCosts: 0
        };
    }
    
    // Add inventory cost
    dailySales[dateKey].inventoryCosts += cost;
    dailySales[dateKey].totalCosts += cost;
    
    // Calculate profit (sales - costs)
    dailySales[dateKey].profit = dailySales[dateKey].totalSales - dailySales[dateKey].totalCosts;
    
    // Save updated daily sales
    localStorage.setItem('cafeDailySales', JSON.stringify(dailySales));
}

// Function to record sales from POS (to be called when sales are made)
function recordSaleFromPOS(saleData) {
    // Load sales data
    loadSalesData();
    
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const today = new Date();
    const todayIndex = today.getDay();
    const currentDay = todayIndex === 0 ? 'Sun' : days[todayIndex - 1];
    const dateKey = today.toISOString().split('T')[0];
    
    // Ensure weekly sales data exists for today
    if (!weeklySales[currentDay]) {
        weeklySales[currentDay] = {
            total: 0,
            date: today.toLocaleDateString(),
            items: {}
        };
    }
    
    // Ensure daily sales data exists for today
    if (!dailySales[dateKey]) {
        dailySales[dateKey] = {
            totalSales: 0,
            totalCosts: 0,
            profit: 0,
            itemsSold: {},
            inventoryCosts: 0
        };
    }
    
    // Update sales data for each item sold
    saleData.items.forEach(item => {
        const { name, quantity, price } = item;
        
        // Update weekly sales
        if (!weeklySales[currentDay].items[name]) {
            weeklySales[currentDay].items[name] = { quantity: 0, price };
        }
        weeklySales[currentDay].items[name].quantity += quantity;
        weeklySales[currentDay].total += quantity * price;
        
        // Update daily sales
        if (!dailySales[dateKey].itemsSold[name]) {
            dailySales[dateKey].itemsSold[name] = { quantity: 0, price };
        }
        dailySales[dateKey].itemsSold[name].quantity += quantity;
        dailySales[dateKey].totalSales += quantity * price;
        
        // Update inventory stock (deduct sold items)
        updateInventoryStockAfterSale(name, quantity);
    });
    
    // Calculate profit for daily sales
    dailySales[dateKey].profit = dailySales[dateKey].totalSales - dailySales[dateKey].totalCosts;
    
    // Save all data
    saveAllData();
    updateDashboard();
}

// Update inventory stock after a sale
function updateInventoryStockAfterSale(itemName, quantity) {
    // Find the item in inventory
    const itemIndex = inventoryData.findIndex(item => item.name === itemName);
    if (itemIndex !== -1) {
        // Deduct sold quantity from stock
        inventoryData[itemIndex].currentStock -= quantity;
        
        // Update status if stock is low
        inventoryData[itemIndex].status = calculateStatus(inventoryData[itemIndex]);
        
        // Update UI
        updateInventorySummary();
        renderInventoryGrid();
        
        // Save inventory data (you might want to save to localStorage or backend)
        saveInventoryData();
    }
}

// Save inventory data
function saveInventoryData() {
    // Save to localStorage (or make API call to backend)
    localStorage.setItem('inventoryData', JSON.stringify(inventoryData));
}

// Function to get sales report data
function getSalesReportData() {
    loadSalesData();
    
    return {
        weeklySales: weeklySales,
        dailySales: dailySales,
        inventoryData: inventoryData,
        costTracking: JSON.parse(localStorage.getItem('inventoryCostTracking') || '{}')
    };
}

// Function to calculate inventory value for reports
function calculateInventoryValue() {
    let totalValue = 0;
    inventoryData.forEach(item => {
        if (item.price && item.currentStock) {
            totalValue += item.currentStock * item.price;
        }
    });
    return totalValue;
}

// ==================== WINDOW EXPORTS ====================

window.showRestockModal = showRestockModal;
window.showRestockForm = showRestockForm;
window.submitRestock = submitRestock;
window.closeRestockModal = closeRestockModal;
window.filterInventory = filterInventory;
window.searchInventory = searchInventory;
window.exportInventory = exportInventory;
window.editItem = editItem;
window.handleLogout = handleLogout;
window.addNewItem = addNewItem;
window.closeModal = closeModal;
window.showDaySales = showDaySales;
window.recordSaleFromPOS = recordSaleFromPOS;
window.getSalesReportData = getSalesReportData;
window.calculateInventoryValue = calculateInventoryValue;

window.onclick = function(event) {
    const daySalesModal = document.getElementById('daySalesModal');
    if (event.target === daySalesModal) {
        closeModal();
    }
};

console.log('Inventory module with sales integration loaded successfully');
