// ============================================================
// HISTORICO · Dashboard estilo Power BI
// KPIs, filtros (ano/mes/cliente/familia/grupo/vendedor/entrega),
// toneladas fabricadas por mes, tabla de familias con las 4 unidades
// fundamentales (Un, M2, Tons, ml), kilos por vendedor, tipo de entrega
// y distribucion por grupo.
// ============================================================
App.registerModule('historico', {
    _tab: 'general',
    _filas: [],
    _repos: null,
    _repoF: { est: [], causa: '', resp: '' },
    _repoMetrica: 'kilos',
    _ped: null,
    _pedF: { grupo: [], cliente: '', vendedor: '', tipo: '' },
    _pedMetrica: 'kilos',
    _pedVista: 'mes',
    _rec: null,
    _recF: { estado: [], motivo: '', resp: '', vendedor: '' },
    // Drill-down: al pinchar una fila de un informe, el DETALLE se filtra
    _recDrill: null,
    // Drill-down de la pestana Reposiciones (responsable/estacion/causa/subcausa)
    _repoDrill: null,
    _recMetrica: 'cantidad',
    _dias: 0,
    _meses: 0,
    _f: { desde: '2021-01-01', hasta: '', cliente: '', familia: '', subfamilia: '', grupo: '', vendedor: '', entrega: '' },
    // SELECCION MULTIPLA de los combos (cliente/grupo/familia/vendedor/entrega):
    // cada campo guarda las opciones elegidas y un registro pasa si contiene
    // ALGUNO de ellas (OR). Sin opciones elegidas manda el texto libre (contiene).
    _fSel: { cliente: [], grupo: [], familia: [], vendedor: [], entrega: [] },
    _anios: [],
    _mesSel: [],
    // FILTROS INDEPENDIENTES POR PESTANA: cada pestana recuerda SU seleccion de
    // chips ano/mes y buscadores (lo filtrado en Fabricado NO debe filtrar el
    // Comparativo por Ano). El rango de fechas es global (dispara la carga).
    _fPorTab: {},
    // ANO EN CURSO automatico: al abrir cada pestana (y al pulsar 'Anular toda
    // la seleccion') la vista arranca filtrada al ano actual, sin que el
    // usuario tenga que pinchar el chip. 'Comparativo por Ano' va con todos.
    _aniosAuto: {},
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
                    <h2 id="hbTitulo">Power BI · KPI General</h2>
                    <p id="hbSub">Lo clave de las 5 pestañas · las 4 unidades fundamentales: und · kg · m² · ml</p>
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
                <button class="hb-tab ${this._tab === 'general' ? 'active' : ''}" data-tab="general" onclick="App.modules.historico.tab('general')">⭐ KPI General</button>
                <button class="hb-tab ${this._tab === 'kpi' ? 'active' : ''}" data-tab="kpi" onclick="App.modules.historico.tab('kpi')">📊 Fabricado</button>
                <button class="hb-tab ${this._tab === 'pedidos' ? 'active' : ''}" data-tab="pedidos" onclick="App.modules.historico.tab('pedidos')">🧾 Pedidos Ingresados</button>
                <button class="hb-tab ${this._tab === 'comparativo' ? 'active' : ''}" data-tab="comparativo" onclick="App.modules.historico.tab('comparativo')">📈 Comparativo por Año</button>
                <button class="hb-tab ${this._tab === 'reposiciones' ? 'active' : ''}" data-tab="reposiciones" onclick="App.modules.historico.tab('reposiciones')">⚠ Reposiciones Internas</button>
                <button class="hb-tab ${this._tab === 'reclamos' ? 'active' : ''}" data-tab="reclamos" onclick="App.modules.historico.tab('reclamos')">🛎 Reclamos y Devoluciones</button>
            </div>
            <div class="hb-filtros" id="hbFiltros">
                <div class="hb-filtros-head">
                    <span class="hb-filtros-title">Filtros</span>
                    <button class="hb-filtros-toggle" id="hbFiltrosBtn" onclick="App.modules.historico.toggleFiltros()">▲ Ocultar</button>
                </div>
                <div class="hb-frow"><span class="hb-flbl">Año</span><div id="hbAnios" class="hb-chips"></div></div>
                <div class="hb-frow"><span class="hb-flbl">Mes</span><div id="hbMeses" class="hb-chips"></div></div>
                <div class="hb-frow selects">
                    ${this._comboHtml('cliente', 'Buscar cliente...')}
                    ${this._comboHtml('grupo', 'Buscar grupo...')}
                    ${this._comboHtml('familia', 'Buscar familia...')}
                    ${this._comboHtml('vendedor', 'Buscar vendedor...')}
                    ${this._comboHtml('entrega', 'Buscar tipo entrega...')}
                    <div id="hbExtraSel" style="display:contents"></div>
                </div>
                <div id="hbExtra"></div>
            </div>
            <div id="hbBody"><div class="hb-loading">Cargando histórico...</div></div>`;
        await this.cargar();
    },

    limpiar() {
        this._f = { desde: this._f.desde, hasta: this._f.hasta, cliente: '', familia: '', subfamilia: '', grupo: '', vendedor: '', entrega: '' };
        // Seleccion multipla de los combos: se vacian todos
        this._fSel = { cliente: [], grupo: [], familia: [], vendedor: [], entrega: [] };
        this._recDrill = null;
        this._repoDrill = null;
        // 'Anular toda la seleccion' = volver al estado inicial: el ANO EN CURSO
        // marcado (no vacio), consistente con la apertura de cada pestana.
        this._anios = [this._anioDefault()];
        this._mesSel = [];
        this._fPorTab = {};
        this._aniosAuto = {};
        this.render();
    },

    async cargar() {
        this._f.desde = (document.getElementById('hbDesde') || {}).value || '';
        this._f.hasta = (document.getElementById('hbHasta') || {}).value || '';
        // Solo FECHAS: los filtros de texto son por pestana y se aplican en el
        // cliente (contiene) - el backend devuelve todo el rango para todas las
        // pestanas y cada una filtra con SU seleccion.
        const q = new URLSearchParams({ desde: this._f.desde, hasta: this._f.hasta }).toString();
        // Al cambiar el rango de fechas TODAS las pestanas deben recargarse
        // (antes solo se actualizaba KPI Fabricado y las otras mostraban el
        // rango viejo: los filtros de fecha 'no funcionaban')
        this._repos = null;
        this._ped = null;
        this._rec = null;
        try {
            const [datos, listas] = await Promise.all([
                fetch('/api/historico/dashboard?' + q).then(r => r.json()),
                this._canon ? Promise.resolve(null) : fetch('/api/historico/filtros').then(r => r.json())
            ]);
            if (listas && listas.items) {
                // UNIFICAR valores que solo difieren en mayusculas/espacios:
                // "CARLA ZUÑIGA", "Carla Zuñiga" y "CaROLINA JARA"/"Carolina Jara"
                // son lo mismo - la etiqueta visible es la variante mas frecuente.
                const campos = ['cliente', 'familia', 'subfamilia', 'grupo', 'vendedor', 'entrega'];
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
                cliente: norm('cliente', f.cliente),
                // OJO: en los datos 'familia' es la SUBFAMILIA (catalogo de codigos)
                // y 'familia_padre' es la FAMILIA real (Configuracion > Familias)
                familia: norm('subfamilia', f.familia),
                familia_padre: norm('familia', f.familia_padre),
                grupo: norm('grupo', f.grupo), vendedor: norm('vendedor', f.vendedor),
                entrega: norm('entrega', f.entrega)
            }));
            this._porMP = this._mpDeco(datos.por_mp);
            this._coloresGrupo = {};
            for (const k of Object.keys(datos.colores || {})) this._coloresGrupo[k.trim().toLowerCase()] = datos.colores[k];
            this._autoAnioInicial();
            this._pintarFiltros();
            // Si la pestana activa tiene datos propios, recargarla con el nuevo rango
            if (this._tab === 'general') { await this._cargarGeneral(); return; }
            if (this._tab === 'reposiciones') { await this._cargarRepos(); return; }
            if (this._tab === 'pedidos') { await this._cargarPedidos(); return; }
            if (this._tab === 'reclamos') { await this._cargarReclamos(); return; }
            this._pintar();
        } catch (err) {
            document.getElementById('hbBody').innerHTML = '<div class="hb-loading" style="color:#dc2626">Error: ' + escText(err.message) + '</div>';
        }
    },

    // ---------- Combos con buscador de texto libre (contiene) ----------
    // Los 5 combos admiten SELECCION MULTIPLA: se pueden elegir varias
    // opciones (aparecen como chips debajo del buscador) y el registro pasa
    // si contiene ALGUNA de ellas. El texto escrito sin elegir sigue
    // filtrando en vivo por contiene, como siempre.
    _esMulti(campo) {
        return ['cliente', 'grupo', 'familia', 'vendedor', 'entrega'].indexOf(campo) >= 0;
    },
    // Check de un valor contra el combo: con opciones elegidas = OR; sin
    // opciones = texto libre (contiene) con respaldo opcional de otro filtro.
    _multiOk(valor, campo, respaldo) {
        const sel = this._fSel[campo];
        const v = String(valor || '').toLowerCase();
        if (sel && sel.length) return sel.some(o => v.includes(String(o).toLowerCase()));
        const txt = this._f[campo] || respaldo || '';
        return !txt || v.includes(String(txt).toLowerCase());
    },
    _comboHtml(campo, ph) {
        const multi = this._esMulti(campo);
        return `<div class="hb-combo">
            <input id="hbC_${campo}" class="hb-combo-input" placeholder="${ph}" autocomplete="off"
                value="${multi ? '' : escText(this._f[campo] || '')}"
                oninput="App.modules.historico.comboInput('${campo}')"
                onfocus="App.modules.historico.comboInput('${campo}')"
                onblur="setTimeout(function(){var c=document.getElementById('hbl_${campo}'); if(c) c.style.display='none';},180)"
                onkeydown="if(event.key==='Enter'){event.preventDefault();App.modules.historico.comboEnter('${campo}');}">
            ${multi ? `<div class="hb-combo-chips" id="hbc_${campo}">${this._comboChips(campo)}</div>` : ''}
            <div class="hb-combo-list" id="hbl_${campo}"></div>
        </div>`;
    },
    // Chips de las opciones elegidas (con 'x' para quitarlas)
    _comboChips(campo) {
        const sel = this._fSel[campo] || [];
        return sel.map(v => `<span class="hb-combo-chip" title="${escAttr(v)}">${escText(v)}<b onclick="App.modules.historico.quitarOpcion('${campo}','${String(v).replace(/'/g, "\\'")}')" title="Quitar">×</b></span>`).join('');
    },
    _pintarChips(campo) {
        const c = document.getElementById('hbc_' + campo);
        if (c) c.innerHTML = this._comboChips(campo);
    },
    quitarOpcion(campo, valor) {
        const sel = this._fSel[campo] || (this._fSel[campo] = []);
        const i = sel.indexOf(valor);
        if (i >= 0) sel.splice(i, 1);
        this._pintarChips(campo);
        if (!sel.length) { this._f[campo] = ''; const el = this._comboEl(campo); if (el) el.value = ''; }
        this._pintar();
    },
    _comboEl(campo) { return document.getElementById('hbC_' + campo); },
    comboInput(campo) {
        const el = this._comboEl(campo);
        const cont = document.getElementById('hbl_' + campo);
        if (!el || !cont) return;
        const texto = el.value.trim().toLowerCase();
        const sel = this._esMulti(campo) ? (this._fSel[campo] || []) : [];
        // El texto escrito filtra EN VIVO por contiene (sin esperar a elegir),
        // salvo que ya haya opciones elegidas: ahi el texto solo BUSCA en la
        // lista (el filtro lo dan los chips, si no se anularian entre si).
        if (!sel.length && (this._f[campo] || '') !== el.value.trim()) {
            this._f[campo] = el.value.trim();
            this._pintar();
        }
        const lista = (this._listas[campo] || []).filter(v => v.toLowerCase().includes(texto)).slice(0, 60);
        cont.innerHTML = (lista.length
            ? lista.map(v => {
                const elegida = sel.indexOf(v) >= 0;
                return `<div class="hb-combo-opt${elegida ? ' sel' : ''}" data-v="${escAttr(v)}" onmousedown="App.modules.historico.comboElegir('${campo}', this.dataset.v)" title="${escAttr(v)}">${elegida ? '✓ ' : ''}${escText(v)}</div>`;
            }).join('')
            : '<div class="hb-combo-opt dim">Sin coincidencias</div>');
        cont.style.display = 'block';
    },
    comboEnter(campo) {
        const cont = document.getElementById('hbl_' + campo);
        const primera = cont && cont.querySelector('.hb-combo-opt:not(.dim)');
        if (primera && primera.dataset && primera.dataset.v != null) this.comboElegir(campo, primera.dataset.v);
    },
    comboElegir(campo, valor) {
        const el = this._comboEl(campo);
        if (this._esMulti(campo)) {
            // MULTI: alterna la opcion elegida y el desplegable queda ABIERTO
            // para seguir marcando varias; el texto se limpia para buscar otra.
            const sel = this._fSel[campo] || (this._fSel[campo] = []);
            const i = sel.indexOf(valor);
            if (i >= 0) sel.splice(i, 1); else sel.push(valor);
            if (el) el.value = '';
            this._f[campo] = '';
            this._pintarChips(campo);
            this.comboInput(campo);
            this._pintar();
            return;
        }
        if (el) el.value = valor;
        this._f[campo] = valor;
        const cont = document.getElementById('hbl_' + campo);
        if (cont) cont.style.display = 'none';
        this._pintar();
    },
    _pintarFiltros() {
        const anios = [...new Set(this._filas.map(f => f.mes ? f.mes.slice(0, 4) : ''))].filter(Boolean).sort();
        const cont = document.getElementById('hbAnios');
        if (cont) cont.innerHTML = anios.map(a => `<button class="hb-chip ${this._anios.includes(a) ? 'on' : ''}" onclick="App.modules.historico.toggleAnio('${a}')">${a}</button>`).join('');
        const mcont = document.getElementById('hbMeses');
        const nombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        if (mcont) mcont.innerHTML = nombres.map((n, i) => `<button class="hb-chip ${this._mesSel.includes(i + 1) ? 'on' : ''}" onclick="App.modules.historico.toggleMes(${i + 1})">${n}</button>`).join('');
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
    tab(t) {
        if (t !== this._tab) {
            this._guardarFiltros();
            this._tab = t;
            this._restaurarFiltros();
            this._autoAnioInicial();
            this._pintarFiltros();
        }
        document.querySelectorAll('.hb-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
        if (t === 'general' && (!this._ped || !this._repos || !this._rec)) { this._cargarGeneral(); return; }
        if (t === 'reposiciones' && !this._repos) { this._cargarRepos(); return; }
        if (t === 'pedidos' && !this._ped) { this._cargarPedidos(); return; }
        if (t === 'reclamos' && !this._rec) { this._cargarReclamos(); return; }
        this._pintar();
    },

    // ---------- Filtros por pestana (ano/mes/buscadores) ----------
    // ANO EN CURSO por defecto: al abrir una pestana (y al 'Anular toda la
    // seleccion') la vista arranca filtrada al ano actual; el usuario puede
    // quitarlo con los chips. 'Comparativo por Ano' queda en TODOS los anos
    // (su gracia es compararlos).
    _anioDefault() {
        const anios = [...new Set(this._filas.map(f => (f.mes || '').slice(0, 4)))].filter(Boolean).sort();
        const actual = String(new Date().getFullYear());
        return anios.includes(actual) ? actual : (anios[anios.length - 1] || actual);
    },
    // El ANO EN CURSO viene marcado por defecto (chip visible) al abrir una
    // pestana sin seleccion guardada. 'Comparativo por Ano' va con todos.
    _autoAnioInicial() {
        if (this._tab === 'comparativo') return;
        if (this._aniosAuto[this._tab]) return;
        if (this._fPorTab[this._tab] && this._fPorTab[this._tab].anios) return;
        this._aniosAuto[this._tab] = true;
        if (!this._anios.length) this._anios = [this._anioDefault()];
    },
    _guardarFiltros() {
        const sel = {};
        for (const c of ['cliente', 'grupo', 'familia', 'vendedor', 'entrega']) sel[c] = (this._fSel[c] || []).slice();
        this._fPorTab[this._tab] = {
            cliente: this._f.cliente, familia: this._f.familia, subfamilia: this._f.subfamilia,
            grupo: this._f.grupo,
            vendedor: this._f.vendedor, entrega: this._f.entrega,
            anios: this._anios.slice(), mesSel: this._mesSel.slice(),
            sel
        };
    },
    _restaurarFiltros() {
        const g = this._fPorTab[this._tab] || {};
        this._f.cliente = g.cliente || '';
        this._f.familia = g.familia || '';
        this._f.subfamilia = g.subfamilia || '';
        this._f.grupo = g.grupo || '';
        this._f.vendedor = g.vendedor || '';
        this._f.entrega = g.entrega || '';
        this._anios = (g.anios || []).slice();
        this._mesSel = (g.mesSel || []).slice();
        // Reflejar los valores en los buscadores del panel
        for (const c of ['cliente', 'familia', 'subfamilia', 'grupo', 'vendedor', 'entrega']) {
            if (this._esMulti(c)) {
                // Multi: el filtro lo dan los CHIPS (el texto queda limpio)
                this._f[c] = '';
                this._fSel[c] = ((g.sel || {})[c] || []).slice();
                this._pintarChips(c);
            }
            const el = document.getElementById('hbC_' + c);
            if (el) el.value = this._esMulti(c) ? '' : (this._f[c] || '');
        }
    },

    // ---------- KPI General: carga las 4 fuentes en paralelo ----------
    async _cargarGeneral() {
        const body = document.getElementById('hbBody');
        if (body) body.innerHTML = '<div class="hb-loading">Cargando indicadores generales...</div>';
        const q = new URLSearchParams({ desde: this._f.desde || '', hasta: this._f.hasta || '' }).toString();
        try {
            const [ped, repos, rec] = await Promise.all([
                this._ped ? Promise.resolve(null) : fetch('/api/historico/pedidos-ingresados?' + q).then(r => r.json()),
                this._repos ? Promise.resolve(null) : fetch('/api/historico/reposiciones?' + q).then(r => r.json()),
                this._rec ? Promise.resolve(null) : fetch('/api/historico/reclamos?' + q).then(r => r.json())
            ]);
            if (ped) this._ped = ped;
            if (repos) this._repos = repos;
            if (rec) this._rec = rec;
            this._pintar();
        } catch (e) {
            if (body) body.innerHTML = '<div class="hb-loading" style="color:#dc2626">Error: ' + escText(e.message) + '</div>';
        }
    },

    async _cargarReclamos() {
        const body = document.getElementById('hbBody');
        if (body) body.innerHTML = '<div class="hb-loading">Cargando reclamos y devoluciones...</div>';
        const q = new URLSearchParams({ desde: this._f.desde || '', hasta: this._f.hasta || '' }).toString();
        try {
            const r = await fetch('/api/historico/reclamos?' + q);
            this._rec = await r.json();
            this._pintar();
        } catch (e) {
            if (body) body.innerHTML = '<div class="hb-loading" style="color:#dc2626">Error: ' + escText(e.message) + '</div>';
        }
    },

    async _cargarPedidos() {
        const body = document.getElementById('hbBody');
        if (body) body.innerHTML = '<div class="hb-loading">Cargando pedidos ingresados...</div>';
        const q = new URLSearchParams({ desde: this._f.desde || '', hasta: this._f.hasta || '' }).toString();
        try {
            const r = await fetch('/api/historico/pedidos-ingresados?' + q);
            this._ped = await r.json();
            this._pintar();
        } catch (e) {
            if (body) body.innerHTML = '<div class="hb-loading" style="color:#dc2626">Error: ' + escText(e.message) + '</div>';
        }
    },

    async _cargarRepos() {
        const body = document.getElementById('hbBody');
        if (body) body.innerHTML = '<div class="hb-loading">Cargando reposiciones internas...</div>';
        const q = new URLSearchParams({ desde: this._f.desde || '', hasta: this._f.hasta || '' }).toString();
        try {
            const r = await fetch('/api/historico/reposiciones?' + q);
            this._repos = await r.json();
            this._pintar();
        } catch (e) {
            if (body) body.innerHTML = '<div class="hb-loading" style="color:#dc2626">Error: ' + escText(e.message) + '</div>';
        }
    },
    toggleFiltros() {
        const cont = document.getElementById('hbFiltros');
        const btn = document.getElementById('hbFiltrosBtn');
        if (!cont) return;
        const oculto = cont.classList.toggle('collapsed');
        cont.querySelectorAll('.hb-frow').forEach(f => { f.style.display = oculto ? 'none' : ''; });
        if (btn) btn.textContent = oculto ? '▼ Mostrar' : '▲ Ocultar';
    },
    setMetrica(m) { this._metrica = m; this._pintar(); },

    // ---------- Datos filtrados (chips año/mes + texto de los buscadores) ----------
    // Los buscadores filtran por CONTIENEN en vivo: escribir 'panora' muestra
    // PANORAMA ACRISTALAMIENTOS, PANORAMA SA, etc. sin recargar nada.
    // FAMILIA (real) + SUBFAMILIA (catalogo de codigos) en un solo check,
    // reutilizado por todas las fuentes del Power BI.
    _familiaOk(f) {
        const contiene = (valor, filtro) => {
            if (!filtro) return true;
            return String(valor || '').toLowerCase().includes(String(filtro).toLowerCase());
        };
        return this._multiOk(f.familia_padre || f.familia, 'familia')
            && contiene(f.familia, this._f.subfamilia);
    },
    _txtOk(f) {
        // FAMILIA = la real (Configuracion > Familias, via familia_padre).
        // SUBFAMILIA = la del catalogo de codigos (campo 'familia' de los datos).
        return this._multiOk(f.cliente, 'cliente')
            && this._familiaOk(f)
            && this._multiOk(f.grupo, 'grupo')
            && this._multiOk(f.vendedor, 'vendedor')
            && this._multiOk(f.entrega, 'entrega');
    },
    _filtradas() {
        return this._filas.filter(f => {
            const anio = (f.mes || '').slice(0, 4);
            const mes = Number((f.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            return this._txtOk(f);
        });
    },

    // Dias CON entrega de los meses filtrados (los chips de ano/mes aplican).
    // Cada fila trae los dias de su mes (dias_mes): se suma 1 vez por mes.
    _diasFiltrados() {
        const porMes = {};
        for (const f of this._filtradas()) {
            if (!porMes[f.mes]) porMes[f.mes] = Number(f.dias_mes || 0);
        }
        let d = 0;
        for (const mes of Object.keys(porMes)) d += porMes[mes];
        return d;
    },

    _pintar() {
        const body = document.getElementById('hbBody');
        if (!body) return;
        // Titulo dinamico segun la pestana activa
        const titulos = { general: 'KPI General', kpi: 'Fabricado', pedidos: 'Pedidos Ingresados', comparativo: 'Comparativo por Año', reposiciones: 'Reposiciones Internas', reclamos: 'Reclamos y Devoluciones' };
        const subs = {
            general: 'Lo clave de las 5 pestañas · las 4 unidades fundamentales: und · kg · m² · ml',
            kpi: 'Partes de entrega de producto terminado a bodega · las 4 unidades fundamentales: und · kg · m² · ml',
            pedidos: 'Ingresos SAP (FIngreso) · venta entregada vs ingresada',
            comparativo: 'Producción año por año · las 4 unidades fundamentales: und · kg · m² · ml',
            reposiciones: 'Mermas y reposiciones internas · valorizadas con precios SAP',
            reclamos: 'Reclamos y devoluciones · valorizados con precios SAP'
        };
        const tit = document.getElementById('hbTitulo');
        if (tit) tit.textContent = 'Power BI · ' + (titulos[this._tab] || 'KPI General');
        const sub = document.getElementById('hbSub');
        if (sub) sub.textContent = subs[this._tab] || subs.general;
        const filas = this._filtradas();
        // Los filtros propios de la pestana Reposiciones se pintan DENTRO del
        // panel de filtros (antes quedaban colgando debajo como un bloque suelto)
        const extra = document.getElementById('hbExtra');
        // Los buscadores motivo/responsable se alinean en la MISMA fila de
        // combos, a continuacion de 'Buscar tipo entrega' (hbExtraSel usa
        // display:contents para sumarse a la grilla de la fila)
        const extraSel = document.getElementById('hbExtraSel');
        // IMPORTANTE: cuando _skipExtra esta activo (al escribir en un buscador)
        // NO se toca el innerHTML: reescribirlo borraria el input con foco. Solo
        // se pinta al abrir/cambiar de pestana (mismo criterio que hbExtra).
        if (extraSel && !this._skipExtra) {
            extraSel.innerHTML = (this._tab === 'reclamos' && this._rec) ? this._recSelHtml()
                : (this._tab === 'reposiciones' && this._repos) ? this._repoSelHtml() : '';
        }
        if (extra && !this._skipExtra) {
            extra.innerHTML = (this._tab === 'reposiciones' && this._repos) ? this._repoExtraHtml()
                : (this._tab === 'pedidos' && this._ped) ? this._pedExtraHtml()
                : (this._tab === 'reclamos' && this._rec) ? this._recExtraHtml() : '';
        }
        if (!filas.length && this._tab !== 'reposiciones' && this._tab !== 'general') { body.innerHTML = '<div class="hb-loading">Sin datos con los filtros seleccionados</div>'; return; }
        if (this._tab === 'general') {
            if (!this._ped || !this._repos || !this._rec) { this._cargarGeneral(); return; }
            body.innerHTML = this._pintarGeneral();
            return;
        }
        if (this._tab === 'comparativo') { body.innerHTML = this._pintarComparativo(filas); return; }
        if (this._tab === 'reposiciones') {
            if (!this._repos) { this._cargarRepos(); return; }
            body.innerHTML = this._pintarReposiciones(filas);
            return;
        }
        if (this._tab === 'pedidos') {
            if (!this._ped) { this._cargarPedidos(); return; }
            body.innerHTML = this._pintarPedidos();
            return;
        }
        if (this._tab === 'reclamos') {
            if (!this._rec) { this._cargarReclamos(); return; }
            body.innerHTML = this._pintarReclamos();
            return;
        }

        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0, valor: 0 };
        for (const f of filas) {
            tot.unidades += Number(f.unidades || 0);
            tot.kilos += Number(f.kilos || 0);
            tot.m2 += Number(f.m2 || 0);
            tot.ml += Number(f.ml || 0);
            tot.valor += Number(f.valor || 0);
        }
        const meses = new Set(filas.map(f => f.mes)).size || 1;
        const dias = this._diasFiltrados();
        const tons = tot.kilos / 1000;
        // Tons. año: TOTAL del rango filtrado (chips de año/mes + selects) y la
        // comparacion contra el MISMO periodo del año anterior (si filtra Ene-Nov
        // de 2026, compara contra Ene-Nov de 2025).
        const anioSel = this._anios.length
            ? [...this._anios].sort().slice(-1)[0]
            : (this._filas.map(f => (f.mes || '').slice(0, 4)).sort().slice(-1)[0] || '');
        const tonsAnio = tons;
        const tonsPrev = (this._anios.length <= 1) ? this._filas.filter(f => {
            if ((f.mes || '').slice(0, 4) !== String(Number(anioSel) - 1)) return false;
            if (this._mesSel.length && !this._mesSel.includes(Number((f.mes || '').slice(5, 7)))) return false;
            return this._txtOk(f);
        }).reduce((s, f) => s + Number(f.kilos || 0), 0) / 1000 : 0;
        const varPct = tonsPrev > 0 ? ((tonsAnio - tonsPrev) / tonsPrev) * 100 : null;

        body.innerHTML = `
            <div class="rq-blocks auto">
                ${this._rqCard('📊', 'morado', 'Tons. promedio mes', this._num(tons / meses, 1), [
                    `<span class="rq-chip"><b>${this._num(tons, 1)}</b> t en el periodo</span>`,
                    `<span class="rq-chip"><b>${this._num(meses, 0)}</b> meses</span>`
                ])}
                ${this._rqCard('💵', 'verde', 'Valor por tonelada ($/t)', tot.valor > 0 && tons > 0 ? this._num(tot.valor / tons, 0) : 's/precio', [
                    `<span class="rq-chip"><b>$${this._num(tot.valor, 0)}</b> valor total</span>`
                ])}
                ${this._rqCard('🏭', 'azul', 'Tons. año', this._num(tonsAnio, 1) + (varPct != null ? ' <span class="hb-var ' + (varPct >= 0 ? 'up' : 'down') + '">' + this._num(Math.abs(varPct), 1) + '% ' + (varPct >= 0 ? '↑' : '↓') + '</span>' : ''), tonsPrev ? [
                    `<span class="rq-chip"><b>${this._num(tonsPrev, 1)}</b> t año pasado (mismo periodo)</span>`
                ] : [])}
                ${this._rqCard('📦', 'naranja', 'Un promedio mes', this._num(tot.unidades / meses, 0), [
                    `<span class="rq-chip"><b>${this._num(tot.unidades, 0)}</b> un en el periodo</span>`
                ])}
                ${this._rqCard('🧱', 'cyan', 'Media M² mes', this._num(tot.m2 / meses, 0), [
                    `<span class="rq-chip"><b>${this._num(tot.m2, 0)}</b> m² en el periodo</span>`
                ])}
                ${this._rqCard('⚖', 'verde', 'Tons. por día', this._num(tons / (dias || 1), 2), [
                    `<span class="rq-chip"><b>${this._num(dias, 0)}</b> días con entrega</span>`
                ])}
                ${this._rqCard('📅', 'azul', 'Cant. de días', this._num(dias, 0), [
                    `<span class="rq-chip"><b>${this._num(meses, 0)}</b> meses activos</span>`
                ])}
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
                </div>`;
    },

    _rqCard(icon, tono, label, valor, chips, vCls) {
        // Carta resumen ESTILO RECLAMOS (icono badge + etiqueta + valor + chips):
        // el mismo bloque de la pestana Reclamos y Devoluciones, reutilizado en
        // todas las pestanas del Power BI para que se vean identicas.
        const ch = (chips || []).filter(Boolean).join('');
        return `
            <div class="rq-block">
                <div class="rq-head"><div class="rq-ic ${tono || ''}">${icon}</div><div class="k">${label}</div></div>
                <div class="v ${vCls || ''}">${valor}</div>
                ${ch ? `<div class="chips">${ch}</div>` : ''}
            </div>`;
    },

    // ---------- Gráfico de barras apiladas por mes × grupo ----------
    _graficoMeses(filas) {
        const metrica = this._metrica;
        const etiquetas = { kilos: 'TONELADAS FABRICADAS POR MES', unidades: 'UNIDADES FABRICADAS POR MES', m2: 'M² FABRICADOS POR MES', ml: 'METROS LINEALES FABRICADOS POR MES', valor: 'VALOR FABRICADO POR MES' };
        const unidadFmt = { kilos: ' t', unidades: ' und', m2: ' m²', ml: ' ml', valor: ' $' };
        const porMes = {};
        const gruposSet = new Set();
        for (const f of filas) {
            const v = metrica === 'kilos' ? Number(f.kilos || 0) / 1000 : metrica === 'valor' ? Number(f.valor || 0) : Number(f[metrica] || 0);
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
                    <div class="hb-chips">${['kilos', 'unidades', 'm2', 'ml', 'valor'].map(m => `<button class="hb-chip ${metrica === m ? 'on' : ''}" onclick="App.modules.historico.setMetrica('${m}')">${m === 'kilos' ? 'Tons' : m === 'unidades' ? 'Un' : m === 'm2' ? 'M²' : m === 'ml' ? 'ml' : 'Valor $'}</button>`).join('')}</div>
                </div>
                <div class="hb-chart">
                    <div class="hb-bars">
                        ${meses.map(m => {
                            const d = porMes[m];
                            return `<div class="hb-bar-col">
                                <div class="hb-bar-total">${this._numCorto(d.total)}</div>
                                <div class="hb-bar" style="height:${Math.max((d.total / max) * 100, 2)}%">
                                    ${grupos.map(g => {
                                        const v = d.porGrupo[g] || 0;
                                        if (!v) return '';
                                        // Valor visible dentro del segmento (como el Power BI original)
                                        const altoPx = (v / max) * 235;
                                        const mostrar = altoPx >= 17;
                                        return `<div class="hb-seg" style="flex:${v};background:${this._col(g)}" title="${escText(g)}: ${this._num(v, 1)}${unidadFmt[metrica]}">
                                            ${mostrar ? '<span class="hb-seg-val" style="color:' + this._textoSeg(this._col(g)) + '">' + this._numCorto(v) + '</span>' : ''}
                                        </div>`;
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

    // ---------- Tabla familias con las 4 unidades (por FAMILIA real) ----------
    _tablaFamilias(filas) {
        const mapa = {};
        for (const f of filas) {
            // FAMILIA real (la de Configuracion > Familias), no la subfamilia
            const k = f.familia_padre || f.familia || 'Sin familia';
            if (!mapa[k]) mapa[k] = { unidades: 0, kilos: 0, m2: 0, ml: 0, valor: 0 };
            mapa[k].unidades += Number(f.unidades || 0);
            mapa[k].kilos += Number(f.kilos || 0);
            mapa[k].m2 += Number(f.m2 || 0);
            mapa[k].ml += Number(f.ml || 0);
            mapa[k].valor += Number(f.valor || 0);
        }
        const fams = Object.keys(mapa).sort((a, b) => mapa[b].kilos - mapa[a].kilos);
        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0, valor: 0 };
        Object.values(mapa).forEach(v => { tot.unidades += v.unidades; tot.kilos += v.kilos; tot.m2 += v.m2; tot.ml += v.ml; tot.valor += v.valor; });
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Familia · las 4 unidades + valor</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Familia</th><th>Un</th><th>M²</th><th>Tons</th><th>ml</th><th class="tot">Valor $</th></tr></thead>
                    <tbody>
                        ${fams.map(f => `<tr>
                            <td class="sticky name">${escText(f)}</td>
                            <td>${this._num(mapa[f].unidades, 0)}</td>
                            <td>${this._num(mapa[f].m2, 0)}</td>
                            <td><b>${this._num(mapa[f].kilos / 1000, 1)}</b></td>
                            <td>${this._num(mapa[f].ml, 0)}</td>
                            <td class="tot ${mapa[f].valor ? '' : 'dim'}">${mapa[f].valor ? this._num(mapa[f].valor, 0) : 's/precio'}</td>
                        </tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td>
                            <td>${this._num(tot.unidades, 0)}</td><td>${this._num(tot.m2, 0)}</td>
                            <td>${this._num(tot.kilos / 1000, 1)}</td><td>${this._num(tot.ml, 0)}</td>
                            <td>${this._num(tot.valor, 0)}</td></tr>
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
    // por_mp viaja comprimido por diccionario (41k filas con dims): se expande
    // una sola vez aqui a objetos.
    _mpDeco(mp) {
        if (Array.isArray(mp)) return mp;
        if (!mp || !mp.rows) return [];
        const { dict, strCols, rows } = mp;
        return rows.map(a => {
            const o = {};
            strCols.forEach((c, i) => { o[c] = dict[c][a[i]]; });
            o.espesor = a[strCols.length]; o.unidades = a[strCols.length + 1];
            o.m2 = a[strCols.length + 2]; o.kilos = a[strCols.length + 3]; o.ml = a[strCols.length + 4];
            return o;
        });
    },
    _mpFiltradas() {
        return (this._porMP || []).filter(f => {
            const anio = (f.mes || '').slice(0, 4);
            const mes = Number((f.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            if (!this._multiOk(f.cliente, 'cliente')) return false;
            if (!this._familiaOk(f)) return false;
            if (!this._multiOk(f.grupo, 'grupo')) return false;
            if (!this._multiOk(f.vendedor, 'vendedor')) return false;
            if (!this._multiOk(f.entrega, 'entrega')) return false;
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
        const mps = Object.keys(mapa).sort((a, b) => mapa[b].kilos - mapa[a].kilos);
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

    // ============================================================
    // COMPARATIVO POR AÑO: produccion año a año por grupo y totales
    // (misma fuente que KPI Fabricado: partes de entrega a bodega)
    // ============================================================
    _metricaVal(f) {
        return this._metrica === 'kilos' ? Number(f.kilos || 0) / 1000 : Number(f[this._metrica] || 0);
    },
    // ============================================================
    // KPI GENERAL: lo clave de las 5 pestanas en una sola vista.
    // Fabricado + Pedidos SAP + Mermas + Reclamos. Reglas del sistema:
    // valor SIEMPRE desde sap_precios, pedidos por FIngreso SAP y lo
    // RECHAZADO no se valora. Sin desgloses: eso vive en cada pestana.
    // ============================================================
    _pintarGeneral() {
        const enAnioMes = fr => {
            const s = String(fr || '');
            const anio = s.slice(0, 4), mes = Number(s.slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            return true;
        };
        // Fuentes con SOLO los filtros del panel (sin los extras de cada pestana)
        const fab = this._filtradas();
        const ped = ((this._ped && this._ped.filas) || []).filter(r => {
            if (!enAnioMes(r.mes)) return false;
            return this._multiOk(r.cliente, 'cliente') && this._familiaOk(r)
                && this._multiOk(r.grupo, 'grupo') && this._multiOk(r.vendedor, 'vendedor');
        });
        const mer = ((this._repos && this._repos.detalle) || []).filter(r => {
            if (!enAnioMes(r.fecha)) return false;
            return this._txtOk(r);
        });
        const rec = ((this._rec && this._rec.detalle) || []).filter(r => {
            if (!enAnioMes(r.mes)) return false;
            return this._multiOk(r.cliente, 'cliente') && this._multiOk(r.vendedor, 'vendedor')
                && this._familiaOk(r);
        });

        // ---- Fabricado (partes de entrega) ----
        const totF = { un: 0, kg: 0, m2: 0, ml: 0, valor: 0 };
        for (const f of fab) {
            totF.un += Number(f.unidades || 0); totF.kg += Number(f.kilos || 0);
            totF.m2 += Number(f.m2 || 0); totF.ml += Number(f.ml || 0); totF.valor += Number(f.valor || 0);
        }
        const mesesF = new Set(fab.map(f => f.mes)).size || 1;
        const tonsFab = totF.kg / 1000;
        // ---- Pedidos (FIngreso SAP) ----
        const totP = { kg: 0, ent: 0, valor: 0 };
        const ovs = new Set();
        for (const f of ped) {
            totP.kg += Number(f.kilos || 0); totP.ent += Number(f.ent_kg || 0);
            totP.valor += Number(f.valor || 0);
            if (f.pedido) ovs.add(String(f.pedido));
        }
        const tonsIng = totP.kg / 1000;
        const tonsPend = Math.max((totP.kg - totP.ent) / 1000, 0);
        const pctCumpl = totP.kg > 0 ? (totP.ent / totP.kg) * 100 : 0;
        // ---- Mermas internas de planta (reposiciones) ----
        let kgMer = 0, valMer = 0, unMer = 0;
        for (const r of mer) {
            kgMer += Number(r.kilos_merma || 0);
            unMer += Number(r.cantidad || 0);
            if (r.valor != null) valMer += Number(r.valor || 0);
        }
        const tonsMerInt = kgMer / 1000;
        // % en TONELADAS: toneladas mermadas / toneladas fabricadas
        const pctMerma = tonsFab > 0 && tonsMerInt > 0 ? (tonsMerInt / tonsFab) * 100 : null;
        // ---- Reclamos y DEVOLUCIONES (valorizados con sap_precios) ----
        // Lo RECHAZADO no es perdida (no hay perdida): se excluye de la merma
        // total, igual que su valorizacion.
        let costoRec = 0, resueltos = 0, kgDev = 0, unDev = 0;
        const resol = { fab: 0, repro: 0, rech: 0 };
        for (const r of rec) {
            const u = this._recUnidades(r);
            costoRec += u.costo;
            if (!/rechaz/i.test(String(r.resolucion || ''))) { kgDev += u.kg; unDev += u.un; }
            if (/final|resuel|cerrad/i.test(String(r.estado || ''))) resueltos++;
            const res = String(r.resolucion || '').toLowerCase();
            if (res.includes('fabric')) resol.fab++;
            else if (res.includes('repro')) resol.repro++;
            else if (res.includes('rechaz')) resol.rech++;
        }
        const pctRes = rec.length ? (resueltos / rec.length) * 100 : 0;
        // ---- Merma TOTAL = reposiciones internas + devoluciones, valorizada ----
        const tonsDev = kgDev / 1000;
        const tonsMerTot = tonsMerInt + tonsDev;
        const valMerTot = valMer + costoRec;
        const unMerTot = unMer + unDev;
        const pctMerTot = tonsFab > 0 && tonsMerTot > 0 ? (tonsMerTot / tonsFab) * 100 : null;
        // % de DEVOLUCION respecto a lo fabricado (en toneladas, igual que las
        // cartas de merma: toneladas devueltas / toneladas fabricadas)
        const pctDev = tonsFab > 0 && tonsDev > 0 ? (tonsDev / tonsFab) * 100 : null;

        // ---- Variaciones vs ano pasado (mismo periodo) ----
        const anioSel = this._anios.length
            ? [...this._anios].sort().slice(-1)[0]
            : (this._filas.map(f => (f.mes || '').slice(0, 4)).sort().slice(-1)[0] || '');
        const anioPrev = String(Number(anioSel) - 1);
        const mismoPeriodo = this._anios.length <= 1 && anioSel && Number(anioSel) > 0;
        let tonsFabPrev = 0, tonsIngPrev = 0, recPrev = 0, dias = 0;
        for (const f of this._filas) {
            if (!mismoPeriodo || (f.mes || '').slice(0, 4) !== anioPrev) continue;
            if (this._mesSel.length && !this._mesSel.includes(Number((f.mes || '').slice(5, 7)))) continue;
            if (!this._txtOk(f)) continue;
            tonsFabPrev += Number(f.kilos || 0);
        }
        tonsFabPrev /= 1000;
        for (const f of ((this._ped && this._ped.filas) || [])) {
            if (mismoPeriodo && (f.mes || '').slice(0, 4) === anioPrev) {
                if (!this._mesSel.length || this._mesSel.includes(Number((f.mes || '').slice(5, 7)))) {
                    if (this._multiOk(f.cliente, 'cliente') && this._familiaOk(f)
                        && this._multiOk(f.grupo, 'grupo') && this._multiOk(f.vendedor, 'vendedor')) {
                        tonsIngPrev += Number(f.kilos || 0);
                    }
                }
            }
        }
        tonsIngPrev /= 1000;
        for (const r of ((this._rec && this._rec.detalle) || [])) {
            if (!mismoPeriodo || (r.mes || '').slice(0, 4) !== anioPrev) continue;
            if (this._mesSel.length && !this._mesSel.includes(Number((r.mes || '').slice(5, 7)))) continue;
            if (!this._multiOk(r.cliente, 'cliente') || !this._multiOk(r.vendedor, 'vendedor')) continue;
            recPrev++;
        }
        for (const d of ((this._ped && this._ped.dias_por_mes) || [])) {
            if (!enAnioMes(d.mes)) continue;
            dias += Number(d.dias || 0);
        }
        const promDia = dias > 0 ? tonsIng / dias : 0;
        const mesesPed = [...new Set(ped.map(f => f.mes))].sort();
        const ultMes = mesesPed[mesesPed.length - 1] || '';
        const diasDelMes = ultMes ? new Date(Number(ultMes.slice(0, 4)), Number(ultMes.slice(5, 7)), 0).getDate() : 30;
        const proyectada = promDia * diasDelMes;
        const varFab = tonsFabPrev > 0 ? ((tonsFab - tonsFabPrev) / tonsFabPrev) * 100 : null;
        const varIng = tonsIngPrev > 0 ? ((tonsIng - tonsIngPrev) / tonsIngPrev) * 100 : null;
        const varRec = recPrev > 0 ? ((rec.length - recPrev) / recPrev) * 100 : null;

        return `
            <div class="rq-blocks auto">
                ${this._rqCard('🏭', 'azul', '¿Cuánto fabricamos?', this._num(tonsFab, 1) + ' <small>t</small>', [
                    varFab != null ? `<span class="rq-chip ${varFab >= 0 ? 'g' : 'r'}"><b>${this._num(Math.abs(varFab), 1)}% ${varFab >= 0 ? '↑' : '↓'}</b> vs año pasado</span>` : '',
                    `<span class="rq-chip"><b>${this._num(tonsFab / mesesF, 1)}</b> t promedio/mes</span>`,
                    `<span class="rq-chip"><b>${this._num(totF.un, 0)}</b> un · <b>${this._num(totF.kg, 0)}</b> kg · <b>${this._num(totF.m2, 0)}</b> M² · <b>${this._num(totF.ml, 0)}</b> ml</span>`
                ])}
                ${this._rqCard('💵', 'verde', '¿Cuánto vale?', '$' + this._num(totF.valor, 0), [
                    `<span class="rq-chip"><b>$${this._num(tonsFab > 0 ? totF.valor / tonsFab : 0, 0)}</b> valor por tonelada ($/t)</span>`
                ])}
                ${this._rqCard('📥', 'morado', '¿Cuánto se ingresó?', this._num(tonsIng, 1) + ' <small>t</small>', [
                    varIng != null ? `<span class="rq-chip ${varIng >= 0 ? 'g' : 'r'}"><b>${this._num(Math.abs(varIng), 1)}% ${varIng >= 0 ? '↑' : '↓'}</b> vs año pasado</span>` : '',
                    `<span class="rq-chip"><b>${this._num(proyectada, 1)}</b> t venta proyectada al cierre</span>`
                ])}
                ${this._rqCard('📦', 'naranja', '¿Qué queda por entregar?', this._num(tonsPend, 1) + ' <small>t</small>', [
                    `<span class="rq-chip ${pctCumpl >= 95 ? 'g' : pctCumpl >= 80 ? 'a' : 'r'}"><b>${this._num(pctCumpl, 1)}%</b> cumplimiento (entregado ÷ ingresado)</span>`,
                    `<span class="rq-chip"><b>${this._num(ovs.size, 0)}</b> pedidos (OVs)</span>`
                ])}
            </div>
            <div class="rq-blocks auto">
                ${this._rqCard('⚖', 'rojo', 'Merma interna planta', pctMerma != null ? this._num(pctMerma, 2) + '<small>% del fabricado</small>' : '-', [
                    `<span class="rq-chip r"><b>${this._num(kgMer, 0)}</b> kg mermados</span>`,
                    `<span class="rq-chip"><b>$${this._num(valMer, 0)}</b> valor mermado</span>`,
                    `<span class="rq-chip"><b>${this._num(unMer, 0)}</b> un mermadas</span>`
                ])}
                ${this._rqCard('🗑', 'rojo', 'Merma total', '$' + this._num(valMerTot, 0) + ' <small>valorizada</small>', [
                    `<span class="rq-chip r"><b>${this._num(pctMerTot, 2)}%</b> del fabricado (en toneladas)</span>`,
                    `<span class="rq-chip"><b>${this._num(tonsMerTot, 1)}</b> t · <b>${this._num(unMerTot, 0)}</b> un</span>`,
                    `<span class="rq-chip"><b>${this._num(kgMer, 0)}</b> kg internos + <b>${this._num(kgDev, 0)}</b> kg devoluciones</span>`
                ])}
                ${this._rqCard('🛎', 'naranja', 'Reclamos', this._num(rec.length, 0) + ' <small>en el periodo</small>', [
                    `<span class="rq-chip a"><b>${this._num(pctDev, 2)}%</b> del fabricado (en toneladas)</span>`,
                    `<span class="rq-chip a"><b>$${this._num(costoRec, 0)}</b> costo valorizado</span>`,
                    varRec != null ? `<span class="rq-chip ${varRec <= 0 ? 'g' : 'r'}"><b>${this._num(Math.abs(varRec), 1)}% ${varRec >= 0 ? '↑' : '↓'}</b> vs año pasado</span>` : ''
                ])}
                ${this._rqCard('✅', 'verde', 'Resolución', this._num(pctRes, 0) + '<small>% resuelto</small>', [
                    `<span class="rq-chip g"><b>${this._num(resol.fab, 0)}</b> fabricación nueva</span>`,
                    `<span class="rq-chip a"><b>${this._num(resol.repro, 0)}</b> reproceso</span>`,
                    `<span class="rq-chip r"><b>${this._num(resol.rech, 0)}</b> rechazadas</span>`
                ])}
            </div>
            ${this._graficoProdVsIng(fab, ped)}`;
    },

    // ---------- Grafico estrategico: Produccion vs Ingresos por mes ----------
    _graficoProdVsIng(fab, ped) {
        const fabMes = {}, pedMes = {};
        for (const f of fab) fabMes[f.mes] = (fabMes[f.mes] || 0) + Number(f.kilos || 0) / 1000;
        for (const f of ped) pedMes[f.mes] = (pedMes[f.mes] || 0) + Number(f.kilos || 0) / 1000;
        const meses = [...new Set([...Object.keys(fabMes), ...Object.keys(pedMes)])].sort();
        if (!meses.length) return '';
        // Alto controlado: viewBox ancho y plano para que el grafico no domine
        // la pantalla (antes 980x320 estirado a todo el ancho quedaba gigante)
        const W = 1700, H = 250, padL = 60, padR = 30, padT = 24, padB = 38;
        const maxV = Math.max(...meses.map(m => Math.max(fabMes[m] || 0, pedMes[m] || 0)), 1);
        const px = i => padL + (meses.length > 1 ? (i / (meses.length - 1)) * (W - padL - padR) : (W - padL - padR) / 2);
        const py = v => padT + (1 - v / maxV) * (H - padT - padB);
        const linea = (mapa, color) => {
            const pts = meses.map((m, i) => [px(i), py(mapa[m] || 0)]);
            return `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`
                + pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="${color}"><title>${escText(meses[i])}: ${this._num(mapa[meses[i]] || 0, 1)} t</title></circle>`).join('')
                + pts.map((p, i) => `<text x="${p[0].toFixed(1)}" y="${(p[1] - 11).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${color}">${this._numCorto(mapa[meses[i]] || 0)}</text>`).join('');
        };
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">Producción vs Ingresos por mes · Tons</span>
                    <div class="hb-chips">
                        <span class="hb-chip on" style="background:#1e3a8a;border-color:#1e3a8a;cursor:default">Producción (bodega)</span>
                        <span class="hb-chip on" style="background:#22c55e;border-color:#22c55e;cursor:default">Ingresos (SAP)</span>
                    </div>
                </div>
                <div class="hb-chart">
                    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;font-family:inherit">
                        ${[0, 0.25, 0.5, 0.75, 1].map(p => {
                            const y = padT + p * (H - padT - padB);
                            return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>`
                                + `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#94a3b8">${this._numCorto(maxV * (1 - p))}</text>`;
                        }).join('')}
                        ${meses.map((m, i) => `<text x="${px(i)}" y="${H - 14}" text-anchor="middle" font-size="10" fill="#64748b">${escText(m.slice(5) + '/' + m.slice(2, 4))}</text>`).join('')}
                        ${linea(fabMes, '#1e3a8a')}
                        ${linea(pedMes, '#22c55e')}
                    </svg>
                </div>
            </div>`;
    },

    _pintarComparativo(filas) {
        // Resumen del periodo comparado: mismas cartas estilo Reclamos
        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0, valor: 0 };
        const porAnio = {};
        for (const f of filas) {
            tot.unidades += Number(f.unidades || 0); tot.kilos += Number(f.kilos || 0);
            tot.m2 += Number(f.m2 || 0); tot.ml += Number(f.ml || 0); tot.valor += Number(f.valor || 0);
            const a = (f.mes || '').slice(0, 4);
            porAnio[a] = (porAnio[a] || 0) + Number(f.kilos || 0);
        }
        const anios = Object.keys(porAnio).sort();
        const tons = tot.kilos / 1000;
        const mejor = anios.reduce((b, a) => (porAnio[a] > porAnio[b] ? a : b), anios[0] || '');
        const ultAnio = anios[anios.length - 1] || '';
        const prevAnio = anios[anios.length - 2] || '';
        const varUlt = prevAnio && porAnio[prevAnio] > 0 ? ((porAnio[ultAnio] - porAnio[prevAnio]) / porAnio[prevAnio]) * 100 : null;
        return `
            <div class="rq-blocks auto">
                ${this._rqCard('📊', 'azul', 'Total del periodo', this._num(tons, 1) + ' <small>t</small>', [
                    `<span class="rq-chip"><b>${this._num(tot.unidades, 0)}</b> un</span>`,
                    `<span class="rq-chip"><b>${this._num(tot.m2, 0)}</b> M²</span>`,
                    `<span class="rq-chip"><b>${this._num(tot.ml, 0)}</b> ml</span>`
                ])}
                ${this._rqCard('🏆', 'naranja', 'Mejor año', escText(mejor || '-'), mejor ? [
                    `<span class="rq-chip"><b>${this._num(porAnio[mejor] / 1000, 1)}</b> t fabricadas</span>`
                ] : [])}
                ${this._rqCard('📈', varUlt != null && varUlt >= 0 ? 'verde' : 'rojo', 'Último año vs anterior', ultAnio ? ultAnio + (varUlt != null ? ' <span class="hb-var ' + (varUlt >= 0 ? 'up' : 'down') + '">' + this._num(Math.abs(varUlt), 1) + '% ' + (varUlt >= 0 ? '↑' : '↓') + '</span>' : '') : '-', prevAnio ? [
                    `<span class="rq-chip"><b>${this._num(porAnio[prevAnio] / 1000, 1)}</b> t en ${escText(prevAnio)}</span>`
                ] : [])}
                ${this._rqCard('📅', 'morado', 'Años comparados', this._num(anios.length, 0), anios.length ? [
                    `<span class="rq-chip"><b>${escText(anios[0])}</b> a <b>${escText(ultAnio)}</b></span>`
                ] : [])}
            </div>
            ${this._graficoAniosGrupo(filas)}
            <div class="hb-bottom" style="grid-template-columns:1.7fr 1fr">
                ${this._graficoLineasAnios(filas)}
                ${this._tablaDifAnios(filas)}
            </div>
            ${this._tablaGrupoAnio(filas)}`;
    },

    // ---------- Barras apiladas: producción por AÑO y grupo ----------
    _graficoAniosGrupo(filas) {
        const metrica = this._metrica;
        const unidadFmt = { kilos: ' t', unidades: ' und', m2: ' m²', ml: ' ml' };
        const etiquetas = { kilos: 'TONELADAS POR AÑO Y GRUPO', unidades: 'UNIDADES POR AÑO Y GRUPO', m2: 'M² POR AÑO Y GRUPO', ml: 'METROS LINEALES POR AÑO Y GRUPO' };
        const porAnio = {};
        const gruposSet = new Set();
        for (const f of filas) {
            const a = (f.mes || '').slice(0, 4);
            const v = this._metricaVal(f);
            porAnio[a] = porAnio[a] || { total: 0, porGrupo: {} };
            porAnio[a].porGrupo[f.grupo] = (porAnio[a].porGrupo[f.grupo] || 0) + v;
            porAnio[a].total += v;
            gruposSet.add(f.grupo);
        }
        const anios = Object.keys(porAnio).sort();
        const max = Math.max(...anios.map(a => porAnio[a].total), 1);
        const grupos = [...gruposSet].sort((a, b) => {
            const sa = anios.reduce((s, a) => s + (porAnio[a].porGrupo[a] || 0), 0);
            const sb = anios.reduce((s, a) => s + (porAnio[a].porGrupo[b] || 0), 0);
            return sb - sa;
        });
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">${etiquetas[metrica]}</span>
                    <div class="hb-chips">${['kilos', 'unidades', 'm2', 'ml'].map(m => `<button class="hb-chip ${metrica === m ? 'on' : ''}" onclick="App.modules.historico.setMetrica('${m}')">${m === 'kilos' ? 'Tons' : m === 'unidades' ? 'Un' : m === 'm2' ? 'M²' : 'ml'}</button>`).join('')}</div>
                </div>
                <div class="hb-chart">
                    <div class="hb-bars anios">
                        ${anios.map(a => {
                            const d = porAnio[a];
                            return `<div class="hb-bar-col">
                                <div class="hb-bar-total">${this._numCorto(d.total)}</div>
                                <div class="hb-bar" style="height:${Math.max((d.total / max) * 100, 2)}%">
                                    ${grupos.map(g => {
                                        const v = d.porGrupo[g] || 0;
                                        if (!v) return '';
                                        return `<div class="hb-seg" style="flex:${v};background:${this._col(g)}" title="${escText(g)}: ${this._num(v, 1)}${unidadFmt[metrica]}">
                                            <span class="hb-seg-val" style="color:${this._textoSeg(this._col(g))}">${this._numCorto(v)}</span>
                                        </div>`;
                                    }).join('')}
                                </div>
                                <div class="hb-bar-lbl anio">${a}</div>
                            </div>`;
                        }).join('')}
                    </div>
                    <div class="hb-legend">${grupos.map(g => `<span class="hb-leg"><i style="background:${this._col(g)}"></i>${escText(g)}</span>`).join('')}</div>
                </div>
            </div>`;
    },

    // ---------- Líneas: comparativo año por mes ----------
    _graficoLineasAnios(filas) {
        const metrica = this._metrica;
        const etiqueta = { kilos: 'Tons', unidades: 'Un', m2: 'M²', ml: 'ml' }[metrica];
        const nombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const meses = this._mesSel.length ? [...this._mesSel].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        const anios = this._anios.length ? [...this._anios].sort() : [...new Set(filas.map(f => (f.mes || '').slice(0, 4)))].sort().slice(-3);
        const datos = {};
        for (const f of filas) {
            const a = (f.mes || '').slice(0, 4);
            const m = Number((f.mes || '').slice(5, 7));
            if (!anios.includes(a) || !meses.includes(m)) continue;
            datos[a] = datos[a] || {};
            datos[a][m] = (datos[a][m] || 0) + this._metricaVal(f);
        }
        const valores = anios.flatMap(a => meses.map(m => (datos[a] && datos[a][m]) || 0));
        const conDatos = valores.filter(v => v > 0);
        const maxDato = Math.max(...valores, 1);
        const minDato = conDatos.length ? Math.min(...conDatos) : 0;
        // Escala con ZOOM al rango de datos (como el Power BI original): las
        // variaciones mes a mes se ven ampliadas en vez de aplanadas contra el 0
        const rango = (maxDato - minDato) || maxDato * 0.2 || 1;
        const maxY = maxDato + rango * 0.12;
        const minY = Math.max(0, minDato - rango * 0.12);
        const W = 980, H = 320, padL = 52, padR = 24, padT = 26, padB = 42;
        const px = i => padL + (meses.length > 1 ? (i / (meses.length - 1)) * (W - padL - padR) : (W - padL - padR) / 2);
        const py = v => padT + (1 - (v - minY) / ((maxY - minY) || 1)) * (H - padT - padB);
        const colAnio = ['#1e3a8a', '#22c55e', '#f59e0b', '#67e8f9', '#e11d48', '#8b5cf6'];
        const colorDe = a => colAnio[anios.indexOf(a) % colAnio.length];
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">Comparativo año por mes · ${etiqueta}</span>
                    <div class="hb-chips">${anios.map(a => `<span class="hb-chip on" style="background:${colorDe(a)};border-color:${colorDe(a)};cursor:default">${a}</span>`).join('')}</div>
                </div>
                <div class="hb-chart">
                    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;font-family:inherit">
                        ${[0, 0.25, 0.5, 0.75, 1].map(p => {
                            const y = padT + p * (H - padT - padB);
                            const v = minY + (maxY - minY) * (1 - p);
                            return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>
                                    <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#94a3b8">${this._numCorto(v)}</text>`;
                        }).join('')}
                        ${meses.map((m, i) => `<text x="${px(i)}" y="${H - 14}" text-anchor="middle" font-size="11" fill="#64748b">${nombres[m - 1]}</text>`).join('')}
                        ${anios.map((a, ai) => {
                            const pts = meses.map((m, i) => [px(i), py((datos[a] && datos[a][m]) || 0)]);
                            const linea = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
                            // Etiqueta alternada por ano (arriba/abajo) para no
                            // encimarlas cuando las lineas se cruzan
                            const off = ai % 2 === 0 ? -11 : 17;
                            return `<polyline points="${linea}" fill="none" stroke="${colorDe(a)}" stroke-width="3" stroke-linejoin="round"/>`
                                + meses.map((m, i) => {
                                    const v = (datos[a] && datos[a][m]) || 0;
                                    return `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="4.5" fill="${colorDe(a)}"><title>${escText(a)} · ${nombres[m - 1]}: ${this._num(v, 1)} ${etiqueta}</title></circle>`
                                        + `<text x="${pts[i][0]}" y="${pts[i][1] + off}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${colorDe(a)}">${this._numCorto(v)}</text>`;
                                }).join('');
                        }).join('')}
                    </svg>
                </div>
            </div>`;
    },

    // ---------- Tabla Dif año vs año anterior (por mes) ----------
    _tablaDifAnios(filas) {
        const metrica = this._metrica;
        const etiqueta = { kilos: 'Tons', unidades: 'Un', m2: 'M²', ml: 'ml' }[metrica];
        const nombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const meses = this._mesSel.length ? [...this._mesSel].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        const anios = this._anios.length ? [...this._anios].sort() : [...new Set(filas.map(f => (f.mes || '').slice(0, 4)))].sort();
        const a2 = anios[anios.length - 1] || '';
        const a1 = anios[anios.length - 2] || String(Number(a2) - 1);
        const vPorAnio = {};
        for (const f of filas) {
            const a = (f.mes || '').slice(0, 4);
            const m = Number((f.mes || '').slice(5, 7));
            if (a !== a1 && a !== a2) continue;
            if (!meses.includes(m)) continue;
            vPorAnio[a] = vPorAnio[a] || {};
            vPorAnio[a][m] = (vPorAnio[a][m] || 0) + this._metricaVal(f);
        }
        let totalDif = 0;
        const filasHtml = meses.map(m => {
            const v1 = (vPorAnio[a1] && vPorAnio[a1][m]) || 0;
            const v2 = (vPorAnio[a2] && vPorAnio[a2][m]) || 0;
            const dif = v2 - v1;
            totalDif += dif;
            return `<tr>
                <td class="sticky name">${nombres[m - 1]}</td>
                <td class="dim">${this._num(v1, 1)}</td>
                <td><b>${this._num(v2, 1)}</b></td>
                <td class="${dif >= 0 ? 'hb-pos' : 'hb-neg'}">${dif >= 0 ? '+' : ''}${this._num(dif, 1)}</td>
            </tr>`;
        }).join('');
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Dif ${escText(a2)} / ${escText(a1)} · ${etiqueta}</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Mes</th><th>${escText(a1)}</th><th>${escText(a2)}</th><th class="tot">Diferencia</th></tr></thead>
                    <tbody>
                        ${filasHtml}
                        <tr class="total-row"><td class="sticky">Total</td>
                            <td>${this._num((vPorAnio[a1] ? Object.values(vPorAnio[a1]).reduce((s, v) => s + v, 0) : 0), 1)}</td>
                            <td>${this._num((vPorAnio[a2] ? Object.values(vPorAnio[a2]).reduce((s, v) => s + v, 0) : 0), 1)}</td>
                            <td class="${totalDif >= 0 ? 'hb-pos' : 'hb-neg'}">${totalDif >= 0 ? '+' : ''}${this._num(totalDif, 1)}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    // ---------- Tabla Grupo × Año (la métrica seleccionada) ----------
    _tablaGrupoAnio(filas) {
        const mapa = {};
        for (const f of filas) {
            const a = (f.mes || '').slice(0, 4);
            const k = f.grupo || 'Sin grupo';
            mapa[k] = mapa[k] || {};
            mapa[k][a] = (mapa[k][a] || 0) + this._metricaVal(f);
        }
        const anios = [...new Set(filas.map(f => (f.mes || '').slice(0, 4)))].sort();
        const grupos = Object.keys(mapa).sort((a, b) => {
            const sa = anios.reduce((s, an) => s + (mapa[a][an] || 0), 0);
            const sb = anios.reduce((s, an) => s + (mapa[b][an] || 0), 0);
            return sb - sa;
        });
        const etiqueta = { kilos: 'Tons', unidades: 'Un', m2: 'M²', ml: 'ml' }[this._metrica];
        const dec = this._metrica === 'kilos' ? 1 : 0;
        const tot = {};
        for (const an of anios) tot[an] = grupos.reduce((s, g) => s + (mapa[g][an] || 0), 0);
        const granTotal = anios.reduce((s, an) => s + tot[an], 0);
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">Grupo × Año · ${etiqueta}</span>
                    <div class="hb-chips">${['kilos', 'unidades', 'm2', 'ml'].map(m => `<button class="hb-chip ${this._metrica === m ? 'on' : ''}" onclick="App.modules.historico.setMetrica('${m}')">${m === 'kilos' ? 'Tons' : m === 'unidades' ? 'Un' : m === 'm2' ? 'M²' : 'ml'}</button>`).join('')}</div>
                </div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Grupo</th>${anios.map(a => `<th>${a}</th>`).join('')}<th class="tot">Total</th></tr></thead>
                    <tbody>
                        ${grupos.map(g => `<tr>
                            <td class="sticky name"><i class="hb-dot" style="background:${this._col(g)}"></i>${escText(g)}</td>
                            ${anios.map(a => {
                                const v = mapa[g][a] || 0;
                                return `<td class="${v ? '' : 'dim'}"><b>${this._num(v, dec)}</b></td>`;
                            }).join('')}
                            <td class="tot"><b>${this._num(anios.reduce((s, a) => s + (mapa[g][a] || 0), 0), dec)}</b></td>
                        </tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td>
                            ${anios.map(a => `<td>${this._num(tot[a], dec)}</td>`).join('')}
                            <td class="tot">${this._num(granTotal, dec)}</td>
                        </tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    // ============================================================
    // REPOSICIONES INTERNAS (mermas) con VALORIZACION en pesos
    // (precio de venta SAP por pedido+item x cantidad mermada)
    // ============================================================
    _repoFiltradas() {
        const datos = (this._repos && this._repos.detalle) || [];
        const contiene = (v, f) => !f || String(v || '').toLowerCase().includes(String(f).toLowerCase());
        return datos.filter(r => {
            const anio = (r.fecha || '').slice(0, 4);
            const mes = Number((r.fecha || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            // TODOS los filtros del panel aplican tambien a las mermas (antes el
            // valor mermado no cambiaba con familia/vendedor/entrega)
            if (!this._multiOk(r.cliente, 'cliente')) return false;
            if (!this._familiaOk(r)) return false;
            if (!this._multiOk(r.grupo, 'grupo')) return false;
            if (!this._multiOk(r.vendedor, 'vendedor')) return false;
            if (!this._multiOk(r.entrega, 'entrega')) return false;
            if (!contiene(r.causa, this._repoF.causa)) return false;
            if (!contiene(r.responsable_area, this._repoF.resp) && !contiene(r.responsable_nombre, this._repoF.resp)) return false;
            if (this._repoF.est.length && !this._repoF.est.includes(this._normTxt(r.estacion || ''))) return false;
            return true;
        });
    },
    setRepoEst(e) {
        const i = this._repoF.est.indexOf(e);
        if (i >= 0) this._repoF.est.splice(i, 1); else this._repoF.est.push(e);
        this._pintar();
    },
    setRepoF(campo, v) {
        this._repoF[campo] = v;
        // No repintar los propios buscadores (el input mantendria el foco)
        this._skipExtra = true;
        this._pintar();
        this._skipExtra = false;
    },
    // Normaliza textos para unificar variantes: 'ATRIL', 'Atril' y 'atril' son
    // lo mismo (sin distinguir mayusculas ni acentos)
    _normTxt(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    },
    setRepoMetrica(m) { this._repoMetrica = m; this._pintar(); },

    // ---- Drill-down de Reposiciones: clic en un informe filtra el detalle ----
    setRepoDrill(campo, key, label) {
        if (this._repoDrill && this._repoDrill.campo === campo && this._repoDrill.key === key) this._repoDrill = null;
        else this._repoDrill = { campo, key, label: label || key };
        this._pintar();
    },
    clearRepoDrill() { this._repoDrill = null; this._pintar(); },
    // Valor del campo de drill con la MISMA logica que las tablas/donuts
    _repoDrillVal(r, campo) {
        if (campo === 'responsable_area') return r.responsable_area || 'Sin responsable';
        if (campo === 'estacion') return r.estacion || 'Sin estación';
        return r[campo] || 'Sin dato';
    },
    _repoDrillFiltradas(det) {
        const d = this._repoDrill;
        if (!d) return det;
        return det.filter(r => {
            const crudo = String(this._repoDrillVal(r, d.campo) || 'Sin dato').trim() || 'Sin dato';
            return this._normTxt(crudo) === d.key;
        });
    },

    _repoExtraHtml() {
        const det = (this._repos && this._repos.detalle) || [];
        // Estaciones UNIFICADAS por clave normalizada (ATRIL / Atril / atril = 1
        // chip): la etiqueta visible es la variante mas frecuente, ordenadas por
        // frecuencia (las mas productivas primero)
        const mapa = {};
        for (const r of det) {
            const crudo = String(r.estacion || '').trim();
            if (!crudo) continue;
            const k = this._normTxt(crudo);
            if (!mapa[k]) mapa[k] = { etiqueta: crudo, n: 0, variantes: {} };
            mapa[k].n++;
            mapa[k].variantes[crudo] = (mapa[k].variantes[crudo] || 0) + 1;
        }
        for (const k of Object.keys(mapa)) {
            mapa[k].etiqueta = Object.entries(mapa[k].variantes).sort((a, b) => b[1] - a[1])[0][0];
        }
        const estaciones = Object.entries(mapa).sort((a, b) => b[1].n - a[1].n);
        return `
            <div class="hb-frow">
                <span class="hb-flbl">Estación</span>
                <div class="hb-chips">${estaciones.map(([k, v]) => `<button class="hb-chip ${this._repoF.est.includes(k) ? 'on' : ''}" onclick="App.modules.historico.setRepoEst('${k.replace(/'/g, "\\'")}')">${escText(v.etiqueta)}</button>`).join('')}</div>
            </div>`;
    },

    // Buscadores de la pestana reposiciones: se alinean en la MISMA fila de
    // buscadores generales, a continuacion de 'Buscar tipo entrega'
    _repoSelHtml() {
        return `
            <div class="hb-combo"><input class="hb-combo-input" placeholder="Buscar causa..." value="${escText(this._repoF.causa)}" oninput="App.modules.historico.setRepoF('causa', this.value)"></div>
            <div class="hb-combo"><input class="hb-combo-input" placeholder="Buscar responsable..." value="${escText(this._repoF.resp)}" oninput="App.modules.historico.setRepoF('resp', this.value)"></div>`;
    },

    _pintarReposiciones(filasKpi) {
        const det = this._repoFiltradas();
        // Kg fabricados del mismo filtro (partes de entrega = misma base KPI)
        const kgFab = filasKpi.reduce((s, f) => s + Number(f.kilos || 0), 0);
        const kgMerReal = det.reduce((s, r) => s + Number(r.kilos_merma || 0), 0);
        const valorizado = det.filter(r => r.valor != null);
        const valorTotal = valorizado.reduce((s, r) => s + Number(r.valor || 0), 0);
        const pctMerma = kgFab > 0 && kgMerReal > 0 ? (kgMerReal / kgFab) * 100 : null;
        return `
            <div class="rq-blocks auto">
                ${this._rqCard('🏭', 'azul', 'Kg fabricados', this._num(kgFab, 0), [
                    `<span class="rq-chip"><b>${this._num(kgFab / 1000, 1)}</b> t</span>`
                ])}
                ${this._rqCard('⚠', 'rojo', 'Kg mermados', this._num(kgMerReal, 0), [
                    `<span class="rq-chip r"><b>${this._num(kgMerReal / 1000, 1)}</b> t</span>`
                ])}
                ${this._rqCard('📉', 'naranja', '% de Merma', pctMerma != null ? this._num(pctMerma, 2) + '%' : '-', [
                    `<span class="rq-chip a"><b>${this._num(det.length, 0)}</b> registros</span>`
                ])}
                ${this._rqCard('💰', 'verde', 'Valor mermado ($)', this._num(valorTotal, 0), [
                    `<span class="rq-chip"><b>${this._num(valorizado.length, 0)}</b> con precio</span>`,
                    `<span class="rq-chip"><b>${this._num(det.length - valorizado.length, 0)}</b> s/precio</span>`
                ])}
            </div>
            <div class="hb-grid" style="align-items:flex-start">
                <div class="hb-kpis" style="width:330px;flex-shrink:0">
                    ${this._donutRepo('Causa de la merma', det, 'causa')}
                    ${this._tablaRepo('Responsable', det, r => r.responsable_area || 'Sin responsable', 'cantidad', 'kilos', false, 'responsable_area')}
                    ${this._donutRepo('SubCausa', det, 'subcausa')}
                    ${this._donutRepo('Estación de la merma', det, 'estacion')}
                </div>
                <div class="hb-main">
                    ${this._tablaDetalleRepo(this._repoDrillFiltradas(det))}
                    ${this._barrasRepo(det)}
                    ${this._tablaRepo('Área / estación de la merma', det, r => r.estacion || 'Sin estación', 'cantidad', 'kilos', true, 'estacion')}
                </div>
            </div>`;
    },

    _donutRepo(titulo, det, campo) {
        // Mismo agrupamiento que las tablas: variantes unificadas por clave
        // normalizada (ATRIL / Atril = 1 rebanada) y valor en kilos (o cantidad)
        const mapa = {};
        const variantes = {};
        let total = 0;
        for (const r of det) {
            const crudo = String(this._repoDrillVal(r, campo) || 'Sin dato').trim() || 'Sin dato';
            const k = this._normTxt(crudo) || 'sin dato';
            if (!mapa[k]) { mapa[k] = 0; variantes[k] = {}; }
            variantes[k][crudo] = (variantes[k][crudo] || 0) + 1;
            const v = Number(r.kilos_merma || 0) || Number(r.cantidad || 0);
            mapa[k] += v;
            total += v;
        }
        const escJs = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        let lista = Object.keys(mapa).map(k => ({
            k,
            v: mapa[k],
            etiqueta: Object.entries(variantes[k]).sort((a, b) => b[1] - a[1])[0][0]
        })).sort((a, b) => b.v - a.v);
        // Con muchas categorias (ej. Estaciones hay ~20) el resto se agrupa
        // en 'Otras' para que la dona y la leyenda cierren al 100%
        if (lista.length > 7) {
            const resto = lista.slice(6);
            lista = lista.slice(0, 6);
            lista.push({ k: '__otras__', v: resto.reduce((s, x) => s + x.v, 0), etiqueta: 'Otras (' + resto.length + ')', otras: true });
        }
        const paleta = ['#22c55e', '#67e8f9', '#1e3a8a', '#1e293b', '#f97316', '#fde047', '#94a3b8', '#8b5cf6'];
        let acum = 0;
        const stops = lista.map((f, i) => {
            const ini = acum;
            acum += total ? (f.v / total) * 100 : 0;
            return `${paleta[i % paleta.length]} ${ini}% ${acum}%`;
        }).join(', ');
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">${titulo}</span><span class="hb-sub2">por unidades</span></div>
                <div class="hb-pie-wrap">
                    <div class="hb-pie" style="background:conic-gradient(${stops})"><div class="hb-pie-hole"></div></div>
                    <div class="hb-pie-list">
                        ${lista.map((f, i) => {
            const on = this._repoDrill && this._repoDrill.campo === campo && this._repoDrill.key === f.k;
            const cls = f.otras ? 'hb-pie-item' : `hb-pie-item hb-drill-row${on ? ' hb-drill-on' : ''}`;
            const click = f.otras ? '' : ` onclick="App.modules.historico.setRepoDrill('${campo}','${escJs(f.k)}','${escJs(f.etiqueta)}')"`;
            return `<div class="${cls}"${click}><i style="background:${paleta[i % paleta.length]}"></i>
                                <span class="k" title="${escText(f.etiqueta)}">${escText(f.etiqueta)}</span>
                                <span class="v">${this._num(total ? (f.v / total) * 100 : 0, 1)}%</span>
                            </div>`;
        }).join('')}
                    </div>
                </div>
            </div>`;
    },

    _tablaRepo(titulo, det, campoFn, colCant, colKg, conColores, drillId) {
        // Selector de la unidad a mostrar (Un/M2/Kilos/ml) pero el VALOR $ SIEMPRE
        // drillId: campo del registro; al pinchar una fila el DETALLE se filtra
        const met = (this._repoMetrica && this._repoMetrica !== 'valor') ? this._repoMetrica : 'kilos';
        const etiqueta = { kilos: 'Kilos', unidades: 'Un', m2: 'M²', ml: 'ml' }[met];
        const val = r => met === 'unidades' ? Number(r.cantidad || 0)
            : met === 'm2' ? Number(r.m2_mermados || 0)
            : met === 'ml' ? Number(r.ml_merma || 0)
            : Number(r.kilos_merma || 0);
        const mapa = {};
        const variantes = {};
        for (const r of det) {
            const crudo = String(campoFn(r) || 'Sin dato').trim() || 'Sin dato';
            const k = this._normTxt(crudo) || 'sin dato';
            if (!mapa[k]) { mapa[k] = { v: 0, valor: 0 }; variantes[k] = {}; }
            variantes[k][crudo] = (variantes[k][crudo] || 0) + 1;
            mapa[k].v += val(r);
            mapa[k].valor += r.valor != null ? Number(r.valor || 0) : 0;
        }
        // Claves unificadas (PRODUCCION / Produccion / produccion = 1 fila):
        // la etiqueta visible es la variante mas frecuente
        const filas = Object.keys(mapa).map(k => ({
            k,
            datos: mapa[k],
            etiqueta: Object.entries(variantes[k]).sort((a, b) => b[1] - a[1])[0][0]
        })).sort((a, b) => b.datos.valor - a.datos.valor || b.datos.v - a.datos.v);
        const tot = { v: 0, valor: 0 };
        filas.forEach(f => { tot.v += f.datos.v; tot.valor += f.datos.valor; });
        const escJs = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">${titulo}</span>
                    <div class="hb-chips">${[['unidades', 'Un'], ['m2', 'M²'], ['kilos', 'Kilos'], ['ml', 'ml']].map(([m, l]) => `<button class="hb-chip ${met === m ? 'on' : ''}" onclick="App.modules.historico.setRepoMetrica('${m}')">${l}</button>`).join('')}</div>
                </div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">${titulo.split(' ')[0]}</th><th>${etiqueta}</th><th class="tot">Valor $</th></tr></thead>
                    <tbody>
                        ${filas.map(f => {
            const on = drillId && this._repoDrill && this._repoDrill.campo === drillId && this._repoDrill.key === f.k;
            return `<tr${drillId ? ` class="hb-drill-row${on ? ' hb-drill-on' : ''}" onclick="App.modules.historico.setRepoDrill('${drillId}','${escJs(f.k)}','${escJs(f.etiqueta)}')"` : ''}>
                            <td class="sticky name">${conColores ? `<i class="hb-dot" style="background:${this._col(f.etiqueta)}"></i>` : ''}${escText(f.etiqueta)}</td>
                            <td><b>${this._num(f.datos.v, 0)}</b></td>
                            <td class="tot ${f.datos.valor ? '' : 'dim'}">${f.datos.valor ? this._num(f.datos.valor, 0) : 's/precio'}</td>
                        </tr>`;
        }).join('')}
                        <tr class="total-row"><td class="sticky">Total</td><td>${this._num(tot.v, 0)}</td><td>${this._num(tot.valor, 0)}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    _tablaDetalleRepo(det) {
        const valorTotal = det.reduce((s, r) => s + (r.valor != null ? Number(r.valor) : 0), 0);
        const drill = this._repoDrill;
        // Se guarda lo mostrado (con filtros y drill) para exportarlo tal cual
        this._ultRepoDetalle = det;
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Detalle de reposiciones</span>
                    ${drill ? `<button class="hb-chip on" onclick="App.modules.historico.clearRepoDrill()" title="Quitar el filtro">✕ ${escText(drill.label)} · filtrado</button>` : ''}
                    <button class="btn btn-outline" style="margin-left:auto;padding:7px 14px;font-size:11.5px;font-weight:700" onclick="App.modules.historico.exportarDetalleRepo()">⬇ Exportar Excel</button>
                    <span class="hb-sub2">${this._num(det.length)} registros · valorizado ${this._num(valorTotal, 0)}</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Fecha</th><th>Enlace</th><th style="text-align:left">Producto</th><th style="text-align:left">Cliente</th><th style="text-align:left">Causa</th><th style="text-align:left">SubCausa</th><th style="text-align:left">Estación</th><th>Cant.</th><th>Kilos</th><th>Valor $</th></tr></thead>
                    <tbody>
                        ${det.map(r => `<tr>
                            <td class="sticky">${escText((r.fecha || '').split('-').reverse().join('-'))}</td>
                            <td>${escText(r.enlace || '')}</td>
                            <td style="text-align:left;font-weight:400" title="${escText(r.descripcion || '')}">${escText((r.descripcion || '').slice(0, 42))}</td>
                            <td style="text-align:left;font-weight:400" title="${escText(r.cliente || '')}">${escText((r.cliente || '').slice(0, 28))}</td>
                            <td style="text-align:left">${escText(r.causa || '')}</td>
                            <td style="text-align:left">${escText(r.subcausa || '')}</td>
                            <td style="text-align:left">${escText(r.estacion || '')}</td>
                            <td>${this._num(r.cantidad, 0)}</td>
                            <td><b>${this._num(r.kilos_merma, 0)}</b></td>
                            <td class="${r.valor != null ? '' : 'dim'}">${r.valor != null ? this._num(r.valor, 0) : 's/precio'}</td>
                        </tr>`).join('')}
                    </tbody>
                    <tfoot><tr class="total-row"><td class="sticky">Total</td><td></td><td></td><td></td><td></td><td></td><td></td>
                        <td>${this._num(det.reduce((s, r) => s + Number(r.cantidad || 0), 0), 0)}</td>
                        <td>${this._num(det.reduce((s, r) => s + Number(r.kilos_merma || 0), 0), 0)}</td>
                        <td>${this._num(valorTotal, 0)}</td></tr></tfoot>
                </table></div>
            </div>`;
    },

    // ---------- Barras de merma con las 4 unidades + VALOR ----------
    _barrasRepo(det) {
        const met = this._repoMetrica || 'kilos';
        const etiqueta = { kilos: 'Kilos', unidades: 'Un', m2: 'M²', ml: 'ml', valor: 'Valor $' }[met];
        const dec = met === 'kilos' || met === 'valor' ? 0 : (met === 'm2' || met === 'ml' ? 0 : 0);
        const val = r => met === 'valor' ? Number(r.valor || 0)
            : met === 'unidades' ? Number(r.cantidad || 0)
            : met === 'm2' ? Number(r.m2_mermados || 0)
            : met === 'ml' ? Number(r.ml_merma || 0)
            : Number(r.kilos_merma || 0);
        // Por DIA si el rango es corto, por MES si hay mas de 90 dias con datos
        const dias = new Set(det.map(r => r.fecha).filter(Boolean));
        const usoDia = dias.size <= 90;
        const mapa = {};
        for (const r of det) {
            const k = usoDia ? (r.fecha || '') : (r.fecha || '').slice(0, 7);
            mapa[k] = (mapa[k] || 0) + val(r);
        }
        const claves = Object.keys(mapa).sort();
        const max = Math.max(...claves.map(k => mapa[k]), 1);
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">Merma ${usoDia ? 'por día' : 'por mes'} · ${etiqueta}</span>
                    <div class="hb-chips">${[['kilos', 'Kilos'], ['unidades', 'Un'], ['m2', 'M²'], ['ml', 'ml'], ['valor', 'Valor $']].map(([m, l]) => `<button class="hb-chip ${met === m ? 'on' : ''}" onclick="App.modules.historico.setRepoMetrica('${m}')">${l}</button>`).join('')}</div>
                </div>
                <div class="hb-bars-wrap" style="padding:14px 16px"><div class="hb-bars" style="height:220px">
                    ${claves.map(k => `<div class="hb-bar-col">
                        <div class="hb-bar-total">${this._num(mapa[k], dec)}</div>
                        <div class="hb-bar" style="height:${Math.max((mapa[k] / max) * 100, 2)}%;background:#22c55e" title="${escText(k)}: ${this._num(mapa[k], dec)} ${etiqueta}"></div>
                        <div class="hb-bar-lbl">${escText(usoDia ? k.slice(8) + '/' + k.slice(5, 7) : k)}</div>
                    </div>`).join('')}
                </div></div>
            </div>`;
    },

    // ============================================================
    // KPI PEDIDOS INGRESADOS (por FIngreso de SAP) con valorizacion
    // ============================================================
    _pedFiltradas() {
        const datos = (this._ped && this._ped.filas) || [];
        const contiene = (v, f) => !f || String(v || '').toLowerCase().includes(String(f).toLowerCase());
        return datos.filter(r => {
            const anio = (r.mes || '').slice(0, 4);
            const mes = Number((r.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            if (!this._multiOk(r.cliente, 'cliente')) return false;
            if (!this._multiOk(r.vendedor, 'vendedor', this._pedF.vendedor)) return false;
            if (!this._multiOk(r.grupo, 'grupo')) return false;
            if (!contiene(r.tipo, this._pedF.tipo)) return false;
            if (!this._familiaOk(r)) return false;
            if (this._pedF.grupo.length && !this._pedF.grupo.includes(this._normTxt(r.grupo || ''))) return false;
            return true;
        });
    },
    setPedGrupo(g) {
        const i = this._pedF.grupo.indexOf(g);
        if (i >= 0) this._pedF.grupo.splice(i, 1); else this._pedF.grupo.push(g);
        this._pintar();
    },
    setPedF(campo, v) {
        this._pedF[campo] = v;
        this._skipExtra = true;
        this._pintar();
        this._skipExtra = false;
    },
    _pedExtraHtml() {
        const datos = (this._ped && this._ped.filas) || [];
        const cuenta = {};
        for (const r of datos) {
            const k = this._normTxt(r.grupo || '');
            if (!k) continue;
            cuenta[k] = cuenta[k] || { etiqueta: r.grupo, n: 0 };
            cuenta[k].n++;
        }
        const grupos = Object.entries(cuenta).sort((a, b) => b[1].n - a[1].n);
        return `
            <div class="hb-frow">
                <span class="hb-flbl">Grupo</span>
                <div class="hb-chips">${grupos.map(([k, v]) => `<button class="hb-chip ${this._pedF.grupo.includes(k) ? 'on' : ''}" onclick="App.modules.historico.setPedGrupo('${k.replace(/'/g, "\\'")}')"><i class="hb-dot" style="background:${this._col(v.etiqueta)}"></i>${escText(v.etiqueta)}</button>`).join('')}</div>
            </div>
            <div class="hb-frow selects">
                <div class="hb-combo"><input class="hb-combo-input" placeholder="Buscar tipo (normal/express/reposición)..." value="${escText(this._pedF.tipo)}" oninput="App.modules.historico.setPedF('tipo', this.value)"></div>
            </div>`;
    },

    _pintarPedidos() {
        const filas = this._pedFiltradas();
        if (!filas.length) return '<div class="hb-loading">Sin datos con los filtros seleccionados</div>';
        const tot = { unidades: 0, kilos: 0, m2: 0, ml: 0, valor: 0, ent_kg: 0 };
        const ovs = new Set();
        for (const f of filas) {
            tot.unidades += Number(f.unidades || 0);
            tot.kilos += Number(f.kilos || 0);
            tot.m2 += Number(f.m2 || 0);
            tot.ml += Number(f.ml || 0);
            tot.valor += Number(f.valor || 0);
            tot.ent_kg += Number(f.ent_kg || 0);
            if (f.pedido) ovs.add(String(f.pedido));
        }
        const tons = tot.kilos / 1000;
        const pctCumpl = tot.kilos > 0 ? (tot.ent_kg / tot.kilos) * 100 : 0;
        // Dias con ingreso del filtro y promedio/dia
        let dias = 0;
        for (const d of ((this._ped && this._ped.dias_por_mes) || [])) {
            const anio = (d.mes || '').slice(0, 4);
            const m = Number((d.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) continue;
            if (this._mesSel.length && !this._mesSel.includes(m)) continue;
            dias += Number(d.dias || 0);
        }
        const promDia = dias > 0 ? tons / dias : 0;
        // Venta proyectada al cierre del ultimo mes filtrado (ritmo x dias del mes)
        const mesesFil = [...new Set(filas.map(f => f.mes))].sort();
        const ultMes = mesesFil[mesesFil.length - 1] || '';
        const diasDelMes = ultMes ? new Date(Number(ultMes.slice(0, 4)), Number(ultMes.slice(5, 7)), 0).getDate() : 30;
        const proyectada = promDia * diasDelMes;
        // Comparacion contra el mismo periodo del anio anterior
        const anioSel = this._anios.length ? [...this._anios].sort().slice(-1)[0]
            : (filas.map(f => (f.mes || '').slice(0, 4)).sort().slice(-1)[0] || '');
        const tonsPrev = (this._anios.length <= 1) ? (this._ped.filas || []).filter(f => {
            if ((f.mes || '').slice(0, 4) !== String(Number(anioSel) - 1)) return false;
            if (this._mesSel.length && !this._mesSel.includes(Number((f.mes || '').slice(5, 7)))) return false;
            if (!this._pedF.grupo.length || this._pedF.grupo.includes(this._normTxt(f.grupo || ''))) return true;
            return false;
        }).reduce((s, f) => s + Number(f.kilos || 0), 0) / 1000 : 0;
        const varPct = tonsPrev > 0 ? ((tons - tonsPrev) / tonsPrev) * 100 : null;
        return `
            <div class="rq-blocks auto">
                ${this._rqCard('📥', 'verde', 'Tons. ingresadas (FIngreso SAP)', this._num(tons, 1), [
                    `<span class="rq-chip"><b>${this._num(tonsPrev, 1)}</b> vs año pasado</span>`,
                    varPct != null ? `<span class="rq-chip ${varPct >= 0 ? 'g' : 'r'}"><b>${this._num(Math.abs(varPct), 1)}% ${varPct >= 0 ? '↑' : '↓'}</b></span>` : ''
                ])}
                ${this._rqCard('⏱', 'azul', 'Tons. promedio / día', this._num(promDia, 1), [
                    `<span class="rq-chip"><b>${this._num(dias, 0)}</b> días con ingreso</span>`,
                    `<span class="rq-chip"><b>${this._num(proyectada, 1)}</b> venta proyectada al cierre</span>`
                ])}
                ${this._rqCard('📦', 'morado', 'Las 4 unidades', this._num(tot.unidades, 0) + ' <small>un</small>', [
                    `<span class="rq-chip"><b>${this._num(tot.m2, 0)}</b> M²</span>`,
                    `<span class="rq-chip"><b>${this._num(tot.kilos, 0)}</b> Kilos</span>`,
                    `<span class="rq-chip"><b>${this._num(tot.ml, 0)}</b> ml</span>`
                ])}
                ${this._rqCard('🧾', 'naranja', 'Resumen', '$' + this._num(tot.valor, 0) + ' <small>valor ingresado</small>', [
                    `<span class="rq-chip"><b>${this._num(ovs.size, 0)}</b> pedidos (OVs)</span>`,
                    `<span class="rq-chip"><b>${this._num((tot.kilos - tot.ent_kg) / 1000, 1)}</b> t pendientes de entrega</span>`
                ])}
            </div>
            <div class="hb-grid" style="align-items:stretch">
                <div class="hb-kpis" style="width:250px;flex-shrink:0">
                    <div class="hb-card" style="text-align:center;padding:10px 14px 14px">
                        <div class="hb-card-title" style="color:#d97706">Medidor de venta · % cumplimiento</div>
                        <svg viewBox="0 0 200 112" style="width:100%;margin-top:8px">
                            <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#e2e8f0" stroke-width="22" stroke-linecap="round"/>
                            <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#22c55e" stroke-width="22" stroke-linecap="round" stroke-dasharray="251" stroke-dashoffset="${251 - 2.51 * Math.min(pctCumpl, 100)}"/>
                        </svg>
                        <div style="font-size:28px;font-weight:800;margin-top:-18px">${this._num(pctCumpl, 1)}%</div>
                        <div style="font-size:9px;color:#94a3b8;display:flex;justify-content:space-between"><span>0%</span><span>100%</span></div>
                        <div style="font-size:9.5px;color:#94a3b8;margin-top:6px">entregado a bodega ÷ ingresado</div>
                    </div>
                </div>
                <div class="hb-main">
                    ${this._graficoPedidosMes(filas)}
                    <div class="hb-bottom" style="grid-template-columns:1.2fr 1fr 1fr">
                        ${this._tablaPedidos('Por vendedor', filas, r => r.vendedor || 'Sin vendedor')}
                        ${this._tablaPedidos('Por tipo de venta', filas, r => r.tipo || 'Normal')}
                        ${this._barrasCumplimientoGrupo(filas)}
                    </div>
                </div>
            </div>`;
    },

    _graficoPedidosMes(filas) {
        const met = this._pedMetrica;
        const val = f => met === 'valor' ? Number(f.valor || 0)
            : met === 'unidades' ? Number(f.unidades || 0)
            : met === 'm2' ? Number(f.m2 || 0)
            : met === 'ml' ? Number(f.ml || 0)
            : Number(f.kilos || 0) / 1000;
        const etiqueta = { kilos: 'Tons', unidades: 'Un', m2: 'M²', ml: 'ml', valor: 'Valor $' }[met];
        // Vista por MES (agrupado) o DIA a dia
        const porDia = this._pedVista === 'dia';
        const porMes = {};
        const gruposSet = new Set();
        for (const f of filas) {
            const k = porDia ? (f.dia || f.mes) : f.mes;
            const v = val(f);
            porMes[k] = porMes[k] || { total: 0, porGrupo: {} };
            porMes[k].porGrupo[f.grupo] = (porMes[k].porGrupo[f.grupo] || 0) + v;
            porMes[k].total += v;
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
            <div class="hb-card" style="margin-top:12px">
                <div class="hb-card-head">
                    <span class="hb-card-title">Ingresado por ${porDia ? 'día' : 'fecha'} y grupo · ${etiqueta}</span>
                    <div class="hb-chips">
                        <button class="hb-chip ${!porDia ? 'on' : ''}" onclick="App.modules.historico.setPedVista('mes')">Por mes</button>
                        <button class="hb-chip ${porDia ? 'on' : ''}" onclick="App.modules.historico.setPedVista('dia')">Por día</button>
                        ${[['kilos', 'Tons'], ['unidades', 'Un'], ['m2', 'M²'], ['ml', 'ml'], ['valor', 'Valor $']].map(([m, l]) => `<button class="hb-chip ${met === m ? 'on' : ''}" onclick="App.modules.historico.setPedMetrica('${m}')">${l}</button>`).join('')}
                    </div>
                </div>
                <div class="hb-chart">
                    <div class="hb-bars">
                        ${meses.map(m => {
                            const d = porMes[m];
                            return `<div class="hb-bar-col">
                                <div class="hb-bar-total" style="cursor:pointer" title="Ver los pedidos de ${porDia ? 'este día' : 'este mes'}" onclick="App.modules.historico.detallePedidos('${m}','')">${this._numCorto(d.total)}</div>
                                <div class="hb-bar" style="height:${Math.max((d.total / max) * 100, 2)}%">
                                    ${grupos.map(g => {
                                        const v = d.porGrupo[g] || 0;
                                        if (!v) return '';
                                        return `<div class="hb-seg" style="flex:${v};background:${this._col(g)};cursor:pointer" title="${escText(g)}: ${this._num(v, 1)} ${etiqueta} — pincha para ver los pedidos" onclick="App.modules.historico.detallePedidos('${m}','${String(g).replace(/'/g, "\\'")}')" onmouseover="this.style.filter='brightness(1.15)'" onmouseout="this.style.filter=''"><span class="hb-seg-val" style="color:${this._textoSeg(this._col(g))}">${this._numCorto(v)}</span></div>`;
                                    }).join('')}
                                </div>
                                <div class="hb-bar-lbl" style="cursor:pointer" title="Ver los pedidos de ${porDia ? 'este día' : 'este mes'}" onclick="App.modules.historico.detallePedidos('${m}','')">${porDia ? escText(m.slice(8) + '/' + m.slice(5, 7)) : escText(m.slice(5) + '/' + m.slice(2, 4))}</div>
                            </div>`;
                        }).join('')}
                    </div>
                    <div class="hb-legend">${grupos.map(g => `<span class="hb-leg" style="cursor:pointer" title="Ver todos los pedidos de ${escText(g)} en el periodo filtrado" onclick="App.modules.historico.detallePedidos('','${String(g).replace(/'/g, "\\'")}')"><i style="background:${this._col(g)}"></i>${escText(g)}</span>`).join('')}</div>
                    <div style="font-size:9.5px;color:#94a3b8;margin-top:4px">Pincha un tramo de la barra (o un grupo en la leyenda) para ver qué pedidos lo componen</div>
                </div>
            </div>`;
    },
    setPedVista(v) { this._pedVista = v; this._pintar(); },
    setPedMetrica(m) { this._pedMetrica = m; this._pintar(); },

    // ---------- DETALLE: pedidos (OVs) que componen un tramo del grafico ----------
    // clave = 'YYYY-MM-DD' (dia), 'YYYY-MM' (mes) o '' (todo el periodo);
    // grupo = nombre del grupo o '' (todos).
    detallePedidos(clave, grupo) {
        let filas = this._pedFiltradas();
        if (clave) filas = filas.filter(f => (clave.length > 7 ? (f.dia || f.mes) : f.mes) === clave);
        if (grupo) filas = filas.filter(f => (f.grupo || 'Sin grupo') === grupo);
        if (!filas.length) { App.showAlert('Sin pedidos para ese tramo con los filtros actuales', 'warning'); return; }
        // Un pedido puede venir partido (por familia/cliente): se agrega por OV
        const porOv = new Map();
        for (const f of filas) {
            const k = String(f.pedido || '-') + '|' + String(f.cliente || '');
            let r = porOv.get(k);
            if (!r) {
                r = {
                    pedido: f.pedido || '-', cliente: f.cliente || '', vendedor: f.vendedor || '',
                    tipo: f.tipo || 'Normal', grupo: f.grupo || '', dia: f.dia || f.mes,
                    familias: new Set(), un: 0, kg: 0, m2: 0, ml: 0, valor: 0, ent: 0
                };
                porOv.set(k, r);
            }
            const fam = (f.familia_padre && f.familia_padre !== 'Sin familia') ? f.familia_padre : (f.familia || '');
            if (fam && fam !== 'Sin familia') r.familias.add(fam);
            r.un += Number(f.unidades || 0); r.kg += Number(f.kilos || 0);
            r.m2 += Number(f.m2 || 0); r.ml += Number(f.ml || 0);
            r.valor += Number(f.valor || 0); r.ent += Number(f.ent_kg || 0);
        }
        const lista = [...porOv.values()].sort((a, b) => b.kg - a.kg);
        this._ultDetalle = lista;
        this._ultDetalleCtx = { clave, grupo };
        const tit = (clave
            ? (clave.length > 7 ? clave.split('-').reverse().join('/') : 'Mes ' + clave.slice(5) + '/' + clave.slice(0, 4))
            : 'Todo el periodo') + (grupo ? ' · ' + grupo : '');
        const tot = lista.reduce((a, r) => ({
            un: a.un + r.un, kg: a.kg + r.kg, m2: a.m2 + r.m2, ml: a.ml + r.ml,
            valor: a.valor + r.valor, ent: a.ent + r.ent
        }), { un: 0, kg: 0, m2: 0, ml: 0, valor: 0, ent: 0 });
        const th = 'text-align:left;padding:7px 8px;border-bottom:1px solid #e4e9f0;font-size:10px;letter-spacing:.5px;text-transform:uppercase;color:#8494a8;white-space:nowrap';
        const td = 'padding:6px 8px;border-bottom:1px solid #f1f5f9';
        let ov = document.getElementById('hbDetalleOverlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'hbDetalleOverlay';
            ov.style.cssText = 'display:none;position:fixed;inset:0;z-index:99;align-items:center;justify-content:center;background:rgba(15,23,42,.5);backdrop-filter:blur(4px)';
            ov.addEventListener('click', () => { ov.style.display = 'none'; });
            document.body.appendChild(ov);
        }
        ov.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:94%;max-width:1020px;max-height:86vh;overflow:auto;box-shadow:0 20px 60px rgba(15,23,42,.3)" onclick="event.stopPropagation()">
                <div style="padding:16px 22px;border-bottom:1px solid #e4e9f0;display:flex;align-items:center;justify-content:space-between;gap:10px">
                    <div>
                        <h3 style="margin:0;font-size:15px;font-weight:700">Detalle de pedidos · ${escText(tit)}</h3>
                        <div style="font-size:11px;color:#64748b;margin-top:2px">${this._num(lista.length, 0)} pedidos (OVs) · ${this._num(tot.kg / 1000, 1)} t · $${this._num(tot.valor, 0)} — con los filtros activos de la pestaña</div>
                    </div>
                    <button onclick="document.getElementById('hbDetalleOverlay').style.display='none'" style="width:28px;height:28px;border-radius:8px;border:none;background:#f1f5f9;color:#64748b;cursor:pointer">✕</button>
                </div>
                <div style="padding:14px 22px">
                    <table style="width:100%;border-collapse:collapse;font-size:11.5px">
                        <thead><tr>
                            <th style="${th}">OV</th><th style="${th}">Fecha</th><th style="${th}">Cliente</th>
                            <th style="${th}">Familia</th><th style="${th}">Tipo</th>
                            <th style="${th};text-align:right">Un</th><th style="${th};text-align:right">Kg</th>
                            <th style="${th};text-align:right">M²</th><th style="${th};text-align:right">ml</th>
                            <th style="${th};text-align:right">Valor $</th><th style="${th};text-align:right">Entregado</th>
                        </tr></thead>
                        <tbody>
                        ${lista.map(r => `<tr>
                            <td style="${td};font-weight:700">${escText(r.pedido)}</td>
                            <td style="${td};white-space:nowrap">${escText(String(r.dia || '').split('-').reverse().join('/'))}</td>
                            <td style="${td}" title="${escText(r.cliente)}">${escText(r.cliente || '-')}</td>
                            <td style="${td}">${escText([...r.familias].join(', ') || '-')}</td>
                            <td style="${td}">${escText(r.tipo || '-')}</td>
                            <td style="${td};text-align:right">${this._num(r.un, 0)}</td>
                            <td style="${td};text-align:right"><b>${this._num(r.kg, 0)}</b></td>
                            <td style="${td};text-align:right">${this._num(r.m2, 1)}</td>
                            <td style="${td};text-align:right">${this._num(r.ml, 0)}</td>
                            <td style="${td};text-align:right">${r.valor ? '$' + this._num(r.valor, 0) : '<span style="color:#cbd5e1">s/precio</span>'}</td>
                            <td style="${td};text-align:right">${r.kg > 0 ? this._num((r.ent / r.kg) * 100, 0) + '%' : '-'}</td>
                        </tr>`).join('')}
                        <tr style="background:#f8fafc;font-weight:700">
                            <td style="${td}">Total</td><td style="${td}"></td><td style="${td}"></td><td style="${td}"></td><td style="${td}"></td>
                            <td style="${td};text-align:right">${this._num(tot.un, 0)}</td>
                            <td style="${td};text-align:right">${this._num(tot.kg, 0)}</td>
                            <td style="${td};text-align:right">${this._num(tot.m2, 1)}</td>
                            <td style="${td};text-align:right">${this._num(tot.ml, 0)}</td>
                            <td style="${td};text-align:right">$${this._num(tot.valor, 0)}</td>
                            <td style="${td};text-align:right">${tot.kg > 0 ? this._num((tot.ent / tot.kg) * 100, 0) + '%' : '-'}</td>
                        </tr>
                        </tbody>
                    </table>
                </div>
                <div style="padding:14px 22px 18px;display:flex;gap:8px;justify-content:flex-end;border-top:1px solid #e4e9f0">
                    <button class="btn btn-outline" onclick="document.getElementById('hbDetalleOverlay').style.display='none'">Cerrar</button>
                    <button class="btn btn-primary" onclick="App.modules.historico.exportarDetallePedidos()">⬇ Exportar Excel</button>
                </div>
            </div>`;
        ov.style.display = 'flex';
    },

    exportarDetallePedidos() {
        const lista = this._ultDetalle || [];
        const XLSXLib = window.XLSX;
        if (!lista.length) return;
        if (!XLSXLib) { App.showAlert('Librería XLSX no cargada', 'danger'); return; }
        const rows = lista.map(r => ({
            'OV': r.pedido,
            'Fecha': String(r.dia || ''),
            'Cliente': r.cliente,
            'Familia': [...r.familias].join(', '),
            'Tipo venta': r.tipo,
            'Vendedor': r.vendedor,
            'Unidades': r.un,
            'Kilos': Math.round(r.kg),
            'M2': Math.round(r.m2 * 10) / 10,
            'ml': Math.round(r.ml),
            'Valor': Math.round(r.valor),
            '% entregado': r.kg > 0 ? Math.round((r.ent / r.kg) * 100) : ''
        }));
        const ws = XLSXLib.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 10 }, { wch: 11 }, { wch: 36 }, { wch: 20 }, { wch: 12 }, { wch: 18 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 12 }, { wch: 10 }];
        const wb = XLSXLib.utils.book_new();
        XLSXLib.utils.book_append_sheet(wb, ws, 'Detalle pedidos');
        const ctx = this._ultDetalleCtx || {};
        XLSXLib.writeFile(wb, 'detalle_pedidos_' + (ctx.clave || 'periodo') + (ctx.grupo ? '_' + String(ctx.grupo).replace(/\s+/g, '_') : '') + '.xlsx');
    },

    // Exporta el DETALLE DE RECLAMOS tal como se muestra (con filtros, drill
    // y año/mes seleccionados) a Excel
    exportarDetalleRec() {
        const lista = this._ultRecDetalle || [];
        const XLSXLib = window.XLSX;
        if (!lista.length) { App.showAlert('No hay reclamos para exportar', 'warning'); return; }
        if (!XLSXLib) { App.showAlert('Librería XLSX no cargada', 'danger'); return; }
        const rows = lista.map(r => {
            const u = this._recUnidades(r);
            return {
                'N°': r.numero_reclamo,
                'Fecha': String(r.fecha || '').split('-').reverse().join('-'),
                'Cliente': r.cliente || '',
                'Orden (OV)': r.numero_orden || '',
                'Item': r.items_txt || '',
                'Motivo': r.motivo || '',
                'Responsable': this._respNormalizado(r),
                'Área involucrada': this._areaDe(r),
                'Estado': r.estado || '',
                'Resolución': r.resolucion || 'Sin resolver',
                'Un': u.un,
                'M²': Math.round(u.m2 * 100) / 100,
                'Kilos': Math.round(u.kg * 100) / 100,
                'Costo $': u.costo
            };
        });
        const ws = XLSXLib.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 8 }, { wch: 11 }, { wch: 32 }, { wch: 16 }, { wch: 10 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 26 }, { wch: 7 }, { wch: 8 }, { wch: 8 }, { wch: 12 }];
        const wb = XLSXLib.utils.book_new();
        XLSXLib.utils.book_append_sheet(wb, ws, 'Detalle reclamos');
        const drill = this._recDrill;
        XLSXLib.writeFile(wb, 'detalle_reclamos' + (drill ? '_' + String(drill.label).replace(/\s+/g, '_') : '') + '.xlsx');
    },

    // Exporta el DETALLE DE REPOSICIONES tal como se muestra (con filtros,
    // estacion/causa y drill activo) a Excel
    exportarDetalleRepo() {
        const lista = this._ultRepoDetalle || [];
        const XLSXLib = window.XLSX;
        if (!lista.length) { App.showAlert('No hay reposiciones para exportar', 'warning'); return; }
        if (!XLSXLib) { App.showAlert('Librería XLSX no cargada', 'danger'); return; }
        const rows = lista.map(r => ({
            'Fecha': String(r.fecha || '').split('-').reverse().join('-'),
            'Enlace': r.enlace || '',
            'Producto': r.descripcion || '',
            'Cliente': r.cliente || '',
            'Causa': r.causa || '',
            'SubCausa': r.subcausa || '',
            'Estación': r.estacion || '',
            'Responsable': r.responsable_area || 'Sin responsable',
            'Cant.': Number(r.cantidad || 0),
            'Kilos': Number(r.kilos_merma || 0),
            'M²': Number(r.m2_mermados || 0),
            'ml': Number(r.ml_merma || 0),
            'Valor $': r.valor != null ? Number(r.valor) : 's/precio'
        }));
        const ws = XLSXLib.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 11 }, { wch: 14 }, { wch: 42 }, { wch: 28 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 20 }, { wch: 7 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 12 }];
        const wb = XLSXLib.utils.book_new();
        XLSXLib.utils.book_append_sheet(wb, ws, 'Detalle reposiciones');
        const drill = this._repoDrill;
        XLSXLib.writeFile(wb, 'detalle_reposiciones' + (drill ? '_' + String(drill.label).replace(/\s+/g, '_') : '') + '.xlsx');
    },

    _tablaPedidos(titulo, filas, campoFn) {
        const mapa = {};
        const variantes = {};
        for (const f of filas) {
            const crudo = String(campoFn(f) || 'Sin dato').trim() || 'Sin dato';
            const k = this._normTxt(crudo);
            if (!mapa[k]) { mapa[k] = { ovs: new Set(), kilos: 0, valor: 0 }; variantes[k] = {}; }
            variantes[k][crudo] = (variantes[k][crudo] || 0) + 1;
            if (f.pedido) mapa[k].ovs.add(String(f.pedido));
            mapa[k].kilos += Number(f.kilos || 0);
            mapa[k].valor += Number(f.valor || 0);
        }
        const filasT = Object.keys(mapa).map(k => ({
            etiqueta: Object.entries(variantes[k]).sort((a, b) => b[1] - a[1])[0][0],
            ovs: mapa[k].ovs.size, tons: mapa[k].kilos / 1000, valor: mapa[k].valor
        })).sort((a, b) => b.tons - a.tons);
        const maxT = Math.max(...filasT.map(f => f.tons), 1);
        const tot = { ovs: 0, tons: 0, valor: 0 };
        filasT.forEach(f => { tot.ovs += f.ovs; tot.tons += f.tons; tot.valor += f.valor; });
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">${titulo}</span><span class="hb-sub2">OVs · tons · valor</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Nombre</th><th>OVs</th><th>Tons</th><th class="tot">Valor $</th></tr></thead>
                    <tbody>
                        ${filasT.slice(0, 12).map(f => `<tr>
                            <td class="sticky name" title="${escText(f.etiqueta)}">${escText(f.etiqueta)}</td>
                            <td>${this._num(f.ovs, 0)}</td>
                            <td><b>${this._num(f.tons, 1)}</b></td>
                            <td class="tot ${f.valor ? '' : 'dim'}">${f.valor ? this._num(f.valor, 0) : 's/precio'}</td>
                        </tr>`).join('')}
                        <tr class="total-row"><td class="sticky">Total</td><td>${this._num(tot.ovs, 0)}</td><td>${this._num(tot.tons, 1)}</td><td>${this._num(tot.valor, 0)}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    _barrasCumplimientoGrupo(filas) {
        const mapa = {};
        for (const f of filas) {
            const k = f.grupo || 'Sin grupo';
            if (!mapa[k]) mapa[k] = { kg: 0, ent: 0 };
            mapa[k].kg += Number(f.kilos || 0);
            mapa[k].ent += Number(f.ent_kg || 0);
        }
        const grupos = Object.entries(mapa).sort((a, b) => b[1].kg - a[1].kg);
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Ingresado vs entregado por grupo</span><span class="hb-sub2">% cumplimiento</span></div>
                <div class="hb-hbars">
                    ${grupos.map(([g, v]) => {
                        const pct = v.kg > 0 ? (v.ent / v.kg) * 100 : 0;
                        return `<div class="hb-hbar-row">
                            <div class="hb-hbar-lbl"><i class="hb-dot" style="background:${this._col(g)}"></i>${escText(g)}</div>
                            <div class="hb-hbar-track" style="display:flex"><div style="width:${Math.min(pct, 100)}%;background:#22c55e;height:100%"></div><div style="width:${Math.max(100 - pct, 0)}%;background:#8b5cf6;height:100%"></div></div>
                            <div class="hb-hbar-val">${this._num(pct, 1)}%</div>
                        </div>`;
                    }).join('')}
                    <div class="hb-legend"><span class="hb-leg"><i style="background:#22c55e"></i>Entregado a bodega</span><span class="hb-leg"><i style="background:#8b5cf6"></i>Pendiente de entrega</span></div>
                </div>
            </div>`;
    },

    // ============================================================
    // RECLAMOS Y DEVOLUCIONES (valorizados con costo_total + 4 unidades
    // calculadas desde los items del reclamo)
    // ============================================================
    _recUnidades(r) {
        // Las 4 unidades de las piezas reclamadas (los items ya traen kg y m2)
        // y el COSTO con la formula canonica del sistema (cantidad x valor_unitario)
        const un = { un: 0, m2: 0, kg: 0, ml: 0, costo: 0 };
        let items = r.items;
        if (typeof items === 'string') { try { items = JSON.parse(items); } catch (e) { items = []; } }
        for (const it of (Array.isArray(items) ? items : [])) {
            const cant = Number(it.cantidad) || 1;
            un.un += cant;
            un.m2 += Number(it.m2 || 0);
            un.kg += Number(it.kg || 0);
            un.ml += (2 * (Number(it.ancho || 0) + Number(it.alto || 0)) / 1000) * cant;
        }
        // COSTO: SIEMPRE valorizado desde el Excel de precios SAP importado
        // (sap_precios: pedido + item + valor unitario) - nunca de datos capturados.
        // Lo RECHAZADO no se valora (no hay perdida).
        un.costo = /rechaz/i.test(String(r.resolucion || '')) ? 0 : Number(r.valor || 0);
        return un;
    },
    _recFiltradas() {
        const datos = (this._rec && this._rec.detalle) || [];
        // Búsqueda SIN distinguir mayúsculas/acentos: con los responsables
        // nuevos ('Producción', 'Instalación') escribir 'produccion' debe
        // encontrarlos. El filtro responsable cubre responsable Y área.
        const busca = (v, f) => !f || this._normTxt(v).includes(this._normTxt(f));
        return datos.filter(r => {
            const anio = (r.mes || '').slice(0, 4);
            const mes = Number((r.mes || '').slice(5, 7));
            if (this._anios.length && !this._anios.includes(anio)) return false;
            if (this._mesSel.length && !this._mesSel.includes(mes)) return false;
            if (!this._multiOk(r.cliente, 'cliente')) return false;
            if (!this._multiOk(r.vendedor, 'vendedor')) return false;
            if (!this._familiaOk(r)) return false;
            if (!busca(r.motivo, this._recF.motivo)) return false;
            if (this._recF.resp && !busca(r.responsable_falla, this._recF.resp) && !busca(r.area_involucrada, this._recF.resp)) return false;
            if (this._recF.estado.length && !this._recF.estado.includes(this._normTxt(r.estado || ''))) return false;
            return true;
        });
    },
    setRecEstado(e) {
        const i = this._recF.estado.indexOf(e);
        if (i >= 0) this._recF.estado.splice(i, 1); else this._recF.estado.push(e);
        this._pintar();
    },
    setRecF(campo, v) {
        this._recF[campo] = v;
        this._skipExtra = true;
        this._pintar();
        this._skipExtra = false;
    },
    setRecMetrica(m) { this._recMetrica = m; this._pintar(); },
    // Uniformar etiquetas: primera letra mayuscula, resto minusculas
    _tCase(s) {
        const t = String(s == null ? '' : s).toLowerCase().trim();
        return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
    },
    _recExtraHtml() {
        const datos = (this._rec && this._rec.detalle) || [];
        const cuenta = {};
        for (const r of datos) {
            const k = this._normTxt(r.estado || '');
            if (!k) continue;
            cuenta[k] = cuenta[k] || { etiqueta: r.estado, n: 0 };
            cuenta[k].n++;
        }
        const estCol = { pendiente: '#ef4444', 'en revision': '#f59e0b', 'en proceso': '#3b82f6', finalizado: '#22c55e', resuelto: '#22c55e', cerrado: '#22c55e' };
        const estados = Object.entries(cuenta).sort((a, b) => b[1].n - a[1].n);
        return `
            <div class="hb-frow">
                <span class="hb-flbl">Estado</span>
                <div class="hb-chips">${estados.map(([k, v]) => `<button class="hb-chip ${this._recF.estado.includes(k) ? 'on' : ''}" onclick="App.modules.historico.setRecEstado('${k.replace(/'/g, "\\'")}')"><i class="hb-dot" style="background:${estCol[k] || '#94a3b8'}"></i>${escText(v.etiqueta)}</button>`).join('')}</div>
            </div>`;
    },

    // Buscadores de la pestana reclamos: se alinean en la MISMA fila de
    // buscadores generales, a continuacion de 'Buscar tipo entrega'
    _recSelHtml() {
        return `
            <div class="hb-combo"><input class="hb-combo-input" placeholder="Buscar motivo..." value="${escText(this._recF.motivo)}" oninput="App.modules.historico.setRecF('motivo', this.value)"></div>
            <div class="hb-combo"><input class="hb-combo-input" placeholder="Buscar responsable de falla..." value="${escText(this._recF.resp)}" oninput="App.modules.historico.setRecF('resp', this.value)"></div>`;
    },

    _pintarReclamos() {
        const det = this._recFiltradas();
        if (!det.length) return '<div class="hb-loading">Sin reclamos con los filtros seleccionados</div>';
        const tot = { un: 0, m2: 0, kg: 0, ml: 0, costo: 0, cierres: 0, dias: 0, resueltos: 0 };
        const resol = { fab: 0, repro: 0, rech: 0, sin: 0 };
        for (const r of det) {
            const u = this._recUnidades(r);
            tot.un += u.un; tot.m2 += u.m2; tot.kg += u.kg; tot.ml += u.ml;
            tot.costo += u.costo;
            if (r.dias_cierre != null) { tot.dias += Number(r.dias_cierre); tot.cierres++; }
            const res = String(r.resolucion || '').toLowerCase();
            if (/final|resuel|cerrad/i.test(String(r.estado || ''))) tot.resueltos++;
            if (res.includes('fabric')) resol.fab++;
            else if (res.includes('repro')) resol.repro++;
            else if (res.includes('rechaz')) resol.rech++;
            else resol.sin++;
        }
        const meses = new Set(det.map(r => r.mes)).size || 1;
        const pctRes = det.length ? (tot.resueltos / det.length) * 100 : 0;
        const diasProm = tot.cierres ? tot.dias / tot.cierres : 0;
        const anioSel = this._anios.length ? [...this._anios].sort().slice(-1)[0]
            : (det.map(r => (r.mes || '').slice(0, 4)).sort().slice(-1)[0] || '');
        return `
            ${this._rqBlocks(det, tot, resol, pctRes, meses, anioSel)}
            ${this._graficoRecMes(det)}
            <div class="hb-bottom" style="grid-template-columns:1fr 1fr 1fr;margin-top:12px">
                ${this._tablaRec('Por motivo', det, r => r.motivo || 'Sin motivo', 'motivo')}
                ${this._tablaRec('Responsable de la falla', det, r => this._respNormalizado(r), 'resp')}
                ${this._tablaRec('Área involucrada (Producción)', det.filter(r => this._areaDe(r)), r => this._areaDe(r), 'area')}
                ${this._tablaRec('Top vendedores', det, r => r.vendedor || 'Sin vendedor', 'vendedor')}
                ${this._tablaRec('Top clientes', det, r => r.cliente || 'Sin cliente', 'cliente')}
            </div>
            ${this._tablaRecDetalle(this._recDrillFiltradas(det))}`;
    },

    // ---------- Tarjetas estilo Reporte de Reclamos ----------
    _rqBlocks(det, tot, resol, pctRes, meses, anioSel) {
        const costoProm = meses ? Math.round(tot.costo / meses) : 0;
        // Responsable con mayor perdida
        const respMap = {};
        for (const r of det) {
            const k = this._tCase(r.responsable_falla || 'Sin responsable');
            respMap[k] = (respMap[k] || 0) + this._recUnidades(r).costo;
        }
        const mayorResp = Object.entries(respMap).sort((a, b) => b[1] - a[1])[0];
        return `
        <div class="rq-blocks">
            <div class="rq-block">
                <div class="rq-head"><div class="rq-ic">📊</div><div class="k">¿Cuántos reclamos?</div></div>
                <div class="v">${this._num(det.length, 0)} <small>en ${escText(anioSel)}</small></div>
                <div class="chips">
                    <span class="rq-chip"><b>${this._num(det.length / meses, 0)}</b> promedio/mes</span>
                    <span class="rq-chip"><b>${this._num(meses, 0)}</b> meses activos</span>
                </div>
            </div>
            <div class="rq-block">
                <div class="rq-head"><div class="rq-ic red">💰</div><div class="k">¿Cuánto cuesta?</div></div>
                <div class="v rq-red">$${this._num(tot.costo, 0)}</div>
                <div class="chips">
                    <span class="rq-chip"><b class="rq-red">$${this._num(costoProm, 0)}</b> promedio/mes</span>
                    ${mayorResp ? `<span class="rq-chip a">Mayor: <b>${escText(mayorResp[0])}</b></span>` : ''}
                </div>
            </div>
            <div class="rq-block">
                <div class="rq-head"><div class="rq-ic green">✅</div><div class="k">¿Cómo se resuelve?</div></div>
                <div class="v rq-green">${this._num(pctRes, 0)}% <small>resuelto</small></div>
                <div class="chips">
                    <span class="rq-chip g"><b>${this._num(resol.fab, 0)}</b> fabricación nueva</span>
                    <span class="rq-chip a"><b>${this._num(resol.repro, 0)}</b> reproceso</span>
                    <span class="rq-chip r"><b>${this._num(resol.rech, 0)}</b> rechazadas</span>
                </div>
            </div>
        </div>`;
    },

    // ---------- Barras por mes estilo reporte (azul + mes en curso ambar) ----------
    _rqBarrasMes(det) {
        const mapa = {};
        for (const r of det) {
            const k = r.mes || '';
            mapa[k] = (mapa[k] || 0) + 1;
        }
        const meses = Object.keys(mapa).sort();
        const max = Math.max(...meses.map(m => mapa[m]), 1);
        const hoy = new Date();
        const mesActual = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0');
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Reclamos por mes</span><span class="hb-sub2">conteo de ingresos · barra ámbar = mes en curso</span></div>
                <div class="hb-bars-wrap" style="padding:14px 18px">
                    <div class="hb-bars" style="height:230px">
                        ${meses.map(m => `<div class="hb-bar-col">
                            <div class="hb-bar-total">${this._num(mapa[m], 0)}</div>
                            <div class="hb-bar" style="height:${Math.max((mapa[m] / max) * 100, 4)}%;background:${m === mesActual ? '#f59e0b' : '#2563eb'};border-radius:6px 6px 0 0" title="${escText(m)}: ${mapa[m]} reclamos"></div>
                            <div class="hb-bar-lbl">${escText(m.slice(5) + '/' + m.slice(2, 4))}</div>
                        </div>`).join('')}
                    </div>
                </div>
            </div>`;
    },

    // ---------- Donut por estado con total al centro ----------
    _rqDonutEstado(det, resol) {
        const est = { fin: 0, pend: 0, rech: 0 };
        for (const r of det) {
            const e = String(r.estado || '');
            const res = String(r.resolucion || '').toLowerCase();
            if (res.includes('rechaz')) est.rech++;
            else if (/final|resuel|cerrad/i.test(e)) est.fin++;
            else est.pend++;
        }
        const total = det.length || 1;
        const pFin = (est.fin / total) * 100, pPend = (est.pend / total) * 100;
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Por estado</span><span class="hb-sub2">situación actual</span></div>
                <div class="donut-wrap" style="padding:18px">
                    <div class="donut" style="width:150px;height:150px;background:conic-gradient(#16a34a 0 ${pFin}%, #f59e0b ${pFin}% ${pFin + pPend}%, #dc2626 ${pFin + pPend}% 100%)">
                        <div class="hole" style="display:flex;flex-direction:column;align-items:center;justify-content:center">
                            <b style="font-size:22px">${this._num(det.length, 0)}</b>
                            <span style="font-size:9px;color:#94a3b8;font-weight:700">TOTAL</span>
                        </div>
                    </div>
                    <div class="donut-list" style="gap:9px">
                        <div class="di"><i style="background:#16a34a"></i><span class="k">Finalizados</span><span class="v">${this._num(est.fin, 0)}</span></div>
                        <div class="di"><i style="background:#f59e0b"></i><span class="k">Pendientes</span><span class="v">${this._num(est.pend, 0)}</span></div>
                        <div class="di"><i style="background:#dc2626"></i><span class="k">Rechazadas</span><span class="v">${this._num(est.rech, 0)}</span></div>
                    </div>
                </div>
            </div>`;
    },

    // ---------- Panel de resoluciones (barras con color) ----------
    _rqResoluciones(resol) {
        const filas = [
            ['Sin resolver', resol.sin, '#94a3b8'],
            ['Aceptada · Reproceso', resol.repro, '#f59e0b'],
            ['Aceptada · Fabricación nueva', resol.fab, '#16a34a'],
            ['Rechazadas', resol.rech, '#dc2626']
        ];
        const max = Math.max(...filas.map(f => f[1]), 1);
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Resoluciones</span><span class="hb-sub2">cómo terminaron</span></div>
                <div class="hb-hbars">
                    ${filas.map(([lbl, v, col]) => `
                        <div class="hb-hbar-row" style="flex-direction:column;align-items:stretch;gap:4px">
                            <div style="display:flex;justify-content:space-between;font-size:11px"><span style="color:#475569;font-weight:600">${lbl}</span><b>${this._num(v, 0)}</b></div>
                            <div class="hb-hbar-track"><div style="width:${Math.max((v / max) * 100, 2)}%;background:${col};height:100%;border-radius:6px"></div></div>
                        </div>`).join('')}
                </div>
            </div>`;
    },

    // ---------- Barras horizontales genericas (motivos / clientes) ----------
    _rqBarrasH(titulo, det, campoFn, valFn, color) {
        const mapa = {};
        for (const r of det) {
            const k = campoFn(r);
            mapa[k] = (mapa[k] || 0) + valFn(r);
        }
        const filas = Object.entries(mapa).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const max = Math.max(...filas.map(f => f[1]), 1);
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">${titulo}</span></div>
                <div class="hb-hbars">
                    ${filas.map(([k, v]) => `
                        <div class="hb-hbar-row" style="flex-direction:column;align-items:stretch;gap:4px">
                            <div style="display:flex;justify-content:space-between;font-size:11px"><span style="color:#475569;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escText(k)}</span><b>${this._num(v, 0)}</b></div>
                            <div class="hb-hbar-track"><div style="width:${Math.max((v / max) * 100, 2)}%;background:${color};height:100%;border-radius:6px"></div></div>
                        </div>`).join('')}
                </div>
            </div>`;
    },

    // ---------- Pérdida por responsable de falla (colores + $) ----------
    _rqPerdidaResp(det) {
        const mapa = {};
        for (const r of det) {
            const k = this._tCase(r.responsable_falla || 'Sin responsable');
            mapa[k] = (mapa[k] || 0) + this._recUnidades(r).costo;
        }
        const filas = Object.entries(mapa).sort((a, b) => b[1] - a[1]).slice(0, 6);
        const max = Math.max(...filas.map(f => f[1]), 1);
        const colores = ['#dc2626', '#f59e0b', '#f59e0b', '#94a3b8', '#94a3b8', '#94a3b8'];
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Pérdida por responsable de falla</span><span class="hb-sub2">costo en pesos</span></div>
                <div class="hb-hbars">
                    ${filas.map(([k, v], i) => `
                        <div class="hb-hbar-row" style="flex-direction:column;align-items:stretch;gap:4px">
                            <div style="display:flex;justify-content:space-between;font-size:11px"><span style="color:#475569;font-weight:600">${escText(k)}</span><b class="rq-red">$${this._num(v, 0)}</b></div>
                            <div class="hb-hbar-track"><div style="width:${Math.max((v / max) * 100, 2)}%;background:${colores[i] || '#94a3b8'};height:100%;border-radius:6px"></div></div>
                        </div>`).join('')}
                </div>
            </div>`;
    },

    // ---------- Ingresos por día de semana ----------
    _rqDiasSemana(det) {
        const nombres = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const mapa = [0, 0, 0, 0, 0, 0, 0];
        for (const r of det) {
            const d = new Date((r.fecha || '').replace(' ', 'T'));
            if (!isNaN(d)) mapa[d.getDay()]++;
        }
        const max = Math.max(...mapa, 1);
        return `
            <div class="hb-card">
                <div class="hb-card-head"><span class="hb-card-title">Ingresos por día de semana</span><span class="hb-sub2">cuándo se reportan los reclamos</span></div>
                <div class="hb-bars-wrap" style="padding:14px 18px"><div class="hb-bars" style="height:200px">
                    ${mapa.map((v, i) => `<div class="hb-bar-col">
                        <div class="hb-bar-total">${this._num(v, 0)}</div>
                        <div class="hb-bar" style="height:${Math.max((v / max) * 100, 3)}%;background:#2563eb;border-radius:6px 6px 0 0"></div>
                        <div class="hb-bar-lbl">${nombres[i]}</div>
                    </div>`).join('')}
                </div></div>
            </div>`;
    },

    _graficoRecMes(det) {
        const met = this._recMetrica;
        const val = r => {
            const u = this._recUnidades(r);
            return met === 'costo' ? Number(r.costo_total || 0)
                : met === 'unidades' ? u.un
                : met === 'm2' ? u.m2
                : met === 'kilos' ? u.kg
                : met === 'ml' ? u.ml
                : 1;
        };
        const etiqueta = { cantidad: 'N° reclamos', costo: 'Costo $', unidades: 'Un', m2: 'M²', kilos: 'Kilos', ml: 'ml' }[met];
        const mapa = {};
        for (const r of det) {
            const k = r.mes || '';
            mapa[k] = (mapa[k] || 0) + val(r);
        }
        const meses = Object.keys(mapa).sort();
        const max = Math.max(...meses.map(m => mapa[m]), 1);
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">Reclamos por mes · ${etiqueta}</span>
                    <div class="hb-chips">${[['cantidad', 'N° reclamos'], ['costo', 'Costo $'], ['unidades', 'Un'], ['m2', 'M²'], ['kilos', 'Kilos'], ['ml', 'ml']].map(([m, l]) => `<button class="hb-chip ${met === m ? 'on' : ''}" onclick="App.modules.historico.setRecMetrica('${m}')">${l}</button>`).join('')}</div>
                </div>
                <div class="hb-bars-wrap" style="padding:14px 16px"><div class="hb-bars" style="height:220px">
                    ${meses.map(m => `<div class="hb-bar-col">
                        <div class="hb-bar-total">${this._num(mapa[m], met === 'costo' || met === 'kilos' || met === 'm2' || met === 'ml' ? 0 : 0)}</div>
                        <div class="hb-bar" style="height:${Math.max((mapa[m] / max) * 100, 2)}%;background:#ef4444" title="${escText(m)}: ${this._num(mapa[m], 1)} ${etiqueta}"></div>
                        <div class="hb-bar-lbl">${escText(m.slice(5) + '/' + m.slice(2, 4))}</div>
                    </div>`).join('')}
                </div></div>
            </div>`;
    },

    // Responsable NORMALIZADO al modelo de 3 niveles: los procesos de planta
    // que antes se usaban como responsable (Pulido, Templado, Corte y templado,
    // Laminado, Mecanizado, Pintado, Armado...) hoy son ÁREAS de Producción
    _RESP_FIJOS: ['Bodega', 'Instalación', 'Cliente', 'Planificación', 'Producción', 'Proveedor', 'Transporte', 'Ventas'],
    _AREAS_PROC: ['corte', 'corte y templado', 'laminado', 'laminado y armado', 'mecanizado', 'pintado', 'pulido', 'templado', 'temple', 'armado', 'armado y templado'],

    _respNormalizado(r) {
        const resp = String(r.responsable_falla || '').trim();
        if (!resp) return 'Sin responsable';
        const k = this._normTxt(resp);
        if (this._AREAS_PROC.includes(k)) return 'Producción';
        const oficial = this._RESP_FIJOS.find(x => this._normTxt(x) === k);
        return oficial || this._tCase(resp);
    },

    // Área involucrada: la del modelo nuevo si existe; si el reclamo es legado
    // (responsable = proceso de planta), ese proceso era su área.
    // 'Temple' es lo mismo que 'Templado': se unifica dejándolo como Templado
    _AREAS_CANON: { 'temple': 'Templado', 'templado': 'Templado' },
    _areaDe(r) {
        const area = String(r.area_involucrada || '').trim();
        let a = area;
        if (!a) {
            const k = this._normTxt(r.responsable_falla);
            a = this._AREAS_PROC.includes(k) ? String(r.responsable_falla).trim() : '';
        }
        if (!a) return '';
        return this._AREAS_CANON[this._normTxt(a)] || a;
    },

    _tablaRec(titulo, det, campoFn, drillId) {
        // Columnas FIJAS segun el Power BI original: N° · Un · Kilos · Costo $
        // drillId: al pinchar una fila el DETALLE de reclamos se filtra con ella
        const mapa = {};
        const variantes = {};
        for (const r of det) {
            const crudo = String(campoFn(r) || 'Sin dato').trim() || 'Sin dato';
            const k = this._normTxt(crudo);
            if (!mapa[k]) { mapa[k] = { n: 0, costo: 0, un: 0, kg: 0 }; variantes[k] = {}; }
            variantes[k][crudo] = (variantes[k][crudo] || 0) + 1;
            const u = this._recUnidades(r);
            mapa[k].n++;
            mapa[k].costo += u.costo;
            mapa[k].un += u.un; mapa[k].kg += u.kg;
        }
        const filas = Object.keys(mapa).map(k => ({
            key: k,
            etiqueta: this._tCase(Object.entries(variantes[k]).sort((a, b) => b[1] - a[1])[0][0]),
            n: mapa[k].n, un: mapa[k].un, kg: mapa[k].kg, costo: mapa[k].costo
        })).sort((a, b) => b.costo - a.costo);
        const tot = { n: 0, un: 0, kg: 0, costo: 0 };
        filas.forEach(f => { tot.n += f.n; tot.un += f.un; tot.kg += f.kg; tot.costo += f.costo; });
        const escJs = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
            <div class="hb-card">
                <div class="hb-card-head">
                    <span class="hb-card-title">${titulo}</span>
                    ${drillId ? '<span class="hb-sub2">clic en una fila → filtra el detalle</span>' : ''}
                </div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">Nombre</th><th>N°</th><th>Un</th><th>Kilos</th><th class="tot">Costo $</th></tr></thead>
                    <tbody>
                        ${filas.slice(0, 10).map(f => {
            const on = drillId && this._recDrill && this._recDrill.campo === drillId && this._recDrill.key === f.key;
            return `<tr${drillId ? ` class="hb-drill-row${on ? ' hb-drill-on' : ''}" onclick="App.modules.historico.setRecDrill('${drillId}','${escJs(f.key)}','${escJs(f.etiqueta)}')"` : ''}>
                            <td class="sticky name" title="${escText(f.etiqueta)}">${escText(f.etiqueta)}</td>
                            <td class="dim">${this._num(f.n, 0)}</td>
                            <td>${this._num(f.un, 0)}</td>
                            <td><b>${this._num(f.kg, 0)}</b></td>
                            <td class="tot">${this._num(f.costo, 0)}</td>
                        </tr>`;
        }).join('')}
                        <tr class="total-row"><td class="sticky">Total</td><td>${this._num(tot.n, 0)}</td><td>${this._num(tot.un, 0)}</td><td>${this._num(tot.kg, 0)}</td><td>${this._num(tot.costo, 0)}</td></tr>
                    </tbody>
                </table></div>
            </div>`;
    },

    // ---- Drill-down: clic en un informe filtra el detalle de reclamos ----
    setRecDrill(campo, key, label) {
        // Mismo clic de nuevo = quitar el filtro
        if (this._recDrill && this._recDrill.campo === campo && this._recDrill.key === key) this._recDrill = null;
        else this._recDrill = { campo, key, label: label || key };
        this._pintar();
    },
    clearRecDrill() { this._recDrill = null; this._pintar(); },

    _recDrillVal(r) {
        const c = (this._recDrill || {}).campo;
        if (c === 'motivo') return r.motivo || 'Sin motivo';
        if (c === 'resp') return this._respNormalizado(r);
        if (c === 'area') return this._areaDe(r);
        if (c === 'vendedor') return r.vendedor || 'Sin vendedor';
        return r.cliente || 'Sin cliente';
    },

    _recDrillFiltradas(det) {
        const d = this._recDrill;
        if (!d) return det;
        return det.filter(r => {
            const crudo = String(this._recDrillVal(r) || 'Sin dato').trim() || 'Sin dato';
            return this._normTxt(crudo) === d.key;
        });
    },

    _tablaRecDetalle(det) {
        const estCol = e => /final|resuel|cerrad/i.test(String(e || '')) ? 'background:#dcfce7;color:#15803d'
            : /proceso/i.test(String(e || '')) ? 'background:#dbeafe;color:#1d4ed8'
            : /revision/i.test(String(e || '')) ? 'background:#fef3c7;color:#b45309'
            : 'background:#fee2e2;color:#b91c1c';
        const drill = this._recDrill;
        // Se guarda lo mostrado (con filtros y drill) para exportarlo tal cual
        this._ultRecDetalle = det;
        return `
            <div class="hb-card" style="margin-top:12px">
                <div class="hb-card-head"><span class="hb-card-title">Detalle de reclamos</span>
                    ${drill ? `<button class="hb-chip on" onclick="App.modules.historico.clearRecDrill()" title="Quitar el filtro">✕ ${escText(drill.label)} · filtrado</button>` : ''}
                    <button class="btn btn-outline" style="margin-left:auto;padding:7px 14px;font-size:11.5px;font-weight:700" onclick="App.modules.historico.exportarDetalleRec()">⬇ Exportar Excel</button>
                    <span class="hb-sub2">${this._num(det.length)} reclamos</span></div>
                <div class="hb-table-wrap"><table class="hb-table">
                    <thead><tr><th class="sticky">N°</th><th style="text-align:left">Fecha</th><th style="text-align:left">Cliente</th><th>Orden</th><th>Item</th><th style="text-align:left">Motivo</th><th style="text-align:left">Responsable</th><th style="text-align:left">Estado</th><th style="text-align:left">Resolución</th><th>Un</th><th>Costo $</th></tr></thead>
                    <tbody>
                        ${det.map(r => {
                            const u = this._recUnidades(r);
                            return `<tr>
                                <td class="sticky">${this._num(r.numero_reclamo, 0)}</td>
                                <td>${escText((r.fecha || '').split('-').reverse().join('-'))}</td>
                                <td style="text-align:left;font-weight:400" title="${escText(r.cliente || '')}">${escText(this._tCase((r.cliente || '').slice(0, 26)))}</td>
                                <td>${escText(r.numero_orden || '')}</td>
                                <td class="dim">${escText(r.items_txt || '-')}</td>
                                <td style="text-align:left;font-weight:400">${escText(this._tCase(r.motivo || ''))}</td>
                                <td style="text-align:left;font-weight:400">${escText(this._tCase(r.responsable_falla || ''))}</td>
                                <td style="text-align:left"><span class="hb-dot" style="background:${estCol(r.estado).includes('dcfce7') ? '#22c55e' : estCol(r.estado).includes('dbeafe') ? '#3b82f6' : estCol(r.estado).includes('fef3c7') ? '#f59e0b' : '#ef4444'}"></span>${escText(this._tCase(r.estado || ''))}</td>
                                <td style="text-align:left;font-weight:600;color:${/rechaz/i.test(String(r.resolucion || '')) ? '#dc2626' : /acept/i.test(String(r.resolucion || '')) ? '#15803d' : '#94a3b8'}">${escText(this._tCase(r.resolucion || 'Sin resolver'))}</td>
                                <td>${this._num(u.un, 0)}</td>
                                <td class="tot ${u.costo ? '' : 'dim'}"><b>${u.costo ? this._num(u.costo, 0) : (/rechaz/i.test(String(r.resolucion || '')) ? '—' : 's/precio')}</b></td>
                            </tr>`;
                        }).join('')}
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
    // Texto blanco sobre colores oscuros y oscuro sobre claros (legibilidad)
    _textoSeg(hex) {
        const h = String(hex || '#999').replace('#', '');
        const r = parseInt(h.slice(0, 2), 16) || 0, g = parseInt(h.slice(2, 4), 16) || 0, b = parseInt(h.slice(4, 6), 16) || 0;
        return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1f2937' : '#ffffff';
    },
    _num(n, dec) {
        return Number(n || 0).toLocaleString('es-CL', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
    },
    _numCorto(n) {
        const v = Number(n || 0), abs = Math.abs(v);
        if (abs >= 1000000) return this._num(v / 1000000, 1) + 'm';
        if (abs >= 10000) return this._num(v / 1000, 1) + 'k';
        return this._num(v, v >= 100 ? 0 : 1);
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
            .hb-drill-row{cursor:pointer}
            .hb-drill-row:hover td{background:#eff6ff}
            .hb-drill-on td{background:#dbeafe!important;font-weight:700}
            .hb-select{padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;font-size:11.5px;color:#334155;background:#fff;min-width:130px}
            .hb-combo{position:relative;min-width:170px;flex:1;max-width:260px}
            .hb-combo-input{width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;font-size:11.5px;color:#334155;background:#fff}
            .hb-combo-input:focus{outline:none;border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.12)}
            .hb-combo-list{display:none;position:absolute;top:100%;left:0;right:0;z-index:60;background:#fff;border:1px solid #e2e8f0;border-radius:8px;margin-top:4px;max-height:260px;overflow-y:auto;box-shadow:0 12px 28px rgba(15,23,42,.16)}
            .hb-combo-opt{padding:8px 12px;font-size:11.5px;color:#334155;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
            .hb-combo-opt:hover{background:#eff6ff;color:#1d4ed8}
            .hb-combo-opt.dim{color:#94a3b8;cursor:default}
            .hb-combo-opt.dim:hover{background:transparent}
            .hb-combo-opt.sel{background:#eff6ff;color:#1d4ed8;font-weight:700}
            .hb-combo-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
            .hb-combo-chips:empty{display:none}
            .hb-combo-chip{display:inline-flex;align-items:center;gap:5px;max-width:100%;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;font-size:10.5px;font-weight:700;padding:3px 7px;border-radius:999px}
            .hb-combo-chip b{cursor:pointer;font-weight:800;color:#60a5fa;line-height:1}
            .hb-combo-chip b:hover{color:#dc2626}
            .hb-loading{padding:40px;text-align:center;color:#64748b;font-size:13px}
            .hb-grid{display:flex;gap:12px;align-items:flex-start}
            .hb-kpis{display:flex;flex-direction:column;gap:10px;width:220px;flex-shrink:0}
            .hb-kpi{position:relative;overflow:hidden;display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,#ffffff 0%,#f8fafc 100%);border:1px solid #e2e8f0;border-radius:14px;padding:14px 18px 14px 22px;box-shadow:0 4px 14px rgba(15,23,42,.07);transition:transform .18s ease, box-shadow .18s ease}
            .hb-kpi:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(15,23,42,.13)}
            .hb-kpi::before{content:'';position:absolute;left:0;top:0;bottom:0;width:6px;background:linear-gradient(180deg,#2563eb,#7c3aed)}
            .hb-kpi.c-verde::before{background:linear-gradient(180deg,#22c55e,#16a34a)}
            .hb-kpi.c-azul::before{background:linear-gradient(180deg,#3b82f6,#1e3a8a)}
            .hb-kpi.c-naranja::before{background:linear-gradient(180deg,#f59e0b,#f97316)}
            .hb-kpi.c-rojo::before{background:linear-gradient(180deg,#ef4444,#b91c1c)}
            .hb-kpi.c-morado::before{background:linear-gradient(180deg,#8b5cf6,#6d28d9)}
            .hb-kpi.c-cyan::before{background:linear-gradient(180deg,#22d3ee,#0891b2)}
            .hb-kpi .ic{width:46px;height:46px;flex-shrink:0;border-radius:13px;display:flex;align-items:center;justify-content:center;font-size:21px;background:linear-gradient(135deg,#e0e7ff,#c7d2fe);box-shadow:inset 0 -2px 6px rgba(15,23,42,.08)}
            .hb-kpi.c-verde .ic{background:linear-gradient(135deg,#dcfce7,#bbf7d0)}
            .hb-kpi.c-azul .ic{background:linear-gradient(135deg,#dbeafe,#bfdbfe)}
            .hb-kpi.c-naranja .ic{background:linear-gradient(135deg,#fef3c7,#fde68a)}
            .hb-kpi.c-rojo .ic{background:linear-gradient(135deg,#fee2e2,#fecaca)}
            .hb-kpi.c-morado .ic{background:linear-gradient(135deg,#ede9fe,#ddd6fe)}
            .hb-kpi.c-cyan .ic{background:linear-gradient(135deg,#cffafe,#a5f3fc)}
            .hb-kpi-icon{font-size:22px}
            .hb-kpi-lbl{font-size:9.5px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:.6px}
            .hb-kpi-val{font-size:23px;font-weight:800;line-height:1.15;background:linear-gradient(135deg,#0f172a,#334155);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;font-variant-numeric:tabular-nums}
            .hb-kpi-sub{font-size:10px;color:#94a3b8;margin-top:2px;font-variant-numeric:tabular-nums}
            .hb-var{font-size:12px;font-weight:800}
            .hb-var.up{color:#16a34a}
            .hb-var.down{color:#dc2626}
            .hb-tabs{display:flex;gap:8px;margin-bottom:0}
            .hb-tab{padding:10px 20px;border-radius:11px 11px 0 0;border:1px solid #e2e8f0;border-bottom:none;background:#f1f5f9;font-size:12px;font-weight:800;color:#64748b;cursor:pointer}
            .hb-tab.active{background:#0f172a;color:#fff;border-color:#0f172a}
            .hb-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}
            .hb-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}
            .hb-stat{position:relative;overflow:hidden;border-radius:14px;box-shadow:0 4px 14px rgba(15,23,42,.07);transition:transform .18s ease, box-shadow .18s ease;background:linear-gradient(160deg,#ffffff,#f8fafc)}
            .hb-stat:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(15,23,42,.13)}
            .hb-stat::before{content:'';position:absolute;left:0;top:0;bottom:0;width:6px;z-index:1;background:linear-gradient(180deg,#2563eb,#7c3aed)}
            .hb-stat.c-verde::before{background:linear-gradient(180deg,#22c55e,#16a34a)}
            .hb-stat.c-azul::before{background:linear-gradient(180deg,#3b82f6,#1e3a8a)}
            .hb-stat.c-naranja::before{background:linear-gradient(180deg,#f59e0b,#f97316)}
            .hb-stat.c-rojo::before{background:linear-gradient(180deg,#ef4444,#b91c1c)}
            .hb-stat.c-morado::before{background:linear-gradient(180deg,#8b5cf6,#6d28d9)}
            .hb-stat .card-head{background:linear-gradient(135deg,#f8fafc,#eef2ff)}
            .hb-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:11px 14px;border-bottom:1px solid #f1f5f9}
            .hb-card-title{font-size:11px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:.6px}
            .hb-sub2{font-size:9.5px;color:#94a3b8;font-weight:600}
            .hb-chart{padding:14px 16px 10px}
            .hb-bars{display:flex;align-items:flex-end;gap:10px;height:260px;overflow-x:auto;padding-bottom:4px}
            .hb-bar-col{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;flex:1;min-width:38px;height:100%}
            .hb-bar-total{font-size:10px;font-weight:800;color:#334155;margin-bottom:3px;font-variant-numeric:tabular-nums}
            .hb-bar{width:100%;max-width:52px;display:flex;flex-direction:column-reverse;border-radius:4px 4px 0 0;overflow:hidden}
            .hb-seg{width:100%;min-height:2px;display:flex;align-items:center;justify-content:center;overflow:hidden}
            .hb-seg-val{font-size:9.5px;font-weight:800;font-variant-numeric:tabular-nums;text-shadow:0 1px 2px rgba(0,0,0,.25);pointer-events:none}
            .hb-filtros-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
            .hb-filtros-title{font-size:9.5px;font-weight:800;color:#64748b;letter-spacing:.6px;text-transform:uppercase}
            .hb-filtros-toggle{font-size:10px;font-weight:700;color:#475569;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:4px 11px;cursor:pointer}
            .hb-filtros-toggle:hover{background:#e2e8f0}
            .hb-bar-lbl{font-size:9.5px;color:#64748b;margin-top:5px;white-space:nowrap}
            .hb-bar-lbl.anio{font-size:13px;font-weight:800;color:#334155}
            .hb-bars.anios .hb-bar-col{min-width:120px}
            .hb-bars.anios .hb-bar{max-width:150px}
            .hb-pos{color:#16a34a;font-weight:800}
            .hb-neg{color:#dc2626;font-weight:800}
            .hb-dot{width:10px;height:10px;border-radius:3px;display:inline-block;margin-right:7px;vertical-align:middle}
            .rq-blocks{display:grid;grid-template-columns:1fr 1fr 1fr;gap:13px;margin-bottom:12px}
            .rq-blocks.auto{grid-template-columns:repeat(auto-fit,minmax(235px,1fr))}
            .rq-block{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:15px 18px;transition:transform .18s ease, box-shadow .18s ease}
            .rq-block:hover{transform:translateY(-2px);box-shadow:0 10px 24px rgba(15,23,42,.12)}
            .rq-head{display:flex;align-items:center;gap:11px}
            .rq-ic{width:44px;height:44px;flex-shrink:0;border-radius:13px;display:flex;align-items:center;justify-content:center;font-size:20px;background:linear-gradient(135deg,#dbeafe,#bfdbfe);box-shadow:inset 0 -2px 6px rgba(15,23,42,.08)}
            .rq-ic.red{background:linear-gradient(135deg,#fee2e2,#fecaca)}
            .rq-ic.green{background:linear-gradient(135deg,#dcfce7,#bbf7d0)}
            .rq-ic.azul{background:linear-gradient(135deg,#dbeafe,#bfdbfe)}
            .rq-ic.verde{background:linear-gradient(135deg,#dcfce7,#bbf7d0)}
            .rq-ic.rojo{background:linear-gradient(135deg,#fee2e2,#fecaca)}
            .rq-ic.naranja{background:linear-gradient(135deg,#fef3c7,#fde68a)}
            .rq-ic.morado{background:linear-gradient(135deg,#ede9fe,#ddd6fe)}
            .rq-ic.cyan{background:linear-gradient(135deg,#cffafe,#a5f3fc)}
            .rq-block .k{font-size:10px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;color:#8494a8}
            .rq-block .v{font-size:38px;font-weight:800;line-height:1.05;margin-top:11px;letter-spacing:-.5px;color:#0f172a}
            .rq-block .v small{font-size:14px;font-weight:600;color:#8494a8;margin-left:4px;letter-spacing:0}
            .rq-block .chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}
            .rq-chip{font-size:10.5px;font-weight:700;background:#f1f5f9;color:#475569;padding:3px 10px;border-radius:20px;white-space:nowrap;font-variant-numeric:tabular-nums}
            .rq-chip b{color:#0f172a;font-weight:800}
            .rq-chip.g{background:#dcfce7;color:#15803d}
            .rq-chip.r{background:#fee2e2;color:#b91c1c}
            .rq-chip.a{background:#fef3c7;color:#b45309}
            .rq-red{color:#dc2626}
            .rq-green{color:#16a34a}
            .hb-legend{display:flex;gap:12px;flex-wrap:wrap;padding:10px 2px 2px;border-top:1px solid #f1f5f9;margin-top:8px}
            .hb-leg{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;color:#475569}
            .hb-leg i{width:10px;height:10px;border-radius:3px;display:inline-block}
            .hb-bottom{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:12px;align-items:start}
            .hb-col{display:flex;flex-direction:column;gap:12px}
            .hb-table-wrap{overflow-x:auto}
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
