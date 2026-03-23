/**
 * Sitemerde Finance Logic
 */

// --- Data Models & Store ---
const STORE_KEYS = {
    TRANSACTIONS: 'sm_transactions',
    CREDITS: 'sm_credits',
    CATEGORIES: 'sm_categories',
    GOALS: 'sm_goals',
    RECURRING: 'sm_recurring',
    SETTINGS: 'sm_settings'
};

const DEFAULT_CATEGORIES = [
    { name: 'Salaire', type: 'income' },
    { name: 'Loyer', type: 'expense', nature: 'essential' },
    { name: 'Courses', type: 'expense', nature: 'essential' },
    { name: 'Transport', type: 'expense', nature: 'essential' },
    { name: 'Loisirs', type: 'expense', nature: 'useless' },
    { name: 'Santé', type: 'expense', nature: 'important' },
    { name: 'Internet/Tel', type: 'expense', nature: 'essential' },
    { name: 'Abonnements', type: 'expense', nature: 'important' }
];

class FinanceStore {
    static get(key, defaultVal = []) {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : defaultVal;
    }

    static save(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
    }
}

// --- App State ---
const State = {
    transactions: FinanceStore.get(STORE_KEYS.TRANSACTIONS, []),
    credits: FinanceStore.get(STORE_KEYS.CREDITS, []),
    goals: FinanceStore.get(STORE_KEYS.GOALS, []),
    recurring: FinanceStore.get(STORE_KEYS.RECURRING, []),
    currentMonth: new Date().toISOString().slice(0, 7), // YYYY-MM
    isSurvivalMode: false,
    simDisabledTxIds: new Set(),
};

// --- Core Logic ---
const Utils = {
    formatCurrency: (val) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(val),
    getDaysInMonth: (year, month) => new Date(year, month, 0).getDate(),
    getRemainingDaysInMonth: (targetMonth) => {
        const [year, month] = targetMonth.split('-').map(Number);
        return new Date(year, month, 0).getDate();
    }
};

