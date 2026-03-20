/**
 * Main Application Logic
 */

const API_BASE_URL = 'https://finanzas-api.ubunifusoft.digital';

const app = {
    state: {
        token: localStorage.getItem('finanzas_token') || null,
        user: JSON.parse(localStorage.getItem('finanzas_user') || 'null'),
        workspaces: JSON.parse(localStorage.getItem('finanzas_workspaces') || '[]'),
        activeWorkspaceId: localStorage.getItem('finanzas_active_workspace') || null,
        categories: [],
        beneficiaries: [],
        accounts: [],
        transactions: [],
        chartInstance: null
    },

    init() {
        this.cacheDOM();
        this.bindEvents();
        this.checkAuth();
    },

    cacheDOM() {
        // Views
        this.authView = document.getElementById('auth-view');
        this.mainLayout = document.getElementById('main-layout');
        this.sections = document.querySelectorAll('.content-section');
        
        // Forms
        this.loginForm = document.getElementById('login-form');
        this.registerForm = document.getElementById('register-form');
        
        // Navigation
        this.navItems = document.querySelectorAll('.nav-item');
        this.workspaceSelect = document.getElementById('workspace-select');
        this.userDisplayName = document.getElementById('user-display-name');
    },

    bindEvents() {
        // Navigation View switching
        this.navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                const targetView = item.getAttribute('data-target');
                this.ui.switchView(targetView);
                
                // Update active state on nav
                this.navItems.forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
            });
        });

        // Auth switches
        document.getElementById('go-to-register').addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('login-form-container').classList.add('hidden');
            document.getElementById('register-form-container').classList.remove('hidden');
        });

        document.getElementById('go-to-login').addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('register-form-container').classList.add('hidden');
            document.getElementById('login-form-container').classList.remove('hidden');
        });

        // Workspace change
        this.workspaceSelect.addEventListener('change', (e) => {
            this.state.activeWorkspaceId = e.target.value;
            localStorage.setItem('finanzas_active_workspace', this.state.activeWorkspaceId);
            this.loadWorkspaceData();
        });

        // Logout
        document.getElementById('logout-btn').addEventListener('click', () => this.auth.logout());
        
        // Form Submissions placeholders (will implement next)
        this.loginForm.addEventListener('submit', (e) => this.auth.handleLogin(e));
        this.registerForm.addEventListener('submit', (e) => this.auth.handleRegister(e));

        // Entity Forms
        document.getElementById('form-category').addEventListener('submit', (e) => this.categories.create(e));
        document.getElementById('form-beneficiary').addEventListener('submit', (e) => this.beneficiaries.create(e));
        document.getElementById('form-transaction').addEventListener('submit', (e) => this.transactions.create(e));
        document.getElementById('form-account').addEventListener('submit', (e) => this.accounts.create(e));

        document.getElementById('tx-tipo').addEventListener('change', () => {
            this.transactions.populateCategorySelect();
        });
        document.getElementById('tx-medio').addEventListener('change', (e) => {
            const wrapper = document.getElementById('tx-cuenta-wrapper');
            const select = document.getElementById('tx-cuenta');
            if(e.target.value === 'EFECTIVO') {
                wrapper.classList.add('hidden');
                select.required = false;
            } else {
                wrapper.classList.remove('hidden');
                select.required = true;
            }
        });
    },

    checkAuth() {
        if (this.state.token) {
            this.authView.classList.add('hidden');
            this.mainLayout.classList.remove('hidden');
            this.ui.populateWorkspaceSelect();
            if(this.state.user) {
                this.userDisplayName.textContent = this.state.user.nombre || this.state.user.email;
            }
            if(this.state.activeWorkspaceId) {
                this.loadWorkspaceData();
            } else if (this.state.workspaces.length > 0) {
                this.state.activeWorkspaceId = this.state.workspaces[0].id;
                this.workspaceSelect.value = this.state.activeWorkspaceId;
                this.loadWorkspaceData();
            }
            // default view
            this.ui.switchView('dashboard-view');
        } else {
            this.authView.classList.remove('hidden');
            this.mainLayout.classList.add('hidden');
        }
    },

    async loadWorkspaceData() {
        console.log("Loading data for workspace: ", this.state.activeWorkspaceId);
        // Refresh all data when workspace changes
        await this.dashboard.load(); // This now fetches transactions internally
        await this.accounts.load();
        this.categories.load();
        this.beneficiaries.load();
    },

    // UI Helper Functions
    ui: {
        switchView(viewId) {
            app.sections.forEach(sec => sec.classList.add('hidden'));
            const target = document.getElementById(viewId);
            if (target) {
                target.classList.remove('hidden');
                // Target-specific loading if needed
                if(viewId === 'dashboard-view') app.dashboard.load();
                if(viewId === 'accounts-view') app.accounts.load();
                if(viewId === 'categories-view') app.categories.load();
                if(viewId === 'beneficiaries-view') app.beneficiaries.load();
                if(viewId === 'transactions-view') app.transactions.load();
            }
        },

        openModal(modalId) {
            document.getElementById(modalId).classList.remove('hidden');
        },

        closeModal(modalId) {
            document.getElementById(modalId).classList.add('hidden');
        },

        showToast(message, type = 'success') {
            const container = document.getElementById('toast-container');
            const toast = document.createElement('div');
            toast.className = `toast ${type}`;
            toast.textContent = message;
            container.appendChild(toast);
            
            setTimeout(() => {
                toast.style.animation = 'slideInRight 0.3s ease-in reverse forwards';
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        },

        populateWorkspaceSelect() {
            app.workspaceSelect.innerHTML = app.state.workspaces.map(w => 
                `<option value="${w.id}">${w.nombre}</option>`
            ).join('');
            if (app.state.activeWorkspaceId) {
                app.workspaceSelect.value = app.state.activeWorkspaceId;
            }
        }
    },

    // API Calls Wrapper
    async api(endpoint, method = 'GET', body = null) {
        const headers = { 'Content-Type': 'application/json' };
        if (this.state.token) {
            headers['Authorization'] = `Bearer ${this.state.token}`;
        }
        
        try {
            const config = { method, headers, cache: 'no-store' };
            if (body) config.body = JSON.stringify(body);
            
            // Add a cache-buster query param explicitly for GETs 
            const urlSeparator = endpoint.includes('?') ? '&' : '?';
            const cacheBustEndpoint = method === 'GET' ? `${endpoint}${urlSeparator}_t=${Date.now()}` : endpoint;
            
            const response = await fetch(`${API_BASE_URL}${cacheBustEndpoint}`, config);
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.mensaje || 'Error en la petición');
            }
            
            if (Array.isArray(data)) return { data };
            if (data !== null && typeof data === 'object' && !('data' in data)) {
                return { data };
            }
            
            return data;
        } catch (error) {
            app.ui.showToast(error.message, 'error');
            if (error.status === 401 || error.status === 403) {
                this.auth.logout();
            }
            throw error;
        }
    },

    // Submodules (stubs to implement next)
    auth: {
        async handleLogin(e) {
            e.preventDefault();
            const btn = e.target.querySelector('button');
            const originalText = btn.textContent;
            btn.textContent = 'Cargando...'; btn.disabled = true;
            
            try {
                const email = document.getElementById('login-email').value;
                const password = document.getElementById('login-password').value;
                const res = await app.api('/api/auth/login', 'POST', { email, password });
                
                app.state.token = res.data.token;
                app.state.user = { email: res.data.email, nombre: res.data.nombre };
                app.state.workspaces = res.data.workspaces || [];
                
                localStorage.setItem('finanzas_token', app.state.token);
                localStorage.setItem('finanzas_user', JSON.stringify(app.state.user));
                localStorage.setItem('finanzas_workspaces', JSON.stringify(app.state.workspaces));
                if(app.state.workspaces.length > 0 && (!app.state.activeWorkspaceId || !app.state.workspaces.find(w => w.id == app.state.activeWorkspaceId))){
                    app.state.activeWorkspaceId = app.state.workspaces[0].id;
                    localStorage.setItem('finanzas_active_workspace', app.state.activeWorkspaceId);
                }
                app.ui.showToast('Login exitoso');
                app.checkAuth();
            } catch (err) {
                console.error(err);
            } finally {
                btn.textContent = originalText; btn.disabled = false;
            }
        },
        async handleRegister(e) {
            e.preventDefault();
            const btn = e.target.querySelector('button');
            const originalText = btn.textContent;
            btn.textContent = 'Cargando...'; btn.disabled = true;

            try {
                const nombre = document.getElementById('reg-nombre').value;
                const email = document.getElementById('reg-email').value;
                const password = document.getElementById('reg-password').value;
                await app.api('/api/auth/registro', 'POST', { nombre, email, password });
                
                app.ui.showToast('Registro exitoso, por favor inicia sesión');
                document.getElementById('go-to-login').click();
                document.getElementById('login-email').value = email;
            } catch (err) {
                console.error(err);
            } finally {
                btn.textContent = originalText; btn.disabled = false;
            }
        },
        logout() {
            localStorage.clear();
            location.reload();
        }
    },
    dashboard: {
        updateSelects() {
            const txs = app.state.transactions || [];
            const currYear = new Date().getFullYear();
            const currMonth = new Date().getMonth() + 1;

            const yearsSet = new Set([currYear]);
            txs.forEach(tx => {
                if(!tx.fecha) return;
                const y = parseInt(tx.fecha.substring(0, 4));
                if (!isNaN(y)) yearsSet.add(y);
            });
            const years = Array.from(yearsSet).sort((a,b) => b - a);

            const ySel = document.getElementById('dash-year');
            const mSel = document.getElementById('dash-month');
            
            const selYear = ySel.value ? parseInt(ySel.value) : currYear;

            ySel.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
            if(years.includes(selYear)) ySel.value = selYear;
            else ySel.value = currYear;

            this.updateMonthSelect();

            if(!this.bound) {
                ySel.addEventListener('change', () => { 
                    this.updateMonthSelect(); 
                    this.loadMensual(); 
                    this.loadChart(); 
                });
                mSel.addEventListener('change', () => { 
                    this.loadMensual(); 
                    this.loadChart(); 
                });
                this.bound = true;
            }
        },
        updateMonthSelect() {
            const txs = app.state.transactions || [];
            const ySel = document.getElementById('dash-year');
            const mSel = document.getElementById('dash-month');
            const selectedYear = parseInt(ySel.value);
            const currYear = new Date().getFullYear();
            const currMonth = new Date().getMonth() + 1;

            const monthsSet = new Set();
            txs.forEach(tx => {
                if(!tx.fecha) return;
                const y = parseInt(tx.fecha.substring(0, 4));
                const m = parseInt(tx.fecha.substring(5, 7));
                if (y === selectedYear && !isNaN(m)) monthsSet.add(m);
            });

            if (selectedYear === currYear && monthsSet.size === 0) {
                monthsSet.add(currMonth);
            }

            let months = Array.from(monthsSet).sort((a,b) => a - b);
            if (months.length === 0) months = [1]; // Fallback to Jan if empty other year
            const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

            const prevSelectedMonth = parseInt(mSel.value);
            mSel.innerHTML = months.map(m => `<option value="${m}">${monthNames[m-1]}</option>`).join('');
            
            if (months.includes(prevSelectedMonth)) mSel.value = prevSelectedMonth;
            else mSel.value = months[0];
        },
        async load() {
            await app.transactions.load();
            this.updateSelects();
            await this.loadMensual();
            await this.loadChart();
        },
        async loadMensual() {
            if(!app.state.activeWorkspaceId) return;
            try {
                const mes = document.getElementById('dash-month').value;
                const anio = document.getElementById('dash-year').value;
                const res = await app.api(`/api/dashboard/resumen-mensual?workspaceId=${app.state.activeWorkspaceId}&mes=${mes}&anio=${anio}`);
                const data = res.data || {};
                
                const ingresos = data.totalIngresos || data.ingresos || 0;
                const gastos = data.totalGastos || data.gastos || 0;
                const balance = data.balance || (ingresos - gastos) || 0;

                document.getElementById('dash-ingresos').textContent = `$${ingresos.toFixed(2)}`;
                document.getElementById('dash-gastos').textContent = `$${gastos.toFixed(2)}`;
                document.getElementById('dash-balance').textContent = `$${balance.toFixed(2)}`;
            } catch (err) { console.error(err); }
        },
        async loadChart() {
            if(!app.state.activeWorkspaceId) return;
            try {
                const mes = document.getElementById('dash-month').value || (new Date().getMonth() + 1);
                const anio = document.getElementById('dash-year').value || new Date().getFullYear();
                const res = await app.api(`/api/reportes/gastos-por-categoria?workspaceId=${app.state.activeWorkspaceId}&mes=${mes}&anio=${anio}`);
                const data = res.data || [];
                
                const ctx = document.getElementById('categoryChart').getContext('2d');
                if(app.state.chartInstance) app.state.chartInstance.destroy();
                
                const labels = data.map(d => d.categoria || d.nombre || 'Desconocido');
                const values = data.map(d => d.total || d.monto || 0);

                app.state.chartInstance = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: labels.length ? labels : ['Sin Datos'],
                        datasets: [{
                            data: values.length ? values : [1],
                            backgroundColor: values.length ? ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'] : ['#333'],
                            borderWidth: 0,
                            hoverOffset: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { position: 'bottom', labels: { color: '#a0a5ba' } }
                        }
                    }
                });
            } catch(err) { console.error(err); }
        }
    },
    accounts: {
        async load() {
            if (!app.state.activeWorkspaceId) return;
            try {
                const res = await app.api(`/api/cuentas?workspaceId=${app.state.activeWorkspaceId}`);
                app.state.accounts = res.data || [];
                
                const hasEfectivo = app.state.accounts.some(a => a.tipo === 'EFECTIVO');
                if (!hasEfectivo) {
                    await app.api('/api/cuentas', 'POST', {
                        workspaceId: parseInt(app.state.activeWorkspaceId),
                        nombre: 'Efectivo Principal',
                        tipo: 'EFECTIVO',
                        saldoInicial: 0
                    });
                    return this.load();
                }

                this.render();
                app.transactions.populateAccountSelect();
            } catch (err) { console.error(err); }
        },
        render() {
            const list = document.getElementById('accounts-list');
            
            const balances = {};
            app.state.accounts.forEach(a => {
                balances[a.id] = parseFloat(a.saldoInicial || 0);
            });
            
            const txs = app.state.transactions || [];
            txs.forEach(tx => {
                const acc = app.state.accounts.find(a => a.nombre === tx.fuenteNombre);
                const targetId = acc ? String(acc.id) : undefined;
                
                if (targetId !== undefined && balances[targetId] !== undefined) {
                    const txMonto = parseFloat(tx.monto || 0);
                    const tipo = String(tx.tipo || '').trim().toUpperCase();
                    if (tipo === 'INGRESO') balances[targetId] += txMonto;
                    if (tipo === 'GASTO') balances[targetId] -= txMonto;
                }
            });

            list.innerHTML = app.state.accounts.length === 0 ? '<li>No hay cuentas</li>' : 
                app.state.accounts.map(a => {
                    const balanceActual = balances[a.id] || 0;
                    return `
                    <li>
                        <span>${a.nombre} <small style="color:var(--text-secondary)">(${a.tipo})</small></span>
                        <div style="display:flex; gap:10px; align-items:center;">
                            <span class="badge" style="background:rgba(255,255,255,0.1)">$${balanceActual.toFixed(2)}</span>
                            <button class="btn btn-danger btn-sm" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" onclick="app.accounts.delete(${a.id}, ${balanceActual})">Del</button>
                        </div>
                    </li>
                `}).join('');
        },
        async delete(id, balance) {
            if (parseFloat(balance) !== 0) {
                app.ui.showToast('No se puede borrar una cuenta que no está en ceros.', 'error');
                return;
            }
            if(!confirm('¿Eliminar esta cuenta?')) return;
            try {
                await app.api(`/api/cuentas/${id}`, 'DELETE');
                app.ui.showToast('Cuenta eliminada');
                this.load();
            } catch(err) { console.error(err); }
        },
        async create(e) {
            e.preventDefault();
            const btn = e.target.querySelector('button[type="submit"]');
            const origText = btn.textContent; btn.textContent = '...'; btn.disabled = true;
            try {
                const nombre = document.getElementById('acc-nombre').value;
                const tipo = document.getElementById('acc-tipo').value;
                const saldoInicial = parseFloat(document.getElementById('acc-saldo').value);
                await app.api('/api/cuentas', 'POST', {
                    workspaceId: parseInt(app.state.activeWorkspaceId),
                    nombre, tipo, saldoInicial
                });
                app.ui.showToast('Cuenta creada');
                app.ui.closeModal('account-modal');
                e.target.reset();
                this.load();
            } catch (err) { console.error(err); } 
            finally { btn.textContent = origText; btn.disabled = false; }
        }
    },
    categories: {
        async load() {
            if (!app.state.activeWorkspaceId) return;
            try {
                const res = await app.api(`/api/categorias?workspaceId=${app.state.activeWorkspaceId}`);
                app.state.categories = res.data || [];
                this.render();
                app.transactions.populateCategorySelect();
            } catch (err) { console.error(err); }
        },
        render() {
            const list = document.getElementById('categories-list');
            list.innerHTML = app.state.categories.length === 0 ? '<li>No hay categorías</li>' : 
                app.state.categories.map(c => `
                <li>
                    <span>${c.nombre}</span>
                    <div style="display:flex; gap:10px; align-items:center;">
                        <span class="badge ${c.tipo.toLowerCase()}">${c.tipo}</span>
                        <button class="btn btn-danger btn-sm" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" onclick="app.categories.delete(${c.id})">Del</button>
                    </div>
                </li>
            `).join('');
        },
        async delete(id) {
            if(!confirm('¿Eliminar esta categoría?')) return;
            try {
                await app.api(`/api/categorias/${id}`, 'DELETE');
                app.ui.showToast('Categoría eliminada');
                this.load();
            } catch(err) { console.error(err); }
        },
        async create(e) {
            e.preventDefault();
            const btn = e.target.querySelector('button[type="submit"]');
            const origText = btn.textContent; btn.textContent = '...'; btn.disabled = true;
            try {
                const nombre = document.getElementById('cat-nombre').value;
                const tipo = document.getElementById('cat-tipo').value;
                await app.api('/api/categorias', 'POST', {
                    workspaceId: parseInt(app.state.activeWorkspaceId),
                    nombre, tipo
                });
                app.ui.showToast('Categoría creada');
                app.ui.closeModal('category-modal');
                e.target.reset();
                this.load();
            } catch (err) { console.error(err); } 
            finally { btn.textContent = origText; btn.disabled = false; }
        }
    },
    beneficiaries: {
        async load() {
            if (!app.state.activeWorkspaceId) return;
            try {
                const res = await app.api(`/api/beneficiarios?workspaceId=${app.state.activeWorkspaceId}`);
                app.state.beneficiaries = res.data || [];
                this.render();
                app.transactions.populateBeneficiarySelect();
            } catch (err) { console.error(err); }
        },
        render() {
            const list = document.getElementById('beneficiaries-list');
            list.innerHTML = app.state.beneficiaries.length === 0 ? '<li>No hay beneficiarios</li>' : 
                app.state.beneficiaries.map(b => `
                <li>
                    <span>${b.nombre}</span>
                    <button class="btn btn-danger btn-sm" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" onclick="app.beneficiaries.delete(${b.id})">Del</button>
                </li>
            `).join('');
        },
        async delete(id) {
            if(!confirm('¿Eliminar este beneficiario?')) return;
            try {
                await app.api(`/api/beneficiarios/${id}`, 'DELETE');
                app.ui.showToast('Beneficiario eliminado');
                this.load();
            } catch(err) { console.error(err); }
        },
        async create(e) {
            e.preventDefault();
            const btn = e.target.querySelector('button[type="submit"]');
            const origText = btn.textContent; btn.textContent = '...'; btn.disabled = true;
            try {
                const nombre = document.getElementById('ben-nombre').value;
                await app.api('/api/beneficiarios', 'POST', {
                    workspaceId: parseInt(app.state.activeWorkspaceId),
                    nombre
                });
                app.ui.showToast('Beneficiario creado');
                app.ui.closeModal('beneficiary-modal');
                e.target.reset();
                this.load();
            } catch (err) { console.error(err); } 
            finally { btn.textContent = origText; btn.disabled = false; }
        }
    },
    transactions: {
        async load() {
            if (!app.state.activeWorkspaceId) return;
            try {
                const res = await app.api(`/api/transactions?workspaceId=${app.state.activeWorkspaceId}`);
                app.state.transactions = res.data || [];
                this.render(app.state.transactions);
            } catch (err) { console.error(err); }
        },
        render(txs) {
            const tbody = document.getElementById('transactions-list');
            if(txs.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center">No hay movimientos</td></tr>';
                return;
            }
            tbody.innerHTML = txs.map(tx => {
                const acc = app.state.accounts.find(a => a.nombre === tx.fuenteNombre);
                const bId = tx.beneficiarioId || tx.beneficiario_id || (tx.beneficiario && tx.beneficiario.id);
                const ben = app.state.beneficiaries.find(b => b.id === bId);
                const tipo = (tx.tipo || '').toUpperCase();
                const isIngreso = tipo === 'INGRESO';
                return `
                <tr>
                    <td><small style="color:var(--text-secondary)">${tx.fecha}<br>${acc?.tipo === 'EFECTIVO' ? 'EFECTIVO' : tx.medioPago}</small></td>
                    <td>${tx.descripcion || ''}</td>
                    <td><span style="font-weight:600">${tx.categoriaNombre || 'N/A'}</span></td>
                    <td>${ben ? ben.nombre : 'Ninguno'}</td>
                    <td><span class="badge ${tx.tipo.toLowerCase()}">${tx.tipo}</span></td>
                    <td style="color:${isIngreso ? 'var(--success-color)' : 'var(--danger-color)'};font-weight:600">${isIngreso ? '+' : '-'}$${parseFloat(tx.monto || 0).toFixed(2)}</td>
                    <td>
                        <button class="btn btn-danger btn-sm" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" onclick="app.transactions.delete(${tx.id})">Del</button>
                    </td>
                </tr>
            `}).join('');
        },
        populateCategorySelect() {
            const select = document.getElementById('tx-categoria');
            const tipo = document.getElementById('tx-tipo').value;
            const filtered = app.state.categories.filter(c => c.tipo === tipo);
            select.innerHTML = filtered.length > 0 
                ? filtered.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('')
                : '<option value="">Crea una categoría primero</option>';
        },
        populateBeneficiarySelect() {
            const select = document.getElementById('tx-beneficiario');
            select.innerHTML = '<option value="">Ninguno</option>' + 
                app.state.beneficiaries.map(b => `<option value="${b.id}">${b.nombre}</option>`).join('');
        },
        populateAccountSelect() {
            const select = document.getElementById('tx-cuenta');
            const filteredAccounts = app.state.accounts.filter(a => a.tipo !== 'EFECTIVO');
            select.innerHTML = '<option value="">Seleccione una cuenta</option>' + 
                filteredAccounts.map(a => `<option value="${a.id}">${a.nombre}</option>`).join('');
        },
        async create(e) {
            e.preventDefault();
            const btn = e.target.querySelector('button[type="submit"]');
            const origText = btn.textContent; btn.textContent = '...'; btn.disabled = true;
            try {
                const tipo = document.getElementById('tx-tipo').value;
                const categoriaId = document.getElementById('tx-categoria').value;
                const monto = parseFloat(document.getElementById('tx-monto').value);
                const fecha = document.getElementById('tx-fecha').value;
                const desc = document.getElementById('tx-descripcion').value;
                const bIdStr = document.getElementById('tx-beneficiario').value;
                const beneficiarioId = bIdStr ? parseInt(bIdStr) : null;
                const mIdStr = document.getElementById('tx-medio').value;
                const cIdStr = document.getElementById('tx-cuenta').value;
                let cuentaId = cIdStr ? parseInt(cIdStr) : null;
                let finalMedioPago = mIdStr;

                if(!categoriaId) throw new Error("Debe crear una categoría primero.");
                
                if (mIdStr === 'EFECTIVO') {
                    const cashAcc = app.state.accounts.find(a => a.tipo === 'EFECTIVO');
                    if (cashAcc) {
                        cuentaId = cashAcc.id;
                        finalMedioPago = 'CUENTA'; // Bypass API bug that nullifies cuentaId when medioPago is EFECTIVO
                    } else {
                        throw new Error("Crea una cuenta de tipo 'Efectivo' en la pestaña Cuentas para poder registrar movimientos en efectivo.");
                    }
                } else {
                    if(!cuentaId) throw new Error("Debe seleccionar una cuenta o tarjeta vinculada.");
                }

                await app.api('/api/transactions', 'POST', {
                    workspaceId: parseInt(app.state.activeWorkspaceId),
                    tipo,
                    categoriaId: parseInt(categoriaId),
                    beneficiarioId,
                    fecha,
                    monto,
                    descripcion: desc,
                    medioPago: finalMedioPago,
                    cuentaId
                });
                app.ui.showToast('Movimiento registrado');
                app.ui.closeModal('transaction-modal');
                e.target.reset();
                
                // reset modal state
                document.getElementById('tx-cuenta-wrapper').classList.add('hidden');
                document.getElementById('tx-cuenta').required = false;
                
                await app.dashboard.load();
                await app.accounts.load();
            } catch (err) {
                console.error(err);
                if(err.message) app.ui.showToast(err.message, 'error');
            } finally {
                btn.textContent = origText; btn.disabled = false;
            }
        },
        async delete(id) {
            if(!confirm('¿Eliminar este movimiento?')) return;
            try {
                await app.api(`/api/transactions/${id}`, 'DELETE');
                app.ui.showToast('Movimiento eliminado');
                await app.dashboard.load();
                app.accounts.render();
            } catch(err) { console.error(err); }
        }
    }
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
