// ============================================================================
// Códigos de Producto (Configuración → Códigos) — rediseño del sistema
//   · Búsqueda 100% local (instantánea) — antes cada tecla consultaba al server.
//   · KPIs + badge "⚠ Sin receta" (clave para entender el rechazo de importación).
//   · "Limpiar Todo" reubicado en Zona de mantenimiento (fuera de las acciones
//     comunes: antes estaba al lado de "Nuevo" y borraba TODOS los códigos).
//   · Confirmaciones en modal (sin confirm()/alert() nativos) · formularios con
//     validación clara · escala 20/15/13/11/10 · acentos · es-CL.
// Mantiene: importar Excel (preview + upsert), exportar, grupos/familias
// encadenados con colores de grupo, y atajo "ver recetas" → pestaña Recetas BOM.
// ============================================================================
App.registerModule('prod_codigos', {
    codigos: [],
    editingId: null,
    _grupoColores: {},
    _filterTimer: null,

    // ── Permisos del modulo ──────────────────────────────────────────────────
    // Claves REALES del backend (api/src/routes/produccionConfig.js, MOD='prod_config'):
    //   prod_config (ver) · prod_config.agregar · prod_config.editar · prod_config.eliminar
    // Antes se consultaba 'produccion', permiso que NO existe en ALL_PERMS
    // (dbSchema.js), asi que todo usuario no admin perdia "Nuevo" y "Acciones".
    _perm() {
        const u = JSON.parse(localStorage.getItem('unified_user') || '{}');
        const p = u.permisos || [];
        const admin = u.rol === 'admin' || p.includes('usuarios');
        return {
            admin,
            ver: admin || p.includes('prod_config'),
            crear: admin || p.includes('prod_config.agregar'),
            editar: admin || p.includes('prod_config.editar'),
            eliminar: admin || p.includes('prod_config.eliminar')
        };
    },

    async render() {
        const el = document.getElementById('page-prod_codigos');
        const perm = this._perm();

        el.innerHTML = this._estilos() + `
            <div class="pc-hero">
                <div>
                    <h2>Códigos de Producto</h2>
                    <p>Catálogo maestro de códigos SAP · Grupo, Familia, Bloque de Tela</p>
                </div>
                ${(perm.crear || perm.ver) ? `<div class="pc-hero-actions">
                    ${perm.crear ? `<button class="pc-hbtn" onclick="App.modules.prod_codigos.importarExcel()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>Importar</button>` : ''}
                    ${perm.crear ? `<button class="pc-hbtn" onclick="App.modules.prod_codigos.showPlanosMasivos()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>Planos masivos</button>` : ''}
                    <button class="pc-hbtn" onclick="App.modules.prod_codigos.exportarExcel()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>Exportar</button>
                    ${perm.crear ? `<button class="pc-hbtn solid" onclick="App.modules.prod_codigos.showCreateModal()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Nuevo código</button>` : ''}
                    ${perm.admin ? `
                    <div class="pc-mant">
                        <button class="pc-hbtn more" title="Más acciones" onclick="App.modules.prod_codigos.toggleMant(event)"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>
                        <div class="pc-mant-drop" id="pcMantDrop">
                            <div class="it danger" onclick="App.modules.prod_codigos.deleteAll()"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Limpiar todos los códigos</div>
                        </div>
                    </div>` : ''}
                </div>` : ''}
            </div>

            <div class="pc-kpis">
                <div class="pc-kpi" style="cursor:pointer" onclick="App.modules.prod_codigos.limpiarFiltros()" title="Quita los filtros y muestra todos"><div class="k">Total códigos</div><div class="v" id="codTotal">0</div><div class="s">pincha para ver todos</div></div>
                <div class="pc-kpi"><div class="k">Grupos</div><div class="v" id="codGrupos">0</div><div class="s">de producción</div></div>
                <div class="pc-kpi"><div class="k">Familias</div><div class="v" id="codFamilias">0</div><div class="s" id="codSubfamiliasTxt">de producto</div></div>
                <div class="pc-kpi" id="codKpiSinReceta" style="cursor:pointer" onclick="App.modules.prod_codigos.toggleSinReceta()" title="Pincha para filtrar los códigos sin receta BOM (SAP los rechaza)"><div class="k">⚠ Sin receta BOM</div><div class="v" id="codSinReceta">0</div><div class="s">pincha para filtrarlos</div></div>
            </div>

            <div class="pc-toolbar">
                <div class="pc-search">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8494a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    <input type="text" id="codFilterSearch" placeholder="Buscar código o descripción..." autocomplete="off" spellcheck="false" oninput="App.modules.prod_codigos.filter()" onkeydown="if(event.key==='Enter'){event.preventDefault();clearTimeout(App.modules.prod_codigos._filterTimer);App.modules.prod_codigos._applyFilters(document.getElementById('codFilterGrupo')?.value || '', document.getElementById('codFilterFamilia')?.value || '', document.getElementById('codFilterSubfamilia')?.value || '');}">
                </div>
                <select id="codFilterGrupo" onchange="App.modules.prod_codigos.onGrupoChange()"><option value="">Todos los grupos</option></select>
                <select id="codFilterFamilia" onchange="App.modules.prod_codigos.onFamiliaFilterChange()"><option value="">Todas las familias</option></select>
                <select id="codFilterSubfamilia" onchange="App.modules.prod_codigos.filter()"><option value="">Todas las subfamilias</option></select>
                <select id="codFilterPlano" onchange="App.modules.prod_codigos.filter()"><option value="">Todos los planos</option><option value="con">Con plano 📎</option><option value="sin">Sin plano</option></select>
                <span class="pc-flimpiar" onclick="App.modules.prod_codigos.limpiarFiltros()">Limpiar filtros</span>
                <span class="pc-count" id="codCount"></span>
            </div>

            <div class="pc-panel">
                <div class="pc-table-wrap">
                    <table class="pc-table">
                        <thead><tr>
                            <th>Código</th><th>Descripción</th><th>Grupo</th><th>Familia</th><th>Subfamilia</th><th>Recetas</th><th class="th-acc">Acciones</th>
                        </tr></thead>
                        <tbody id="codTable"><tr><td colspan="7" class="pc-loading">Cargando códigos...</td></tr></tbody>
                    </table>
                </div>
                <div id="codCardsMobile" class="pc-cards-mobile"></div>
            </div>

            <!-- Modal crear / editar -->
            <div class="pc-overlay" id="codCreateModal">
                <div class="pc-modal sm" onclick="event.stopPropagation()">
                    <div class="pc-modal-head"><h3 id="codModalTitle">Nuevo Código</h3><button class="pc-x" onclick="App.modules.prod_codigos.hideCreateModal()">✕</button></div>
                    <div class="pc-modal-body">
                        <div class="pc-field"><label>Código SAP *</label>
                            <input id="codCodigo" placeholder="Ej: V4761, V659, P123" autocomplete="off">
                            <div class="pc-err" id="codErrCodigo"></div></div>
                        <div class="pc-field"><label>Descripción</label>
                            <input id="codDescripcion" placeholder="Ej: PUERTA MP SENIOR G7 ELECTRICO"></div>
                        <div class="pc-field"><label>Grupo</label><select id="codGrupo"></select></div>
                        <div class="pc-field"><label>Familia</label><select id="codFamiliaReal" onchange="App.modules.prod_codigos.onFamiliaRealChange()"></select></div>
                        <div class="pc-field"><label>Subfamilia</label><select id="codFamilia" onchange="App.modules.prod_codigos.onSubfamiliaChange()"></select></div>
                        <div class="pc-hint" id="codFormHint">Al guardar, el código quedará disponible para las Recetas BOM y la importación SAP.</div>
                    </div>
                    <div class="pc-modal-foot">
                        <button class="pc-btn ghost" onclick="App.modules.prod_codigos.hideCreateModal()">Cancelar</button>
                        <button class="pc-btn primary" id="codSaveBtn" onclick="App.modules.prod_codigos.save()">Guardar</button>
                    </div>
                </div>
            </div>

            <!-- Modal importar -->
            <div class="pc-overlay" id="codImportModal">
                <div class="pc-modal" onclick="event.stopPropagation()">
                    <div class="pc-modal-head"><h3>Importar Códigos SAP</h3><button class="pc-x" onclick="App.modules.prod_codigos.hideImportModal()">✕</button></div>
                    <div class="pc-modal-body">
                        <div id="codImportArea" class="pc-drop" onclick="document.getElementById('codImportFile').click()">
                            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                            <div class="t">Arrastra un Excel o haz clic para seleccionar</div>
                            <div id="codImportName" class="ok"></div>
                        </div>
                        <input type="file" id="codImportFile" accept=".xlsx,.xls,.csv" style="display:none" onchange="App.modules.prod_codigos.handleImportFile(event)">
                        <div id="codImportPreview" class="pc-preview" style="display:none">
                            <div class="pc-info ok"><strong>Vista previa del archivo</strong><div id="codPreviewStats" style="margin-top:6px"></div></div>
                            <div id="codPreviewSample" class="pc-sample"></div>
                        </div>
                        <div class="pc-info" style="margin-top:12px">
                            <strong>Columnas esperadas:</strong> Codigo, Descripcion, Grupo, Subfamilia (también se acepta "Familia")<br>
                            <em>Si el código ya existe, actualiza los datos (upsert).</em>
                        </div>
                    </div>
                    <div class="pc-modal-foot">
                        <button class="pc-btn ghost" onclick="App.modules.prod_codigos.hideImportModal()">Cancelar</button>
                        <button class="pc-btn primary" id="codImportBtn" onclick="App.modules.prod_codigos.doImport()" disabled>Importar</button>
                    </div>
                </div>
            </div>

            <!-- Modal planos masivos (PDF por nombre de archivo -> codigo) -->
            <div class="pc-overlay" id="codPlanosModal">
                <div class="pc-modal" onclick="event.stopPropagation()">
                    <div class="pc-modal-head"><h3>Planos masivos (PDF / imágenes)</h3><button class="pc-x" onclick="App.modules.prod_codigos.hidePlanosMasivos()">✕</button></div>
                    <div class="pc-modal-body">
                        <div class="pc-info" style="margin-bottom:10px">
                            <strong>Cómo se asignan:</strong> se comparan solo los códigos SAP que <b>empiezan con V</b> (Carroceros) con el número del archivo.
                            Ej: <b>4403.pdf</b> → <b>V4403</b>. El número se toma del inicio del nombre aunque tenga texto extra
                            (<b>1517 serigrafía.pdf</b> → V1517 · <b>1595 (1).pdf</b> → V1595). También acepta imágenes (PNG, JPG, WEBP).
                        </div>
                        <div class="pc-drop" id="codPlanosDrop" onclick="document.getElementById('codPlanosFiles').click()" ondragover="event.preventDefault();this.style.borderColor='#3b82f6'" ondragleave="this.style.borderColor=''" ondrop="event.preventDefault();this.style.borderColor='';App.modules.prod_codigos.onPlanosDrop(event)">
                            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            <div class="t">Arrastra una CARPETA entera (o los PDF) aquí</div>
                            <div class="s">El sistema lee todo lo que hay adentro · máximo 20 MB por archivo</div>
                        </div>
                        <div style="display:flex;gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap">
                            <button type="button" class="pc-btn ghost" onclick="document.getElementById('codPlanosFolder').click()">📁 Seleccionar carpeta</button>
                            <button type="button" class="pc-btn ghost" onclick="document.getElementById('codPlanosFiles').click()">📄 Archivos sueltos</button>
                        </div>
                        <input type="file" id="codPlanosFolder" webkitdirectory directory multiple style="display:none" onchange="App.modules.prod_codigos.onPlanosFiles(this.files)">
                        <input type="file" id="codPlanosFiles" accept=".pdf,image/png,image/jpeg,image/webp" multiple style="display:none" onchange="App.modules.prod_codigos.onPlanosFiles(this.files)">
                        <div id="codPlanosPreview" style="display:none;margin-top:12px"></div>
                    </div>
                    <div class="pc-modal-foot">
                        <button class="pc-btn ghost" onclick="App.modules.prod_codigos.hidePlanosMasivos()">Cerrar</button>
                        <button class="pc-btn primary" id="codPlanosBtn" onclick="App.modules.prod_codigos.subirPlanosMasivos()" disabled>Subir planos</button>
                    </div>
                </div>
            </div>

            <!-- Modal confirmación -->
            <div class="pc-overlay" id="pcConfirmOverlay">
                <div class="pc-modal sm" onclick="event.stopPropagation()">
                    <div class="pc-modal-head"><h3 id="pcConfirmTitle">Confirmar</h3><button class="pc-x" onclick="App.modules.prod_codigos.closeConfirm()">✕</button></div>
                    <div class="pc-modal-body"><p class="pc-confirm-text" id="pcConfirmText"></p></div>
                    <div class="pc-modal-foot">
                        <button class="pc-btn ghost" onclick="App.modules.prod_codigos.closeConfirm()">Cancelar</button>
                        <button class="pc-btn danger" id="pcConfirmBtn">Confirmar</button>
                    </div>
                </div>
            </div>`;
        await this.load();
        this.setupDragDrop();
        this._setupMenus();
    },

    // ---------------- Carga (una sola vez; el filtro es local) ----------------
    async load() {
        try {
            const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
            const headers = { 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
            const [res, capRes] = await Promise.all([
                fetch('/api/produccion/codigos', { headers }),
                fetch('/api/produccion/capacidad-grupo', { headers })
            ]);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            this.codigos = await res.json();
            // Catalogo de Configuracion > Familias: subfamilia -> familia real
            this._familiasReales = [];
            this._subfamFamilia = {};
            try {
                const [famRes, subRes] = await Promise.all([
                    fetch('/api/produccion/familias', { headers }),
                    fetch('/api/produccion/subfamilias', { headers })
                ]);
                const familias = famRes.ok ? await famRes.json() : [];
                const subs = subRes.ok ? await subRes.json() : [];
                this._familiasReales = familias.map(f => f.nombre_familia).filter(Boolean).sort();
                this._catalogoSubs = subs.filter(s => s.nombre);
                for (const s of subs) {
                    if (s.nombre) this._subfamFamilia[String(s.nombre).trim().toLowerCase()] = s.nombre_familia || '';
                }
            } catch (e) { /* el modulo funciona sin el catalogo */ }
            // Códigos que ya tienen plano (para "Ver plano" en Acciones)
            try {
                const pRes = await fetch('/api/produccion/codigos/planos', { headers });
                const plist = pRes.ok ? await pRes.json() : [];
                this._codigosConPlano = new Set((plist || []).map(p => String(p.codigo_sap_padre).toLowerCase()));
            } catch (e) { this._codigosConPlano = new Set(); }
            const capGrupos = capRes.ok ? await capRes.json() : [];
            this._grupoColores = {};
            capGrupos.forEach(g => { this._grupoColores[g.grupo] = g.color || '#2563eb'; });
            this.renderStats();
            this.populateFilters();
            this._applyFilters(document.getElementById('codFilterGrupo')?.value || '', document.getElementById('codFilterFamilia')?.value || '', document.getElementById('codFilterSubfamilia')?.value || '');
        } catch (e) {
            console.error('Error loading codigos:', e);
            App.showAlert('Error al cargar códigos: ' + e.message, 'danger');
        }
    },

    renderStats() {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('codTotal', this.codigos.length);
        set('codGrupos', new Set(this.codigos.map(c => c.grupo).filter(Boolean)).size);
        set('codFamilias', new Set(this.codigos.map(c => c.familia_padre || this._famDe(c.familia)).filter(Boolean)).size);
        set('codSubfamiliasTxt', new Set(this.codigos.map(c => c.familia).filter(Boolean)).size + ' subfamilias');
        set('codSinReceta', this.codigos.filter(c => !(parseInt(c.recetas_count) > 0)).length);
    },

    populateFilters() {
        const grupos = [...new Set(this.codigos.map(c => c.grupo).filter(Boolean))].sort();
        const grupoSel = document.getElementById('codFilterGrupo');
        if (grupoSel) {
            const actual = grupoSel.value;
            grupoSel.innerHTML = '<option value="">Todos los grupos</option>' + grupos.map(g =>
                `<option value="${escAttr(g)}" data-color="${escAttr(this._grupoColores[g] || '#2563eb')}" ${g === actual ? 'selected' : ''}>${escText(g)}</option>`
            ).join('');
        }
        this._updateFamiliasFilter();
    },

    // Familia real (Configuración > Familias) a la que pertenece una subfamilia
    _famDe(sub) {
        return (this._subfamFamilia || {})[String(sub || '').trim().toLowerCase()] || '';
    },

    _updateFamiliasFilter() {
        const grupo = document.getElementById('codFilterGrupo')?.value || '';
        const familiaSel = document.getElementById('codFilterFamilia');
        const subSel = document.getElementById('codFilterSubfamilia');
        const filtered = grupo ? this.codigos.filter(c => c.grupo === grupo) : this.codigos;
        if (familiaSel) {
            const actual = familiaSel.value;
            const familias = [...new Set(filtered.map(c => c.familia_padre || this._famDe(c.familia)).filter(Boolean))].sort();
            familiaSel.innerHTML = '<option value="">Todas las familias</option>' + familias.map(f =>
                `<option value="${escAttr(f)}" ${f === actual ? 'selected' : ''}>${escText(f)}</option>`
            ).join('');
        }
        if (subSel) {
            const actual = subSel.value;
            const familiaReal = familiaSel ? familiaSel.value : '';
            const base = familiaReal ? filtered.filter(c => (c.familia_padre || this._famDe(c.familia)) === familiaReal) : filtered;
            const subs = [...new Set(base.map(c => c.familia).filter(Boolean))].sort();
            subSel.innerHTML = '<option value="">Todas las subfamilias</option>' + subs.map(f =>
                `<option value="${escAttr(f)}" ${f === actual ? 'selected' : ''}>${escText(f)}</option>`
            ).join('');
        }
    },

    onGrupoChange() {
        this._updateFamiliasFilter();
        this.filter();
    },

    onFamiliaFilterChange() {
        this._updateFamiliasFilter();
        this.filter();
    },

    limpiarFiltros() {
        const s = document.getElementById('codFilterSearch'); if (s) s.value = '';
        const g = document.getElementById('codFilterGrupo'); if (g) g.value = '';
        const f = document.getElementById('codFilterFamilia'); if (f) f.value = '';
        const sf = document.getElementById('codFilterSubfamilia'); if (sf) sf.value = '';
        const p = document.getElementById('codFilterPlano'); if (p) p.value = '';
        this._soloSinReceta = false;
        const kpi = document.getElementById('codKpiSinReceta');
        if (kpi) { kpi.style.borderColor = ''; kpi.style.background = ''; }
        this._updateFamiliasFilter();
        this._applyFilters('', '', '');
    },

    // Filtrado 100% local: espera a que dejes de teclear para no re-renderizar
    // la tabla completa por cada letra
    filter() {
        clearTimeout(this._filterTimer);
        this._filterTimer = setTimeout(() => {
            this._applyFilters(
                document.getElementById('codFilterGrupo')?.value || '',
                document.getElementById('codFilterFamilia')?.value || '',
                document.getElementById('codFilterSubfamilia')?.value || ''
            );
        }, 250);
    },

    _applyFilters(grupo, familia, subfamilia) {
        const search = (document.getElementById('codFilterSearch')?.value || '').trim().toLowerCase();
        const plano = document.getElementById('codFilterPlano')?.value || '';
        let filtered = this.codigos;
        if (grupo) filtered = filtered.filter(c => c.grupo === grupo);
        if (familia) filtered = filtered.filter(c => (c.familia_padre || this._famDe(c.familia)) === familia);
        if (subfamilia) filtered = filtered.filter(c => c.familia === subfamilia);
        if (plano === 'con') filtered = filtered.filter(c => this._tienePlano(c));
        if (plano === 'sin') filtered = filtered.filter(c => !this._tienePlano(c));
        if (this._soloSinReceta) filtered = filtered.filter(c => !(parseInt(c.recetas_count) > 0));
        if (search) {
            filtered = filtered.filter(c =>
                (c.codigo || '').toLowerCase().includes(search)
                || (c.descripcion || '').toLowerCase().includes(search));
        }
        this._filasPagina = 150;
        this.renderTable(filtered);
    },

    _tienePlano(c) {
        return !!(this._codigosConPlano && this._codigosConPlano.has(String(c.codigo).toLowerCase()));
    },

    mostrarMasCodigos() {
        this._filasPagina = (this._filasPagina || 150) + 150;
        this.renderTable(this._ultimaLista || this.codigos);
    },

    // Pinchar el KPI "Sin receta BOM" filtra esos códigos (SAP los rechaza)
    toggleSinReceta() {
        this._soloSinReceta = !this._soloSinReceta;
        const kpi = document.getElementById('codKpiSinReceta');
        if (kpi) {
            kpi.style.borderColor = this._soloSinReceta ? '#f59e0b' : '';
            kpi.style.background = this._soloSinReceta ? '#fffbeb' : '';
        }
        this._applyFilters(
            document.getElementById('codFilterGrupo')?.value || '',
            document.getElementById('codFilterFamilia')?.value || '',
            document.getElementById('codFilterSubfamilia')?.value || ''
        );
    },

    // Crear la Receta BOM de un código que no tiene (SAP lo rechaza sin ella)
    crearReceta(codigo) {
        App.modules.prod_config.switchTab('recetas');
        setTimeout(() => {
            if (App.modules.prod_recetas && App.modules.prod_recetas.nuevaRecetaPara) App.modules.prod_recetas.nuevaRecetaPara(codigo);
        }, 300);
    },

    // ---------------- Tabla ----------------
    renderTable(codigos) {
        const tbody = document.getElementById('codTable');
        const cardsMobile = document.getElementById('codCardsMobile');
        const count = document.getElementById('codCount');
        if (count) count.textContent = '(' + codigos.length + ' código' + (codigos.length === 1 ? '' : 's') + ')';
        const perm = this._perm();
        const puedeEditar = perm.editar || perm.eliminar;

        if (!codigos.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="pc-loading">Sin resultados</td></tr>';
            if (cardsMobile) cardsMobile.innerHTML = '<div class="pc-loading">Sin resultados</div>';
            return;
        }

        const grupoBadge = (grupo) => {
            if (!grupo) return '<span class="pc-none">—</span>';
            const hex = this._grupoColores[grupo] || '#2563eb';
            return `<span class="pc-badge-grupo" style="background:${escAttr(hex)}1f;color:${escAttr(hex)}">${escText(grupo)}</span>`;
        };
        const familiaBadge = (familia) => familia
            ? `<span class="pc-badge-fam">${escText(familia)}</span>`
            : '<span class="pc-none">—</span>';
        const recetasBadge = (c) => {
            const rc = parseInt(c.recetas_count) || 0;
            if (rc > 0) {
                return `<span class="pc-badge-rec" onclick="App.modules.prod_codigos.verRecetas('${escJs(c.codigo)}')" title="Ver ${rc} receta(s) BOM">📄 ${rc}</span>`;
            }
            return '<span class="pc-badge-sin" title="Sin Receta BOM: la importación SAP rechazará este código hasta que cree su receta en Configuración → Recetas BOM">⚠ Sin receta</span>';
        };
        const acciones = (c) => puedeEditar ? `<span style="display:inline-flex;gap:5px">
            ${perm.editar && !(parseInt(c.recetas_count) > 0) ? `<button class="pc-icon-btn" style="color:#b45309;border-color:#fde68a" title="Crear su Receta BOM (SAP rechaza este código sin receta)" onclick="App.modules.prod_codigos.crearReceta('${escJs(c.codigo)}')">➕</button>` : ''}
            ${perm.editar ? `<button class="pc-icon-btn" title="Editar código" onclick="App.modules.prod_codigos.edit(${c.id})">✏️</button>` : ''}
            ${this._tienePlano(c) ? `<button class="pc-icon-btn" title="Ver plano del código" onclick="App.modules.prod_codigos.verPlano('${escJs(c.codigo)}')">📎</button>` : ''}
            ${perm.eliminar ? `<button class="pc-icon-btn danger" title="Eliminar código" onclick="App.modules.prod_codigos.delete(${c.id})">🗑</button>` : ''}
        </span>` : '';

        // De a bloques: con 4.000+ códigos la tabla pesa si se pinta toda
        this._ultimaLista = codigos;
        const visibles = codigos.slice(0, this._filasPagina || 150);
        const sinRc = (c) => !(parseInt(c.recetas_count) > 0);

        tbody.innerHTML = visibles.map(c => `
            <tr${sinRc(c) ? ' style="background:#fffbeb"' : ''}>
                <td class="c-cod"><strong>${escText(c.codigo)}</strong></td>
                <td class="c-desc" title="${escAttr(c.descripcion || '')}">${escText(c.descripcion || '—')}</td>
                <td>${grupoBadge(c.grupo)}</td>
                <td>${familiaBadge(c.familia_padre || this._famDe(c.familia))}</td>
                <td>${familiaBadge(c.familia)}</td>
                <td class="c-rec">${recetasBadge(c)}</td>
                <td class="c-acc">${acciones(c)}</td>
            </tr>`).join('') + (codigos.length > visibles.length ? `
            <tr><td colspan="7" style="text-align:center;padding:12px">
                <button class="pc-amenu-btn" onclick="App.modules.prod_codigos.mostrarMasCodigos()">Mostrar más códigos (quedan ${codigos.length - visibles.length})</button>
            </td></tr>` : '');

        if (cardsMobile) {
            cardsMobile.innerHTML = visibles.map(c => `
                <div class="pc-mcard"${sinRc(c) ? ' style="background:#fffbeb"' : ''}>
                    <div class="t1"><strong>${escText(c.codigo)}</strong>${recetasBadge(c)}</div>
                    <div class="sub2">${escText(c.descripcion || '—')}</div>
                    <div class="badges">${grupoBadge(c.grupo)} ${familiaBadge(c.familia_padre || this._famDe(c.familia))} ${familiaBadge(c.familia)}</div>
                    <div class="acc">${acciones(c)}</div>
                </div>`).join('') + (codigos.length > visibles.length ? `
                <div style="text-align:center;padding:10px"><button class="pc-amenu-btn" onclick="App.modules.prod_codigos.mostrarMasCodigos()">Mostrar más códigos (${codigos.length - visibles.length})</button></div>` : '');
        }
    },

    // ---------------- Modal crear / editar ----------------
    async _populateGrupoFamilia(selectedGrupo, selectedFamilia, selectedFamiliaReal) {
        let capGrupos = [];
        try {
            // /all: incluye los grupos INACTIVOS (ej: Servicios) - un codigo puede
            // pertenecer a un grupo inactivo y debe poder clasificarse igual
            const res = await fetch('/api/produccion/capacidad-grupo/all');
            capGrupos = await res.json();
        } catch (e) { /* el modal funciona sin colores */ }
        const grupos = capGrupos.map(g => g.grupo).sort();
        const colorMap = {};
        capGrupos.forEach(g => { colorMap[g.grupo] = g.color || '#2563eb'; });
        this._grupoColores = { ...this._grupoColores, ...colorMap };
        const grupoFamilias = {};
        (this.codigos || []).forEach(c => {
            if (c.grupo && c.familia) {
                if (!grupoFamilias[c.grupo]) grupoFamilias[c.grupo] = new Set();
                grupoFamilias[c.grupo].add(c.familia);
            }
        });
        this._grupoFamilias = grupoFamilias;
        const gSel = document.getElementById('codGrupo');
        const cur = selectedGrupo || '';
        if (gSel) {
            gSel.innerHTML = '<option value="">-- Seleccionar grupo --</option>'
                + grupos.map(g => {
                    const hex = colorMap[g] || '#2563eb';
                    return `<option value="${escAttr(g)}" data-color="${escAttr(hex)}" ${g === cur ? 'selected' : ''}>${escText(g)}</option>`;
                }).join('');
            if (cur && !grupos.includes(cur)) gSel.innerHTML += `<option value="${escAttr(cur)}" selected>${escText(cur)}</option>`;
            const applyGrupoColor = () => {
                const sel = gSel.options[gSel.selectedIndex];
                gSel.style.borderLeft = (sel && sel.value) ? `4px solid ${sel.getAttribute('data-color') || '#2563eb'}` : '';
            };
            gSel.onchange = () => { this._filterFamiliasByGrupo(); applyGrupoColor(); };
            applyGrupoColor();
        }
        // FAMILIA real (Configuracion > Familias): preselecciona la de la subfamilia
        const rSel = document.getElementById('codFamiliaReal');
        if (rSel) {
            const curReal = selectedFamiliaReal || this._famDe(selectedFamilia) || '';
            const usadas = [...new Set((this.codigos || []).map(c => c.familia_padre || this._famDe(c.familia)).filter(Boolean))];
            const familias = [...new Set([...(this._familiasReales || []), ...usadas])].sort();
            rSel.innerHTML = '<option value="">-- Sin familia --</option>'
                + familias.map(f => `<option value="${escAttr(f)}" ${f === curReal ? 'selected' : ''}>${escText(f)}</option>`).join('');
            if (curReal && !familias.includes(curReal)) rSel.innerHTML += `<option value="${escAttr(curReal)}" selected>${escText(curReal)}</option>`;
        }
        this._filterFamiliasByGrupo(selectedFamilia);
    },

    // Al elegir FAMILIA se filtran las subfamilias de esa familia
    onFamiliaRealChange() {
        this._filterFamiliasByGrupo();
    },

    // Al elegir SUBFAMILIA se completa su familia (si esta en el catalogo)
    onSubfamiliaChange() {
        const fSel = document.getElementById('codFamilia');
        const rSel = document.getElementById('codFamiliaReal');
        const fam = this._famDe(fSel ? fSel.value : '');
        if (fam && rSel && rSel.value !== fam) {
            rSel.value = fam;
            this._filterFamiliasByGrupo(fSel.value);
        }
    },

    _filterFamiliasByGrupo(selectedFamilia) {
        const gSel = document.getElementById('codGrupo');
        const fSel = document.getElementById('codFamilia');
        const rSel = document.getElementById('codFamiliaReal');
        if (!fSel) return;
        const grupo = gSel ? gSel.value : '';
        const famReal = rSel ? rSel.value : '';
        const all = this.codigos || [];
        // Opciones: subfamilias del catalogo (de la familia elegida) + las ya usadas
        const opciones = new Set();
        for (const s of (this._catalogoSubs || [])) {
            if (s.nombre && (!famReal || s.nombre_familia === famReal)) opciones.add(s.nombre);
        }
        for (const c of all) {
            if (!c.familia) continue;
            if (grupo && c.grupo !== grupo) continue;
            if (famReal && (c.familia_padre || this._famDe(c.familia)) !== famReal) continue;
            opciones.add(c.familia);
        }
        const familias = [...opciones].sort();
        const cur = selectedFamilia || fSel.value || '';
        fSel.innerHTML = '<option value="">-- Seleccionar subfamilia --</option>'
            + familias.map(f => `<option value="${escAttr(f)}" ${f === cur ? 'selected' : ''}>${escText(f)}</option>`).join('');
        if (cur && !familias.includes(cur)) fSel.innerHTML += `<option value="${escAttr(cur)}" selected>${escText(cur)}</option>`;
    },

    async showCreateModal() {
        this.editingId = null;
        document.getElementById('codModalTitle').textContent = 'Nuevo Código';
        document.getElementById('codCodigo').value = '';
        document.getElementById('codCodigo').disabled = false;
        document.getElementById('codDescripcion').value = '';
        document.getElementById('codErrCodigo').style.display = 'none';
        document.getElementById('codFormHint').textContent = 'Al guardar, el código quedará disponible para las Recetas BOM y la importación SAP.';
        await this._populateGrupoFamilia('', '', '');
        document.getElementById('codCreateModal').style.display = 'flex';
    },

    async edit(id) {
        const c = (this.codigos || []).find(x => x.id === id);
        if (!c) return;
        this.editingId = id;
        document.getElementById('codModalTitle').textContent = 'Editar Código';
        document.getElementById('codCodigo').value = c.codigo || '';
        document.getElementById('codCodigo').disabled = true;
        document.getElementById('codDescripcion').value = c.descripcion || '';
        document.getElementById('codErrCodigo').style.display = 'none';
        document.getElementById('codFormHint').textContent = 'El código SAP no se puede cambiar; sí su descripción, grupo, familia y subfamilia.';
        await this._populateGrupoFamilia(c.grupo || '', c.familia || '', c.familia_padre || '');
        document.getElementById('codCreateModal').style.display = 'flex';
    },

    hideCreateModal() { document.getElementById('codCreateModal').style.display = 'none'; },

    // ---------------- Planos masivos (PDF -> código por nombre) ----------------
    showPlanosMasivos() {
        this._planosArchivos = [];
        this._planosSubiendo = false;
        ['codPlanosFiles', 'codPlanosFolder'].forEach(id => { const f = document.getElementById(id); if (f) f.value = ''; });
        const prev = document.getElementById('codPlanosPreview');
        if (prev) { prev.style.display = 'none'; prev.innerHTML = ''; }
        const btn = document.getElementById('codPlanosBtn');
        if (btn) { btn.disabled = true; btn.textContent = 'Subir planos'; }
        document.getElementById('codPlanosModal').style.display = 'flex';
    },

    hidePlanosMasivos() { document.getElementById('codPlanosModal').style.display = 'none'; },

    // El nombre del archivo es el número del código V (Carroceros): 4403.pdf -> V4403
    _normPlano(s) {
        return String(s || '').replace(/^.*[\\/]/, '').replace(/\.(pdf|png|jpe?g|webp)$/i, '').trim().toUpperCase().replace(/\s+/g, '');
    },

    // Clave numérica del plano: toma el número del inicio aunque tenga texto
    // extra. Ej: "1517 serigrafía" -> 1517 · "1595 (1)" -> 1595 · "1134-8" -> 1134-8
    _clavePlano(nombre) {
        const base = this._normPlano(nombre);
        const m = base.match(/^V?(\d+(?:-\d+)?)/);
        return m ? m[1] : base.replace(/^V/, '');
    },

    // Solo se comparan los códigos SAP que EMPIEZAN CON V (Carroceros):
    // V4403 <-> 4403.pdf. Así no se cruzan con códigos de otras familias
    // con el mismo número (ej: el 1414 de Termopanel) y no hace falta mirar familias.
    _buscarCodigoParaPlano(nombre) {
        const clave = this._clavePlano(nombre);
        if (!clave) return null;
        const cods = (this.codigos || []).filter(c => /^v/i.test(String(c.codigo || '').trim()));
        return cods.find(c => this._clavePlano(c.codigo) === clave) || null;
    },

    // Archivos por código ganando el nombre "puro": 1974.pdf gana a 1974 ANTIGUO.pdf
    _planosPorCodigo() {
        const porCod = new Map();
        for (const p of (this._planosArchivos || [])) {
            if (!p.cod) continue;
            const k = String(p.cod.codigo).toLowerCase();
            const puro = this._normPlano(p.file.name) === this._clavePlano(p.file.name);
            const prev = porCod.get(k);
            if (!prev || (puro && !prev.puro)) porCod.set(k, { ...p, puro });
        }
        return porCod;
    },

    // Nombre visible: dentro de una carpeta muestra la ruta relativa
    _nombrePlano(file) {
        return file.webkitRelativePath || file.name;
    },

    // Arrastrar una CARPETA: recorre subcarpetas y junta todos los archivos
    async onPlanosDrop(ev) {
        ev.preventDefault();
        const dt = ev.dataTransfer;
        const items = dt.items ? [...dt.items] : [];
        const entries = items.map(i => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
        if (!entries.length) { this.onPlanosFiles(dt.files); return; }
        const archivos = [];
        const leer = async (entry) => {
            if (entry.isFile) {
                const f = await new Promise((res) => entry.file(res, () => res(null)));
                if (f) archivos.push(f);
            } else if (entry.isDirectory) {
                const reader = entry.createReader();
                let lote;
                do {
                    lote = await new Promise((res) => reader.readEntries(res, () => res([])));
                    for (const h of lote) await leer(h);
                } while (lote.length);
            }
        };
        for (const e of entries) await leer(e);
        this.onPlanosFiles(archivos);
    },

    onPlanosFiles(fileList) {
        const todos = [...fileList];
        const archivos = todos.filter(f => /\.(pdf|png|jpe?g|webp)$/i.test(f.name));
        const ignorados = todos.length - archivos.length;
        const pares = archivos.map(f => ({ file: f, cod: this._buscarCodigoParaPlano(f.name) }));
        this._planosArchivos = pares;
        const prev = document.getElementById('codPlanosPreview');
        const btn = document.getElementById('codPlanosBtn');
        const ok = pares.filter(p => p.cod);
        const sin = pares.filter(p => !p.cod);
        const porCod = {};
        ok.forEach(p => { const k = String(p.cod.codigo).toLowerCase(); (porCod[k] = porCod[k] || []).push(this._nombrePlano(p.file)); });
        const dupes = Object.values(porCod).filter(v => v.length > 1).length;
        if (prev) {
            prev.style.display = 'block';
            prev.innerHTML = `
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
                    <span style="background:#dcfce7;color:#166534;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:700">${ok.length} con código</span>
                    <span style="background:#fef2f2;color:#991b1b;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:700">${sin.length} sin código</span>
                    ${dupes ? `<span style="background:#fef3c7;color:#92400e;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:700">${dupes} códigos con 2+ archivos (gana el nombre puro, ej: 1974.pdf sobre 1974 ANTIGUO.pdf)</span>` : ''}
                    ${ignorados ? `<span style="background:#f1f5f9;color:#64748b;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:700">${ignorados} ignorados (no son PDF/imagen)</span>` : ''}
                </div>
                <div style="max-height:220px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px">
                    <table style="font-size:11px;width:100%"><thead style="position:sticky;top:0;background:#f8fafc"><tr>
                        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid #e2e8f0">Archivo</th>
                        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid #e2e8f0">Código SAP</th>
                        <th style="padding:5px 8px;text-align:left;border-bottom:1px solid #e2e8f0">Familia</th>
                    </tr></thead><tbody>
                    ${pares.map(p => `<tr>
                        <td style="padding:4px 8px;border-bottom:1px solid #f1f5f9">${escText(this._nombrePlano(p.file))}</td>
                        <td style="padding:4px 8px;border-bottom:1px solid #f1f5f9;font-weight:700">${p.cod ? escText(p.cod.codigo) + (this._codigosConPlano && this._codigosConPlano.has(String(p.cod.codigo).toLowerCase()) ? ' <span style="color:#b45309;font-weight:600">(reemplaza el actual)</span>' : '') : '<span style="color:#dc2626">sin coincidencia</span>'}</td>
                        <td style="padding:4px 8px;border-bottom:1px solid #f1f5f9">${p.cod ? escText(p.cod.familia_padre || this._famDe(p.cod.familia) || p.cod.familia || '—') : '—'}</td>
                    </tr>`).join('')}
                    </tbody></table>
                </div>
                ${sin.length ? `<div class="pc-info" style="margin-top:8px;background:#fef2f2;border-color:#fca5a5"><strong>Archivos sin código (no se subirán):</strong> ${sin.map(p => escText(this._nombrePlano(p.file))).join(', ')}</div>` : ''}
                <div id="codPlanosProg" style="margin-top:10px"></div>`;
        }
        if (btn) btn.disabled = ok.length === 0;
    },

    async subirPlanosMasivos() {
        if (this._planosSubiendo) { App.showAlert('Ya hay una carga de planos en curso, espera a que termine', 'danger'); return; }
        // Un archivo por código: gana el nombre "puro" (1974.pdf sobre 1974 ANTIGUO.pdf)
        const lista = [...this._planosPorCodigo().values()];
        const btn = document.getElementById('codPlanosBtn');
        const prog = document.getElementById('codPlanosProg');
        if (!lista.length) return;
        this._planosSubiendo = true;
        if (btn) { btn.disabled = true; btn.textContent = 'Subiendo...'; }
        const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
        const headers = { 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
        let subidos = 0, procesados = 0;
        const errores = [];
        const t0 = Date.now();
        const duracion = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
        const pintar = (actual) => {
            if (!prog) return;
            const pct = Math.round(procesados / lista.length * 100);
            prog.innerHTML = `
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px">
                    <div style="font-size:12px;font-weight:700;color:#0f172a">📎 Subiendo planos... ${procesados} de ${lista.length}</div>
                    <div style="font-size:10px;color:#64748b;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${actual ? 'Procesando: ' + escText(actual) + ' · ' : ''}${duracion(Date.now() - t0)} transcurridos</div>
                    <div style="height:8px;background:#e2e8f0;border-radius:6px;margin:8px 0 4px;overflow:hidden"><div style="height:100%;width:${pct}%;background:#2563eb;transition:width .3s"></div></div>
                    <div style="display:flex;justify-content:space-between;font-size:10px;color:#64748b">
                        <span>${subidos} subidos${errores.length ? ' · ' + errores.length + ' con error' : ''}</span>
                        <span style="font-weight:700">${pct}%</span>
                    </div>
                </div>`;
        };
        pintar('');
        const cola = [...lista];
        const worker = async () => {
            while (cola.length) {
                const p = cola.shift();
                const nombre = this._nombrePlano(p.file);
                pintar(nombre);
                try {
                    const fd = new FormData();
                    fd.append('plano', p.file);
                    const r = await fetch('/api/produccion/codigos/' + encodeURIComponent(p.cod.codigo) + '/plano', { method: 'POST', headers, body: fd });
                    if (r.ok) subidos++;
                    else { const d = await r.json().catch(() => ({})); errores.push(nombre + ': ' + (d.error || ('HTTP ' + r.status))); }
                } catch (e) { errores.push(nombre + ': ' + e.message); }
                procesados++;
                pintar(nombre);
            }
        };
        try {
            await Promise.all([worker(), worker(), worker()]);
            if (this._codigosConPlano) lista.forEach(p => this._codigosConPlano.add(String(p.cod.codigo).toLowerCase()));
            const dur = duracion(Date.now() - t0);
            if (prog) {
                prog.innerHTML += errores.length
                    ? `<div style="margin-top:10px;padding:14px 16px;background:#dc2626;color:white;border-radius:8px">
                        <div style="font-size:16px;font-weight:800">✖ IMPORTACIÓN CON ERRORES</div>
                        <div style="font-size:12px;margin-top:4px;font-weight:600">${subidos} planos subidos · ${errores.length} con error · ${dur}</div>
                        <div style="font-size:11px;margin-top:4px;opacity:.95">${errores.slice(0, 8).map(escText).join('<br>')}${errores.length > 8 ? '<br>... +' + (errores.length - 8) + ' más' : ''}</div>
                        <div style="font-size:11px;margin-top:4px;opacity:.95">No se perdió nada: vuelve a subir los archivos con error (reemplazan sin duplicar).</div>
                    </div>`
                    : `<div style="margin-top:10px;padding:14px 16px;background:#16a34a;color:white;border-radius:8px">
                        <div style="font-size:16px;font-weight:800">✅ IMPORTACIÓN DE PLANOS COMPLETADA</div>
                        <div style="font-size:12px;margin-top:4px;font-weight:600">${subidos} planos subidos · ${dur}</div>
                        <div style="font-size:11px;margin-top:4px;opacity:.95">Ya puedes consultar cada código y ver su plano (Acciones → Ver plano del código).</div>
                    </div>`;
                prog.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            App.showAlert(errores.length
                ? '✖ ' + subidos + ' planos subidos, ' + errores.length + ' con error'
                : '✅ Importación de planos completada: ' + subidos + ' planos en ' + dur,
                errores.length ? 'danger' : undefined);
            if (btn) { btn.disabled = true; btn.textContent = 'Subir planos'; }
            this.filter();
        } catch (e) {
            const dur = duracion(Date.now() - t0);
            if (prog) {
                prog.innerHTML += `<div style="margin-top:10px;padding:14px 16px;background:#dc2626;color:white;border-radius:8px">
                    <div style="font-size:16px;font-weight:800">✖ IMPORTACIÓN INTERRUMPIDA</div>
                    <div style="font-size:12px;margin-top:4px;font-weight:600">Se detuvo: ${escText(e.message)} · ${dur}</div>
                    <div style="font-size:11px;margin-top:4px;opacity:.95">No se perdió nada: vuelve a subir la carpeta (lo ya subido se reemplaza sin duplicar).</div>
                </div>`;
                prog.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            App.showAlert('✖ Importación interrumpida: ' + e.message, 'danger');
            if (btn) { btn.disabled = false; btn.textContent = 'Subir planos'; }
        } finally {
            this._planosSubiendo = false;
        }
    },

    verPlano(codigo) {
        this._cerrarMenus();
        window.open('/api/produccion/codigos/' + encodeURIComponent(codigo) + '/plano', '_blank');
    },

    async save() {
        const codigo = document.getElementById('codCodigo').value.trim();
        const descripcion = document.getElementById('codDescripcion').value.trim();
        const grupo = document.getElementById('codGrupo').value.trim();
        const familia = document.getElementById('codFamilia').value.trim();
        const err = document.getElementById('codErrCodigo');
        if (!codigo) {
            err.textContent = 'Escribe el código SAP (ej: V4761)';
            err.style.display = 'block';
            return;
        }
        err.style.display = 'none';
        const btn = document.getElementById('codSaveBtn');
        btn.disabled = true; btn.textContent = 'Guardando...';
        try {
            const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
            const headers = { 'Content-Type': 'application/json', 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
            const res = this.editingId
                ? await fetch(`/api/produccion/codigos/${this.editingId}`, { method: 'PUT', headers, body: JSON.stringify({ descripcion, grupo, familia }) })
                : await fetch('/api/produccion/codigos', { method: 'POST', headers, body: JSON.stringify({ codigo, descripcion, grupo, familia }) });
            const data = await res.json();
            if (res.ok) {
                this.hideCreateModal();
                App.toast(this.editingId ? 'Código actualizado' : 'Código creado');
                await this.load();
            } else {
                if (/existe|registrado/i.test(data.error || '')) {
                    err.textContent = data.error;
                    err.style.display = 'block';
                } else {
                    App.showAlert(data.error || 'Error al guardar', 'danger');
                }
            }
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
        btn.disabled = false; btn.textContent = 'Guardar';
    },

    // ---------------- Eliminar (con modal de confirmación) ----------------
    _confirmar(titulo, html, textoBoton, accion) {
        document.getElementById('pcConfirmTitle').textContent = titulo;
        document.getElementById('pcConfirmText').innerHTML = html;
        const btn = document.getElementById('pcConfirmBtn');
        btn.textContent = textoBoton;
        btn.onclick = () => { this.closeConfirm(); accion(); };
        document.getElementById('pcConfirmOverlay').style.display = 'flex';
    },
    closeConfirm() { document.getElementById('pcConfirmOverlay').style.display = 'none'; },

    delete(id) {
        const c = (this.codigos || []).find(x => x.id === id);
        if (!c) return;
        this._confirmar('Eliminar código',
            `Se eliminará el código <strong>${escText(c.codigo)}</strong>${c.descripcion ? ' (' + escText(c.descripcion) + ')' : ''} del catálogo.<br><br>⚠️ Si tiene Recetas BOM asociadas, la importación SAP dejará de reconocerlo.`,
            'Eliminar', async () => {
                try {
                    const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
                    await apiJson(await fetch(`/api/produccion/codigos/${id}`, {
                        method: 'DELETE', headers: { 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' }
                    }));
                    App.toast('Código eliminado');
                    await this.load();
                } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
            });
    },

    deleteAll() {
        this._cerrarMant();
        this._confirmar('Limpiar TODO',
            'Se eliminarán <strong>TODOS los códigos de producto</strong> del catálogo. <strong>Esta acción no se puede deshacer.</strong><br><br>Las Recetas BOM asociadas quedarán huérfanas y la importación SAP dejará de reconocer esos códigos.',
            'Eliminar todos los códigos', async () => {
                try {
                    const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
                    const res = await fetch('/api/produccion/codigos/all', {
                        method: 'DELETE', headers: { 'X-User-Email': user.email || '' }
                    });
                    const data = await res.json();
                    if (res.ok) {
                        App.toast(`${data.eliminados} códigos eliminados`);
                        await this.load();
                    } else { App.showAlert(data.error || 'Error al eliminar', 'danger'); }
                } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
            });
    },

    // ---------------- Importar / Exportar ----------------
    setupDragDrop() {
        const area = document.getElementById('codImportArea');
        if (!area) return;
        area.addEventListener('dragover', e => { e.preventDefault(); area.style.borderColor = '#3b82f6'; area.style.background = '#eff6ff'; });
        area.addEventListener('dragleave', () => { area.style.borderColor = '#cbd5e1'; area.style.background = ''; });
        area.addEventListener('drop', e => { e.preventDefault(); area.style.borderColor = '#cbd5e1'; area.style.background = ''; if (e.dataTransfer.files.length) this.handleImportFile({ target: { files: e.dataTransfer.files } }); });
    },

    selectedImportFile: null,

    handleImportFile(e) {
        const file = e.target.files[0];
        if (!file) return;
        this.selectedImportFile = file;
        const nameEl = document.getElementById('codImportName');
        nameEl.textContent = '✓ ' + file.name;
        nameEl.style.display = 'block';
        document.getElementById('codImportPreview').style.display = 'none';
        document.getElementById('codImportBtn').disabled = true;
        this.doPreview();
    },

    importarExcel() {
        document.getElementById('codImportModal').style.display = 'flex';
        this.selectedImportFile = null;
    },
    hideImportModal() {
        document.getElementById('codImportModal').style.display = 'none';
        this.selectedImportFile = null;
        const n = document.getElementById('codImportName'); if (n) n.style.display = 'none';
        const b = document.getElementById('codImportBtn'); if (b) b.disabled = true;
        const p = document.getElementById('codImportPreview'); if (p) p.style.display = 'none';
    },

    async doPreview() {
        if (!this.selectedImportFile) return;
        try {
            const base64 = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result.split(',')[1]);
                reader.onerror = () => reject(new Error('Error al leer'));
                reader.readAsDataURL(this.selectedImportFile);
            });
            const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
            const res = await fetch('/api/produccion/codigos/preview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' },
                body: JSON.stringify({ excel_data: base64 })
            });
            const data = await res.json();
            if (!res.ok) { App.showAlert(data.error || 'Error al leer el archivo', 'danger'); return; }

            document.getElementById('codPreviewStats').innerHTML = `
                <strong>${data.con_codigo}</strong> registros a importar<br>
                ${data.duplicados > 0 ? `<span style="color:#b45309">${data.duplicados}</span> duplicados (se omiten)<br>` : ''}
                ${data.sin_codigo > 0 ? `<span style="color:#dc2626">${data.sin_codigo}</span> filas sin código (se omiten)<br>` : ''}
                <span style="color:#8494a8">Columnas: ${escText(data.columnas_detectadas.slice(0, 6).join(', '))}${data.columnas_detectadas.length > 6 ? '...' : ''}</span>`;

            const sample = document.getElementById('codPreviewSample');
            if (data.muestra && data.muestra.length > 0) {
                sample.innerHTML = '<div style="font-weight:700;margin-bottom:6px;color:#334155;font-size:11px">Primeros registros:</div>'
                    + data.muestra.map(r => `<div class="row"><b>${this.esc(r.codigo)}</b> — ${this.esc(r.descripcion || '-')} <span class="sub2">| ${this.esc(r.grupo || '-')} | ${this.esc(r.familia || '-')}</span></div>`).join('');
            } else { sample.innerHTML = ''; }

            document.getElementById('codImportPreview').style.display = 'block';
            document.getElementById('codImportBtn').disabled = false;
            this._previewBase64 = base64;
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
    },

    esc(s) { return escText(s); },

    async doImport() {
        if (!this.selectedImportFile) return;
        const btn = document.getElementById('codImportBtn');
        btn.textContent = 'Importando...';
        btn.disabled = true;
        try {
            const base64 = this._previewBase64 || await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result.split(',')[1]);
                reader.onerror = () => reject(new Error('Error al leer'));
                reader.readAsDataURL(this.selectedImportFile);
            });
            const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
            const res = await fetch('/api/produccion/codigos/importar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' },
                body: JSON.stringify({ excel_data: base64 })
            });
            const data = await res.json();
            if (res.ok) {
                App.toast(`Importados: ${data.importados} códigos. Errores: ${data.errores?.length || 0}`);
                this.hideImportModal();
                await this.load();
            } else { App.showAlert(data.error || 'Error al importar', 'danger'); }
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
        btn.textContent = 'Importar';
        btn.disabled = false;
    },

    exportarExcel() {
        if (!this.codigos.length) { App.showAlert('No hay códigos para exportar', 'danger'); return; }
        const rows = this.codigos.map(c => ({
            'Codigo': c.codigo,
            'Descripcion': c.descripcion || '',
            'Grupo': c.grupo || '',
            'Familia': c.familia_padre || this._famDe(c.familia) || '',
            'Subfamilia': c.familia || '',
            'Recetas BOM': parseInt(c.recetas_count) || 0,
            'Con plano': this._tienePlano(c) ? 'Si' : 'No'
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 12 }, { wch: 42 }, { wch: 14 }, { wch: 18 }, { wch: 26 }, { wch: 11 }, { wch: 10 }];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Codigos SAP');
        XLSX.writeFile(wb, 'codigos_sap_export.xlsx');
        App.toast('Archivo exportado: codigos_sap_export.xlsx');
    },

    // Atajo: ver las recetas BOM de un código (va a la pestaña y busca)
    verRecetas(codigo) {
        App.modules.prod_config.switchTab('recetas');
        setTimeout(() => {
            const searchInput = document.getElementById('recFilterSearch');
            if (searchInput) { searchInput.value = codigo; App.modules.prod_recetas.filter(); }
        }, 300);
    },

    // ---------------- Menú de acciones (popover fijo, patrón del sistema) ----------------
    toggleAcciones(e) {
        e.stopPropagation();
        const wrap = e.currentTarget.parentElement;
        const menu = wrap.querySelector('.pc-amenu-drop');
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
        document.querySelectorAll('.pc-amenu-drop').forEach(d => d.style.display = 'none');
    },
    _setupMenus() {
        if (this._menusBound) return;
        this._menusBound = true;
        document.addEventListener('click', () => this._cerrarMenus());
        window.addEventListener('scroll', () => this._cerrarMenus(), true);
        window.addEventListener('resize', () => this._cerrarMenus());
    },

    // ---------------- Zona de mantenimiento ----------------
    toggleMant(e) {
        e.stopPropagation();
        const drop = document.getElementById('pcMantDrop');
        const wasVisible = drop.style.display === 'block';
        drop.style.display = wasVisible ? 'none' : 'block';
    },
    _cerrarMant() {
        const drop = document.getElementById('pcMantDrop');
        if (drop) drop.style.display = 'none';
    },

    // ---------------- Estilos (escala 20/15/13/11/10) ----------------
    _estilos() {
        return `<style>
            .pc-hero{background:linear-gradient(135deg,#0f172a 0%,#1e3a5f 55%,#1e40af 100%);border-radius:16px;padding:20px 26px;display:flex;align-items:center;gap:14px;position:relative;overflow:hidden;margin-bottom:16px}
            .pc-hero::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(147,197,253,.55),transparent)}
            .pc-hero h2{color:#fff;font-size:20px;font-weight:700;margin:0}
            .pc-hero p{color:rgba(255,255,255,.62);font-size:11px;margin:4px 0 0}
            .pc-hero-actions{margin-left:auto;display:flex;gap:8px;align-items:center}
            .pc-hbtn{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:9px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;cursor:pointer;font-size:11.5px;font-weight:600;white-space:nowrap;transition:background .15s ease,border-color .15s ease,transform .05s ease}
            .pc-hbtn:hover{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.38)}
            .pc-hbtn:active{transform:translateY(1px)}
            .pc-hbtn:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
            .pc-hbtn.solid{background:#fff;color:#1e3a5f;border-color:#fff;box-shadow:0 2px 12px rgba(15,23,42,.22)}
            .pc-hbtn.solid:hover{background:#e8eefb;border-color:#e8eefb}
            .pc-hbtn.more{width:36px;padding:0;justify-content:center}
            .pc-mant{position:relative}
            .pc-mant-drop{display:none;position:absolute;right:0;top:110%;background:#fff;border:1px solid #e4e9f0;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.16);min-width:250px;padding:5px;z-index:60}
            .pc-mant-drop .it{display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:7px;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap}
            .pc-mant-drop .it:hover{background:#f8fafc}
            .pc-mant-drop .it.danger{color:#dc2626}

            .pc-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}
            .pc-kpi{background:#fff;border:1px solid #e4e9f0;border-radius:12px;padding:13px 16px}
            .pc-kpi .k{font-size:10px;font-weight:600;letter-spacing:.7px;text-transform:uppercase;color:#8494a8}
            .pc-kpi .v{font-size:20px;font-weight:700;margin-top:4px;color:#0f172a}
            .pc-kpi .s{font-size:10px;color:#8494a8;margin-top:2px}

            .pc-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
            .pc-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #e4e9f0;border-radius:10px;padding:0 12px;flex:1;min-width:220px;max-width:340px}
            .pc-search input{border:none;outline:none;padding:10px 0;font-size:13px;width:100%;background:transparent;color:#0f172a}
            .pc-toolbar select{padding:10px 12px;border:1px solid #e4e9f0;border-radius:10px;font-size:11px;font-weight:600;background:#fff;color:#475569;outline:none}
            .pc-flimpiar{font-size:11px;font-weight:600;color:#b45309;cursor:pointer;padding:8px 10px}
            .pc-flimpiar:hover{text-decoration:underline}
            .pc-count{font-size:11px;color:#8494a8;font-weight:600}

            .pc-panel{background:#fff;border:1px solid #e4e9f0;border-radius:14px;overflow:hidden}
            .pc-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
            .pc-table{width:100%;border-collapse:collapse;min-width:760px}
            .pc-table th{padding:10px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;color:#8494a8;background:#f8fafc;border-bottom:1px solid #e4e9f0;white-space:nowrap}
            .pc-table td{padding:11px 14px;font-size:13px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
            .pc-table tbody tr:hover{background:#f8fafc}
            .pc-table .th-acc{text-align:right}
            .pc-table .c-cod strong{color:#0f172a}
            .pc-table .c-desc{color:#475569;max-width:380px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
            .pc-table .c-acc{text-align:right;white-space:nowrap}
            .pc-loading{text-align:center;padding:32px;color:#8494a8;font-size:13px}
            .pc-none{color:#cbd5e1}

            .pc-badge-grupo{display:inline-flex;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700}
            .pc-badge-fam{display:inline-flex;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700;background:#dcfce7;color:#15803d}
            .pc-badge-rec{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700;background:#ede9fe;color:#7c3aed;cursor:pointer}
            .pc-badge-rec:hover{background:#ddd6fe}
            .pc-badge-sin{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700;background:#fef3c7;color:#b45309;cursor:help}

            .pc-icon-btn{width:28px;height:28px;border-radius:7px;border:1px solid #e2e8f0;background:#fff;color:#475569;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
            .pc-icon-btn:hover{background:#f1f5f9}
            .pc-icon-btn.danger{color:#dc2626;border-color:#fecaca}

            .pc-amenu{position:relative;display:inline-block}
            .pc-amenu-btn{padding:6px 11px;border-radius:7px;border:1px solid #e4e9f0;background:#fff;color:#475569;font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap}
            .pc-amenu-btn:hover{background:#f8fafc}
            .pc-amenu-drop{display:none;position:fixed;z-index:95;background:#fff;border:1px solid #e4e9f0;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.16);min-width:190px;padding:5px}
            .pc-amenu-drop .it{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:7px;font-size:11px;font-weight:600;color:#475569;cursor:pointer;white-space:nowrap}
            .pc-amenu-drop .it:hover{background:#f8fafc}
            .pc-amenu-drop .it.danger{color:#dc2626}
            .pc-amenu-drop .sep{height:1px;background:#e4e9f0;margin:5px 8px}

            .pc-overlay{display:none;position:fixed;inset:0;z-index:80;align-items:center;justify-content:center;background:rgba(15,23,42,.5);backdrop-filter:blur(4px)}
            .pc-modal{background:#fff;border-radius:16px;width:92%;max-width:560px;max-height:86vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(15,23,42,.3)}
            .pc-modal.sm{max-width:420px}
            .pc-modal-head{padding:18px 24px;border-bottom:1px solid #e4e9f0;display:flex;align-items:center;justify-content:space-between;gap:10px}
            .pc-modal-head h3{margin:0;font-size:15px;font-weight:700}
            .pc-modal-body{padding:20px 24px;overflow-y:auto}
            .pc-modal-foot{padding:14px 24px 20px;display:flex;gap:8px;justify-content:flex-end;border-top:1px solid #e4e9f0}
            .pc-x{width:28px;height:28px;border-radius:8px;border:none;background:#f1f5f9;color:#64748b;cursor:pointer;font-size:13px}
            .pc-x:hover{background:#e2e8f0}

            .pc-btn{padding:9px 16px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid transparent}
            .pc-btn.primary{background:#1e40af;color:#fff}
            .pc-btn.primary:hover{background:#1e3a8a}
            .pc-btn.primary:disabled{opacity:.6;cursor:default}
            .pc-btn.ghost{background:#fff;color:#475569;border-color:#e4e9f0}
            .pc-btn.ghost:hover{background:#f8fafc}
            .pc-btn.danger{background:#dc2626;color:#fff}
            .pc-btn.danger:hover{background:#b91c1c}

            .pc-field{margin-bottom:13px}
            .pc-field > label{display:block;font-size:10px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#475569;margin-bottom:5px}
            .pc-field input,.pc-field select{width:100%;padding:10px 12px;border:1px solid #e4e9f0;border-radius:8px;font-size:13px;outline:none;color:#0f172a;background:#fff}
            .pc-field input:focus,.pc-field select:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.12)}
            .pc-err{display:none;color:#dc2626;font-size:11px;font-weight:600;margin-top:5px}
            .pc-hint{font-size:11px;color:#8494a8}
            .pc-confirm-text{font-size:13px;color:#475569;line-height:1.6;margin:0}

            .pc-drop{border:2px dashed #cbd5e1;border-radius:12px;padding:28px;text-align:center;cursor:pointer;transition:all .2s;background:#f8fafc}
            .pc-drop .t{color:#64748b;font-size:13px}
            .pc-drop .ok{color:#15803d;font-weight:600;margin-top:8px;display:none;font-size:11px}
            .pc-info{background:#f8fafc;border:1px solid #e4e9f0;border-radius:10px;padding:14px;font-size:11px;color:#64748b;line-height:1.6}
            .pc-info.ok{background:#f0fdf4;border-color:#bbf7d0;color:#166534}
            .pc-info strong{color:inherit}
            .pc-preview{margin-top:12px;display:flex;flex-direction:column;gap:8px}
            .pc-sample{max-height:150px;overflow-y:auto;font-size:11px;color:#475569}
            .pc-sample .row{padding:4px 0;border-bottom:1px solid #f1f5f9}
            .pc-sample .sub2{color:#8494a8}

            .pc-cards-mobile{display:none}
            .pc-mcard{border:1px solid #e4e9f0;border-radius:12px;padding:12px 14px;margin:0 12px 8px;background:#fff}
            .pc-mcard .t1{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;font-size:13px}
            .pc-mcard .sub2{font-size:11px;color:#475569;margin-bottom:6px}
            .pc-mcard .badges{display:flex;gap:6px;flex-wrap:wrap}
            .pc-mcard .acc{display:flex;gap:6px;margin-top:8px;justify-content:flex-end}

            @media(max-width:768px){
                .pc-hero{flex-direction:column;align-items:flex-start;padding:16px}
                .pc-hero h2{font-size:15px}
                .pc-hero-actions{margin-left:0;width:100%;flex-wrap:wrap}
                .pc-kpis{grid-template-columns:1fr 1fr;gap:8px}
                .pc-kpi .v{font-size:15px}
                .pc-toolbar{flex-direction:column;align-items:stretch}
                .pc-search{max-width:none}
                .pc-table-wrap{display:none}
                .pc-cards-mobile{display:block;padding:12px 0}
                .pc-modal{width:96%}
            }
        </style>`;
    }
});