// --- UI Engine ---
const UI = {
    init() {
        lucide.createIcons();
        this.setupNavigation();
        this.setupEventListeners();
        this.populateCategories();
        this.updateDashboard();
        
        // Set default month filter
        document.getElementById('monthFilter').value = State.currentMonth;
    },

    setupNavigation() {
        const navItems = document.querySelectorAll('.nav-item');
        navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                navItems.forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                
                const view = item.dataset.view;
                this.switchView(view);
            });
        });
    },

    switchView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
        document.getElementById(`${viewId}View`).classList.remove('hidden');
        document.getElementById('viewTitle').textContent = document.querySelector(`[data-view="${viewId}"] span`).textContent;
        
        if (viewId === 'history') this.renderHistory();
        if (viewId === 'simulation') this.renderSimulation();
        if (viewId === 'credits') this.renderCredits();
        if (viewId === 'recurring') this.renderRecurring();
        if (viewId === 'settings') this.renderSettings();
        if (viewId === 'dashboard') this.updateDashboard();
    },

    setupEventListeners() {
        // Transaction Modal
        const modal = document.getElementById('transactionModal');
        const addBtn = document.getElementById('addTransactionBtn');
        const closeBtn = document.querySelector('.close');

        addBtn.onclick = () => {
            document.getElementById('editId').value = '';
            document.getElementById('modalTitle').textContent = 'Nouvelle transaction';
            document.getElementById('transactionForm').reset();
            document.getElementById('txDate').valueAsDate = new Date();
            modal.style.display = 'block';
        };

        closeBtn.onclick = () => modal.style.display = 'none';
        window.onclick = (e) => { if (e.target == modal) modal.style.display = 'none'; };

        // Transaction Form
        document.getElementById('transactionForm').onsubmit = (e) => {
            e.preventDefault();
            this.handleTransactionSubmit();
        };

        // Month Filter
        document.getElementById('monthFilter').onchange = (e) => {
            State.currentMonth = e.target.value;
            this.updateDashboard();
            if (!document.getElementById('historyView').classList.contains('hidden')) this.renderHistory();
        };

        // Survival Toggle
        document.getElementById('survivalToggle').onchange = (e) => {
            State.isSurvivalMode = e.target.checked;
            document.body.classList.toggle('survival-mode', State.isSurvivalMode);
            this.updateDashboard();
        };

        // Credit Form
        document.getElementById('creditForm').onsubmit = (e) => {
            e.preventDefault();
            this.handleCreditSubmit();
        };

        // Recurring Form
        document.getElementById('recurringForm').onsubmit = (e) => {
            e.preventDefault();
            this.handleRecurringSubmit();
        };

        // Category Form
        document.getElementById('categoryForm').onsubmit = (e) => {
            e.preventDefault();
            this.handleCategorySubmit();
        };

        // Export/Import
        document.getElementById('exportJson').onclick = () => this.exportData();
        document.getElementById('clearData').onclick = () => {
            if(confirm('Êtes-vous sûr de vouloir tout effacer ?')) {
                localStorage.clear();
                location.reload();
            }
        };
        document.getElementById('importJson').onchange = (e) => this.importData(e);
    },

    populateCategories() {
        const selects = [document.getElementById('txCategory'), document.getElementById('recCategory')];
        
        selects.forEach(select => {
            if (!select) return;
            select.innerHTML = '';
            State.categories.forEach(cat => {
                const opt = document.createElement('option');
                opt.value = cat.name;
                opt.textContent = cat.name;
                select.appendChild(opt);
            });
        });
    },

    handleTransactionSubmit() {
        const id = document.getElementById('editId').value || Date.now().toString();
        const tx = {
            id,
            description: document.getElementById('txDesc').value,
            amount: parseFloat(document.getElementById('txAmount').value),
            date: document.getElementById('txDate').value,
            type: document.getElementById('txType').value,
            category: document.getElementById('txCategory').value,
            nature: document.getElementById('txNature').value
        };

        const existingIdx = State.transactions.findIndex(t => t.id === id);
        if (existingIdx > -1) {
            State.transactions[existingIdx] = tx;
        } else {
            State.transactions.push(tx);
        }

        FinanceStore.save(STORE_KEYS.TRANSACTIONS, State.transactions);
        document.getElementById('transactionModal').style.display = 'none';
        this.updateDashboard();
        if (!document.getElementById('historyView').classList.contains('hidden')) this.renderHistory();
    },

    updateDashboard() {
        const filtered = State.transactions.filter(t => t.date.startsWith(State.currentMonth));
        let income = 0, expense = 0;

        // Add Recurring
        State.recurring.forEach(r => {
            if (State.isSurvivalMode && r.type === 'expense' && r.nature !== 'essential') return;
            if (r.type === 'income') income += r.amount;
            else expense += r.amount;
        });

        // Add Transactions
        filtered.forEach(t => {
            if (State.isSurvivalMode && t.type === 'expense' && t.nature !== 'essential') return;
            if (t.type === 'income') income += t.amount;
            else expense += t.amount;
        });

        const balance = income - expense;
        const daysLeft = Utils.getRemainingDaysInMonth(State.currentMonth);
        const daily = balance > 0 ? (balance / daysLeft) : 0;

        document.getElementById('totalIncome').textContent = Utils.formatCurrency(income);
        document.getElementById('totalExpense').textContent = Utils.formatCurrency(expense);
        document.getElementById('totalBalance').textContent = Utils.formatCurrency(balance);
        document.getElementById('dailyBudget').textContent = Utils.formatCurrency(daily);

        this.renderCharts(filtered);
        this.updateAssistant(balance, expense, income);
        this.renderGoals();
        this.updateMonthProgress();
    },

    updateMonthProgress() {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const day = now.getDate();
        const totalDays = new Date(year, month + 1, 0).getDate();
        const percent = Math.round((day / totalDays) * 100);

        const dateStr = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
        document.getElementById('currentDateStr').textContent = `Aujourd'hui : ${dateStr}`;
        document.getElementById('monthPercentStr').textContent = `${percent}% du mois écoulé`;
        document.getElementById('monthBar').style.width = `${percent}%`;
        
        // Hide if not looking at current month
        const currentMonthKey = now.toISOString().slice(0, 7);
        document.getElementById('monthProgressContainer').style.display = (State.currentMonth === currentMonthKey) ? 'block' : 'none';
    },

    renderGoals() {
        const list = document.getElementById('goalsList');
        list.innerHTML = '';
        State.goals.forEach(g => {
            const percent = Math.min(100, (g.current / g.target) * 100);
            const goalDiv = document.createElement('div');
            goalDiv.className = 'goal-item';
            goalDiv.style.marginBottom = '1rem';
            goalDiv.innerHTML = `
                <div style="display:flex; justify-content:space-between; font-size:0.875rem; margin-bottom:5px">
                    <span>${g.name}</span>
                    <span>${Utils.formatCurrency(g.current)} / ${Utils.formatCurrency(g.target)}</span>
                </div>
                <div class="progress-bar-container" style="background:#334155; height:8px; border-radius:4px;">
                    <div style="background:var(--success); height:100%; width:${percent}%; border-radius:4px; transition:width 0.5s ease;"></div>
                </div>
            `;
            list.appendChild(goalDiv);
        });
    },

    renderCharts(transactions) {
        const expenseTxs = transactions.filter(t => t.type === 'expense');
        const cats = {};
        expenseTxs.forEach(t => {
            cats[t.category] = (cats[t.category] || 0) + t.amount;
        });

        // Category Pie Chart
        const pieCtx = document.getElementById('categoryChart').getContext('2d');
        if (window.catChart) window.catChart.destroy();
        window.catChart = new Chart(pieCtx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(cats),
                datasets: [{
                    data: Object.values(cats),
                    backgroundColor: ['#6366f1', '#22c55e', '#ef4444', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8' } } }
            }
        });

        // Monthly Summary (Dynamic Last 6 Months)
        const monthsRange = [];
        const incomeData = [];
        const expenseData = [];
        
        for (let i = 5; i >= 0; i--) {
            const d = new Date();
            d.setMonth(d.getMonth() - i);
            const mKey = d.toISOString().slice(0, 7);
            const monthLabel = d.toLocaleDateString('fr-FR', { month: 'short' });
            monthsRange.push(monthLabel[0].toUpperCase() + monthLabel.slice(1));
            
            // Base recurring
            const recIncome = State.recurring.filter(r => r.type === 'income').reduce((acc, r) => acc + r.amount, 0);
            const recExpense = State.recurring.filter(r => r.type === 'expense').reduce((acc, r) => acc + r.amount, 0);

            // Manual transactions
            const mIncome = State.transactions
                .filter(t => t.date.startsWith(mKey) && t.type === 'income')
                .reduce((acc, t) => acc + t.amount, 0);
            const mExpense = State.transactions
                .filter(t => t.date.startsWith(mKey) && t.type === 'expense')
                .reduce((acc, t) => acc + t.amount, 0);
                
            incomeData.push(mIncome + recIncome);
            expenseData.push(mExpense + recExpense);
        }

        const lineCtx = document.getElementById('monthlyChart').getContext('2d');
        if (window.monthChart) window.monthChart.destroy();
        window.monthChart = new Chart(lineCtx, {
            type: 'line',
            data: {
                labels: monthsRange,
                datasets: [
                    { label: 'Revenus', data: incomeData, borderColor: '#22c55e', tension: 0.4 },
                    { label: 'Dépenses', data: expenseData, borderColor: '#ef4444', tension: 0.4 }
                ]
            },
            options: {
                responsive: true,
                scales: {
                    y: { grid: { color: '#334155' }, ticks: { color: '#94a3b8' } },
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
                },
                plugins: { legend: { labels: { color: '#94a3b8' } } }
            }
        });
    },

    updateAssistant(balance, expense, income) {
        const container = document.getElementById('assistantMessages');
        let msg = "";
        
        // 1. Basic Balance Check
        if (balance < 0) {
            msg += "<div class='text-danger' style='margin-bottom:10px'><strong>⚠️ Alerte Découvert :</strong> Vos dépenses dépassent vos revenus. Coupez les dépenses 'Inutiles' immédiatement via le Mode Survie.</div>";
        } else if (balance < (income * 0.1)) {
            msg += "<div class='text-warning' style='margin-bottom:10px'><strong>⚠️ Situation tendue :</strong> Votre reste à vivre est inférieur à 10% de vos revenus. Soyez vigilant sur vos prochaines dépenses.</div>";
        } else {
            msg += "<div class='text-success' style='margin-bottom:10px'><strong>✅ Santé stable :</strong> Votre gestion est exemplaire ce mois-ci.</div>";
        }

        // 2. Drift Detection
        const prevMonth = new Date(new Date(State.currentMonth + "-01").setMonth(new Date(State.currentMonth + "-01").getMonth() - 1)).toISOString().slice(0, 7);
        const prevTxs = State.transactions.filter(t => t.date.startsWith(prevMonth) && t.type === 'expense');
        const currTxs = State.transactions.filter(t => t.date.startsWith(State.currentMonth) && t.type === 'expense');

        const prevCats = {};
        prevTxs.forEach(t => prevCats[t.category] = (prevCats[t.category] || 0) + t.amount);
        
        const currCats = {};
        currTxs.forEach(t => currCats[t.category] = (currCats[t.category] || 0) + t.amount);

        for (const cat in currCats) {
            if (prevCats[cat] && currCats[cat] > (prevCats[cat] * 1.2)) {
                msg += `<div class='text-warning' style='font-size:0.8rem; margin-top:5px'>📈 <strong>Dérive détectée :</strong> Vos dépenses en '${cat}' ont augmenté de ${Math.round((currCats[cat]/prevCats[cat]-1)*100)}% par rapport au mois dernier.</div>`;
            }
        }

        // 3. Daily Budget Advice
        const daily = balance / Utils.getRemainingDaysInMonth();
        if (daily > 0) {
            msg += `<div style='margin-top:10px; opacity:0.8'>💡 Conseil : Vous pouvez dépenser jusqu'à <strong>${Utils.formatCurrency(daily)}</strong> par jour pour rester dans le vert.</div>`;
        }

        container.innerHTML = msg || "<p>Aucune alerte pour le moment. Continuez ainsi !</p>";
    },

    renderHistory() {
        const tbody = document.getElementById('transactionTableBody');
        tbody.innerHTML = '';
        const filtered = State.transactions
            .filter(t => t.date.startsWith(State.currentMonth))
            .sort((a,b) => new Date(b.date) - new Date(a.date));

        filtered.forEach(t => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${t.date}</td>
                <td>${t.description}</td>
                <td><span class="tag">${t.category}</span></td>
                <td><small>${t.nature || '-'}</small></td>
                <td class="type-${t.type}">${t.type === 'expense' ? '-' : '+'}${t.amount.toFixed(2)} €</td>
                <td>
                    <button class="btn-icon" onclick="UI.deleteTransaction('${t.id}')">🗑️</button>
                    <button class="btn-icon" onclick="UI.editTransaction('${t.id}')">✏️</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    deleteTransaction(id) {
        if (!confirm('Supprimer cette transaction ?')) return;
        State.transactions = State.transactions.filter(t => t.id !== id);
        FinanceStore.save(STORE_KEYS.TRANSACTIONS, State.transactions);
        this.renderHistory();
        this.updateDashboard();
    },

    editTransaction(id) {
        const tx = State.transactions.find(t => t.id === id);
        if (!tx) return;
        
        document.getElementById('editId').value = tx.id;
        document.getElementById('modalTitle').textContent = 'Modifier la transaction';
        document.getElementById('txDesc').value = tx.description;
        document.getElementById('txAmount').value = tx.amount;
        document.getElementById('txDate').value = tx.date;
        document.getElementById('txType').value = tx.type;
        document.getElementById('txCategory').value = tx.category;
        document.getElementById('txNature').value = tx.nature || 'essential';
        
        document.getElementById('transactionModal').style.display = 'block';
    },

    renderSimulation() {
        const list = document.getElementById('simulationList');
        list.innerHTML = '';
        const expenses = State.transactions.filter(t => t.type === 'expense' && t.date.startsWith(State.currentMonth));
        
        expenses.forEach(t => {
            const div = document.createElement('div');
            div.className = `sim-item ${State.simDisabledTxIds.has(t.id) ? 'disabled' : ''}`;
            div.innerHTML = `
                <div>
                    <strong>${t.description}</strong>
                    <p>${t.category} - ${t.amount.toFixed(2)} €</p>
                </div>
                <button class="btn btn-outline" onclick="UI.toggleSim('${t.id}')">
                    ${State.simDisabledTxIds.has(t.id) ? 'Réactiver' : 'Couper'}
                </button>
            `;
            list.appendChild(div);
        });
        this.updateSimSummary();
    },

    toggleSim(id) {
        if (State.simDisabledTxIds.has(id)) State.simDisabledTxIds.delete(id);
        else State.simDisabledTxIds.add(id);
        this.renderSimulation();
    },

    updateSimSummary() {
        let savings = 0;
        State.simDisabledTxIds.forEach(id => {
            const tx = State.transactions.find(t => t.id === id);
            if (tx) savings += tx.amount;
        });

        const currentIncome = State.transactions
            .filter(t => t.date.startsWith(State.currentMonth) && t.type === 'income')
            .reduce((acc, t) => acc + t.amount, 0);
        const currentExpense = State.transactions
            .filter(t => t.date.startsWith(State.currentMonth) && t.type === 'expense')
            .reduce((acc, t) => acc + t.amount, 0);

        const projected = currentIncome - (currentExpense - savings);

        document.getElementById('simSavings').textContent = `+${Utils.formatCurrency(savings)}`;
        document.getElementById('simProjectedBalance').textContent = Utils.formatCurrency(projected);
    },

    handleCreditSubmit() {
        const credit = {
            id: Date.now().toString(),
            name: document.getElementById('creditName').value,
            remaining: parseFloat(document.getElementById('creditRemaining').value),
            monthly: parseFloat(document.getElementById('creditMonthly').value),
            rate: parseFloat(document.getElementById('creditRate').value)
        };

        State.credits.push(credit);
        FinanceStore.save(STORE_KEYS.CREDITS, State.credits);
        document.getElementById('creditForm').reset();
        this.renderCredits();
    },

    renderCredits() {
        const list = document.getElementById('creditsList');
        list.innerHTML = '';
        
        State.credits.forEach(c => {
            const monthsLeft = Math.ceil(c.remaining / c.monthly);
            const endDate = new Date();
            endDate.setMonth(endDate.getMonth() + monthsLeft);
            
            const card = document.createElement('div');
            card.className = 'stat-card';
            card.style.display = 'block';
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; margin-bottom:1rem">
                    <strong>${c.name}</strong>
                    <button class="btn-icon" onclick="UI.deleteCredit('${c.id}')">🗑️</button>
                </div>
                <p>Restant: <strong>${Utils.formatCurrency(c.remaining)}</strong></p>
                <p>Mensualité: ${Utils.formatCurrency(c.monthly)}</p>
                <div class="progress-bar-container" style="background:#334155; height:8px; border-radius:4px; margin: 10px 0;">
                    <div style="background:var(--primary); height:100%; width:${Math.min(100, (c.monthly/c.remaining)*100)}%; border-radius:4px;"></div>
                </div>
                <p><small>Fin estimée: ${endDate.toLocaleDateString('fr-FR', {month:'long', year:'numeric'})}</small></p>
            `;
            list.appendChild(card);
        });
    },

    deleteCredit(id) {
        State.credits = State.credits.filter(c => c.id !== id);
        FinanceStore.save(STORE_KEYS.CREDITS, State.credits);
        this.renderCredits();
    },

    handleRecurringSubmit() {
        const item = {
            id: Date.now().toString(),
            description: document.getElementById('recDesc').value,
            amount: parseFloat(document.getElementById('recAmount').value),
            type: document.getElementById('recType').value,
            category: document.getElementById('recCategory').value,
            nature: document.getElementById('recNature').value
        };
        State.recurring.push(item);
        FinanceStore.save(STORE_KEYS.RECURRING, State.recurring);
        document.getElementById('recurringForm').reset();
        this.renderRecurring();
        this.updateDashboard();
    },

    renderRecurring() {
        const list = document.getElementById('recurringList');
        list.innerHTML = '';
        State.recurring.forEach(item => {
            const card = document.createElement('div');
            card.className = 'stat-card';
            card.style.display = 'block';
            card.style.borderLeft = `4px solid ${item.type === 'income' ? 'var(--success)' : 'var(--danger)'}`;
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <strong>${item.description}</strong>
                        <p style="font-size:0.8rem; opacity:0.7">${item.category || ''} - ${item.nature}</p>
                    </div>
                    <div style="text-align:right;">
                        <p class="type-${item.type}" style="font-weight:700;">${item.type === 'expense' ? '-' : '+'}${Utils.formatCurrency(item.amount)}</p>
                        <button class="btn-icon" onclick="UI.deleteRecurring('${item.id}')">🗑️</button>
                    </div>
                </div>
            `;
            list.appendChild(card);
        });
    },

    deleteRecurring(id) {
        State.recurring = State.recurring.filter(r => r.id !== id);
        FinanceStore.save(STORE_KEYS.RECURRING, State.recurring);
        this.renderRecurring();
        this.updateDashboard();
    },

    handleCategorySubmit() {
        const cat = {
            name: document.getElementById('newCategoryName').value,
            type: document.getElementById('newCategoryType').value
        };
        State.categories.push(cat);
        FinanceStore.save(STORE_KEYS.CATEGORIES, State.categories);
        document.getElementById('categoryForm').reset();
        this.populateCategories();
        this.renderSettings();
    },

    renderSettings() {
        const list = document.getElementById('categoriesList');
        list.innerHTML = '';
        State.categories.forEach(cat => {
            const span = document.createElement('span');
            span.className = `tag ${cat.type}`;
            span.style.background = '#334155';
            span.style.padding = '4px 8px';
            span.style.borderRadius = '4px';
            span.style.margin = '4px';
            span.style.display = 'inline-block';
            span.textContent = cat.name;
            list.appendChild(span);
        });
    },

    exportData() {
        const data = {
            transactions: State.transactions,
            credits: State.credits,
            categories: State.categories,
            goals: State.goals
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `robandju_export_${new Date().toISOString().slice(0,10)}.json`;
        a.click();
    },

    importData(e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const data = JSON.parse(event.target.result);
            State.transactions = data.transactions || [];
            State.credits = data.credits || [];
            State.categories = data.categories || DEFAULT_CATEGORIES;
            State.goals = data.goals || [];
            
            FinanceStore.save(STORE_KEYS.TRANSACTIONS, State.transactions);
            FinanceStore.save(STORE_KEYS.CREDITS, State.credits);
            FinanceStore.save(STORE_KEYS.CATEGORIES, State.categories);
            FinanceStore.save(STORE_KEYS.GOALS, State.goals);
            
            location.reload();
        };
        reader.readAsText(file);
    }
};

// Start App
document.addEventListener('DOMContentLoaded', () => UI.init());
