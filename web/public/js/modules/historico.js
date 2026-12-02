// ============================================================
// HISTÓRICO · Producción, entregas y mermas desde 2021
// Une el historico migrado de Access con lo registrado en el sistema:
// una sola verdad para analizar la operacion completa.
// ============================================================
App.registerModule('historico', {
    _tab: 'produccion',
    _por: 'anio',
    _desde: '',
    _hasta: '',
    _datos: { produccion: [], entregas: [], mermas: [] },

    async render() {
        const el = document.getElementById('page-historico');
        if (!el) return;
        el.innerHTML = this._estilos() + `
            <div class="hi-hero">
                <div>
                    <h2>Histórico · Producción y Entregas</h2>
                    <p>Historia completa desde 2021 · producción por estación, entregas a bodega y mermas</p>
                </div>
                <div class="hi-hero-actions">
                    <label class="hi-lbl">Desde</label>
                    <input type="date" id="hiDesde" value="${this._desde}" class="hi-input">
                    <label class="hi-lbl">Hasta</label>
                    <input type="date" id="hiHasta" value="${this._hasta}" class="hi-input">
                    <select id="hiPor" class="hi-input">
                        <option value="anio" ${this._por === 'anio' ? 'selected' : ''}>Por año</option>
                        <option value="mes" ${this._por === 'mes' ? 'selected' : ''}>Por mes</option>
                    </select>
                    <button class="hi-btn primary" onclick="App.modules.historico.cargar()">Actualizar</button>
                </div>
            </div>
            <div class="hi-tabs">
                <button class="hi-tab ${this._tab === 'produccion' ? 'active' : ''}" onclick="App.modules.historico.tab('produccion')">⚙ Producción por estación</button>
                <button class="hi-tab ${this._tab === 'entregas' ? 'active' : ''}" onclick="App.modules.historico.tab('entregas')">📦 Entregas a bodega</button>
                <button class="hi-tab ${this._tab === 'mermas' ? 'active' : ''}" onclick="App.modules.historico.tab('mermas')">⚠ Mermas y reposiciones</button>
            </div>
            <div id="hiBody"><div class="hi-loading">Cargando histórico...</div></div>`;
        await this.cargar();
    },

    tab(t) {
        this._tab = t;
        document.querySelectorAll('.hi-tab').forEach((b, i) => {
            b.classList.toggle('active', ['produccion', 'entregas', 'mermas'][i] === t);
        });
        this._pintar();
    },

    async cargar() {
        this._desde = (document.getElementById('hiDesde') || {}).value || '';
        this._hasta = (document.getElementById('hiHasta') || {}).value || '';
        this._por = (document.getElementById('hiPor') || {}).value || 'anio';
        const q = `desde=${this._desde}&hasta=${this._hasta}&por=${this._por}`;
        try {
            const [p, e, m] = await Promise.all([
                fetch('/api/historico/produccion?' + q).then(r => r.json()),
                fetch('/api/historico/entregas?' + q).then(r => r.json()),
                fetch('/api/historico/mermas?' + q).then(r => r.json())
            ]);
            this._datos = { produccion: p, entregas: e, mermas: m };
            this._pintar();
        } catch (err) {
            document.getElementById('hiBody').innerHTML = '<div class="hi-loading" style="color:#dc2626">Error al cargar: ' + escText(err.message) + '</div>';
        }
    },

    _pintar() {
        const body = document.getElementById('hiBody');
        if (!body) return;
        if (this._tab === 'produccion') body.innerHTML = this._pintarProduccion();
        else if (this._tab === 'entregas') body.innerHTML = this._pintarEntregas();
        else body.innerHTML = this._pintarMermas();
    },

    // ===== Producción: estaciones × periodos =====
    _pintarProduccion() {
        const rows = this._datos.produccion || [];
        if (!rows.length) return '<div class="hi-loading">Sin datos en el rango seleccionado</div>';
        const periodos = [...new Set(rows.map(r => r.periodo))].sort();
        const estMap = {};
        for (const r of rows) {
            const k = r.estacion || 'Sin estación';
            if (!estMap[k]) estMap[k] = { total: 0, per: {} };
            estMap[k].per[r.periodo] = (estMap[k].per[r.periodo] || 0) + Number(r.unidades || 0);
            estMap[k].total += Number(r.unidades || 0);
        }
        const ests = Object.keys(estMap).sort((a, b) => estMap[b].total - estMap[a].total);
        const totPer = periodos.map(p => ests.reduce((s, e) => s + (estMap[e].per[p] || 0), 0));
        const granTotal = ests.reduce((s, e) => s + estMap[e].total, 0);
        return `
            <div class="hi-card">
                <div class="hi-card-head"><span class="hi-chip blue">Unidades producidas</span><span class="hi-sub">${ests.length} estaciones · ${periodos.length} periodos · <b>${this._fmt(granTotal)}</b> und en total</span></div>
                <div class="hi-table-wrap"><table class="hi-table">
                    <thead><tr><th class="sticky">Estación</th>${periodos.map(p => `<th>${p}</th>`).join('')}<th class="tot">Total</th></tr></thead>
                    <tbody>
                        ${ests.map(e => `<tr><td class="sticky name">${escText(e)}</td>${periodos.map(p => {
                            const v = estMap[e].per[p] || 0;
                            return `<td class="${v ? '' : 'dim'}">${v ? this._fmt(v) : '·'}</td>`;
                        }).join('')}<td class="tot"><b>${this._fmt(estMap[e].total)}</b></td></tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td>${totPer.map(v => `<td><b>${this._fmt(v)}</b></td>`).join('')}<td class="tot"><b>${this._fmt(granTotal)}</b></td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    // ===== Entregas: periodos =====
    _pintarEntregas() {
        const rows = this._datos.entregas || [];
        if (!rows.length) return '<div class="hi-loading">Sin datos en el rango seleccionado</div>';
        const total = rows.reduce((s, r) => s + Number(r.unidades || 0), 0);
        const partes = rows.reduce((s, r) => s + Number(r.registros || 0), 0);
        return `
            <div class="hi-card">
                <div class="hi-card-head"><span class="hi-chip green">Producto terminado entregado a bodega</span><span class="hi-sub">${rows.length} periodos · <b>${this._fmt(total)}</b> und · ${this._fmt(partes)} partes</span></div>
                <div class="hi-table-wrap"><table class="hi-table">
                    <thead><tr><th>Periodo</th><th>Unidades</th><th>Partes</th><th class="tot">Promedio / parte</th></tr></thead>
                    <tbody>
                        ${rows.map(r => `<tr>
                            <td class="name">${escText(r.periodo)}</td>
                            <td><b>${this._fmt(r.unidades)}</b></td>
                            <td class="dim">${this._fmt(r.registros)}</td>
                            <td class="tot">${r.registros > 0 ? this._fmt(Math.round(Number(r.unidades) / Number(r.registros))) : '·'}</td>
                        </tr>`).join('')}
                        <tr class="total-row"><td>Total</td><td><b>${this._fmt(total)}</b></td><td>${this._fmt(partes)}</td><td class="tot">${partes > 0 ? this._fmt(Math.round(total / partes)) : '·'}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    // ===== Mermas: causas × periodos =====
    _pintarMermas() {
        const rows = this._datos.mermas || [];
        if (!rows.length) return '<div class="hi-loading">Sin datos en el rango seleccionado</div>';
        const periodos = [...new Set(rows.map(r => r.periodo))].sort();
        const causaMap = {};
        for (const r of rows) {
            const k = r.causa || 'Sin causa';
            if (!causaMap[k]) causaMap[k] = { total: 0, m2: 0, per: {} };
            causaMap[k].per[r.periodo] = (causaMap[k].per[r.periodo] || 0) + Number(r.cantidad || 0);
            causaMap[k].total += Number(r.cantidad || 0);
            causaMap[k].m2 += Number(r.m2 || 0);
        }
        const causas = Object.keys(causaMap).sort((a, b) => causaMap[b].total - causaMap[a].total);
        const totPer = periodos.map(p => causas.reduce((s, c) => s + (causaMap[c].per[p] || 0), 0));
        const granTotal = causas.reduce((s, c) => s + causaMap[c].total, 0);
        const granM2 = causas.reduce((s, c) => s + causaMap[c].m2, 0);
        return `
            <div class="hi-card">
                <div class="hi-card-head"><span class="hi-chip red">Mermas y reposiciones internas</span><span class="hi-sub">${causas.length} causas · <b>${this._fmt(granTotal)}</b> piezas · ${this._fmt(Math.round(granM2))} m²</span></div>
                <div class="hi-table-wrap"><table class="hi-table">
                    <thead><tr><th class="sticky">Causa</th>${periodos.map(p => `<th>${p}</th>`).join('')}<th class="tot">Total</th><th class="tot">m²</th></tr></thead>
                    <tbody>
                        ${causas.map(c => `<tr><td class="sticky name">${escText(c)}</td>${periodos.map(p => {
                            const v = causaMap[c].per[p] || 0;
                            return `<td class="${v ? '' : 'dim'}">${v ? this._fmt(v) : '·'}</td>`;
                        }).join('')}<td class="tot"><b>${this._fmt(causaMap[c].total)}</b></td><td class="tot dim">${this._fmt(Math.round(causaMap[c].m2))}</td></tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td>${totPer.map(v => `<td><b>${this._fmt(v)}</b></td>`).join('')}<td class="tot"><b>${this._fmt(granTotal)}</b></td><td class="tot">${this._fmt(Math.round(granM2))}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    _fmt(n) { return Number(n || 0).toLocaleString('es-CL'); },

    _estilos() {
        return `<style>
            .hi-hero{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;border-radius:14px;padding:18px 22px;margin-bottom:14px}
            .hi-hero h2{font-size:19px;font-weight:800;margin:0}
            .hi-hero p{font-size:12px;color:#94a3b8;margin:4px 0 0}
            .hi-hero-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
            .hi-lbl{font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.5px}
            .hi-input{padding:8px 10px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:12px}
            .hi-btn{padding:8px 16px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #334155;background:#1e293b;color:#e2e8f0}
            .hi-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
            .hi-tabs{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
            .hi-tab{padding:9px 16px;border-radius:10px;border:1px solid #e2e8f0;background:#fff;font-size:12px;font-weight:700;color:#64748b;cursor:pointer}
            .hi-tab.active{background:#0f172a;color:#fff;border-color:#0f172a}
            .hi-loading{padding:30px;text-align:center;color:#64748b;font-size:13px}
            .hi-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden}
            .hi-card-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:13px 16px;border-bottom:1px solid #f1f5f9}
            .hi-chip{font-size:10px;font-weight:800;padding:4px 11px;border-radius:12px;letter-spacing:.4px;text-transform:uppercase}
            .hi-chip.blue{background:#e0e7ff;color:#3730a3}
            .hi-chip.green{background:#dcfce7;color:#15803d}
            .hi-chip.red{background:#fee2e2;color:#b91c1c}
            .hi-sub{font-size:11.5px;color:#64748b}
            .hi-table-wrap{overflow-x:auto;max-height:70vh;overflow-y:auto}
            .hi-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
            .hi-table th{position:sticky;top:0;background:#f8fafc;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;padding:10px 12px;text-align:right;border-bottom:2px solid #e2e8f0;white-space:nowrap;z-index:2}
            .hi-table th.sticky{left:0;text-align:left;z-index:3}
            .hi-table td{padding:8px 12px;font-size:12.5px;text-align:right;border-bottom:1px solid #f1f5f9;white-space:nowrap}
            .hi-table td.sticky{position:sticky;left:0;background:#fff;text-align:left}
            .hi-table td.name{font-weight:700;color:#0f172a}
            .hi-table td.dim{color:#cbd5e1}
            .hi-table td.tot,.hi-table th.tot{background:#f8fafc;font-weight:800}
            .hi-table tr:hover td{background:#f8fafc}
            .hi-table tr.total-row td{background:#0f172a;color:#fff;font-weight:800;border:none}
            .hi-table tr.total-row td.sticky{background:#0f172a}
        </style>`;
    }
});
