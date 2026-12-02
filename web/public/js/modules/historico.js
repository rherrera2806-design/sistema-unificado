// ============================================================
// HISTORICO · Dashboard estilo Power BI
// KPIs, filtros (ano/mes/cliente/familia/grupo/vendedor/entrega),
// toneladas fabricadas por mes, tabla de familias con las 4 unidades
// fundamentales (Un, M2, Tons, ml), kilos por vendedor, tipo de entrega
// y distribucion por grupo.
// ============================================================
App.registerModule('historico', {
    _filas: [],
    _dias: 0,
    _meses: 0,
    _f: { desde: '2021-01-01', hasta: '', cliente: '', familia: '', grupo: '', vendedor: '', entrega: '' },
    _anios: [],
    _mesSel: [],
    _metrica: 'kilos',
    _listas: { clientes: [], familias: [], grupos: [], vendedores: [], entregas: [] },
    _coloresGrupo: {},
    // Paleta fallback = mismos colores de Configuracion > Grupos
    _colores: {
        'Arquitectura': '#22c55e', 'Carroceros': '#67e8f9', 'Carrocería': '#67e8f9',
        'Laminado': '#1e293b', 'Laminado VM': '#f97316', 'Termopanel': '#1e3a8a',
        'Termo Triple': '#0ea5e9', 'Servicios': '#fde047', 'Dvh': '#1e3a8a',
        'Sin grupo': '#cbd5e1', 'Otro': '#cbd5e1'
    },

    async render() {
        const el = document.getElementById('page-historico');
        if (!el) return;
        el.innerHTML = this._estilos() + `
            <div class="hb-hero">
                <div>
                    <h2>Power BI · KPI Fabricado</h2>
                    <p>Partes de entrega de producto terminado a bodega · las 4 unidades fundamentales: und · kg · m² · ml</p>
                </div>
                <div class="hb-fecha-range">
                    <input type="date" id="hbDesde" value="${this._f.desde}" class="hb-input">
                    <span class="hb-range-sep">→</span>
                    <input type="date" id="hbHasta" value="${this._f.hasta}" class="hb-input">
                    <button class="hb-btn primary" onclick="App.modules.historico.cargar()">Actualizar</button>
                    <button class="hb-btn" onclick="App.modules.historico.limpiar()">Anular toda la selección</button>
                </div>
            </div>
            <div class="hb-tabs">
                <button class="hb-tab active">📊 KPI Fabricado</button>
            </div>
            <div class="hb-filtros">
                <div class="hb-frow"><span class="hb-flbl">Año</span><div id="hbAnios" class="hb-chips"></div></div>
                <div class="hb-frow"><span class="hb-flbl">Mes</span><div id="hbMeses" class="hb-chips"></div></div>
                <div class="hb-frow selects">
                    <select id="hbCliente" class="hb-select"><option value="">Cliente</option></select>
                    <select id="hbFamilia" class="hb-select"><option value="">Familia</option></select>
                    <select id="hbGrupo" class="hb-select"><option value="">Grupo</option></select>
                    <select id="hbVendedor" class="hb-select"><option value="">Vendedor</option></select>
                    <select id="hbEntrega" class="hb-select"><option value="">Tipo entrega</option></select>
                </div>
            </div>
            <div id="hbBody"><div class="hb-loading">Cargando histórico...</div></div>`;
        await this.cargar();
    },

    limpiar() {
        this._f = { desde: this._f.desde, hasta: this._f.hasta, cliente: '', familia: '', grupo: '', vendedor: '', entrega: '' };
        this._anios = [];
        this._mesSel = [];
        this.render();
    },

    async cargar() {
        this._f.desde = (document.getElementById('hbDesde') || {}).value || '';
        this._f.hasta = (document.getElementById('hbHasta') || {}).value || '';
        const q = new URLSearchParams({
            desde: this._f.desde, hasta: this._f.hasta,
            cliente: this._f.cliente, familia: this._f.familia, grupo: this._f.grupo,
            vendedor: this._f.vendedor, entrega: this._f.entrega
        }).toString();
        try {
            const [datos, listas] = await Promise.all([
                fetch('/api/historico/dashboard?' + q).then(r => r.json()),
                this._canon ? Promise.resolve(null) : fetch('/api/historico/filtros').then(r => r.json())
            ]);
            if (listas && listas.items) {
                // UNIFICAR valores que solo difieren en mayusculas/espacios:
                // "CARLA ZUÑIGA", "Carla Zuñiga" y "CaROLINA JARA"/"Carolina Jara"
                // son lo mismo - la etiqueta visible es la variante mas frecuente.
                const campos = ['cliente', 'familia', 'grupo', 'vendedor', 'entrega'];
                const canon = {};
                for (const c of campos) canon[c] = {};
                for (const it of listas.items) {
                    const crudo = String(it.valor || '').trim();
                    const k = crudo.toLowerCase();
                    const prev = canon[it.campo] && canon[it.campo][k];
                    if (!prev || Number(it.n) > Number(prev.n)) canon[it.campo][k] = { etiqueta: crudo, n: Number(it.n) };
                }
                this._canon = canon;
                const lista = {};
                for (const c of campos) lista[c] = Object.values(canon[c]).map(x => x.etiqueta).filter(Boolean).sort();
                this._listas = lista;
            }
            const norm = (campo, v) => {
                const k = String(v || '').trim().toLowerCase();
                return (this._canon && this._canon[campo] && this._canon[campo][k]) ? this._canon[campo][k].etiqueta : v;
            };
            this._filas = (datos.filas || []).map(f => Object.assign({}, f, {
                cliente: norm('cliente', f.cliente), familia: norm('familia', f.familia),
                grupo: norm('grupo', f.grupo), vendedor: norm('vendedor', f.vendedor),
                entrega: norm('entrega', f.entrega)
            }));
            this._diasPorMes = datos.dias_por_mes || [];
            this._porMP = datos.por_mp || [];
            this._coloresGrupo = {};
            for (const k of Object.keys(datos.colores || {})) this._coloresGrupo[k.trim().toLowerCase()] = datos.colores[k];
            this._pintarFiltros();
            this._pintar();
        } catch (err) {
            document.getElementById('hbBody').innerHTML = '<div class="hb-loading" style="color:#dc2626">Error: ' + escText(err.message) + '</div>';
        }
    },

    // ---------- Filtros ----------
    _pintarFiltros() {
        const anios = [...new Set(this._filas.map(f => f.mes ? f.mes.slice(0, 4) : ''))].filter(Boolean).sort();
        const cont = document.getElementById('hbAnios');
        if (cont) cont.innerHTML = anios.map(a => `<button class="hb-chip ${this._anios.includes(a) ? 'on' : ''}" onclick="App.modules.historico.toggleAnio('${a}')">${a}</button>`).join('');
        const mcont = document.getElementById('hbMeses');
        const nombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        if (mcont) mcont.innerHTML = nombres.map((n, i) => `<button class="hb-chip ${this._mesSel.includes(i + 1) ? 'on' : ''}" onclick="App.modules.historico.toggleMes(${i + 1})">${n}</button>`).join('');
        const setOpts = (id, lista, sel) => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '<option value="">' + el.options[0].text + '</option>' + (lista || []).map(v => `<option value="${escText(v)}" ${sel === v ? 'selected' : ''}>${escText(v)}</option>`).join('');
        };
        setOpts('hbCliente', this._listas.cliente, this._f.cliente);
        setOpts('hbFamilia', this._listas.familia, this._f.familia);
        setOpts('hbGrupo', this._listas.grupo, this._f.grupo);
        setOpts('hbVendedor', this._listas.vendedor, this._f.vendedor);
        setOpts('hbEntrega', this._listas.entrega, this._f.entrega);
        ['hbCliente:cliente', 'hbFamilia:familia', 'hbGrupo:grupo', 'hbVendedor:vendedor', 'hbEntrega:entrega'].forEach(par => {
            const [id, campo] = par.split(':');
            const el = document.getElementById(id);
            if (el) el.onchange = () => { this._f[campo] = el.value; this._pintar(); };
        });
    },
    toggleAnio(a) {
        const i = this._anios.indexOf(a);
        if (i >= 0) this._anios.splice(i, 1); else this._anios.push(a);
        this._pintarFiltros();
        this._pintar();
    },
    toggleMes(m) {
        const i = this._mesSel.indexOf(m);
        if (i >= 0) this._mesSel.splice(i, 1); else this._mesSel.push(m);
        this._pintarFiltros();
        this._pintar();
    },
    setMetrica(m) { this._metrica = m; this._pintar(); },

    // ---------- Datos filtrados (chips año/mes en JS) ----------
    _filtradas() {
        return this._filas.filter(f => {
            const anio = (f.mes || '').slice(0, 4);
            const mes = Number((f.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            return true;
        });
    },

    // Dias CON entrega de los meses filtrados (los chips de ano/mes aplican)
    _diasFiltrados() {
        let d = 0;
        for (const r of (this._diasPorMes || [])) {
            const anio = (r.mes || '').slice(0, 4);
            const mes = Number((r.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) continue;
            if (this._mesSel.length && !this._mesSel.includes(mes)) continue;
            d += Number(r.dias || 0);
        }
        return d;
    },

    _pintar() {
        const body = document.getElementById('hbBody');
        if (!body) return;
        const filas = this._filtradas();
        if (!filas.length) { body.innerHTML = '<div class="hb-loading">Sin datos con los filtros seleccionados</div>'; return; }

        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0 };
        for (const f of filas) {
            tot.unidades += Number(f.unidades || 0);
            tot.kilos += Number(f.kilos || 0);
            tot.m2 += Number(f.m2 || 0);
            tot.ml += Number(f.ml || 0);
        }
        const meses = new Set(filas.map(f => f.mes)).size || 1;
        const dias = this._diasFiltrados();
        const tons = tot.kilos / 1000;
        // Comparacion anual (como el Power BI): anio mas reciente del filtro vs
        // el anterior - se calcula SIN los chips de mes para que cuadre siempre
        const anioSel = this._anios.length
            ? [...this._anios].sort().slice(-1)[0]
            : (this._filas.map(f => (f.mes || '').slice(0, 4)).sort().slice(-1)[0] || '');
        const porAnio = {};
        for (const f of this._filas) {
            const a = (f.mes || '').slice(0, 4);
            porAnio[a] = (porAnio[a] || 0) + Number(f.kilos || 0) / 1000;
        }
        const tonsAnio = porAnio[anioSel] || 0;
        const tonsPrev = porAnio[String(Number(anioSel) - 1)] || 0;
        const varPct = tonsPrev > 0 ? ((tonsAnio - tonsPrev) / tonsPrev) * 100 : null;

        body.innerHTML = `
            <div class="hb-grid">
                <div class="hb-kpis">
                    ${this._kpi('📊', 'Tons. promedio mes', this._num(tons / meses, 1))}
                    <div class="hb-kpi"><div class="hb-kpi-icon">🏭</div><div>
                        <div class="hb-kpi-lbl">Tons. ${escText(anioSel)}</div>
                        <div class="hb-kpi-val">${this._num(tonsAnio, 1)}${varPct != null ? ' <span class="hb-var ' + (varPct >= 0 ? 'up' : 'down') + '">' + this._num(Math.abs(varPct), 1) + '% ' + (varPct >= 0 ? '↑' : '↓') + '</span>' : ''}</div>
                        ${tonsPrev ? '<div class="hb-kpi-sub">Tons. año pasado: ' + this._num(tonsPrev, 1) + '</div>' : ''}
                    </div></div>
                    ${this._kpi('📦', 'Un promedio mes', this._num(tot.unidades / meses, 0))}
                    ${this._kpi('🧱', 'Media M² mes', this._num(tot.m2 / meses, 0))}
                    ${this._kpi('⚖', 'Tons. por día', this._num(tons / (this._dias || 1), 2))}
                    ${this._kpi('📅', 'Cant. de días', this._num(this._dias, 0))}
                </div>
                <div class="hb-main">
                    ${this._graficoMeses(filas)}
                    <div class="hb-bottom">
                        ${this._tablaFamilias(filas)}
                        <div class="hb-col">
                            ${this._barrasVendedor(filas)}
                            ${this._barrasEntrega(filas)}
                        </div>
                        <div class="hb-col">
                            ${this._pieGrupos(filas)}
                            ${this._tablaMP()}
                        </div>
                    </div>
                </div>
            </div>`;
    },

    _kpi(icon, lbl, val) {
        return `<div class="hb-kpi"><div class="hb-kpi-icon">${icon}</div><div><div class="hb-kpi-lbl">${lbl}</div><div class="hb-kpi-val">${val}</div></div></div>`;
    },

    // ---------- Gráfico de barras apiladas por mes × grupo ----------
    _graficoMeses(filas) {
        const metrica = this._metrica;
        const etiquetas = { kilos: 'TONELADAS FABRICADAS POR MES', unidades: 'UNIDADES FABRICADAS POR MES', m2: 'M² FABRICADOS POR MES', ml: 'METROS LINEALES FABRICADOS POR MES' };
        const unidadFmt = { kilos: ' t', unidades: ' und', m2: ' m²', ml: ' ml' };
        const porMes = {};
        const gruposSet = new Set();
        for (const f of filas) {
            const v = metrica === 'kilos' ? Number(f.kilos || 0) / 1000 : Number(f[metrica] || 0);
            porMes[f.mes] = porMes[f.mes] || { total: 0, porGrupo: {} };
            porMes[f.mes].porGrupo[f.grupo] = (porMes[f.mes].porGrupo[f.grupo] || 0) + v;
            porMes[f.mes].total += v;
            gruposSet.add(f.grupo);
        }
        const meses = Object.keys(porMes).sort();
        const max = Math.max(...meses.map(m => porMes[m].total), 1);
        const grupos = [...gruposSet].sort((a, b) => {
            const sa = meses.reduce((s, m) => s + (porMes[m].porGrupo[a] || 0), 0);
            const sb = meses.reduce((s, m) => s + (porMes[m].porGrupo[b] || 0), 0);
            return sb - sa;
        });
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">${etiquetas[metrica]}</span>
                    <div class="hb-chips">${['kilos', 'unidades', 'm2', 'ml'].map(m => `<button class="hb-chip ${metrica === m ? 'on' : ''}" onclick="App.modules.historico.setMetrica('${m}')">${m === 'kilos' ? 'Tons' : m === 'unidades' ? 'Un' : m === 'm2' ? 'M²' : 'ml'}</button>`).join('')}</div>
                </div>
                <div class="hb-chart">
                    <div class="hb-bars">
                        ${meses.map(m => {
                            const d = porMes[m];
                            return `<div class="hb-bar-col">
                                <div class="hb-bar-total">${this._num(d.total, d.total >= 100 ? 0 : 1)}</div>
                                <div class="hb-bar" style="height:${Math.max((d.total / max) * 100, 2)}%">
                                    ${grupos.map(g => {
                                        const v = d.porGrupo[g] || 0;
                                        if (!v) return '';
                                        return `<div class="hb-seg" style="flex:${v};background:${this._col(g)}" title="${escText(g)}: ${this._num(v, 1)}${unidadFmt[metrica]}"></div>`;
                                    }).join('')}
                                </div>
                                <div class="hb-bar-lbl">${m.slice(5)}/${m.slice(2, 4)}</div>
                            </div>`;
                        }).join('')}
                    </div>
                    <div class="hb-legend">${grupos.map(g => `<span class="hb-leg"><i style="background:${this._col(g)}"></i>${escText(g)}</span>`).join('')}</div>
                </div>
            </div>`;
    },

    // ---------- Tabla familias con las 4 unidades ----------
    _tablaFamilias(filas) {
        const mapa = {};
        for (const f of filas) {
            const k = f.familia || 'Sin familia';
            if (!mapa[k]) mapa[k] = { unidades: 0, kilos: 0, m2: 0, ml: 0 };
            mapa[k].unidades += Number(f.unidades || 0);
            mapa[k].kilos += Number(f.kilos || 0);
            mapa[k].m2 += Number(f.m2 || 0);
            mapa[k].ml += Number(f.ml || 0);
        }
        const fams = Object.keys(mapa).sort((a, b) => mapa[b].kilos - mapa[a].kilos);
        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0 };
        Object.values(mapa).forEach(v => { tot.unidades += v.unidades; tot.kilos += v.kilos; tot.m2 += v.m2; tot.ml += v.ml; });
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Familia · las 4 unidades</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Familia</th><th>Un</th><th>M²</th><th>Tons</th><th>ml</th></tr></thead>
                    <tbody>
                        ${fams.map(f => `<tr>
                            <td class="sticky name">${escText(f)}</td>
                            <td>${this._num(mapa[f].unidades, 0)}</td>
                            <td>${this._num(mapa[f].m2, 0)}</td>
                            <td><b>${this._num(mapa[f].kilos / 1000, 1)}</b></td>
                            <td>${this._num(mapa[f].ml, 0)}</td>
                        </tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td>
                            <td>${this._num(tot.unidades, 0)}</td><td>${this._num(tot.m2, 0)}</td>
                            <td>${this._num(tot.kilos / 1000, 1)}</td><td>${this._num(tot.ml, 0)}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    // ---------- Kilos por vendedor ----------
    _barrasVendedor(filas) {
        const mapa = {};
        for (const f of filas) {
            const k = f.vendedor || 'Sin vendedor';
            mapa[k] = (mapa[k] || 0) + Number(f.kilos || 0);
        }
        const lista = Object.entries(mapa).sort((a, b) => b[1] - a[1]).slice(0, 12);
        const max = lista.length ? lista[0][1] : 1;
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Kilos por Vendedor</span></div>
                <div class="hb-hbars">
                    ${lista.map(([k, v]) => `
                        <div class="hb-hbar-row">
                            <div class="hb-hbar-lbl" title="${escText(k)}">${escText(k)}</div>
                            <div class="hb-hbar-track"><div class="hb-hbar-fill" style="width:${Math.max((v / max) * 100, 2)}%"></div></div>
                            <div class="hb-hbar-val">${this._num(v / 1000, 1)} t</div>
                        </div>`).join('')}
                </div>
            </div>`;
    },

    // ---------- Tons por tipo de entrega ----------
    _barrasEntrega(filas) {
        const mapa = {};
        for (const f of filas) {
            const k = f.entrega || 'Sin dato';
            mapa[k] = (mapa[k] || 0) + Number(f.kilos || 0);
        }
        const lista = Object.entries(mapa).sort((a, b) => b[1] - a[1]);
        const max = lista.length ? lista[0][1] : 1;
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Tons. por tipo de entrega</span></div>
                <div class="hb-hbars">
                    ${lista.map(([k, v]) => `
                        <div class="hb-hbar-row">
                            <div class="hb-hbar-lbl">${escText(k)}</div>
                            <div class="hb-hbar-track"><div class="hb-hbar-fill green" style="width:${Math.max((v / max) * 100, 2)}%"></div></div>
                            <div class="hb-hbar-val">${this._num(v / 1000, 1)} t</div>
                        </div>`).join('')}
                </div>
            </div>`;
    },

    // ---------- Pie de grupos ----------
    _pieGrupos(filas) {
        const mapa = {};
        let total = 0;
        for (const f of filas) {
            const k = f.grupo || 'Sin grupo';
            mapa[k] = (mapa[k] || 0) + Number(f.kilos || 0);
            total += Number(f.kilos || 0);
        }
        const lista = Object.entries(mapa).sort((a, b) => b[1] - a[1]);
        let acum = 0;
        const stops = lista.map(([k, v]) => {
            const ini = acum;
            acum += total ? (v / total) * 100 : 0;
            return `${this._col(k)} ${ini}% ${acum}%`;
        }).join(', ');
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Distribución por grupo</span></div>
                <div class="hb-pie-wrap">
                    <div class="hb-pie" style="background:conic-gradient(${stops})"><div class="hb-pie-hole"></div></div>
                    <div class="hb-pie-list">
                        ${lista.map(([k, v]) => `
                            <div class="hb-pie-item">
                                <i style="background:${this._col(k)}"></i>
                                <span class="k">${escText(k)}</span>
                                <span class="v">${this._num(total ? (v / total) * 100 : 0, 1)}%</span>
                            </div>`).join('')}
                    </div>
                </div>
            </div>`;
    },

    // ---------- Consumo de materia prima (receta BOM) ----------
    _mpFiltradas() {
        return (this._porMP || []).filter(f => {
            const anio = (f.mes || '').slice(0, 4);
            const mes = Number((f.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            return true;
        });
    },
    _tablaMP() {
        const filas = this._mpFiltradas();
        if (!filas.length) return '';
        const mapa = {};
        for (const f of filas) {
            const k = (f.mp || '?') + ' · ' + (f.mp_nombre || '') + (f.espesor ? ' · ' + Number(f.espesor) + 'mm' : '');
            if (!mapa[k]) mapa[k] = { unidades: 0, kilos: 0, m2: 0, ml: 0 };
            mapa[k].unidades += Number(f.unidades || 0);
            mapa[k].kilos += Number(f.kilos || 0);
            mapa[k].m2 += Number(f.m2 || 0);
            mapa[k].ml += Number(f.ml || 0);
        }
        const mps = Object.keys(mapa).sort((a, b) => mapa[b].kilos - mapa[a].kilos).slice(0, 20);
        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0 };
        Object.values(mapa).forEach(v => { tot.unidades += v.unidades; tot.kilos += v.kilos; tot.m2 += v.m2; tot.ml += v.ml; });
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Consumo de materia prima</span><span class="hb-sub2">las 4 unidades · por receta BOM</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">M.prima</th><th>Tons</th><th>Un</th><th>M²</th><th>ml</th></tr></thead>
                    <tbody>
                        ${mps.map(k => `<tr>
                            <td class="sticky name" title="${escText(k)}">${escText(k)}</td>
                            <td><b>${this._num(mapa[k].kilos / 1000, 1)}</b></td>
                            <td>${this._num(mapa[k].unidades, 0)}</td>
                            <td>${this._num(mapa[k].m2, 0)}</td>
                            <td>${this._num(mapa[k].ml, 0)}</td>
                        </tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td>
                            <td>${this._num(tot.kilos / 1000, 1)}</td><td>${this._num(tot.unidades, 0)}</td>
                            <td>${this._num(tot.m2, 0)}</td><td>${this._num(tot.ml, 0)}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    _col(g) {
        const k = String(g || '').trim().toLowerCase();
        if (this._coloresGrupo[k]) return this._coloresGrupo[k];
        if (this._colores[g]) return this._colores[g];
        const fk = Object.keys(this._colores).find(x => x.toLowerCase() === k);
        return fk ? this._colores[fk] : this._colores['Otro'];
    },
    _num(n, dec) {
        return Number(n || 0).toLocaleString('es-CL', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
    },

    _estilos() {
        return `<style>
            .hb-hero{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;background:linear-gradient(135deg,#0f172a,#1e3a5f);color:#fff;border-radius:14px;padding:18px 22px;margin-bottom:12px}
            .hb-hero h2{font-size:19px;font-weight:800;margin:0}
            .hb-hero p{font-size:12px;color:#94a3b8;margin:4px 0 0}
            .hb-fecha-range{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
            .hb-range-sep{color:#64748b}
            .hb-input{padding:8px 10px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:12px}
            .hb-btn{padding:8px 14px;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;border:1px solid #334155;background:#1e293b;color:#e2e8f0}
            .hb-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
            .hb-filtros{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:12px}
            .hb-frow{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:8px}
            .hb-frow:last-child{margin-bottom:0}
            .hb-flbl{font-size:9.5px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:.6px;min-width:44px}
            .hb-chips{display:flex;gap:6px;flex-wrap:wrap}
            .hb-chip{padding:6px 13px;border-radius:8px;border:1px solid #e2e8f0;background:#f8fafc;font-size:11px;font-weight:700;color:#475569;cursor:pointer}
            .hb-chip.on{background:#0f172a;color:#fff;border-color:#0f172a}
            .hb-select{padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;font-size:11.5px;color:#334155;background:#fff;min-width:130px}
            .hb-loading{padding:40px;text-align:center;color:#64748b;font-size:13px}
            .hb-grid{display:flex;gap:12px;align-items:flex-start}
            .hb-kpis{display:flex;flex-direction:column;gap:10px;width:220px;flex-shrink:0}
            .hb-kpi{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px}
            .hb-kpi-icon{font-size:22px}
            .hb-kpi-lbl{font-size:9.5px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.4px}
            .hb-kpi-val{font-size:20px;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums}
            .hb-kpi-sub{font-size:10px;color:#94a3b8;margin-top:2px;font-variant-numeric:tabular-nums}
            .hb-var{font-size:12px;font-weight:800}
            .hb-var.up{color:#16a34a}
            .hb-var.down{color:#dc2626}
            .hb-tabs{display:flex;gap:8px;margin-bottom:0}
            .hb-tab{padding:10px 20px;border-radius:11px 11px 0 0;border:1px solid #e2e8f0;border-bottom:none;background:#f1f5f9;font-size:12px;font-weight:800;color:#64748b;cursor:pointer}
            .hb-tab.active{background:#0f172a;color:#fff;border-color:#0f172a}
            .hb-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}
            .hb-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}
            .hb-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:11px 14px;border-bottom:1px solid #f1f5f9}
            .hb-card-title{font-size:11px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:.6px}
            .hb-sub2{font-size:9.5px;color:#94a3b8;font-weight:600}
            .hb-chart{padding:14px 16px 10px}
            .hb-bars{display:flex;align-items:flex-end;gap:10px;height:260px;overflow-x:auto;padding-bottom:4px}
            .hb-bar-col{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;flex:1;min-width:38px;height:100%}
            .hb-bar-total{font-size:10px;font-weight:800;color:#334155;margin-bottom:3px;font-variant-numeric:tabular-nums}
            .hb-bar{width:100%;max-width:52px;display:flex;flex-direction:column-reverse;border-radius:4px 4px 0 0;overflow:hidden}
            .hb-seg{width:100%;min-height:2px}
            .hb-bar-lbl{font-size:9.5px;color:#64748b;margin-top:5px;white-space:nowrap}
            .hb-legend{display:flex;gap:12px;flex-wrap:wrap;padding:10px 2px 2px;border-top:1px solid #f1f5f9;margin-top:8px}
            .hb-leg{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;color:#475569}
            .hb-leg i{width:10px;height:10px;border-radius:3px;display:inline-block}
            .hb-bottom{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:12px;align-items:start}
            .hb-col{display:flex;flex-direction:column;gap:12px}
            .hb-table-wrap{max-height:320px;overflow-y:auto}
            .hb-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
            .hb-table th{position:sticky;top:0;background:#f8fafc;color:#64748b;font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;padding:9px 11px;text-align:right;border-bottom:2px solid #e2e8f0;white-space:nowrap}
            .hb-table th.sticky{left:0;text-align:left}
            .hb-table td{padding:7px 11px;font-size:11.5px;text-align:right;border-bottom:1px solid #f1f5f9;white-space:nowrap}
            .hb-table td.sticky{text-align:left}
            .hb-table td.name{font-weight:700;color:#0f172a}
            .hb-table tr.total-row td{background:#0f172a;color:#fff;font-weight:800;border:none}
            .hb-hbars{padding:12px 14px;display:flex;flex-direction:column;gap:8px}
            .hb-hbar-row{display:flex;align-items:center;gap:9px}
            .hb-hbar-lbl{width:110px;font-size:10.5px;font-weight:600;color:#334155;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
            .hb-hbar-track{flex:1;height:12px;background:#f1f5f9;border-radius:6px;overflow:hidden}
            .hb-hbar-fill{height:100%;background:#e11d48;border-radius:6px}
            .hb-hbar-fill.green{background:#16a34a}
            .hb-hbar-val{width:52px;font-size:10.5px;font-weight:800;color:#334155;text-align:right;font-variant-numeric:tabular-nums}
            .hb-pie-wrap{display:flex;align-items:center;gap:14px;padding:14px}
            .hb-pie{width:130px;height:130px;border-radius:50%;position:relative;flex-shrink:0}
            .hb-pie-hole{position:absolute;inset:32%;background:#fff;border-radius:50%}
            .hb-pie-list{display:flex;flex-direction:column;gap:6px;flex:1;min-width:0}
            .hb-pie-item{display:flex;align-items:center;gap:7px;font-size:11px}
            .hb-pie-item i{width:10px;height:10px;border-radius:3px;flex-shrink:0}
            .hb-pie-item .k{flex:1;color:#334155;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
            .hb-pie-item .v{font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums}
            @media (max-width:1100px){.hb-grid{flex-direction:column}.hb-kpis{width:100%;flex-direction:row;flex-wrap:wrap}.hb-bottom{grid-template-columns:1fr}}
        </style>`;
    }
});
