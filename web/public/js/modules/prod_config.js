App.registerModule('prod_config', {
    _tab: 'estaciones',
    _tabToken: 0, // contador de tab: descarta respuestas de fetches de tabs anteriores
    _estaciones: [],
    _familias: [],
    _grupos: [],
    _materias: [],
    _reglas: [],
    _calendario: [],
    _calMonth: new Date().getMonth(),
    _calYear: new Date().getFullYear(),

    _headers() {
        const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
        return { 'Content-Type': 'application/json', 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
    },

    async render() {
        const el = document.getElementById('page-prod_config');
        const tabs = [
            { id: 'codigos', label: 'Códigos', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>' },
            { id: 'recetas', label: 'Recetas BOM', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>' },
            { id: 'estaciones', label: 'Estaciones', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>' },
            { id: 'maquinas', label: 'Maquinas', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a2.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.32 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' },
            { id: 'grupos', label: 'Grupos', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>' },
            { id: 'familias', label: 'Familias', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>' },
            { id: 'reglas', label: 'Reglas Extras', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>' },
            { id: 'materias', label: 'Materias primas', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>' },
            { id: 'calendario', label: 'Calendario', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>' },
            { id: 'turnos', label: 'Turnos', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' },
            { id: 'ventanas', label: 'Ventanas', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><path d="M9 14l2 2 4-4"/></svg>' },
            { id: 'horarios', label: 'Horarios de Turno', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' },
            { id: 'importar_access', label: 'Importar Access', svg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' }
        ];
        el.innerHTML = '<style>'
            + '@keyframes pcFadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}'
            + '.pc-card{transition:all 0.3s cubic-bezier(0.4,0,0.2,1)}'
            + '.pc-card:hover{box-shadow:0 8px 24px rgba(0,0,0,0.08)!important}'
            + '.pc-tab{transition:all 0.15s}'
            + '.cfg-amenu{position:relative;display:inline-block}'
            + '.cfg-amenu-btn{padding:6px 11px;border-radius:7px;border:1px solid #e4e9f0;background:#fff;color:#475569;font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap}'
            + '.cfg-amenu-btn:hover{background:#f8fafc}'
            + '.cfg-amenu-drop{display:none;position:fixed;z-index:95;background:#fff;border:1px solid #e4e9f0;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.16);min-width:190px;padding:5px}'
            + '.cfg-amenu-drop .it{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:7px;font-size:11px;font-weight:600;color:#475569;cursor:pointer;white-space:nowrap}'
            + '.cfg-amenu-drop .it:hover{background:#f8fafc}'
            + '.cfg-amenu-drop .it.danger{color:#dc2626}'
            + '.cfg-amenu-drop .sep{height:1px;background:#e4e9f0;margin:5px 8px}'
            + '</style>'

            + '<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid var(--border);padding-bottom:0;flex-wrap:wrap">'
            + tabs.map(t => {
                const active = this._tab === t.id;
                return '<button class="btn ' + (active ? 'btn-primary' : 'btn-ghost') + '" style="border-bottom:2px solid ' + (active ? 'var(--glass)' : 'transparent') + ';margin-bottom:-2px;border-radius:var(--radius-md) var(--radius-md) 0 0;padding:6px 12px;font-size:11px" onclick="App.modules.prod_config.switchTab(\'' + t.id + '\')">' + t.svg + ' ' + t.label + '</button>';
            }).join('')
            + '</div>'
            + '<div id="prodConfigContent"></div>';
        await this.loadTab();
    },

    async switchTab(tab) {
        this._tab = tab;
        // await + catch: un fetch fallido no debe congelar el "Cargando..." y
        // el contador de tab descarta respuestas de tabs antiguos (carreras por clics rapidos)
        try { await this.render(); }
        catch(e) {
            const container = document.getElementById('prodConfigContent');
            if (container) container.innerHTML = '<div style="background:#fee2e2;border-radius:8px;padding:12px;color:#991b1b">Error al cargar: ' + escText(e.message) + '</div>';
        }
    },

    // ── Menú de acciones (popover fijo, patrón del sistema) ──
    menuAcciones(tipo, id) {
        return `<div class="cfg-amenu"><button class="cfg-amenu-btn" onclick="App.modules.prod_config.toggleAcciones(event)">Acciones ▾</button>
        <div class="cfg-amenu-drop">
            <div class="it" onclick="App.modules.prod_config.show${tipo}Form(${id})">✏️ Editar</div>
            <div class="sep"></div>
            <div class="it danger" onclick="App.modules.prod_config.delete${tipo}(${id})">🗑 Eliminar</div>
        </div></div>`;
    },
    toggleAcciones(e) {
        e.stopPropagation();
        this._setupMenus();
        const wrap = e.currentTarget.parentElement;
        const menu = wrap.querySelector('.cfg-amenu-drop');
        if (!menu) return;
        const wasVisible = menu.style.display === 'block';
        this._cerrarMenus();
        if (wasVisible) return;
        const rect = e.currentTarget.getBoundingClientRect();
        menu.style.display = 'block';
        menu.style.top = '0px';
        menu.style.left = '0px';
        const mh = menu.offsetHeight, mw = menu.offsetWidth;
        const espacioAbajo = window.innerHeight - rect.bottom;
        menu.style.top = (espacioAbajo < mh + 12 ? Math.max(8, rect.top - mh - 6) : rect.bottom + 6) + 'px';
        menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - mw - 8)) + 'px';
    },
    _cerrarMenus() {
        document.querySelectorAll('.cfg-amenu-drop').forEach(d => d.style.display = 'none');
    },
    _setupMenus() {
        if (this._menusBound) return;
        this._menusBound = true;
        document.addEventListener('click', () => this._cerrarMenus());
        window.addEventListener('scroll', () => this._cerrarMenus(), true);
        window.addEventListener('resize', () => this._cerrarMenus());
    },

    async loadTab() {
        const container = document.getElementById('prodConfigContent');
        const token = ++this._tabToken; // id de esta carga: si cambia el tab, la respuesta se descarta
        container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-light)">Cargando...</div>';
        // Tabs que delegan a modulos originales (Codigos, Maquinas, Recetas, Carroceria)
        if (this._tab === 'codigos' || this._tab === 'maquinas' || this._tab === 'recetas' || this._tab === 'horarios') {
            await this.loadDelegated(this._tab, token);
            return;
        }
        switch(this._tab) {
            case 'estaciones': await this.loadEstaciones(token); break;
            case 'grupos': await this.loadGrupos(token); break;
            case 'familias': await this.loadFamilias(token); break;
            case 'materias': await this.loadMaterias(token); break;
            case 'reglas': await this.loadReglas(token); break;
            case 'calendario': await this.loadCalendario(token); break;
            case 'turnos': await this.loadTurnos(token); break;
            case 'ventanas': await this.loadVentanas(token); break;
            case 'importar_access': await this.loadImportarAccess(token); break;
        }
    },

    // ---------------- TURNOS: reparto de capacidad Día/Noche ----------------
    // La capacidad diaria de cada estación (cap_max m²/día) se reparte entre
    // los 2 turnos del día. Con la barra se define el criterio (60/40, 50/50…)
    // y la reprogramación asigna los pasos turno a turno.
    async loadTurnos(token) {
        const container = document.getElementById('prodConfigContent');
        let cfg = { pct_dia: 50, pct_noche: 50 };
        try {
            const res = await fetch('/api/produccion/turnos', { cache: 'no-store' });
            if (res.ok) cfg = await res.json();
        } catch (e) { }
        if (token != null && token !== this._tabToken) return;
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Reparto de capacidad por turno</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Un día tiene 2 turnos (día y noche) y la capacidad de cada estación se divide entre ellos</p>
                    </div>
                </div>
                <div class="m-card" style="max-width:640px">
                    <div class="m-card-body">
                        <p style="color:#64748b;font-size:12px;line-height:1.7;margin:0 0 16px">
                            La <strong>programación</strong> asigna los procesos turno a turno:
                            <em>Pulido 🌞 lunes → Templado 🌙 lunes</em>.
                        </p>
                        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:8px">
                            <span>🌞 Día: <span id="pcTurnoDia" style="color:#b45309">${cfg.pct_dia}%</span></span>
                            <span>🌙 Noche: <span id="pcTurnoNoche" style="color:#b45309">${cfg.pct_noche}%</span></span>
                        </div>
                        <input type="range" min="10" max="90" step="5" value="${cfg.pct_dia}" id="pcTurnoSlider"
                            oninput="App.modules.prod_config.turnoPreview(this.value)"
                            style="width:100%;accent-color:#b45309;height:28px">
                        <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;margin-top:2px">
                            <span>10% día / 90% noche</span><span>50 / 50</span><span>90% día / 10% noche</span>
                        </div>
                        <div id="pcTurnoEjemplo" style="margin:14px 0;font-size:12px;color:#64748b;background:#f8fafc;border:1px solid #e4e9f0;border-radius:10px;padding:10px 12px"></div>
                        <button class="btn btn-primary" onclick="App.modules.prod_config.turnoGuardar()">Guardar reparto</button>
                    </div>
                </div>
            </div>`;
        this.turnoPreview(cfg.pct_dia);
    },

    turnoPreview(pct) {
        const p = Math.max(10, Math.min(90, Number(pct) || 50));
        const d = document.getElementById('pcTurnoDia');
        const n = document.getElementById('pcTurnoNoche');
        if (d) d.textContent = p + '%';
        if (n) n.textContent = (100 - p) + '%';
        const ej = document.getElementById('pcTurnoEjemplo');
        if (ej) ej.innerHTML = `Con una estación de <strong>1.000 m²/día</strong>: turno 🌞 <strong>${Math.round(1000 * p / 100)} m²</strong> · turno 🌙 <strong>${Math.round(1000 * (100 - p) / 100)} m²</strong>`;
    },

    async turnoGuardar() {
        const v = Number((document.getElementById('pcTurnoSlider') || {}).value) || 50;
        try {
            const res = await fetch('/api/produccion/turnos', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pct_dia: v })
            });
            const data = await res.json();
            if (res.ok) {
                if (window.App && App.toast) App.toast(`Reparto guardado: día ${data.pct_dia}% / noche ${data.pct_noche}%`, 'success');
            } else if (window.App && App.toast) App.toast('Error: ' + (data.error || 'no se pudo guardar'), 'error');
        } catch (e) {
            if (window.App && App.toast) App.toast('Error de conexión', 'error');
        }
    },

    // ---------------- VENTANAS: días hábiles por prioridad/grupo ----------------
    // Reglas que el motor usa al programar: ventana rígida = ingreso + N días
    // hábiles. La regla con grupo manda sobre la genérica; 0 días = sin ventana.
    async loadVentanas(token) {
        const container = document.getElementById('prodConfigContent');
        let reglas = [];
        try {
            const res = await fetch('/api/produccion/ventanas', { cache: 'no-store' });
            if (res.ok) reglas = await res.json();
        } catch (e) { }
        if (token != null && token !== this._tabToken) return;
        const NOMBRES = { 4: '4 · Reposición', 2: '2 · Express', 3: '3 · Urgencia', 1: '1 · Normal' };
        const filas = reglas.map(r => `
            <tr>
                <td><strong>${escText(r.nombre)}</strong></td>
                <td>${NOMBRES[r.nivel_prioridad] || r.nivel_prioridad}</td>
                <td>${r.grupo ? '🏷 ' + escText(r.grupo) : '<span style="color:#94a3b8">Todos</span>'}</td>
                <td><input type="number" min="0" max="60" value="${Number(r.dias) || 0}" id="pcVenDias${r.id}" style="width:70px;padding:5px 8px;border:1px solid #e4e9f0;border-radius:7px;font-size:12px"> <span style="font-size:11px;color:#64748b">días</span></td>
                <td><label style="font-size:11px;display:flex;align-items:center;gap:5px"><input type="checkbox" id="pcVenAct${r.id}" ${r.activa !== false ? 'checked' : ''}> activa</label></td>
                <td style="text-align:right;white-space:nowrap">
                    <button class="btn btn-primary" style="padding:4px 10px;font-size:11px" onclick="App.modules.prod_config.ventanasGuardar(${r.id})">Guardar</button>
                    <button class="btn btn-ghost" style="padding:4px 10px;font-size:11px;color:#dc2626" title="Eliminar regla (esa prioridad/grupo queda sin ventana)" onclick="App.modules.prod_config.ventanasEliminar(${r.id})">🗑</button>
                </td>
            </tr>`).join('');
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Ventanas rígidas por prioridad</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Días hábiles desde el ingreso que tiene cada prioridad para entrar al plan · 0 días = sin ventana</p>
                    </div>
                </div>
                <div class="m-card">
                    <div class="m-card-header">
                        <h3 style="margin:0;font-size:13px">Reglas <span style="color:#64748b;font-weight:400">(${reglas.length})</span></h3>
                    </div>
                    <div class="m-card-body" style="padding:0">
                        <div class="m-table-wrap">
                            <table><thead><tr>
                                <th>Regla</th><th>Prioridad</th><th>Grupo</th><th style="width:130px">Días hábiles</th><th>Estado</th><th>Acciones</th>
                            </tr></thead>
                            <tbody>${filas || '<tr><td colspan="6" style="color:#94a3b8">Sin reglas configuradas</td></tr>'}</tbody></table>
                        </div>
                    </div>
                </div>
                <div class="m-card">
                    <div class="m-card-header"><h3 style="margin:0;font-size:13px">➕ Nueva regla</h3></div>
                    <div class="m-card-body">
                        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                            <input id="pcVenNombre" placeholder="Nombre (ej: Express Laminado)" style="flex:1;min-width:180px;padding:6px 9px;border:1px solid #e4e9f0;border-radius:7px;font-size:12px">
                            <select id="pcVenPrio" style="padding:6px 9px;border:1px solid #e4e9f0;border-radius:7px;font-size:12px">
                                <option value="4">4 · Reposición</option>
                                <option value="2" selected>2 · Express</option>
                                <option value="3">3 · Urgencia</option>
                                <option value="1">1 · Normal</option>
                            </select>
                            <input id="pcVenGrupo" placeholder="Grupo (vacío = todos)" style="width:170px;padding:6px 9px;border:1px solid #e4e9f0;border-radius:7px;font-size:12px">
                            <input id="pcVenDiasNuevo" type="number" min="0" max="60" value="3" style="width:80px;padding:6px 9px;border:1px solid #e4e9f0;border-radius:7px;font-size:12px">
                            <button class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.ventanasCrear()">Agregar</button>
                        </div>
                        <p style="margin:10px 0 0;font-size:10px;color:#94a3b8">Una regla con grupo manda sobre la genérica de la misma prioridad (ej: Express de Carroceros). Si una prioridad/grupo queda sin regla, no tiene ventana rígida.</p>
                    </div>
                </div>
            </div>`;
    },

    async ventanasGuardar(id) {
        const dias = Number((document.getElementById('pcVenDias' + id) || {}).value);
        const activa = !!(document.getElementById('pcVenAct' + id) || {}).checked;
        try {
            const res = await fetch('/api/produccion/ventanas/' + id, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ dias, activa })
            });
            const data = await res.json();
            if (res.ok) {
                if (window.App && App.toast) App.toast(`Regla guardada: ${data.nombre} = ${data.dias > 0 ? data.dias + ' días hábiles' : 'sin ventana'}`, 'success');
            } else if (window.App && App.toast) App.toast('Error: ' + (data.error || 'no se pudo guardar'), 'error');
        } catch (e) {
            if (window.App && App.toast) App.toast('Error de conexión', 'error');
        }
    },

    async ventanasCrear() {
        const nombre = (document.getElementById('pcVenNombre') || {}).value || '';
        const nivel_prioridad = Number((document.getElementById('pcVenPrio') || {}).value) || 2;
        const grupo = (document.getElementById('pcVenGrupo') || {}).value || '';
        const dias = Number((document.getElementById('pcVenDiasNuevo') || {}).value);
        try {
            const res = await fetch('/api/produccion/ventanas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre, nivel_prioridad, grupo, dias })
            });
            const data = await res.json();
            if (res.ok) {
                if (window.App && App.toast) App.toast('Regla creada', 'success');
                await this.loadVentanas();
            } else if (window.App && App.toast) App.toast('Error: ' + (data.error || 'no se pudo crear'), 'error');
        } catch (e) {
            if (window.App && App.toast) App.toast('Error de conexión', 'error');
        }
    },

    async ventanasEliminar(id) {
        if (!confirm('¿Eliminar esta regla? Sin regla, esa prioridad/grupo queda SIN ventana rígida.')) return;
        try {
            const res = await fetch('/api/produccion/ventanas/' + id, { method: 'DELETE' });
            if (res.ok) {
                if (window.App && App.toast) App.toast('Regla eliminada', 'success');
                await this.loadVentanas();
            } else {
                const data = await res.json().catch(() => ({}));
                if (window.App && App.toast) App.toast('Error: ' + (data.error || 'no se pudo eliminar'), 'error');
            }
        } catch (e) {
            if (window.App && App.toast) App.toast('Error de conexión', 'error');
        }
    },

    async loadDelegated(tab, token) {
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        const container = document.getElementById('prodConfigContent');
        container.innerHTML = '';
        const moduleMap = { codigos: 'prod_codigos', maquinas: 'prod_maquinas', recetas: 'prod_recetas', horarios: 'prod_horarios' };
        const moduleName = moduleMap[tab];
        const pageId = 'page-' + moduleName;
        // Crear page temporal para que el modulo original pueda renderizar
        let tempPage = document.getElementById(pageId);
        if (!tempPage) {
            tempPage = document.createElement('div');
            tempPage.id = pageId;
            tempPage.className = 'page active';
            container.appendChild(tempPage);
        }
        // Llamar render del modulo original
        if (App.modules[moduleName] && typeof App.modules[moduleName].render === 'function') {
            try { await App.modules[moduleName].render(); } catch(e) { console.error('Error render ' + moduleName, e); }
        } else {
            container.innerHTML = '<div style="background:#fee2e2;border-radius:8px;padding:12px;color:#991b1b">Modulo ' + moduleName + ' no encontrado</div>';
        }
    },

    // ═══════════════════════════════════════════
    // ESTACIONES MAESTRAS
    // ═══════════════════════════════════════════
    async loadEstaciones(token) {
        const res = await fetch('/api/produccion/estaciones', { headers: this._headers() });
        this._estaciones = await res.json();
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        const container = document.getElementById('prodConfigContent');
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Estaciones Maestras</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Secuencia de planta y capacidad</p>
                    </div>
                </div>

                <div class="m-actions">
                    <button class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.showEstacionForm()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo</button>
                </div>

                <div class="m-card">
                    <div class="m-card-header">
                        <h3 style="margin:0;font-size:13px">Lista <span style="color:#64748b;font-weight:400">(${this._estaciones.length})</span></h3>
                    </div>
                    <div class="m-card-body" style="padding:0">
                        <div class="m-table-wrap">
                            <table><thead><tr>
                                <th>Orden</th><th>Nombre</th><th>Cap. Max</th><th>Cuello de botella</th><th>Estado</th><th>Acciones</th>
                            </tr></thead>
                            <tbody>${this._estaciones.map(e => {
                                return `<tr>
                                <td><strong style="background:var(--primary);color:#fff;padding:4px 10px;border-radius:4px">${e.orden_secuencia_defecto}</strong></td>
                                <td>${escapeHtml(e.nombre_estacion)}${e.letra ? ' <span title="Letra para la lista de corte (Optiway)" style="background:#0f172a;color:#fff;padding:2px 7px;border-radius:5px;font-size:10px;font-weight:700">' + escText(e.letra) + '</span>' : ''}</td>
                                <td><strong>${Number(e.cap_max || 100).toFixed(0)}</strong> m²</td>
                                <td>${e.cuello_botella ? '<span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600;background:#fee2e2;color:#991b1b">Cuello de Botella</span>' : '<span style="color:var(--text-light);font-size:11px">No</span>'}</td>
                                <td>${e.activa ? '<span class="status-badge status-realizada">Activa</span>' : '<span class="status-badge status-vencida">Inactiva</span>'}</td>
                                <td class="table-actions">
                                    ${this.menuAcciones('Estacion', e.id)}
                                </td>
                            </tr>`;
                            }).join('')}</tbody></table>
                        </div>
                        <div class="m-cards-mobile" id="estCardsMobile" style="display:none;padding:12px"></div>
                    </div>
                </div>
            </div>`;
        
        this._renderEstacionesCards();
    },

    _renderEstacionesCards() {
        const cardsMobile = document.getElementById('estCardsMobile');
        if (!cardsMobile) return;
        cardsMobile.innerHTML = this._estaciones.length ? this._estaciones.map(e => {
            const statusBadge = e.activa 
                ? '<span style="background:#dcfce7;color:#166534;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Activa</span>'
                : '<span style="background:#f1f5f9;color:#64748b;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Inactiva</span>';
            const cuelloBadge = e.cuello_botella 
                ? '<span style="background:#fee2e2;color:#991b1b;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Cuello de botella</span>'
                : '';
            return `<div style="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px">
                <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                    <div style="display:flex;align-items:center;gap:8px">
                        <span style="background:var(--primary);color:#fff;padding:4px 10px;border-radius:4px;font-weight:700;font-size:11px">${e.orden_secuencia_defecto}</span>
                        <div>
                            <div style="font-weight:700;font-size:13px">${escapeHtml(e.nombre_estacion)}${e.letra ? ' <span title="Letra para la lista de corte (Optiway)" style="background:#0f172a;color:#fff;padding:2px 7px;border-radius:5px;font-size:10px;font-weight:700">' + escText(e.letra) + '</span>' : ''}</div>
                            <div style="font-size:10px;color:#64748b">${Number(e.cap_max || 100).toFixed(0)} m²/dia</div>
                        </div>
                    </div>
                    <div style="display:flex;gap:4px">
                        ${this.menuAcciones('Estacion', e.id)}
                    </div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                    ${statusBadge}
                    ${cuelloBadge}
                </div>
            </div>`;
        }).join('') : '<div style="text-align:center;padding:24px;color:#64748b">No hay estaciones configuradas</div>';
    },

    showEstacionForm(id) {
        const est = id ? this._estaciones.find(e => e.id === id) : null;
        App.showModal(`
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600">Datos de estación</div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div style="display:grid;grid-template-columns:1fr 1fr 100px;gap:6px 10px">
                        <div class="form-group" style="margin:0">
                            <label style="font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b">Nombre de Estacion *</label>
                            <input class="form-control" id="estNombre" value="${est ? escAttr(est.nombre_estacion) : ''}" placeholder="Ej: Corte, Pulido" style="padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px">                        </div>
                        <div class="form-group" style="margin:0">
                            <label style="font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b">Orden de Secuencia *</label>
                            <input type="number" class="form-control" id="estOrden" value="${est ? est.orden_secuencia_defecto : (this._estaciones.length + 1)}" min="1" style="padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px">
                        </div>
                        <div class="form-group" style="margin:0">
                            <label style="font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b" title="Letra que aparece en el campo Procesos de la lista de corte (Optiway 8)">Letra corte</label>
                            <input class="form-control" id="estLetra" value="${est ? escAttr(est.letra || '') : ''}" maxlength="2" placeholder="Ej: S" style="padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;text-transform:uppercase">
                        </div>
                    </div>
                    <div style="font-size:10px;color:#94a3b8;margin-top:6px">La letra se usa en el campo <strong>Procesos</strong> de la lista de corte (ej: Pintado = S, Mecanizado = F). Si queda vacía, se usa la inicial del nombre.</div>
                </div>
            </div>
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#f0fdf4;border-bottom:1px solid #bbf7d0"><span style="color:#166534">Capacidad</span></div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div class="form-group" style="margin:0">
                        <label style="font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b">Capacidad Maxima (m²/dia) *</label>
                        <input type="number" class="form-control" id="estCapacidad" value="${est ? (est.cap_max || 100) : 100}" min="1" step="0.01" style="padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px">
                    </div>
                </div>
            </div>
            <div class="m-card">
                <div class="m-card-body" style="padding:8px 12px">
                    <div style="display:flex;flex-direction:column;gap:8px">
                        <label style="display:flex;align-items:center;gap:8px;font-size:11px;cursor:pointer">
                            <input type="checkbox" id="estCuelloBotella" ${est && est.cuello_botella ? 'checked' : ''} style="width:16px;height:16px">
                            <span>Cuello de Botella (limita capacidad diaria)</span>
                        </label>
                        <label style="display:flex;align-items:center;gap:8px;font-size:11px;cursor:pointer">
                            <input type="checkbox" id="estActiva" ${!est || est.activa ? 'checked' : ''} style="width:16px;height:16px">
                            <span>Activa</span>
                        </label>
                    </div>
                </div>
            </div>
        `, { title: est ? 'Editar Estacion' : 'Nueva estación' });
        document.querySelector('#modalOverlay .modal-footer').innerHTML = `
            <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="App.modules.prod_config.saveEstacion(${id || 0})">${est ? 'Actualizar' : 'Guardar'}</button>`;
    },

    async saveEstacion(id) {
        const data = {
            nombre_estacion: document.getElementById('estNombre').value.trim(),
            orden_secuencia_defecto: parseInt(document.getElementById('estOrden').value),
            letra: document.getElementById('estLetra').value.trim().toUpperCase(),
            cap_max: parseFloat(document.getElementById('estCapacidad').value) || 100,
            cuello_botella: document.getElementById('estCuelloBotella').checked,
            activa: document.getElementById('estActiva').checked
        };
        if (!data.nombre_estacion || !data.orden_secuencia_defecto) { App.showAlert('Nombre y orden requeridos', 'danger'); return; }
        try {
            const res = id === 0
                ? await fetch('/api/produccion/estaciones', { method:'POST', headers:this._headers(), body: JSON.stringify(data) })
                : await fetch(`/api/produccion/estaciones/${id}`, { method:'PUT', headers:this._headers(), body: JSON.stringify(data) });
            await apiJson(res); // si !res.ok lanza Error: no cerrar ni mostrar exito
        } catch(e) { App.showAlert('Error al guardar: ' + e.message, 'danger'); return; }
        App.hideModal();
        App.showAlert(id === 0 ? 'Estacion creada' : 'Estacion actualizada');
        this.loadEstaciones();
    },

    async deleteEstacion(id) {
        if (!await App.confirm('¿Eliminar esta estación?')) return;
        try {
            await apiJson(await fetch(`/api/produccion/estaciones/${id}`, { method:'DELETE', headers:this._headers() }));
        } catch(e) { App.showAlert('Error al eliminar: ' + e.message, 'danger'); return; }
        App.showAlert('Estacion eliminada');
        this.loadEstaciones();
    },

    // ═══════════════════════════════════════════
    // FAMILIAS DE PRODUCTO
    // ═══════════════════════════════════════════
    async loadFamilias(token) {
        const [famRes, estRes, subRes] = await Promise.all([
            fetch('/api/produccion/familias', { headers: this._headers() }),
            fetch('/api/produccion/estaciones', { headers: this._headers() }),
            fetch('/api/produccion/subfamilias', { headers: this._headers() })
        ]);
        this._familias = await famRes.json();
        this._estaciones = await estRes.json();
        this._subfamilias = await subRes.json();
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        const container = document.getElementById('prodConfigContent');
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Familias de Producto</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Configuracion de costos y estaciones base</p>
                    </div>
                </div>

                <div class="m-actions">
                    <button class="btn btn-outline" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.showSubfamiliaForm()">+ Nueva Subfamilia</button>
                    <button class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.showFamiliaForm()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo</button>
                </div>

                <div class="m-card">
                    <div class="m-card-header">
                        <h3 style="margin:0;font-size:13px">Lista <span style="color:#64748b;font-weight:400">(${this._familias.length})</span></h3>
                    </div>
                    <div class="m-card-body" style="padding:0">
                        <div class="m-table-wrap">
                            <table><thead><tr>
                                <th>Codigo</th><th>Nombre</th><th>Subfamilias</th><th>Costo HH</th><th>Costo Energia</th><th>Estaciones Base</th><th>Acciones</th>
                            </tr></thead>
                            <tbody>${this._familias.map(f => {
                                const estNames = (f.estaciones_base || []).map(e => `<span class="status-badge status-programada" style="margin:1px;font-size:10px">${escText(e.nombre_estacion)}</span>`).join(' ');
                                const subs = (this._subfamilias || []).filter(s => s.familia_id === f.id);
                                const subNames = subs.map(s => `<span class="status-badge" style="margin:1px;font-size:10px;background:#e0e7ff;color:#3730a3;cursor:pointer" title="Click: editar / mover de familia / eliminar" onclick="App.modules.prod_config.showSubfamiliaForm(${s.id})">${escText(s.nombre)}${s.codigos ? ' <b>(' + s.codigos + ')</b>' : ''}</span>`).join(' ');
                                return `<tr>
                                    <td><strong>${escapeHtml(f.codigo_familia)}</strong></td>
                                    <td>${escapeHtml(f.nombre_familia)}</td>
                                    <td>${subNames || '<span class="text-muted">Sin subfamilias</span>'}</td>
                                    <td>$${Number(f.costo_hh).toLocaleString('es-CL')}</td>
                                    <td>$${Number(f.costo_energia).toLocaleString('es-CL')}</td>
                                    <td>${estNames || '<span class="text-muted">Sin asignar</span>'}</td>
                                    <td class="table-actions">
                                        ${this.menuAcciones('Familia', f.id)}
                                    </td>
                                </tr>`;
                            }).join('')}</tbody></table>
                        </div>
                        <div class="m-cards-mobile" id="famCardsMobile" style="display:none;padding:12px"></div>
                    </div>
                </div>
                ${this._subfamiliasSinFamilia()}
            </div>`;
        
        this._renderFamiliasCards();
    },

    // Subfamilias (familia del catalogo de codigos) todavia sin familia padre:
    // se asignan desde aqui y quedan visibles como chips dentro de su familia
    _subfamiliasSinFamilia() {
        const sin = (this._subfamilias || []).filter(s => !s.familia_id);
        if (!sin.length) return '';
        return `
                <div class="m-card" style="margin-top:12px">
                    <div class="m-card-header">
                        <h3 style="margin:0;font-size:13px">Subfamilias sin familia asignada <span style="color:#64748b;font-weight:400">(${sin.length})</span></h3>
                    </div>
                    <div class="m-card-body" style="padding:0">
                        <div class="m-table-wrap"><table><thead><tr>
                            <th>Subfamilia</th><th>Codigos</th><th>Asignar a familia</th><th>Acciones</th>
                        </tr></thead><tbody>
                        ${sin.map(s => `<tr>
                            <td><strong style="cursor:pointer;color:#1d4ed8" title="Click para editar / eliminar" onclick="App.modules.prod_config.showSubfamiliaForm(${s.id})">${escapeHtml(s.nombre)}</strong></td>
                            <td>${s.codigos || 0}</td>
                            <td>
                                <select class="form-control" style="max-width:300px;padding:6px 8px;font-size:11px" onchange="App.modules.prod_config.asignarSubfamilia(${s.id}, this.value)">
                                    <option value="">-- Seleccionar familia --</option>
                                    ${this._familias.map(f => `<option value="${f.id}">${escapeHtml(f.codigo_familia + ' · ' + f.nombre_familia)}</option>`).join('')}
                                </select>
                            </td>
                            <td><button class="btn btn-outline" style="padding:5px 10px;font-size:10px;color:#dc2626;border-color:#fecaca" onclick="App.modules.prod_config.eliminarSubfamilia(${s.id})">Eliminar</button></td>
                        </tr>`).join('')}
                        </tbody></table></div>
                    </div>
                </div>`;
    },

    async asignarSubfamilia(id, famId) {
        try {
            await apiJson(await fetch('/api/produccion/subfamilias/' + id, {
                method: 'PUT', headers: this._headers(),
                body: JSON.stringify({ familia_id: famId ? Number(famId) : null })
            }));
            App.showAlert('Subfamilia asignada a la familia');
            this.loadFamilias();
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
    },

    // Modal CREAR / EDITAR subfamilia: cambia nombre, la mueve de familia o la elimina
    showSubfamiliaForm(id) {
        const s = id ? (this._subfamilias || []).find(x => x.id === id) : null;
        App.showModal(`
            <div class="m-card">
                <div class="m-card-header" style="padding:8px 14px;font-size:12px;font-weight:700">${s ? 'Editar' : 'Nueva'} Subfamilia</div>
                <div class="m-card-body" style="padding:12px 14px">
                    <div class="form-group"><label>Nombre *</label><input class="form-control" id="subfNombre" value="${s ? escAttr(s.nombre) : ''}" placeholder="Ej: Templado Plano - Pintado Rojo"></div>
                    <div class="form-group"><label>Familia (a la que pertenece)</label>
                        <select class="form-control" id="subfFamilia">
                            <option value="">-- Sin familia --</option>
                            ${this._familias.map(f => `<option value="${f.id}" ${s && s.familia_id === f.id ? 'selected' : ''}>${escapeHtml(f.codigo_familia + ' · ' + f.nombre_familia)}</option>`).join('')}
                        </select>
                    </div>
                    <p style="font-size:10px;color:#64748b;margin:6px 0 0">Al cambiar la familia, la subfamilia se mueve completo (sus codigos la siguen).</p>
                </div>
                <div style="display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;border-top:1px solid #e2e8f0">
                    ${s ? `<button class="btn" style="margin-right:auto;color:#dc2626;border-color:#fecaca" onclick="App.modules.prod_config.eliminarSubfamilia(${s.id})">Eliminar</button>` : ''}
                    <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
                    <button class="btn btn-accent" onclick="App.modules.prod_config.guardarSubfamilia(${s ? s.id : 'null'})">Guardar</button>
                </div>
            </div>`);
    },

    async guardarSubfamilia(id) {
        const nombre = (document.getElementById('subfNombre') ? document.getElementById('subfNombre').value : '').trim();
        const famSel = document.getElementById('subfFamilia');
        const famId = famSel ? famSel.value : '';
        if (!nombre) { App.showAlert('El nombre es obligatorio', 'danger'); return; }
        try {
            const body = JSON.stringify({ nombre, familia_id: famId ? Number(famId) : null });
            if (id) {
                await apiJson(await fetch('/api/produccion/subfamilias/' + id, { method: 'PUT', headers: this._headers(), body }));
            } else {
                await apiJson(await fetch('/api/produccion/subfamilias', { method: 'POST', headers: this._headers(), body }));
            }
            App.hideModal();
            App.showAlert('Subfamilia guardada');
            this.loadFamilias();
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
    },

    async eliminarSubfamilia(id) {
        if (!await App.confirm('¿Eliminar esta subfamilia?')) return;
        try {
            await apiJson(await fetch('/api/produccion/subfamilias/' + id, { method: 'DELETE', headers: this._headers() }));
            App.hideModal();
            App.showAlert('Subfamilia eliminada');
            this.loadFamilias();
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
    },

    // ---------------- IMPORTAR DESDE ACCESS (SYSPROD) ----------------
    // 1) Sube el SYSPROD.accdb completo: se leen todas sus tablas de una vez
    //    (sin limite de filas, sin pasar por Excel).
    // 2) Alternativa: exporta UNA tabla desde Access a Excel/CSV y subela.
    // Re-ejecutable: cada tabla se re-importa completa sin duplicar datos.
    _accessFilas: [],
    _accessArchivo: '',
    _accessTablas: [],   // [{ key, label, filas }] al subir un .accdb
    _accDb: null,        // MDBReader del .accdb abierto (lectura perezosa)
    _accArchivoDb: '',
    // Orden de importacion (el detalle depende de su encabezado):
    // 01_d usa _fab/pt/repo no; 02_d necesita _fab_e_bak, 03_d _pt_e_bak,
    // 09_d las ordenes historicas y sus _repo_e_bak.
    _accOrden: ['01_orden_e', '01_orden_d', '01_orden_n', '02_fab_e', '02_fab_d',
                '03_pt_e', '03_pt_d', '04_reclamos', '09_repo_e', '09_repo_d',
                '10_motivo', '10_detalle'],
    _accLabels: {
        '01_orden_e': '01 · Órdenes de trabajo (E) — encabezados de pedido',
        '01_orden_d': '01 · Órdenes de trabajo (D) — items/productos',
        '01_orden_n': '01 · Órdenes de trabajo (N) — notas',
        '02_fab_e': '02 · Registro de fabricación (E) — partes por estación',
        '02_fab_d': '02 · Registro de fabricación (D) — detalle fabricado',
        '03_pt_e': '03 · Producto terminado (E) — partes a bodega',
        '03_pt_d': '03 · Producto terminado (D) — detalle entregado',
        '04_reclamos': '04 · Reclamos — catálogo de motivos',
        '09_repo_e': '09 · Reposición interna (E) — partes de merma',
        '09_repo_d': '09 · Reposición interna (D) — detalle de merma',
        '10_motivo': '10 · Reclamos — catálogo de motivos (10_Motivo)',
        '10_detalle': '10 · Reclamos y devoluciones — DETALLE (los reclamos)'
    },
    // Deteccion de la tabla por el nombre REAL de la tabla de Access.
    // Estrito: en SYSPROD hay otras tablas parecidas (04_Despacho,
    // 03_Devolucion bodega, 02_Registro de maestros...) que NO se importan.
    _accDetectar(nombre) {
        const n = String(nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const enc = n.includes('(e)') || n.includes('_e') || n.includes('encabez');
        if (n.includes('10_motivo') || n.includes('10 motivo')) return '10_motivo';
        if (n.includes('10_detalle') || n.includes('10 detalle')) return '10_detalle';
        if (n.includes('reclam')) return '04_reclamos';
        if (n.includes('orden de trabajo')) {
            if (n.includes('(n)') || n.includes('_n')) return '01_orden_n';
            return enc ? '01_orden_e' : '01_orden_d';
        }
        if (n.includes('registro de fabricacion')) return enc ? '02_fab_e' : '02_fab_d';
        if (n.includes('producto terminado')) return enc ? '03_pt_e' : '03_pt_d';
        if (n.includes('reposicion')) return enc ? '09_repo_e' : '09_repo_d';
        return null;
    },
    // Valor de Access -> texto para el servidor (fechas naive, adjuntos)
    _accVal(v) {
        // instanceof no cruza realms (pruebas/imports): se verifica con toString
        if (v instanceof Date || Object.prototype.toString.call(v) === '[object Date]') {
            return isNaN(v) ? '' : v.toISOString().slice(0, 19).replace('T', ' ');
        }
        if (v && typeof v === 'object') {
            if (Array.isArray(v)) return v.map(x => (x && x.name) || '').filter(Boolean).join(', ');
            return String(v.name || '');
        }
        return v;
    },
    async loadImportarAccess(token) {
        const container = document.getElementById('prodConfigContent');
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Importar desde Access (SYSPROD)</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Sube el SYSPROD.accdb completo para actualizar la información del sistema (sin límite de filas)</p>
                    </div>
                </div>
                <div class="m-card">
                    <div class="m-card-header"><h3 style="margin:0;font-size:13px">1 · Sube el archivo de Access</h3></div>
                    <div class="m-card-body">
                        <p style="font-size:11px;color:#64748b;margin:0 0 10px"><b>Recomendado:</b> copia el archivo <b>SYSPROD.accdb</b> completo y selecciónalo aquí: el sistema analiza sus tablas y te muestra qué es <b>nuevo</b> frente a lo ya importado. Luego eliges <b>Importar solo lo nuevo</b> (no toca nada de lo ya importado) o <b>Resincronizar todo</b> (para traer correcciones o borrados de Access). También puedes subir una tabla suelta exportada a Excel/CSV.</p>
                        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
                            <div class="form-group" style="min-width:320px;flex:1">
                                <label>Tabla de origen (solo para archivos exportados sueltos)</label>
                                <select class="form-control" id="accTabla"><option value="">-- Detectar por nombre de archivo --</option></select>
                            </div>
                            <div class="form-group" style="flex:2">
                                <label>Archivo (.accdb / .mdb / .xlsx / .csv / .tsv)</label>
                                <input class="form-control" type="file" id="accArchivo" accept=".accdb,.mdb,.xlsx,.xls,.csv,.tsv,.txt" onchange="App.modules.prod_config.accessLeer(this)">
                            </div>
                        </div>
                        <div id="accPreview"></div>
                    </div>
                </div>
                <div class="m-card" style="margin-top:12px">
                    <div class="m-card-header"><h3 style="margin:0;font-size:13px">Resultado de la importación</h3></div>
                    <div class="m-card-body" id="accResultado">
                        <p style="font-size:11px;color:#64748b">Aquí verás el resumen de cada importación.</p>
                    </div>
                </div>
            </div>`;
        try {
            const r = await apiJson(await fetch('/api/produccion/importar-access/tablas', { headers: this._headers() }));
            const sel = document.getElementById('accTabla');
            if (sel && r.tablas) {
                sel.innerHTML = '<option value="">-- Detectar por nombre de archivo --</option>'
                    + Object.entries(r.tablas).map(([k, v]) => `<option value="${k}">${escapeHtml(v.label)}</option>`).join('');
            }
        } catch (e) { /* el selector queda con deteccion automatica */ }
    },

    async accessLeer(input) {
        const f = input.files && input.files[0];
        if (!f) return;
        const prev = document.getElementById('accPreview');
        const ext = (f.name.toLowerCase().split('.').pop() || '');
        if (ext === 'accdb' || ext === 'mdb') {
            try {
                prev.innerHTML = '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-top:10px;font-size:12px;color:#475569">Leyendo el archivo de Access... (284 MB se leen en unos segundos, sin subirlos a internet)</div>';
                await this._accessLeerAccdb(f, prev);
            } catch (e) {
                if (prev) prev.innerHTML = `<div style="background:#fee2e2;border:1px solid #fecaca;border-radius:10px;padding:10px 12px;color:#b91c1c;font-size:12px">Error al leer el archivo: ${escapeHtml(e.message)}</div>`;
            }
            return;
        }
        try {
            const buf = await f.arrayBuffer();
            let filas = [];
            if (ext === 'xlsx' || ext === 'xls') {
                const wb = XLSX.read(buf, { type: 'array', cellDates: true });
                filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
            } else {
                const texto = new TextDecoder('utf-8').decode(buf);
                const primera = texto.split('\n')[0] || '';
                const FS = primera.includes('\t') ? '\t' : (primera.includes(';') ? ';' : ',');
                const wb = XLSX.read(texto, { type: 'string', FS, cellDates: true });
                filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
            }
            this._accessFilas = filas;
            this._accessTablas = [];
            this._accessArchivo = f.name;
            const cols = filas.length ? Object.keys(filas[0]) : [];
            if (prev) {
                prev.innerHTML = `
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px;margin-top:10px">
                        <div style="font-size:12px;font-weight:700;color:#14532d">✔ ${escapeHtml(f.name)} · ${filas.length.toLocaleString('es-CL')} filas leídas</div>
                        <div style="font-size:10px;color:#475569;margin-top:4px">Columnas: ${cols.slice(0, 14).map(escapeHtml).join(' · ')}</div>
                        <div style="overflow-x:auto;margin-top:8px"><table style="font-size:10px;border-collapse:collapse">
                            <thead><tr>${cols.slice(0, 12).map(c => `<th style="padding:3px 8px;background:#f8fafc;border:1px solid #e2e8f0">${escapeHtml(c)}</th>`).join('')}</tr></thead>
                            <tbody>${filas.slice(0, 3).map(r => `<tr>${cols.slice(0, 12).map(c => `<td style="padding:3px 8px;border:1px solid #e2e8f0">${escapeHtml(String(r[c] == null ? '' : r[c]))}</td>`).join('')}</tr>`).join('')}</tbody>
                        </table></div>
                        <button class="btn btn-accent" style="margin-top:10px" onclick="App.modules.prod_config.accessImportar()">Importar ${filas.length.toLocaleString('es-CL')} filas</button>
                    </div>`;
            }
        } catch (e) {
            if (prev) prev.innerHTML = `<div style="background:#fee2e2;border:1px solid #fecaca;border-radius:10px;padding:10px 12px;color:#b91c1c;font-size:12px">Error al leer el archivo: ${escapeHtml(e.message)}</div>`;
        }
    },

    // Lee el .accdb directamente en el navegador (mdb-reader): lista las
    // tablas con su cantidad de filas y muestra una vista previa. Los datos
    // se leen tabla por tabla al importar (la memoria da justo).
    async _accessLeerAccdb(f, prev) {
        const buf = await f.arrayBuffer();
        const MDBReader = window.MDBReader, MDBBuffer = window.MDBBuffer;
        if (typeof MDBReader !== 'function') throw new Error('No se cargó el lector de Access (mdb-reader)');
        const db = new MDBReader(MDBBuffer.from(new Uint8Array(buf)));
        const nombres = db.getTableNames();
        const tablas = [];
        for (const nombre of nombres) {
            const key = this._accDetectar(nombre);
            if (!key || tablas.some(t => t.key === key)) continue;
            const t = db.getTable(nombre);
            tablas.push({ key, nombre, filas: t.rowCount, tabla: t });
        }
        tablas.sort((a, b) => this._accOrden.indexOf(a.key) - this._accOrden.indexOf(b.key));
        this._accDb = db;
        this._accArchivoDb = f.name;
        this._accessArchivo = f.name;
        this._accessTablas = tablas;
        this._accessFilas = [];
        // Convertir valores UNA sola vez (fechas naive igual que en Access):
        // las filas quedan listas para importar y para comparar llaves
        for (const t of tablas) {
            t.datos = t.tabla.getData();
            for (const r of t.datos) {
                for (const k of Object.keys(r)) r[k] = this._accVal(r[k]);
            }
        }
        const total = tablas.reduce((a, t) => a + t.datos.length, 0);
        if (prev) {
            prev.innerHTML = `
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px;margin-top:10px">
                    <div style="font-size:12px;font-weight:700;color:#14532d">✔ ${escapeHtml(f.name)} · ${tablas.length} tablas detectadas · ${total.toLocaleString('es-CL')} filas en total</div>
                    <div id="accAnalisis" style="font-size:11px;color:#475569;margin-top:8px">Analizando qué es nuevo frente a lo ya importado...</div>
                </div>`;
        }
        await this._accAnalizar();
    },

    // Compara el archivo contra lo YA IMPORTADO (llaves naturales por tabla)
    // y arma la vista previa exacta: filas nuevas vs ya importadas.
    async _accAnalizar() {
        const tablas = this._accessTablas || [];
        const ctx = { fechasPartes: {} };
        const repoE = tablas.find(t => t.key === '09_repo_e');
        if (repoE) for (const r of repoE.datos) {
            ctx.fechasPartes[String(r.Id == null ? '' : r.Id).trim()] = String(r.Fecha == null ? '' : r.Fecha).slice(0, 19);
        }
        const conteo = document.getElementById('accAnalisis');
        for (const t of tablas) {
            if (conteo) conteo.innerHTML = `Analizando ${escapeHtml(this._accLabels[t.key] || t.key)}...`;
            // Tablas (E): datos de apoyo de las otras tablas; se refrescan siempre
            if (t.key.endsWith('_e')) { t.nuevas = t.datos; t.apoyo = true; t.yaImportadas = 0; continue; }
            let llaves = [];
            try {
                const r = await apiJson(await fetch('/api/produccion/importar-access/llaves?tabla=' + encodeURIComponent(t.key), { headers: this._headers() }));
                llaves = r.llaves || [];
            } catch (e) { /* sin llaves: el servidor filtra igual al importar */ }
            const cuenta = new Map();
            for (const k of llaves) cuenta.set(String(k), (cuenta.get(String(k)) || 0) + 1);
            const vistas = new Map();
            t.nuevas = [];
            for (const f of t.datos) {
                const k = String(this._accLlave(t.key, f, ctx) || '');
                const n = (vistas.get(k) || 0) + 1;
                vistas.set(k, n);
                if (n > (cuenta.get(k) || 0)) t.nuevas.push(f);
            }
            t.yaImportadas = t.datos.length - t.nuevas.length;
        }
        this._accPintarPrevio();
    },

    // Misma receta de llaves que api/src/services/accessImport.js (llaveDeFila)
    _accLlave(tabla, f, ctx) {
        const s = (v) => String(v == null ? '' : v).trim();
        const d = (v) => String(v == null ? '' : v).trim().slice(0, 19);
        switch (tabla) {
            case '01_orden_e': return s(f.OV);
            case '01_orden_d': return s(f.Enlace) || (s(f.IdOV) + "'" + s(f.Item));
            case '01_orden_n': return [s(f.Id_Pedidos), d(f.Fecha), s(f.Responsable), s(f.Nota)].join('|');
            case '02_fab_d': return [s(f.ID_ERDF), s(f.OV), s(f.Item), s(f.Enlace), d(f['Hr_ingreso'])].join('|');
            case '03_pt_d': return [s(f.Id), s(f.Ov), s(f.Item), s(f.Enlace)].join('|');
            case '09_repo_d': return [s(f.Enlace), ((ctx && ctx.fechasPartes) || {})[s(f.Idrepo)] || ''].join('|');
            case '10_motivo':
            case '10_detalle': return s(f.Id);
            default: return null;
        }
    },

    _accPintarPrevio() {
        const prev = document.getElementById('accPreview');
        const tablas = this._accessTablas || [];
        const total = tablas.reduce((a, t) => a + t.datos.length, 0);
        const totalNuevas = tablas.reduce((a, t) => a + (t.apoyo ? 0 : t.nuevas.length), 0);
        if (prev) {
            prev.innerHTML = `
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px;margin-top:10px">
                    <div style="font-size:12px;font-weight:700;color:#14532d">✔ ${escapeHtml(this._accArchivoDb || '')} · ${tablas.length} tablas · ${total.toLocaleString('es-CL')} filas en el archivo</div>
                    <div style="margin-top:8px">${tablas.map(t => `
                        <div style="display:flex;justify-content:space-between;gap:10px;font-size:11px;color:#475569;padding:3px 0;border-bottom:1px dashed #e2e8f0">
                            <span>✔ ${escapeHtml(this._accLabels[t.key] || t.nombre)}</span>
                            <span>${t.datos.length.toLocaleString('es-CL')} filas${t.apoyo
                                ? ' · <span style="color:#64748b">datos de apoyo (se refrescan siempre)</span>'
                                : ` · <b style="color:${t.nuevas.length ? '#b45309' : '#14532d'}">${t.nuevas.length.toLocaleString('es-CL')} nuevas</b> · ${t.yaImportadas.toLocaleString('es-CL')} ya importadas`}</span>
                        </div>`).join('')}</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
                        <button class="btn btn-accent" id="accBtnImportar" onclick="App.modules.prod_config.accessImportarTodo('novedades')">Importar solo lo nuevo (${totalNuevas.toLocaleString('es-CL')} filas)</button>
                        <button class="btn btn-outline" id="accBtnResync" onclick="App.modules.prod_config.accessImportarTodo('reemplazo')">Resincronizar todo (reemplaza el histórico)</button>
                    </div>
                    <div style="font-size:10px;color:#64748b;margin-top:6px"><b>Solo lo nuevo</b> no toca nada de lo ya importado (lo recomendado). <b>Resincronizar</b> reemplaza el histórico completo con el archivo: úsalo cuando corrijas o borres cosas en Access.</div>
                </div>`;
        }
    },

    // Importa las tablas del .accdb en orden. modo = 'novedades' (por defecto)
    // sube SOLO las filas nuevas sin tocar lo ya importado; modo = 'reemplazo'
    // resincroniza el historico completo (para traer correcciones de Access).
    async accessImportarTodo(modo) {
        modo = modo === 'reemplazo' ? 'reemplazo' : 'novedades';
        const tablas = this._accessTablas || [];
        const res = document.getElementById('accResultado');
        if (!tablas.length) { App.showAlert('Primero selecciona un archivo .accdb', 'danger'); return; }
        if (this._accImportando) { App.showAlert('Ya hay una importación en curso, espera a que termine', 'danger'); return; }
        if (modo === 'reemplazo') {
            const ok = await App.confirm('¿Resincronizar todo el histórico? Se reemplazará con el contenido del archivo (para traer correcciones o borrados de Access). Lo recomendado es "Importar solo lo nuevo".');
            if (!ok) return;
        }
        this._accImportando = true;
        const btn = document.getElementById('accBtnImportar');
        const btn2 = document.getElementById('accBtnResync');
        const setBtn = (txt, off) => {
            for (const b of [btn, btn2]) {
                if (!b) continue;
                b.disabled = !!off;
                b.style.opacity = off ? '0.65' : '1';
                b.style.cursor = off ? 'wait' : 'pointer';
            }
            if (btn && txt) btn.textContent = txt;
        };
        const LOTE = 12000;
        const t0 = Date.now();
        // Filas a subir: en 'novedades' solo las nuevas (las tablas de apoyo van
        // completas porque refrescan los datos auxiliares de importacion)
        const plan = tablas.map(t => ({
            t,
            filas: modo === 'novedades' ? (t.nuevas || []) : (t.datos || [])
        })).filter(p => !(modo === 'novedades' && !p.t.apoyo && !p.filas.length));
        const totalFilas = plan.reduce((a, p) => a + p.filas.length, 0);
        let hechas = 0;
        const duracion = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
        const cabecera = (txt) => { const c = document.getElementById('accCabecera'); if (c) c.innerHTML = txt; };
        const barra = () => {
            const pct = totalFilas ? Math.min(100, Math.round((hechas / totalFilas) * 100)) : 0;
            const b = document.getElementById('accBarra'); if (b) b.style.width = pct + '%';
            const p = document.getElementById('accPct'); if (p) p.textContent = pct + '%';
        };
        if (res) {
            res.innerHTML = `
                <div id="accCaja" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px">
                    <div id="accCabecera" style="font-size:13px;font-weight:700;color:#0f172a">Preparando la importación (${modo === 'novedades' ? 'solo lo nuevo' : 'resincronizar todo'})...</div>
                    <div style="height:8px;background:#e2e8f0;border-radius:6px;margin:10px 0 4px;overflow:hidden"><div id="accBarra" style="height:100%;width:0;background:#2563eb;transition:width .4s"></div></div>
                    <div style="display:flex;justify-content:space-between;gap:10px;font-size:10px;color:#64748b">
                        <span id="accLote">...</span><span id="accPct" style="font-weight:700">0%</span>
                    </div>
                    <div id="accProgreso" style="margin-top:8px"></div>
                </div>`;
            res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        const prog = document.getElementById('accProgreso');
        const loteTxt = document.getElementById('accLote');
        const linea = (txt) => { if (prog) prog.innerHTML += `<div style="font-size:11px;color:#475569;padding:2px 0">${txt}</div>`; };
        // Los items (01_orden_d) heredan cliente/fechas del encabezado (01_orden_e)
        let encabezados = null;
        let tablaActual = '', loteActual = '';
        try {
            for (let nT = 0; nT < plan.length; nT++) {
                const t = plan[nT].t;
                const filas = plan[nT].filas;
                const label = this._accLabels[t.key] || t.key;
                tablaActual = label;
                setBtn(`Importando tabla ${nT + 1} de ${plan.length}...`, true);
                cabecera(`Importando ${escapeHtml(this._accessArchivoDb || this._accessArchivo || '')} — tabla ${nT + 1} de ${plan.length}: ${escapeHtml(label)}`);
                if (t.key === '01_orden_d' && encabezados === null) encabezados = this._accEncabezados();
                if (t.key === '01_orden_d' && encabezados) {
                    for (const r of filas) {
                        const e = encabezados[String(r.Id_Pedidos)] || {};
                        r.Cliente = e.Cliente; r.Vendedor = e.Vendedor;
                        r.FIngreso = e.FIngreso; r.FTermino = e.FTermino;
                    }
                }
                const lotes = Math.max(1, Math.ceil(filas.length / LOTE));
                let insertadas = 0, extra = '';
                for (let i = 0; i < lotes; i++) {
                    loteActual = `lote ${i + 1} de ${lotes}`;
                    if (loteTxt) loteTxt.textContent = `${label} · ${loteActual} · ${duracion(Date.now() - t0)} transcurridos`;
                    const parte = filas.slice(i * LOTE, (i + 1) * LOTE);
                    const r = await apiJson(await fetch('/api/produccion/importar-access', {
                        method: 'POST', headers: this._headers(),
                        body: JSON.stringify({
                            tabla: t.key, archivo: this._accessArchivo,
                            filas: parte, lote: i, lotes, modo
                        })
                    }));
                    insertadas += Number(r.insertadas) || 0;
                    if (r.sin_orden) extra = ` (${r.sin_orden} sin orden asociada)`;
                    hechas += parte.length;
                    barra();
                }
                linea(`✔ ${escapeHtml(label)}: ${insertadas.toLocaleString('es-CL')} filas importadas${extra}`);
            }
            const dur = duracion(Date.now() - t0);
            cabecera(`✔ Importación completada — ${escapeHtml(this._accessArchivoDb || this._accessArchivo || '')}`);
            const caja = document.getElementById('accCaja');
            if (caja) { caja.style.background = '#f0fdf4'; caja.style.borderColor = '#16a34a'; }
            const txtModo = modo === 'novedades'
                ? 'Solo se importó lo nuevo: lo que ya estaba importado no se tocó.'
                : 'Resincronización completada: el histórico quedó idéntico al archivo.';
            if (prog) prog.innerHTML += `
                <div style="margin-top:10px;padding:14px 16px;background:#16a34a;color:white;border-radius:8px">
                    <div style="font-size:16px;font-weight:800">✅ IMPORTACIÓN COMPLETADA</div>
                    <div style="font-size:12px;margin-top:4px;font-weight:600">${hechas.toLocaleString('es-CL')} filas · ${dur}</div>
                    <div style="font-size:11px;margin-top:4px;opacity:.95">${txtModo} La información ya se ve en Power BI y en los módulos relacionados.</div>
                </div>`;
            if (res) res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            App.showAlert('✅ Importación completada: ' + hechas.toLocaleString('es-CL') + ' filas en ' + dur);
            setBtn(null, false);
        } catch (e) {
            cabecera(`✖ Importación interrumpida — ${escapeHtml(this._accessArchivoDb || this._accessArchivo || '')}`);
            const caja = document.getElementById('accCaja');
            if (caja) { caja.style.background = '#fef2f2'; caja.style.borderColor = '#dc2626'; }
            if (prog) prog.innerHTML += `
                <div style="margin-top:10px;padding:14px 16px;background:#dc2626;color:white;border-radius:8px">
                    <div style="font-size:16px;font-weight:800">✖ IMPORTACIÓN INTERRUMPIDA</div>
                    <div style="font-size:12px;margin-top:4px;font-weight:600">Se detuvo en: ${escapeHtml(tablaActual)}${loteActual ? ' (' + escapeHtml(loteActual) + ')' : ''}</div>
                    <div style="font-size:11px;margin-top:4px;opacity:.95">Motivo: ${escapeHtml(e.message)}</div>
                    <div style="font-size:11px;margin-top:4px;opacity:.95">No quedaron datos duplicados: corrige el problema y vuelve a importar (también puedes volver a subir el archivo).</div>
                </div>`;
            if (res) res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            App.showAlert('✖ Importación interrumpida en ' + tablaActual + ': ' + e.message, 'danger');
            setBtn(null, false);
        } finally {
            this._accImportando = false;
        }
    },

    // Mapa Id_Pedidos -> datos del encabezado (para enriquecer 01_orden_d)
    _accEncabezados() {
        const t = (this._accessTablas || []).find(x => x.key === '01_orden_e');
        if (!t) return {};
        const mapa = {};
        for (const e of t.tabla.getData()) {
            const id = e.Id_Pedidos;
            if (id == null || mapa[id]) continue;
            mapa[id] = {
                Cliente: this._accVal(e.Cliente), Vendedor: this._accVal(e.Vendedor),
                FIngreso: this._accVal(e.FIngreso), FTermino: this._accVal(e.FTermino)
            };
        }
        return mapa;
    },

    async accessImportar() {
        const filas = this._accessFilas || [];
        const sel = document.getElementById('accTabla');
        const tabla = (sel && sel.value) || '';
        const res = document.getElementById('accResultado');
        if (!filas.length) { App.showAlert('Primero selecciona un archivo', 'danger'); return; }
        if (res) res.innerHTML = `<p style="font-size:12px;color:#64748b">Importando ${filas.length.toLocaleString('es-CL')} filas... en tablas grandes puede tardar unos minutos.</p>`;
        try {
            const r = await apiJson(await fetch('/api/produccion/importar-access', {
                method: 'POST', headers: this._headers(),
                body: JSON.stringify({ tabla, archivo: this._accessArchivo, filas })
            }));
            const detalles = Object.entries(r).filter(([k]) => k !== 'tabla').map(([k, v]) =>
                `<div style="font-size:11px;color:#475569"><b>${escapeHtml(k.replace(/_/g, ' '))}:</b> ${typeof v === 'number' ? v.toLocaleString('es-CL') : escapeHtml(String(v))}</div>`).join('');
            if (res) res.innerHTML = `
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:12px 14px">
                    <div style="font-size:13px;font-weight:700;color:#14532d">✔ Importación completada: ${escapeHtml(this._accessArchivo || '')}</div>
                    ${detalles}
                    <div style="font-size:10px;color:#64748b;margin-top:6px">La información ya se ve en Power BI y en los módulos relacionados. Puedes repetir la carga cuando quieras: se actualiza sin duplicar.</div>
                </div>`;
            App.showAlert('Importación completada');
        } catch (e) {
            if (res) res.innerHTML = `<div style="background:#fee2e2;border:1px solid #fecaca;border-radius:10px;padding:12px 14px;color:#b91c1c;font-size:12px">Error: ${escapeHtml(e.message)}</div>`;
            App.showAlert('Error: ' + e.message, 'danger');
        }
    },

    _renderFamiliasCards() {
        const cardsMobile = document.getElementById('famCardsMobile');
        if (!cardsMobile) return;
        cardsMobile.innerHTML = this._familias.length ? this._familias.map(f => {
            const estNames = (f.estaciones_base || []).map(e => e.nombre_estacion).join(', ');
            return `<div style="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px">
                <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                    <div>
                        <div style="font-weight:700;font-size:13px">${escapeHtml(f.codigo_familia)}</div>
                        <div style="font-size:11px;color:#64748b">${escapeHtml(f.nombre_familia)}</div>
                    </div>
                    <div style="display:flex;gap:4px">
                        ${this.menuAcciones('Familia', f.id)}
                    </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:10px;margin-bottom:6px">
                    <div style="background:#f0fdf4;padding:4px 6px;border-radius:4px">
                        <div style="color:#64748b">Costo HH</div>
                        <div style="font-weight:600;color:#166534">$${Number(f.costo_hh).toLocaleString('es-CL')}</div>
                    </div>
                    <div style="background:#eff6ff;padding:4px 6px;border-radius:4px">
                        <div style="color:#64748b">Costo Energia</div>
                        <div style="font-weight:600;color:#1e40af">$${Number(f.costo_energia).toLocaleString('es-CL')}</div>
                    </div>
                </div>
                <div style="font-size:10px;color:#64748b">
                    <span style="font-weight:600">Estaciones:</span> ${estNames || 'Sin asignar'}
                </div>
            </div>`;
        }).join('') : '<div style="text-align:center;padding:24px;color:#64748b">No hay familias configuradas</div>';
    },

    showFamiliaForm(id) {
        const fam = id ? this._familias.find(f => f.id === id) : null;
        const estIds = fam ? (familia => (familia.estaciones_base || []).map(e => e.estacion_id))(fam) : [];
        
        const style = document.createElement('style');
        style.textContent = `
            .fam-form-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 10px;align-items:end}
            .fam-form-grid>div{min-width:0;margin:0}
            .fam-form-grid input{width:100%;box-sizing:border-box}
            .fam-form-grid label{font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b}
            .fam-form-grid input[type="text"],.fam-form-grid input[type="number"]{padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px}
            @media(max-width:768px){.fam-form-grid{grid-template-columns:1fr}}
        `;
        document.head.appendChild(style);
        
        App.showModal(`
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600">Datos de Familia</div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div class="fam-form-grid">
                        <div class="form-group"><label>Codigo Familia *</label><input class="form-control" id="famCodigo" value="${fam ? escAttr(fam.codigo_familia) : ''}" placeholder="Ej: TEMPLADO"></div>
                        <div class="form-group"><label>Nombre *</label><input class="form-control" id="famNombre" value="${fam ? escAttr(fam.nombre_familia) : ''}" placeholder="Ej: Templado"></div>
                    </div>
                </div>
            </div>
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#f0fdf4;border-bottom:1px solid #bbf7d0"><span style="color:#166534">Costos</span></div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div class="fam-form-grid">
                        <div class="form-group"><label>Costo Hora Hombre ($/m2)</label><input type="number" class="form-control" id="famHH" value="${fam ? fam.costo_hh : 0}" min="0"></div>
                        <div class="form-group"><label>Costo Energia ($/m2)</label><input type="number" class="form-control" id="famEnergia" value="${fam ? fam.costo_energia : 0}" min="0"></div>
                    </div>
                </div>
            </div>
            <div class="m-card">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#eff6ff;border-bottom:1px solid #bfdbfe"><span style="color:#1e40af">Estaciones Base del Proceso</span></div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div style="display:flex;flex-wrap:wrap;gap:4px 12px">
                        ${this._estaciones.filter(e => e.activa).map(e => `<label style="display:flex;align-items:center;gap:5px;font-size:11px;cursor:pointer">
                            <input type="checkbox" class="fam-est-check" value="${e.id}" ${estIds.includes(e.id) ? 'checked' : ''}> ${e.orden_secuencia_defecto}. ${escText(e.nombre_estacion)}
                        </label>`).join('')}
                    </div>
                </div>
            </div>
        `, { title: fam ? 'Editar Familia' : 'Nueva familia', lg: true });
        document.querySelector('#modalOverlay .modal-footer').innerHTML = `
            <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="App.modules.prod_config.saveFamilia(${id || 0})">${fam ? 'Actualizar' : 'Guardar'}</button>`;
    },

    async saveFamilia(id) {
        const data = {
            codigo_familia: document.getElementById('famCodigo').value.trim(),
            nombre_familia: document.getElementById('famNombre').value.trim(),
            costo_hh: parseFloat(document.getElementById('famHH').value) || 0,
            costo_energia: parseFloat(document.getElementById('famEnergia').value) || 0,
            estacion_ids: Array.from(document.querySelectorAll('.fam-est-check:checked')).map(c => parseInt(c.value))
        };
        if (!data.codigo_familia || !data.nombre_familia) { App.showAlert('Codigo y nombre requeridos', 'danger'); return; }
        try {
            const res = id === 0
                ? await fetch('/api/produccion/familias', { method:'POST', headers:this._headers(), body: JSON.stringify(data) })
                : await fetch(`/api/produccion/familias/${id}`, { method:'PUT', headers:this._headers(), body: JSON.stringify(data) });
            await apiJson(res); // si !res.ok lanza Error: no cerrar ni mostrar exito
        } catch(e) { App.showAlert('Error al guardar: ' + e.message, 'danger'); return; }
        App.hideModal();
        App.showAlert(id === 0 ? 'Familia creada' : 'Familia actualizada');
        this.loadFamilias();
    },

    async deleteFamilia(id) {
        if (!await App.confirm('¿Eliminar esta familia?')) return;
        try {
            await apiJson(await fetch(`/api/produccion/familias/${id}`, { method:'DELETE', headers:this._headers() }));
        } catch(e) { App.showAlert('Error al eliminar: ' + e.message, 'danger'); return; }
        App.showAlert('Familia eliminada');
        this.loadFamilias();
    },

    // ═══════════════════════════════════════════
    // GRUPOS DE PRODUCCION
    // ═══════════════════════════════════════════
    async loadGrupos(token) {
        const res = await fetch('/api/produccion/capacidad-grupo/all', { headers: this._headers() });
        this._grupos = await res.json();
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        const container = document.getElementById('prodConfigContent');
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Grupos de Producción</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Capacidad por grupo en kg/dia</p>
                    </div>
                </div>

                <div class="m-actions">
                    <button class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.showGrupoForm()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo</button>
                </div>

                <div class="m-card">
                    <div class="m-card-header">
                        <h3 style="margin:0;font-size:13px">Lista <span style="color:#64748b;font-weight:400">(${this._grupos.length})</span></h3>
                    </div>
                    <div class="m-card-body" style="padding:0">
                        <div class="m-table-wrap">
                            <table><thead><tr>
                                <th style="width:50px">Color</th><th>Grupo</th><th>Capacidad (kg/dia)</th><th>Estado</th><th>Acciones</th>
                            </tr></thead>
                            <tbody>${this._grupos.map(g => `<tr>
                                <td><span style="display:inline-block;width:24px;height:24px;border-radius:6px;background:${escAttr(g.color || '#3b82f6')};border:2px solid rgba(0,0,0,0.1)"></span></td>
                                <td><strong>${escapeHtml(g.grupo)}</strong></td>
                                <td>${Number(g.capacidad_kg_dia).toLocaleString('es-CL')} kg</td>
                                <td>${g.activo ? '<span class="status-badge status-terminado">Activo</span>' : '<span class="status-badge status-mermado">Inactivo</span>'}</td>
                                <td class="table-actions">
                                    ${this.menuAcciones('Grupo', g.id)}
                                </td>
                            </tr>`).join('')}</tbody>
                        </table>
                        </div>
                        <div class="m-cards-mobile" id="grpCardsMobile" style="display:none;padding:12px"></div>
                    </div>
                </div>
            </div>`;
        
        this._renderGruposCards();
    },

    _renderGruposCards() {
        const cardsMobile = document.getElementById('grpCardsMobile');
        if (!cardsMobile) return;
        cardsMobile.innerHTML = this._grupos.length ? this._grupos.map(g => {
            const statusBadge = g.activo 
                ? '<span style="background:#dcfce7;color:#166534;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Activo</span>'
                : '<span style="background:#f1f5f9;color:#64748b;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Inactivo</span>';
            return `<div style="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px">
                <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                    <div style="display:flex;align-items:center;gap:8px">
                        <span style="display:inline-block;width:24px;height:24px;border-radius:6px;background:${escAttr(g.color || '#3b82f6')};border:2px solid rgba(0,0,0,0.1)"></span>
                        <div>
                            <div style="font-weight:700;font-size:13px">${escapeHtml(g.grupo)}</div>
                            <div style="font-size:10px;color:#64748b">${Number(g.capacidad_kg_dia).toLocaleString('es-CL')} kg/dia</div>
                        </div>
                    </div>
                    <div style="display:flex;gap:4px">
                        ${this.menuAcciones('Grupo', g.id)}
                    </div>
                </div>
                <div>${statusBadge}</div>
            </div>`;
        }).join('') : '<div style="text-align:center;padding:24px;color:#64748b">No hay grupos configurados</div>';
    },

    showGrupoForm(id) {
        const g = id ? this._grupos.find(x => x.id === id) : null;
        const colores = ['#22c55e','#06b6d4','#1e3a8a','#1e293b','#f97316','#fde047','#8b5cf6','#ef4444','#ec4899','#14b8a6'];
        
        App.showModal(`
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600">Datos del Grupo</div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 10px">
                        <div class="form-group" style="margin:0">
                            <label style="font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b">Nombre del Grupo *</label>
                            <input class="form-control" id="grupoNombre" value="${g ? escAttr(g.grupo) : ''}" placeholder="Ej: Arquitectura" style="padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px">
                        </div>
                        <div class="form-group" style="margin:0">
                            <label style="font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b">Capacidad (kg/dia)</label>
                            <input type="number" class="form-control" id="grupoCapacidad" value="${g ? g.capacidad_kg_dia : 1500}" min="0" style="padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px">
                        </div>
                    </div>
                </div>
            </div>
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#f0f9ff;border-bottom:1px solid #bae6fd"><span style="color:#0369a1">Color</span></div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div style="display:flex;gap:8px;flex-wrap:wrap" id="grupoColorPicker">
                        ${colores.map(c => `<div onclick="document.getElementById('grupoColor').value='${c}';document.querySelectorAll('#grupoColorPicker div').forEach(d=>d.style.outline='none');this.style.outline='3px solid #3b82f6'" style="width:32px;height:32px;border-radius:8px;background:${c};cursor:pointer;border:2px solid rgba(0,0,0,0.1);${g && g.color === c ? 'outline:3px solid #3b82f6' : ''}"></div>`).join('')}
                    </div>
                    <input type="hidden" id="grupoColor" value="${g ? escAttr(g.color || '#3b82f6') : '#3b82f6'}">
                </div>
            </div>
            <div class="m-card">
                <div class="m-card-body" style="padding:8px 12px">
                    <label style="display:flex;align-items:center;gap:8px;font-size:11px;cursor:pointer">
                        <input type="checkbox" id="grupoActivo" ${!g || g.activo ? 'checked' : ''} style="width:16px;height:16px">
                        <span>Activo</span>
                    </label>
                </div>
            </div>
        `, { title: g ? 'Editar Grupo' : 'Nuevo grupo' });
        document.querySelector('#modalOverlay .modal-footer').innerHTML = `
            <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="App.modules.prod_config.saveGrupo(${id || 0})">${g ? 'Actualizar' : 'Guardar'}</button>`;
    },

    async saveGrupo(id) {
        const data = {
            grupo: document.getElementById('grupoNombre').value.trim(),
            capacidad_kg_dia: parseFloat(document.getElementById('grupoCapacidad').value) || 0,
            color: document.getElementById('grupoColor').value,
            activo: document.getElementById('grupoActivo').checked
        };
        if (!data.grupo) { App.showAlert('Nombre requerido', 'danger'); return; }
        try {
            const res = id === 0
                ? await fetch('/api/produccion/capacidad-grupo', { method:'POST', headers:this._headers(), body: JSON.stringify(data) })
                : await fetch(`/api/produccion/capacidad-grupo/${id}`, { method:'PUT', headers:this._headers(), body: JSON.stringify(data) });
            await apiJson(res); // si !res.ok lanza Error: no cerrar ni mostrar exito
        } catch(e) { App.showAlert('Error al guardar: ' + e.message, 'danger'); return; }
        App.hideModal();
        App.showAlert(id === 0 ? 'Grupo creado' : 'Grupo actualizado');
        this.loadGrupos();
    },

    async deleteGrupo(id) {
        if (!await App.confirm('¿Eliminar este grupo?')) return;
        try {
            await apiJson(await fetch(`/api/produccion/capacidad-grupo/${id}`, { method:'DELETE', headers:this._headers() }));
        } catch(e) { App.showAlert('Error al eliminar: ' + e.message, 'danger'); return; }
        App.showAlert('Grupo eliminado');
        this.loadGrupos();
    },

    // ═══════════════════════════════════════════
    // MATERIAS PRIMAS
    // ═══════════════════════════════════════════
    async loadMaterias(token) {
        const res = await fetch('/api/produccion/materias-primas', { headers: this._headers() });
        this._materias = await res.json();
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        const search = document.getElementById('mpSearch')?.value || '';
        if (document.getElementById('mpTableBody')) {
            this._filterMaterias();
        } else {
            this._renderMaterias();
            if (search) document.getElementById('mpSearch').value = search;
        }
    },

    _renderMaterias() {
        const prevSearch = document.getElementById('mpSearch')?.value || '';
        const container = document.getElementById('prodConfigContent');
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero" style="padding:10px 14px">
                    <div style="position:relative;z-index:1">
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Materias primas (Vidrios)</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Gestión de costos y datos de vidrios</p>
                    </div>
                </div>

                <div class="m-actions">
                    <div class="m-filters">
                        <div style="position:relative"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" style="position:absolute;left:10px;top:50%;transform:translateY(-50%)"><circle cx="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><input type="text" class="form-control" id="mpSearch" placeholder="Buscar código, nombre..." oninput="App.modules.prod_config._filterMaterias()" style="width:200px;padding:6px 8px 6px 32px;font-size:11px"></div>
                    </div>
                    <button class="btn btn-sm btn-outline" onclick="App.modules.prod_config.showImportModal()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Importar</button>
                    <button class="btn btn-sm btn-outline" onclick="App.modules.prod_config.exportarExcel()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Exportar</button>
                    <button class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.showMateriaForm()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo</button>
                </div>

                <div class="m-card">
                    <div class="m-card-header">
                        <h3 style="margin:0;font-size:13px">Lista <span style="color:#64748b;font-weight:400">(<span id="mpCount">0</span>)</span></h3>
                    </div>
                    <div class="m-card-body" style="padding:0;overflow:scroll;max-height:825px">
                        <div class="m-table-wrap">
                            <table style="font-size:11px"><thead style="position:sticky;top:0;z-index:1"><tr>
                                <th>Codigo</th><th>Nombre</th><th>Esp.</th>
                                <th style="background:#f0fdf4">Costo Nac</th>
                                <th style="background:#eff6ff">Costo Imp</th>
                                <th style="background:#fefce8">Diff $/m2</th>
                                <th style="background:#fef3c7">CPM</th>
                                <th style="background:#fce7f3">MPA %</th>
                                <th>Observ.</th><th>Acc.</th>
                            </tr></thead>
                            <tbody id="mpTableBody"></tbody></table>
                        </div>
                        <div class="m-cards-mobile" id="mpCardsMobile" style="display:none;padding:12px"></div>
                    </div>
                </div>
            </div>`;
        if (prevSearch) document.getElementById('mpSearch').value = prevSearch;
        this._filterMaterias();
    },

    _filterMaterias() {
        const s = (document.getElementById('mpSearch')?.value || '').toLowerCase();
        let items = s ? this._materias.filter(m =>
            (m.codigo_mp || '').toLowerCase().includes(s) ||
            (m.nombre || '').toLowerCase().includes(s) ||
            (m.observacion || '').toLowerCase().includes(s)
        ) : [...this._materias];
        items.sort((a, b) => {
            const cmp = (a.nombre || '').localeCompare(b.nombre || '');
            return cmp !== 0 ? cmp : (Number(a.espesor_mm) || 0) - (Number(b.espesor_mm) || 0);
        });
        
        const countEl = document.getElementById('mpCount');
        if (countEl) countEl.textContent = items.length;
        
        const tbody = document.getElementById('mpTableBody');
        const cardsMobile = document.getElementById('mpCardsMobile');
        
        if (tbody) {
            tbody.innerHTML = items.length ? items.map(m => {
                const cn = Number(m.costo_unitario_mp) || 0;
                const ci = Number(m.costo_unitario_importado) || 0;
                const cpm = Number(m.consumo_promedio_mensual) || 0;
                const mpa = Number(m.mpa) || 0;
                const diffM2 = (cn > 0 && ci > 0) ? ci - cn : 0;
                const fmt = (v) => '$' + Math.round(v).toLocaleString('es-CL');
                const col = (v) => v > 0 ? '#dc2626' : v < 0 ? '#16a34a' : '#64748b';
                let obs = '-';
                if (cn > 0 && ci > 0) {
                    if (diffM2 > 0) obs = '<span style="color:#166534;font-weight:600">Nac</span> ' + fmt(Math.abs(diffM2));
                    else if (diffM2 < 0) obs = '<span style="color:#166534;font-weight:600">Imp</span> ' + fmt(Math.abs(diffM2));
                }
                return `<tr>
                <td><strong>${escapeHtml(m.codigo_mp)}</strong></td>
                <td>${escapeHtml(m.nombre)}</td>
                <td>${m.espesor_mm}</td>
                <td style="background:#f0fdf4">$${cn.toLocaleString('es-CL')}</td>
                <td style="background:#eff6ff">$${ci.toLocaleString('es-CL')}</td>
                <td style="background:#fefce8;font-weight:600;color:${col(diffM2)}">${fmt(diffM2)}</td>
                <td style="background:#fef3c7;text-align:right">${cpm.toLocaleString('es-CL')}</td>
                <td style="background:#fce7f3;text-align:right">${mpa.toFixed(2)}%</td>
                <td style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px">${obs}</td>
                <td class="table-actions" style="white-space:nowrap">
                    ${this.menuAcciones('Materia', m.id)}
                </td>
            </tr>`}).join('') : '<tr><td colspan="10" style="text-align:center;padding:24px;color:#64748b">No se encontraron materias primas</td></tr>';
        }
        
        if (cardsMobile) {
            cardsMobile.innerHTML = items.length ? items.map(m => {
                const cn = Number(m.costo_unitario_mp) || 0;
                const ci = Number(m.costo_unitario_importado) || 0;
                const cpm = Number(m.consumo_promedio_mensual) || 0;
                const mpa = Number(m.mpa) || 0;
                const diffM2 = (cn > 0 && ci > 0) ? ci - cn : 0;
                const fmt = (v) => '$' + Math.round(v).toLocaleString('es-CL');
                const col = (v) => v > 0 ? '#dc2626' : v < 0 ? '#16a34a' : '#64748b';
                let badge = '';
                if (cn > 0 && ci > 0) {
                    if (diffM2 > 0) badge = '<span style="background:#dcfce7;color:#166534;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Nac ' + fmt(Math.abs(diffM2)) + '</span>';
                    else if (diffM2 < 0) badge = '<span style="background:#dbeafe;color:#1e40af;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600">Imp ' + fmt(Math.abs(diffM2)) + '</span>';
                }
                return `<div style="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px">
                    <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                        <div>
                            <div style="font-weight:700;font-size:13px">${escapeHtml(m.codigo_mp)}</div>
                            <div style="font-size:11px;color:#64748b">${escapeHtml(m.nombre)} - ${m.espesor_mm}mm</div>
                        </div>
                        <div style="display:flex;gap:4px">
                            ${this.menuAcciones('Materia', m.id)}
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;font-size:10px">
                        <div style="background:#f0fdf4;padding:4px 6px;border-radius:4px">
                            <div style="color:#64748b">Costo Nac</div>
                            <div style="font-weight:600;color:#166534">$${cn.toLocaleString('es-CL')}</div>
                        </div>
                        <div style="background:#eff6ff;padding:4px 6px;border-radius:4px">
                            <div style="color:#64748b">Costo Imp</div>
                            <div style="font-weight:600;color:#1e40af">$${ci.toLocaleString('es-CL')}</div>
                        </div>
                        <div style="background:#fef3c7;padding:4px 6px;border-radius:4px">
                            <div style="color:#64748b">CPM</div>
                            <div style="font-weight:600;color:#92400e">${cpm.toLocaleString('es-CL')}</div>
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:10px;margin-top:6px">
                        <div style="background:#fce7f3;padding:4px 6px;border-radius:4px">
                            <div style="color:#64748b">MPA</div>
                            <div style="font-weight:600;color:#9d174d">${mpa.toFixed(2)}%</div>
                        </div>
                    </div>
                    ${badge ? '<div style="margin-top:6px">' + badge + '</div>' : ''}
                </div>`;
            }).join('') : '<div style="text-align:center;padding:24px;color:#64748b">No se encontraron materias primas</div>';
        }
    },

    showImportModal() {
        App.showModal(`
            <div style="margin-bottom:12px;padding:10px 12px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                    <strong style="color:#0c4a6e;font-size:13px">Formato requerido</strong>
                </div>
                <p style="margin:0 0 8px;font-size:11px;color:#075985">El archivo Excel debe contener las siguientes columnas:</p>
                <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px">
                    <span style="background:#0ea5e9;color:white;padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600">Codigo MP *</span>
                    <span style="background:#0ea5e9;color:white;padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600">Nombre *</span>
                    <span style="background:#64748b;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Espesor</span>
                    <span style="background:#16a34a;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Costo Nac</span>
                    <span style="background:#16a34a;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Hojas Pqt Nac</span>
                    <span style="background:#16a34a;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Ancho Nac</span>
                    <span style="background:#16a34a;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Alto Nac</span>
                    <span style="background:#16a34a;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Pqt Camion</span>
                    <span style="background:#2563eb;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Costo Imp</span>
                    <span style="background:#2563eb;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Hojas Pqt Imp</span>
                    <span style="background:#2563eb;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Ancho Imp</span>
                    <span style="background:#2563eb;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Alto Imp</span>
                    <span style="background:#2563eb;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Pqt Contenedor</span>
                    <span style="background:#f59e0b;color:white;padding:2px 8px;border-radius:10px;font-size:10px">CPM</span>
                    <span style="background:#64748b;color:white;padding:2px 8px;border-radius:10px;font-size:10px">Observacion</span>
                </div>
                <button class="btn btn-sm btn-outline" onclick="window.open('/api/produccion/materias-primas/template')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Descargar Plantilla</button>
            </div>
            <div class="form-group">
                <label>Archivo Excel (.xlsx)</label>
                <input type="file" class="form-control" id="mpImportFile" accept=".xlsx,.xls" onchange="App.modules.prod_config._onMpFileSelect(event)">
            </div>
            <div id="mpImportPreview" style="display:none;margin-top:10px;padding:10px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px">
                <div style="display:flex;align-items:center;gap:6px">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    <span id="mpImportInfo" style="font-size:11px;color:#166534"></span>
                </div>
            </div>
        `, { title: 'Importar Materias primas desde Excel' });
        document.querySelector('#modalOverlay .modal-footer').innerHTML = `
            <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
            <button class="btn btn-primary" id="mpImportBtn" onclick="App.modules.prod_config._doImportMaterias()" disabled>Importar</button>`;
    },

    _onMpFileSelect(e) {
        const file = e.target.files[0];
        if (!file) return;
        this._mpImportData = null;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const XLSXLib = window.XLSX;
                if (!XLSXLib) { App.showAlert('Librería XLSX no cargada', 'danger'); return; }
                const wb = XLSXLib.read(ev.target.result, { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const rows = XLSXLib.utils.sheet_to_json(ws, { defval: '' });
                if (!rows.length) { App.showAlert('Archivo vacío', 'danger'); return; }
                this._mpImportData = rows;
                document.getElementById('mpImportPreview').style.display = 'block';
                document.getElementById('mpImportInfo').textContent = rows.length + ' registros encontrados';
                document.getElementById('mpImportBtn').disabled = false;
            } catch (err) { App.showAlert('Error leyendo archivo: ' + err.message, 'danger'); }
        };
        reader.readAsArrayBuffer(file);
    },

    async _doImportMaterias() {
        if (!this._mpImportData || !this._mpImportData.length) return;
        const btn = document.getElementById('mpImportBtn');
        btn.textContent = 'Importando...'; btn.disabled = true;
        try {
            const res = await fetch('/api/produccion/materias-primas/import', {
                method: 'POST',
                headers: this._headers(),
                body: JSON.stringify({ rows: this._mpImportData })
            });
            const result = await res.json();
            if (result.ok) {
                App.showAlert('Importados: ' + (result.importados || 0) + (result.errores ? ', Errores: ' + result.errores.length : ''));
                App.hideModal();
                this.loadMaterias();
            } else {
                App.showAlert('Error: ' + (result.error || 'Desconocido'), 'danger');
                btn.textContent = 'Importar'; btn.disabled = false;
            }
        } catch (err) { App.showAlert('Error: ' + err.message, 'danger'); btn.textContent = 'Importar'; btn.disabled = false; }
    },

    exportarExcel() {
        const items = this._materias || [];
        if (!items.length) { App.showAlert('No hay datos para exportar', 'warning'); return; }
        const rows = items.map(m => ({
            'Codigo MP': m.codigo_mp, 'Nombre': m.nombre, 'Espesor (mm)': m.espesor_mm,
            'Costo Nacional ($/m2)': m.costo_unitario_mp, 'Hojas por paquete Nac': m.hojas_por_paquete_nal,
            'Ancho Nac': m.ancho_nal, 'Alto Nac': m.alto_nal, 'Paquetes por camion': m.paquetes_por_camion,
            'Costo Importado ($/m2)': m.costo_unitario_importado, 'Hojas por paquete Imp': m.hojas_por_paquete_imp,
            'Ancho Imp': m.ancho_imp, 'Alto Imp': m.alto_imp, 'Paquetes por contenedor': m.paquetes_por_contenedor,
            'CPM': m.consumo_promedio_mensual || 0,
            'MPA (%)': m.mpa || 0,
            'Observacion': m.observacion || ''
        }));
        const XLSXLib = window.XLSX;
        if (!XLSXLib) { App.showAlert('Librería XLSX no cargada', 'danger'); return; }
        const ws = XLSXLib.utils.json_to_sheet(rows);
        const wb = XLSXLib.utils.book_new();
        XLSXLib.utils.book_append_sheet(wb, ws, 'Materias primas');
        XLSXLib.writeFile(wb, 'materias_primas.xlsx');
    },

    showMateriaForm(id) {
        const m = id ? this._materias.find(x => x.id === id) : null;
        const v = (field, isInt) => { const val = m ? (m[field] || 0) : 0; return isInt ? Math.round(val) : val; };
        
        const style = document.createElement('style');
        style.textContent = `
            .mp-form-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 10px;align-items:end}
            .mp-form-dims{display:grid;grid-template-columns:repeat(4,1fr);gap:6px 10px;align-items:end}
            .mp-form-grid>div,.mp-form-dims>div{min-width:0;margin:0}
            .mp-form-grid input,.mp-form-grid select,.mp-form-dims input,.mp-form-dims select{width:100%;box-sizing:border-box}
            .mp-form-grid label,.mp-form-dims label{font-size:10px;margin-bottom:2px;display:block;font-weight:600;color:#64748b}
            .mp-form-grid input,.mp-form-grid select,.mp-form-dims input,.mp-form-dims select{padding:10px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px}
            .mp-form-section{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px}
            @media(max-width:768px){
                .mp-form-grid{grid-template-columns:1fr}
                .mp-form-dims{grid-template-columns:1fr 1fr}
                .mp-form-section{grid-template-columns:1fr}
            }
        `;
        document.head.appendChild(style);
        
        App.showModal(`
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600">Datos básicos</div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div class="mp-form-grid">
                        <div class="form-group"><label>Codigo MP *</label><input class="form-control" id="mpCodigo" value="${m ? escAttr(m.codigo_mp) : ''}" placeholder="SKU interno"></div>
                        <div class="form-group"><label>Nombre *</label><input class="form-control" id="mpNombre" value="${m ? escAttr(m.nombre) : ''}" placeholder="Ej: Vidrio 6mm"></div>
                        <div class="form-group"><label>Espesor (mm)</label><input type="number" class="form-control" id="mpEspesor" value="${v('espesor_mm')}" min="0" step="0.5"></div>
                    </div>
                </div>
            </div>
            <div class="mp-form-section" style="margin-bottom:10px">
                <div class="m-card">
                    <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#f0fdf4;border-bottom:1px solid #bbf7d0"><span style="color:#166534">Datos Nacional</span></div>
                    <div class="m-card-body" style="padding:8px 12px">
                        <div class="mp-form-grid" style="grid-template-columns:1fr 1fr">
                            <div class="form-group"><label>Costo ($/m2)</label><input type="number" class="form-control mp-nal" id="mpCostoNal" value="${v('costo_unitario_mp', true)}" min="0" step="1"></div>
                            <div class="form-group"><label>Hojas paquete</label><input type="number" class="form-control mp-nal" id="mpHojasNal" value="${v('hojas_por_paquete_nal', true)}" min="0"></div>
                            <div class="form-group"><label>Ancho</label><input type="number" class="form-control mp-nal" id="mpAnchoNal" value="${v('ancho_nal', true)}" min="0" step="1"></div>
                            <div class="form-group"><label>Alto</label><input type="number" class="form-control mp-nal" id="mpAltoNal" value="${v('alto_nal', true)}" min="0" step="1"></div>
                        </div>
                        <div class="mp-form-grid" style="grid-template-columns:1fr;margin-top:6px">
                            <div class="form-group"><label>Paquetes por camion</label><input type="number" class="form-control mp-nal" id="mpPaqCamion" value="${v('paquetes_por_camion')}" min="0"></div>
                        </div>
                    </div>
                </div>
                <div class="m-card">
                    <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#eff6ff;border-bottom:1px solid #bfdbfe"><span style="color:#1e40af">Datos Importado</span></div>
                    <div class="m-card-body" style="padding:8px 12px">
                        <div class="mp-form-grid" style="grid-template-columns:1fr 1fr">
                            <div class="form-group"><label>Costo ($/m2)</label><input type="number" class="form-control mp-imp" id="mpCostoImp" value="${v('costo_unitario_importado', true)}" min="0" step="1"></div>
                            <div class="form-group"><label>Hojas paquete</label><input type="number" class="form-control mp-imp" id="mpHojasImp" value="${v('hojas_por_paquete_imp', true)}" min="0"></div>
                            <div class="form-group"><label>Ancho</label><input type="number" class="form-control mp-imp" id="mpAnchoImp" value="${v('ancho_imp', true)}" min="0" step="1"></div>
                            <div class="form-group"><label>Alto</label><input type="number" class="form-control mp-imp" id="mpAltoImp" value="${v('alto_imp', true)}" min="0" step="1"></div>
                        </div>
                        <div class="mp-form-grid" style="grid-template-columns:1fr;margin-top:6px">
                            <div class="form-group"><label>Paquetes por contenedor</label><input type="number" class="form-control mp-imp" id="mpPaqContenedor" value="${v('paquetes_por_contenedor')}" min="0"></div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600;background:#fefce8;border-bottom:1px solid #fde68a"><span style="color:#854d0e">Resumen (calculado)</span></div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div class="mp-form-grid" style="grid-template-columns:1fr 1fr 1fr">
                        <div class="form-group"><label>Diferencia $/m2</label><input type="text" class="form-control" id="mpDiffM2" readonly style="background:#fff;font-weight:600"></div>
                        <div class="form-group"><label>Consumo Prom. Mensual (CPM)</label><input type="number" class="form-control" id="mpCPM" value="${v('consumo_promedio_mensual', true)}" min="0" step="1" placeholder="0"></div>
                        <div class="form-group"><label>MPA (% Merma)</label><input type="number" class="form-control" id="mpMPA" value="${v('mpa')}" min="0" max="100" step="0.01" placeholder="0.00"></div>
                    </div>
                </div>
            </div>
            <div class="m-card" style="margin-bottom:10px">
                <div class="m-card-header" style="padding:6px 12px;font-size:11px;font-weight:600">Observaciones</div>
                <div class="m-card-body" style="padding:8px 12px">
                    <div class="form-group"><textarea class="form-control" id="mpObs" rows="2" placeholder="Notas adicionales...">${m ? escText(m.observacion || '') : ''}</textarea></div>
                </div>
            </div>
            <div style="padding:8px 12px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px">
                <div style="display:flex;align-items:center;gap:6px" id="mpAnalisis"></div>
            </div>
        `, { title: m ? 'Editar Materia Prima' : 'Nueva Materia Prima' });

        const calcResumen = () => {
            const cn = parseFloat(document.getElementById('mpCostoNal').value) || 0;
            const ci = parseFloat(document.getElementById('mpCostoImp').value) || 0;
            const diffM2 = (cn > 0 && ci > 0) ? ci - cn : 0;

            const fmt = (v) => '$' + Math.round(v).toLocaleString('es-CL');
            const color = (v) => v > 0 ? '#dc2626' : v < 0 ? '#16a34a' : '#64748b';

            const d1 = document.getElementById('mpDiffM2');
            d1.value = fmt(diffM2); d1.style.color = color(diffM2);

            const el = document.getElementById('mpAnalisis');
            if (cn === 0 && ci === 0) {
                el.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg><span style="color:#64748b;font-size:11px">Ingrese costos para ver análisis</span>';
            } else if (diffM2 > 0) {
                el.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg><span style="color:#166534;font-size:11px;font-weight:600">Conviene Nacional</span><span style="color:#166534;font-size:11px"> — Ahorro de ' + fmt(Math.abs(diffM2)) + '/m2</span>';
            } else if (diffM2 < 0) {
                el.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg><span style="color:#166534;font-size:11px;font-weight:600">Conviene Importado</span><span style="color:#166534;font-size:11px"> — Ahorro de ' + fmt(Math.abs(diffM2)) + '/m2</span>';
            } else {
                el.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg><span style="color:#64748b;font-size:11px">Precios iguales</span>';
            }
        };

        document.querySelectorAll('.mp-nal, .mp-imp').forEach(el => el.addEventListener('input', calcResumen));
        calcResumen();

        document.querySelector('#modalOverlay .modal-footer').innerHTML = `
            <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="App.modules.prod_config.saveMateria(${id || 0})">${m ? 'Actualizar' : 'Guardar'}</button>`;
    },

    async saveMateria(id) {
        const data = {
            codigo_mp: document.getElementById('mpCodigo').value.trim(),
            nombre: document.getElementById('mpNombre').value.trim(),
            espesor_mm: parseFloat(document.getElementById('mpEspesor').value) || 0,
            costo_unitario_mp: parseFloat(document.getElementById('mpCostoNal').value) || 0,
            costo_unitario_importado: parseFloat(document.getElementById('mpCostoImp').value) || 0,
            hojas_por_paquete_nal: parseInt(document.getElementById('mpHojasNal').value) || 0,
            ancho_nal: parseFloat(document.getElementById('mpAnchoNal').value) || 0,
            alto_nal: parseFloat(document.getElementById('mpAltoNal').value) || 0,
            paquetes_por_camion: parseInt(document.getElementById('mpPaqCamion').value) || 0,
            hojas_por_paquete_imp: parseInt(document.getElementById('mpHojasImp').value) || 0,
            ancho_imp: parseFloat(document.getElementById('mpAnchoImp').value) || 0,
            alto_imp: parseFloat(document.getElementById('mpAltoImp').value) || 0,
            paquetes_por_contenedor: parseInt(document.getElementById('mpPaqContenedor').value) || 0,
            consumo_promedio_mensual: parseInt(document.getElementById('mpCPM').value) || 0,
            observacion: document.getElementById('mpObs').value.trim(),
            mpa: parseFloat(document.getElementById('mpMPA').value) || 0
        };
        if (!data.codigo_mp || !data.nombre) { App.showAlert('Codigo y nombre requeridos', 'danger'); return; }
        try {
            const res = id === 0
                ? await fetch('/api/produccion/materias-primas', { method:'POST', headers:this._headers(), body: JSON.stringify(data) })
                : await fetch(`/api/produccion/materias-primas/${id}`, { method:'PUT', headers:this._headers(), body: JSON.stringify(data) });
            await apiJson(res); // si !res.ok lanza Error: no cerrar ni mostrar exito
        } catch(e) { App.showAlert('Error al guardar: ' + e.message, 'danger'); return; }
        App.hideModal();
        App.showAlert(id === 0 ? 'Materia prima creada' : 'Materia prima actualizada');
        this.loadMaterias();
    },

    async deleteMateria(id) {
        if (!await App.confirm('¿Eliminar esta materia prima?')) return;
        try {
            await apiJson(await fetch(`/api/produccion/materias-primas/${id}`, { method:'DELETE', headers:this._headers() }));
        } catch(e) { App.showAlert('Error al eliminar: ' + e.message, 'danger'); return; }
        App.showAlert('Materia prima eliminada');
        this.loadMaterias();
    },

    // ═══════════════════════════════════════════
    // REGLAS PROCESOS EXTRAS
    // ═══════════════════════════════════════════
    async loadReglas(token) {
        const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
        const hdrs = { 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
        const [regRes, estRes] = await Promise.all([
            fetch('/api/produccion/reglas-extras', { headers: hdrs }),
            fetch('/api/produccion/estaciones', { headers: hdrs })
        ]);
        this._reglas = await regRes.json();
        this._reglas.sort((a, b) => (a.orden_secuencia_defecto || 999) - (b.orden_secuencia_defecto || 999));
        this._estaciones = await estRes.json();
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        const container = document.getElementById('prodConfigContent');
        const total = this._reglas.length;
        const activas = this._reglas.filter(r => r.activa).length;
        container.innerHTML = `
            <div class="m-page">
                <div class="m-hero">
                    <div>
                        <h2 class="m-hero-title">Reglas Extras</h2>
                        <p class="m-hero-sub">Mapea las columnas del Excel de SAP con la estacion que se agrega cuando el valor es 1</p>
                    </div>
                </div>

                <div class="m-stats">
                    <div class="m-stat-card stat-blue">
                        <div class="m-stat-label">Total Reglas</div>
                        <div class="m-stat-value">${total}</div>
                    </div>
                    <div class="m-stat-card stat-green">
                        <div class="m-stat-label">Activas</div>
                        <div class="m-stat-value">${activas}</div>
                    </div>
                </div>

                <div class="m-actions">
                    <button class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:11px" onclick="App.modules.prod_config.showReglaForm()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo</button>
                </div>

                <div class="m-card">
                    <div class="m-table-wrap">
                        <table class="m-table">
                            <thead>
                                <tr>
                                    <th>Flag Excel</th>
                                    <th>Estacion Asignada</th>
                                    <th>Orden</th>
                                    <th>Estado</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>${this._reglas.map(r => `<tr>
                                <td><code style="background:#f1f5f9;padding:2px 8px;border-radius:4px">${escapeHtml(r.nombre_flag)}</code></td>
                                <td>${escapeHtml(r.nombre_estacion || '-')}</td>
                                <td>${r.orden_secuencia_defecto || '-'}</td>
                                <td>${r.activa ? '<span class="status-badge status-realizada">Activa</span>' : '<span class="status-badge status-vencida">Inactiva</span>'}</td>
                                <td>
                                    ${this.menuAcciones('Regla', r.id)}
                                </td>
                            </tr>`).join('')}</tbody>
                        </table>
                    </div>
                    <div class="m-cards-mobile" style="display:none;padding:12px">${this._reglas.map(r => `
                        <div class="m-card-header m-table-row">
                            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;width:100%">
                                <div style="flex:1">
                                    <div style="font-weight:700;font-size:15px;color:#0f172a;margin-bottom:4px"><code style="background:#f1f5f9;padding:2px 8px;border-radius:4px">${escapeHtml(r.nombre_flag)}</code></div>
                                    <div style="font-size:11px;color:#64748b;margin-bottom:4px">${escapeHtml(r.nombre_estacion || '-')}</div>
                                    <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                                        <span style="font-size:11px;color:#64748b">Orden: ${r.orden_secuencia_defecto || '-'}</span>
                                        ${r.activa ? '<span class="status-badge status-realizada">Activa</span>' : '<span class="status-badge status-vencida">Inactiva</span>'}
                                    </div>
                                </div>
                                <div style="display:flex;gap:4px;flex-shrink:0">
                                    ${this.menuAcciones('Regla', r.id)}
                                </div>
                            </div>
                        </div>
                    `).join('')}</div>
                </div>
            </div>`;
    },

    showReglaForm(id) {
        const r = id ? this._reglas.find(x => x.id === id) : null;
        App.showModal(`
            <div class="form-group"><label>Nombre Flag Excel *</label><input class="form-control" id="regFlag" value="${r ? escAttr(r.nombre_flag) : ''}" placeholder="Ej: radio, pulido, mecanizado..."><small style="color:var(--text-light)">Nombre exacto de la columna en el Excel (sin espacios, minusculas)</small></div>
            <div class="form-group"><label>Estacion a Asignar *</label>
                <select class="form-control" id="regEstacion">
                    <option value="">Seleccionar...</option>
                    ${this._estaciones.filter(e => e.activa).map(e => `<option value="${e.id}" ${r && r.estacion_id === e.id ? 'selected' : ''}>${e.orden_secuencia_defecto}. ${escText(e.nombre_estacion)}</option>`).join('')}
                </select>
            </div>
            <div class="form-group"><label><input type="checkbox" id="regActiva" ${!r || r.activa ? 'checked' : ''}> Activa</label></div>
        `, { title: r ? 'Editar Regla' : 'Nueva regla' });
        document.querySelector('#modalOverlay .modal-footer').innerHTML = `
            <button class="btn btn-outline" onclick="App.hideModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="App.modules.prod_config.saveRegla(${id || 0})">${r ? 'Actualizar' : 'Guardar'}</button>`;
    },

    async saveRegla(id) {
        const data = {
            nombre_flag: document.getElementById('regFlag').value.trim().toLowerCase(),
            estacion_id: parseInt(document.getElementById('regEstacion').value),
            activa: document.getElementById('regActiva').checked
        };
        if (!data.nombre_flag || !data.estacion_id) { App.showAlert('Flag y estacion requeridos', 'danger'); return; }
        try {
            const res = id === 0
                ? await fetch('/api/produccion/reglas-extras', { method:'POST', headers:this._headers(), body: JSON.stringify(data) })
                : await fetch(`/api/produccion/reglas-extras/${id}`, { method:'PUT', headers:this._headers(), body: JSON.stringify(data) });
            await apiJson(res); // si !res.ok lanza Error: no cerrar ni mostrar exito
        } catch(e) { App.showAlert('Error al guardar: ' + e.message, 'danger'); return; }
        App.hideModal();
        App.showAlert(id === 0 ? 'Regla creada' : 'Regla actualizada');
        this.loadReglas();
    },

    async deleteRegla(id) {
        if (!await App.confirm('¿Eliminar esta regla?')) return;
        try {
            await apiJson(await fetch(`/api/produccion/reglas-extras/${id}`, { method:'DELETE', headers:this._headers() }));
        } catch(e) { App.showAlert('Error al eliminar: ' + e.message, 'danger'); return; }
        App.showAlert('Regla eliminada');
        this.loadReglas();
    },

    // ═══════════════════════════════════════════
    // CALENDARIO DE PRODUCCION
    // ═══════════════════════════════════════════

    async loadCalendario(token) {
        const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
        const hdrs = { 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
        const res = await fetch('/api/produccion/calendario', { headers: hdrs });
        this._calendario = await res.json();
        if (token != null && token !== this._tabToken) return; // respuesta de un tab viejo: descartar
        this.renderCalendario();
    },

    renderCalendario() {
        const container = document.getElementById('prodConfigContent');
        const year = this._calYear;
        const month = this._calMonth;
        const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const noLabSet = new Set();
        for (const c of this._calendario) {
            if (!c.es_laboral) noLabSet.add(c.fecha.substring(0, 10));
        }
        const startOffset = firstDay === 0 ? 6 : firstDay - 1;
        let countNoLab = 0;
        for (let d = 1; d <= daysInMonth; d++) {
            const fs = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
            if (noLabSet.has(fs)) countNoLab++;
        }
        let html = `
            <div class="m-page">
                <div class="m-hero">
                    <div>
                        <h2 class="m-hero-title">Calendario de Produccion</h2>
                        <p class="m-hero-sub">Gestiona los dias laborales y no laborales del mes</p>
                    </div>
                </div>

                <div class="m-stats">
                    <div class="m-stat-card stat-blue">
                        <div class="m-stat-label">Mes Actual</div>
                        <div class="m-stat-value" style="font-size:13px">${monthNames[month]} ${year}</div>
                    </div>
                    <div class="m-stat-card stat-red">
                        <div class="m-stat-label">Dias Bloqueados</div>
                        <div class="m-stat-value">${countNoLab}</div>
                    </div>
                </div>

                <div class="m-actions">
                    <div style="display:flex;gap:8px;align-items:center">
                        <button class="btn btn-sm btn-outline" onclick="App.modules.prod_config.calCambiar(-1)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg></button>
                        <strong style="font-size:15px">${monthNames[month]} ${year}</strong>
                        <button class="btn btn-sm btn-outline" onclick="App.modules.prod_config.calCambiar(1)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg></button>
                    </div>
                </div>

                <div class="m-card">
                    <div class="m-card-body" style="padding:12px">
                        <div style="display:flex;gap:16px;margin-bottom:12px;font-size:11px;color:var(--text-light)">
                            <span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:#dcfce7;vertical-align:middle"></span> Laboral</span>
                            <span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:#fee2e2;vertical-align:middle"></span> No Laboral</span>
                        </div>
                        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center">
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Lun</div>
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Mar</div>
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Mie</div>
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Jue</div>
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Vie</div>
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Sab</div>
                            <div style="font-weight:600;font-size:11px;padding:6px;color:var(--text-light)">Dom</div>`;
        for (let i = 0; i < startOffset; i++) html += '<div></div>';
        for (let d = 1; d <= daysInMonth; d++) {
            const fs = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
            const esNoLaboral = noLabSet.has(fs);
            const calEntry = this._calendario.find(c => c.fecha && c.fecha.substring(0, 10) === fs);
            const motivo = calEntry ? calEntry.motivo : '';
            const bgColor = esNoLaboral ? '#fee2e2' : '#dcfce7';
            const borderColor = esNoLaboral ? '#ef4444' : '#22c55e';
            const textColor = esNoLaboral ? '#991b1b' : '#166534';
            const title = esNoLaboral ? (motivo || 'No laboral') : 'Laboral';
            html += `<div onclick="App.modules.prod_config.toggleDia('${fs}')" title="${escAttr(title)}" style="cursor:pointer;padding:8px 4px;border-radius:8px;border:1px solid ${borderColor};background:${bgColor};color:${textColor};font-weight:600;font-size:13px;transition:all .15s" onmouseover="this.style.transform='scale(1.08)'" onmouseout="this.style.transform='scale(1)'">${d}</div>`;
        }
        html += `</div></div></div></div>`;
        container.innerHTML = html;
    },

    calCambiar(dir) {
        this._calMonth += dir;
        if (this._calMonth > 11) { this._calMonth = 0; this._calYear++; }
        if (this._calMonth < 0) { this._calMonth = 11; this._calYear--; }
        this.renderCalendario();
    },

    async toggleDia(fecha) {
        const entry = this._calendario.find(c => c.fecha && c.fecha.substring(0, 10) === fecha);
        const actualEsLaboral = entry ? entry.es_laboral : true;
        try {
            const res = await fetch('/api/produccion/calendario', {
                method: 'POST',
                headers: this._headers(),
                body: JSON.stringify({ fecha: fecha, es_laboral: !actualEsLaboral, motivo: '' })
            });
            if (!res.ok) { const err = await res.json(); App.showAlert('Error: ' + (err.error || res.status), 'danger'); return; }
            await this.loadCalendario();
        } catch(e) { App.showAlert('Error de conexion: ' + e.message, 'danger'); }
    }
});
