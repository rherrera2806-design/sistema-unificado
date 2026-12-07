App.registerModule('prod_recetas', {
    recetas: [],
    codigos: [],
    estaciones: [],
    familias: [],
    materias: [],
    editingId: null,
    _procesosTemporales: [],
    _gruposAbiertos: new Set(),
    _gruposPagina: 80,

    // ── Permisos del modulo ──────────────────────────────────────────────────
    // Claves REALES del backend (api/src/routes/produccionConfig.js, MOD='prod_config'):
    //   prod_config (ver) · prod_config.agregar · prod_config.editar · prod_config.eliminar
    // Antes se consultaba 'produccion', permiso que NO existe en ALL_PERMS
    // (dbSchema.js), asi que todo usuario no admin perdia "Nueva Receta" y "Acciones".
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
        const el = document.getElementById('page-prod_recetas');
        if (!el) return;
        const perm = this._perm();

        el.innerHTML = `
            <style>
                .rec-amenu{position:relative;display:inline-block}
                .rec-amenu-btn{padding:6px 11px;border-radius:7px;border:1px solid #e4e9f0;background:#fff;color:#475569;font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap}
                .rec-amenu-btn:hover{background:#f8fafc}
                .rec-amenu-drop{display:none;position:fixed;z-index:95;background:#fff;border:1px solid #e4e9f0;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.16);min-width:190px;padding:5px}
                .rec-amenu-drop .it{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:7px;font-size:11px;font-weight:600;color:#475569;cursor:pointer;white-space:nowrap}
                .rec-amenu-drop .it:hover{background:#f8fafc}
                .rec-amenu-drop .it.danger{color:#dc2626}
                .rec-amenu-drop .sep{height:1px;background:#e4e9f0;margin:5px 8px}
                .rec-drop{border:2px dashed #cbd5e1;border-radius:14px;padding:26px 18px;text-align:center;cursor:pointer;transition:all .2s;background:#f8fafc}
                .rec-drop:hover{border-color:#93c5fd;background:#eff6ff}
                .rec-drop.over{border-color:#3b82f6;background:#eff6ff}
                .rec-drop .ic{width:52px;height:52px;border-radius:12px;background:#dbeafe;display:flex;align-items:center;justify-content:center;margin:0 auto 10px}
                .rec-drop .t{font-size:13px;font-weight:600;color:#334155}
                .rec-drop .s{font-size:10px;color:#94a3b8;margin-top:4px}
                .rec-filecard{display:flex;align-items:center;gap:10px;border:1px solid #e4e9f0;border-radius:12px;padding:10px 14px;background:#fff}
                .rec-filecard.ok{background:#f0fdf4;border-color:#bbf7d0}
                .rec-filecard.warn{background:#fff7ed;border-color:#fed7aa}
                .rec-filecard .fic{width:34px;height:34px;border-radius:9px;background:#eff6ff;display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0}
                .rec-filecard.ok .fic{background:#dcfce7}
                .rec-filecard.warn .fic{background:#ffedd5}
                .rec-filecard .info{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
                .rec-filecard .info strong{font-size:13px;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                .rec-filecard .info span{font-size:10px;color:#8494a8}
                /* ── Estilo unificado con Códigos (hero, KPIs, toolbar, panel) ── */
                .rec-hero{background:linear-gradient(135deg,#0f172a 0%,#1e3a5f 55%,#1e40af 100%);border-radius:16px;padding:20px 26px;display:flex;align-items:center;gap:14px;position:relative;overflow:hidden;margin-bottom:16px}
                .rec-hero::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(147,197,253,.55),transparent)}
                .rec-hero h2{color:#fff;font-size:20px;font-weight:700;margin:0}
                .rec-hero p{color:rgba(255,255,255,.62);font-size:11px;margin:4px 0 0}
                .rec-hero-actions{margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
                .rec-hbtn{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:9px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;cursor:pointer;font-size:11.5px;font-weight:600;white-space:nowrap;transition:background .15s ease,border-color .15s ease,transform .05s ease}
                .rec-hbtn:hover{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.38)}
                .rec-hbtn:active{transform:translateY(1px)}
                .rec-hbtn:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
                .rec-hbtn.solid{background:#fff;color:#1e3a5f;border-color:#fff;box-shadow:0 2px 12px rgba(15,23,42,.22)}
                .rec-hbtn.solid:hover{background:#e8eefb;border-color:#e8eefb}
                .rec-hbtn.more{width:36px;padding:0;justify-content:center}
                .rec-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:14px}
                .rec-kpi{background:#fff;border:1px solid #e4e9f0;border-radius:12px;padding:13px 16px}
                .rec-kpi .k{font-size:10px;font-weight:600;letter-spacing:.7px;text-transform:uppercase;color:#8494a8}
                .rec-kpi .v{font-size:20px;font-weight:700;margin-top:4px;color:#0f172a}
                .rec-kpi .s{font-size:10px;color:#8494a8;margin-top:2px}
                .rec-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
                .rec-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #e4e9f0;border-radius:10px;padding:0 12px;flex:1;min-width:220px;max-width:340px}
                .rec-search input{border:none;outline:none;padding:10px 0;font-size:13px;width:100%;background:transparent;color:#0f172a}
                .rec-toolbar select{padding:10px 12px;border:1px solid #e4e9f0;border-radius:10px;font-size:11px;font-weight:600;background:#fff;color:#475569;outline:none}
                .rec-flimpiar{font-size:11px;font-weight:600;color:#b45309;cursor:pointer;padding:8px 10px}
                .rec-flimpiar:hover{text-decoration:underline}
                .rec-count{font-size:11px;color:#8494a8;font-weight:600}
                .rec-panel{background:#fff;border:1px solid #e4e9f0;border-radius:14px;overflow:hidden}
                .rec-p-head{padding:13px 18px;display:flex;align-items:baseline;gap:10px;border-bottom:1px solid #e4e9f0}
                .rec-p-head h3{font-size:13px;font-weight:600;margin:0}
                .rec-p-head .sub{font-size:10px;color:#8494a8}
                .rec-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
                .rec-table{width:100%;border-collapse:collapse;min-width:860px}
                .rec-table th{padding:10px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;color:#8494a8;background:#f8fafc;border-bottom:1px solid #e4e9f0;white-space:nowrap}
                .rec-table td{padding:10px 14px;font-size:13px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
                .rec-table tbody tr:hover{background:#f8fafc}
                .rec-table .num{text-align:right;font-variant-numeric:tabular-nums}
                .rec-table .th-acc{text-align:right}
                .rec-cards-mobile{display:none;padding:12px}
                .rec-mcard{border:1px solid #e4e9f0;border-radius:12px;padding:12px 14px;margin-bottom:8px;background:#fff}
                @media(max-width:768px){
                    .rec-hero{flex-direction:column;align-items:flex-start;padding:16px}
                    .rec-hero h2{font-size:15px}
                    .rec-hero-actions{margin-left:0;width:100%}
                    .rec-hbtn{flex:1;justify-content:center}
                    .rec-hbtn.more{flex:0 0 36px}
                    .rec-kpis{grid-template-columns:1fr;gap:8px}
                    .rec-kpi .v{font-size:15px}
                    .rec-toolbar{flex-direction:column;align-items:stretch}
                    .rec-search{max-width:none}
                    .rec-table-wrap{display:none}
                    .rec-cards-mobile{display:block}
                }
            </style>
            <div class="m-page">
                <div class="rec-hero">
                    <div>
                        <h2>Recetas BOM · Modelo Híbrido</h2>
                        <p>Materia prima + ruta de procesos opcional para códigos estandarizados (Carroceros)</p>
                    </div>
                    ${perm.crear ? `<div class="rec-hero-actions">
                        <button class="rec-hbtn" onclick="App.modules.prod_recetas.exportarExcel()" title="Descarga TODAS las recetas en Excel para editarlas en masa y volver a importar">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Exportar
                        </button>
                        <button class="rec-hbtn" onclick="App.modules.prod_recetas.showImportModal()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Importar
                        </button>
                        <button class="rec-hbtn solid" onclick="App.modules.prod_recetas.showCreateModal()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Nueva Receta
                        </button>
                        ${perm.admin ? `<div class="rec-amenu"><button class="rec-hbtn more" title="Más acciones" onclick="App.modules.prod_recetas.toggleAcciones(event)"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button><div class="rec-amenu-drop"><div class="it danger" onclick="App.modules.prod_recetas.deleteAll()"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Limpiar todas las recetas</div></div></div>` : ''}
                    </div>` : ''}
                </div>

                <div class="rec-kpis">
                    <div class="rec-kpi"><div class="k">Total recetas</div><div class="v" id="recTotalStat">0</div><div class="s">en el catálogo BOM</div></div>
                    <div class="rec-kpi"><div class="k">Ruta custom</div><div class="v" id="recCustomStat">0</div><div class="s">con ruta de procesos propia</div></div>
                    <div class="rec-kpi"><div class="k">Códigos únicos</div><div class="v" id="recCodigosStat">0</div><div class="s">cubiertos por recetas</div></div>
                </div>

                <div class="rec-toolbar">
                    <div class="rec-search">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8494a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        <input type="text" id="recFilterSearch" placeholder="Buscar código o material..." autocomplete="off" spellcheck="false" oninput="App.modules.prod_recetas.filter()" onkeydown="if(event.key==='Enter'){event.preventDefault();clearTimeout(App.modules.prod_recetas._filterTimer);App.modules.prod_recetas._aplicarFiltros();}">
                    </div>
                    <select id="recFilterRuta" onchange="App.modules.prod_recetas.filter()">
                        <option value="">Todas las rutas</option>
                        <option value="custom">Con ruta custom</option>
                    </select>
                    <span class="rec-flimpiar" onclick="App.modules.prod_recetas.limpiarFiltros()">Limpiar filtros</span>
                    <span class="rec-count" id="recCount"></span>
                </div>

                <div class="rec-panel">
                    <div class="rec-p-head"><h3>Recetas BOM</h3><span class="sub">agrupadas por código SAP</span></div>
                    <div class="rec-table-wrap">
                        <table class="rec-table">
                            <thead>
                                <tr>
                                    <th>Código SAP</th>
                                    <th>Materia Prima</th>
                                    <th>Ruta de procesos</th>
                                    <th class="num">Cant.</th>
                                    <th class="num">Ancho</th>
                                    <th class="num">Alto</th>
                                    <th class="th-acc">Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="recTable">
                                <tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b">Cargando...</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div class="rec-cards-mobile" id="recCardsMobile"></div>
                </div>
            </div>

            <div class="modal-overlay" id="recImportModal">
                <div class="modal" style="max-width:720px">
                    <div class="modal-header"><h3>Importar Recetas BOM desde Excel</h3><button class="modal-close" title="Cerrar" onclick="App.modules.prod_recetas.hideImportModal()">&times;</button></div>
                    <div class="modal-body">
                        <div style="background:linear-gradient(135deg,#f0f9ff,#e0f2fe);border:1px solid #bae6fd;border-radius:10px;padding:12px 14px;margin-bottom:14px">
                            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                <strong style="color:#0c4a6e;font-size:13px">Formato requerido</strong>
                            </div>
                            <p style="margin:0 0 8px;font-size:11px;color:#075985">El archivo Excel debe contener las siguientes columnas:</p>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
                                <span style="background:#64748b;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">ID (para actualizar)</span>
                                <span style="background:#0ea5e9;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">Código SAP *</span>
                                <span style="background:#0ea5e9;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">Código MP *</span>
                                <span style="background:#64748b;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">Cantidad</span>
                                <span style="background:#64748b;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">Estaciones (IDs separados por coma)</span>
                                <span style="background:#8b5cf6;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">Ancho</span>
                                <span style="background:#8b5cf6;color:white;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600">Alto</span>
                            </div>
                            <button class="btn btn-outline" style="font-size:11px;padding:4px 12px" onclick="App.modules.prod_recetas.downloadTemplate()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Descargar plantilla</button>
                        </div>
                        <div class="form-group">
                            <label>Archivo Excel (.xlsx)</label>
                            <input type="file" class="form-control" id="recImportFile" accept=".xlsx,.xls" onchange="window.recetas_onFileSelect(event)">
                        </div>
                        <div id="recImportPreview" style="display:none">
                            <div style="display:flex;align-items:center;gap:8px;margin:12px 0 8px">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                                <strong style="font-size:13px;color:#166534">Vista previa del archivo</strong>
                            </div>
                            <div id="recImportStats" style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap"></div>
                            <div id="recImportErrors" style="display:none;margin-bottom:10px"></div>
                            <div style="max-height:180px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px">
                                <table style="font-size:11px;width:100%"><thead style="position:sticky;top:0;background:#f8fafc"><tr>
                                    <th style="padding:5px 8px;text-align:left;border-bottom:1px solid #e2e8f0">SAP</th>
                                    <th style="padding:5px 8px;text-align:left;border-bottom:1px solid #e2e8f0">Materia Prima</th>
                                    <th style="padding:5px 8px;text-align:center;border-bottom:1px solid #e2e8f0">Cant.</th>
                                    <th style="padding:5px 8px;text-align:left;border-bottom:1px solid #e2e8f0">Estaciones</th>
                                    <th style="padding:5px 8px;text-align:right;border-bottom:1px solid #e2e8f0">Ancho</th>
                                    <th style="padding:5px 8px;text-align:right;border-bottom:1px solid #e2e8f0">Alto</th>
                                </tr></thead><tbody id="recImportTable"></tbody></table>
                            </div>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-outline" onclick="App.modules.prod_recetas.hideImportModal()">Cancelar</button>
                        <button class="btn btn-primary" id="recImportBtn" disabled onclick="App.modules.prod_recetas.doImport()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Importar</button>
                    </div>
                </div>
            </div>

            <div class="modal-overlay" id="recCreateModal">
                <div class="modal" style="max-width:680px">
                    <div class="modal-header"><h3 id="recModalTitle">Nueva Receta BOM</h3><button class="modal-close" title="Cerrar" onclick="App.modules.prod_recetas.hideCreateModal()">&times;</button></div>
                    <div class="modal-body">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                            <div class="form-group"><label>Código SAP padre *</label>
                                <input class="form-control" id="recCodigoPadre" list="recCodigosList" placeholder="Ej: 500">
                                <datalist id="recCodigosList"></datalist>
                            </div>
                            <div class="form-group"><label>Materia Prima *</label>
                                <select class="form-control" id="recMateriaPrima"></select>
                            </div>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                            <div class="form-group"><label>Cantidad</label>
                                <input class="form-control" id="recCantidad" type="number" min="0.01" step="0.01" value="1">
                            </div>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                            <div class="form-group"><label>Ancho <span style="color:#94a3b8;font-weight:400">(mm, opcional)</span></label>
                                <input class="form-control" id="recAncho" type="number" min="0" step="0.01" placeholder="Ej: 1200">
                            </div>
                            <div class="form-group"><label>Alto <span style="color:#94a3b8;font-weight:400">(mm, opcional)</span></label>
                                <input class="form-control" id="recAlto" type="number" min="0" step="0.01" placeholder="Ej: 800">
                            </div>
                        </div>

                        <div style="background:linear-gradient(135deg,#f3e8ff,#ede9fe);border:1px solid #c4b5fd;border-radius:10px;padding:12px 14px;margin-top:6px">
                            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                                <div style="display:flex;align-items:center;gap:8px">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                                    <strong style="color:#5b21b6;font-size:13px">Ruta de procesos específica</strong>
                                    <span style="font-size:11px;color:#7c3aed">(opcional)</span>
                                </div>
                                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:11px;color:#5b21b6;font-weight:600">
                                    <input type="checkbox" id="recUsarRutaCustom" onchange="App.modules.prod_recetas.toggleRutaCustom()" style="width:16px;height:16px;cursor:pointer"> Usar ruta específica
                                </label>
                            </div>
                            <div id="recRutaContainer" style="display:none">
                                <p style="margin:0 0 8px;font-size:11px;color:#6b21a8">Define las estaciones en orden de secuencia.</p>
                                <div id="recProcesosList" style="display:flex;flex-direction:column;gap:6px;margin-bottom:6px"></div>
                                <button onclick="App.modules.prod_recetas.addProcesoRow()" type="button" class="btn btn-outline btn-sm" style="border-color:#7c3aed;color:#7c3aed"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Agregar estación</button>
                            </div>
                        </div>
                    </div>
                    <div class="form-group" style="margin-top:14px">
                        <label style="font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#64748b;display:block;margin-bottom:6px">Plano del código (PDF o imagen)</label>
                        <div id="recPlanoDrop" class="rec-drop" onclick="document.getElementById('recPlanoFile').click()">
                            <div class="ic">
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 12 15 15"/></svg>
                            </div>
                            <div class="t">Arrastra un archivo aquí o haz clic para seleccionar</div>
                            <div class="s">PDF o imágenes (PNG, JPG, WEBP) · máximo 20 MB</div>
                        </div>
                        <input type="file" id="recPlanoFile" accept=".pdf,image/png,image/jpeg,image/webp" style="display:none" onchange="App.modules.prod_recetas.onPlanoFile(this)">
                        <div id="recPlanoEstado" style="margin-top:10px"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-outline" onclick="App.modules.prod_recetas.hideCreateModal()">Cancelar</button>
                        <button class="btn btn-primary" id="recSaveBtn" onclick="App.modules.prod_recetas.save()">Guardar</button>
                    </div>
                </div>
            </div>
        `;
        await this.load();
        this._setupMenus();
        this._setupPlanoDrop();
    },

    _headers() {
        const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
        return { 'Content-Type': 'application/json', 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' };
    },

    async load() {
        try {
            const [recRes, codRes, estRes, matRes, planosRes] = await Promise.all([
                fetch('/api/produccion/recetas-bom', { headers: this._headers() }),
                fetch('/api/produccion/codigos', { headers: this._headers() }),
                fetch('/api/produccion/estaciones', { headers: this._headers() }),
                fetch('/api/produccion/materias-primas', { headers: this._headers() }),
                fetch('/api/produccion/codigos/planos', { headers: this._headers() })
            ]);
            this.recetas = recRes.ok ? await recRes.json() : [];
            this.codigos = codRes.ok ? await codRes.json() : [];
            this.estaciones = estRes.ok ? await estRes.json() : [];
            this.materias = matRes.ok ? await matRes.json() : [];
            const planos = planosRes.ok ? await planosRes.json() : [];
            this._planos = {};
            (planos || []).forEach(p => { this._planos[String(p.codigo_sap_padre).toLowerCase()] = true; });
            // Descripcion del codigo SAP para poder buscar por ella
            this._descMap = {};
            (this.codigos || []).forEach(c => { this._descMap[String(c.codigo)] = c.descripcion || ''; });
            this.populateModalSelects();
            this.renderStats();
            this.renderTable(this.recetas, false);
        } catch(e) { console.error('Error loading recetas:', e); }
    },

    renderStats() {
        const total = this.recetas.length;
        const conCustom = new Set(this.recetas.filter(r => Array.isArray(r.procesos_especificos_json) && r.procesos_especificos_json.length > 0).map(r => r.codigo_sap_padre)).size;
        const codigosUnicos = new Set(this.recetas.map(r => r.codigo_sap_padre)).size;
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('recTotalStat', total);
        set('recCustomStat', conCustom);
        set('recCodigosStat', codigosUnicos);
    },

    populateModalSelects() {
        const list = document.getElementById('recCodigosList');
        if (list) {
            list.innerHTML = (this.codigos || []).map(c => `<option value="${escapeHtml(String(c.codigo))}">${escapeHtml(String(c.codigo))}${c.descripcion ? ' - ' + escapeHtml(c.descripcion) : ''}</option>`).join('');
        }
        const mpSel = document.getElementById('recMateriaPrima');
        if (mpSel) {
            mpSel.innerHTML = '<option value="">Seleccionar materia prima...</option>' + (this.materias || []).map(m => `<option value="${m.id}">${escapeHtml(m.nombre || m.codigo_mp || ('MP-' + m.id))}${m.espesor_mm ? ' (' + Number(m.espesor_mm).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' mm)' : ''}</option>`).join('');
        }
    },

    // Búsqueda fluida: espera a que dejes de teclear (antes re-renderizaba la
    // tabla completa por cada letra y se sentía tosco)
    filter() {
        clearTimeout(this._filterTimer);
        this._filterTimer = setTimeout(() => this._aplicarFiltros(), 250);
    },

    _aplicarFiltros() {
        const search = (document.getElementById('recFilterSearch')?.value || '').trim().toLowerCase();
        const ruta = document.getElementById('recFilterRuta')?.value || '';
        let filtered = this.recetas;
        if (ruta === 'custom') filtered = filtered.filter(r => Array.isArray(r.procesos_especificos_json) && r.procesos_especificos_json.length > 0);
        if (search) {
            filtered = filtered.filter(r =>
                (r.codigo_sap_padre || '').toLowerCase().includes(search) ||
                (r.codigo_mp || '').toLowerCase().includes(search) ||
                (r.mp_nombre || '').toLowerCase().includes(search) ||
                ((this._descMap && this._descMap[String(r.codigo_sap_padre)]) || '').toLowerCase().includes(search)
            );
        }
        this.renderTable(filtered, !!search);
    },

    limpiarFiltros() {
        const s = document.getElementById('recFilterSearch'); if (s) s.value = '';
        const r = document.getElementById('recFilterRuta'); if (r) r.value = '';
        this.renderTable(this.recetas, false);
    },

    renderTable(recetas, expandir) {
        this._ultimaLista = recetas || this.recetas;
        this._ultimoExpandir = !!expandir;
        const tbody = document.getElementById('recTable');
        const cardsMobile = document.getElementById('recCardsMobile');
        const count = document.getElementById('recCount');
        if (count) {
            const grupos = new Set(recetas.map(r => r.codigo_sap_padre)).size;
            count.textContent = '(' + recetas.length + ' receta' + (recetas.length === 1 ? '' : 's') + ' · ' + grupos + ' código' + (grupos === 1 ? '' : 's') + ')';
        }
        const perm = this._perm();
        const puedeEditar = perm.editar || perm.eliminar;

        const descMap = {};
        (this.codigos || []).forEach(c => { descMap[String(c.codigo)] = c.descripcion; });
        const estMap = {};
        this.estaciones.forEach(e => {
            estMap[e.id] = e;
            // Respaldo: algunas recetas viejas guardan el ORDEN en vez del id
            if (e.orden_secuencia_defecto != null) estMap['o' + e.orden_secuencia_defecto] = e;
        });

        const grupos = {};
        recetas.forEach(r => {
            const padre = r.codigo_sap_padre;
            if (!grupos[padre]) grupos[padre] = [];
            grupos[padre].push(r);
        });

        if (!recetas.length) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b">No hay recetas BOM registradas</td></tr>';
            if (cardsMobile) cardsMobile.innerHTML = '<div style="text-align:center;padding:24px;color:#64748b">No hay recetas BOM registradas</div>';
            return;
        }

        const getRutaHtml = (r) => {
            const procs = Array.isArray(r.procesos_especificos_json) ? r.procesos_especificos_json : [];
            if (procs.length > 0) {
                const chips = procs.map((id, idx) => {
                    const e = estMap[id] || estMap['o' + id];
                    const nombre = e ? e.nombre_estacion : ('#' + id);
                    return '<span style="display:inline-flex;align-items:center;gap:3px;background:#7c3aed15;color:#7c3aed;padding:2px 7px;border-radius:10px;font-size:10px;font-weight:600;margin-right:3px"><span style="font-size:10px;opacity:0.7">' + (idx + 1) + '</span>' + escapeHtml(nombre) + '</span>';
                }).join('');
                return '<div style="display:flex;flex-wrap:wrap;gap:3px;align-items:center">' + chips + '</div>';
            } else if (r.nombre_familia) {
                return '<span style="display:inline-flex;align-items:center;gap:4px;color:#16a34a;font-size:11px;font-weight:500"><span style="width:6px;height:6px;border-radius:50%;background:#22c55e;display:inline-block"></span>Familia: ' + escapeHtml(r.nombre_familia) + '</span>';
            }
            return '<span style="color:#cbd5e1">-</span>';
        };

        let html = '';
        let cardsHtml = '';

        // Grupos colapsados: con ~4.000 códigos la tabla pesa si se despliega
        // todo; en la búsqueda se muestran de a bloques para que sea fluida.
        const gruposArr = Object.entries(grupos);
        const filtrando = !!expandir;
        const limite = Math.min(gruposArr.length, this._gruposPagina || 80);
        const visibles = gruposArr.slice(0, limite);

        for (const [padre, items] of visibles) {
            const abierto = filtrando || this._gruposAbiertos.has(String(padre));
            const customRoutes = items.filter(r => Array.isArray(r.procesos_especificos_json) && r.procesos_especificos_json.length > 0);
            const familiaNombre = items.find(r => r.nombre_familia)?.nombre_familia;
            const desc = descMap[String(padre)];
            const subtitleParts = [];
            if (desc) subtitleParts.push(escapeHtml(desc));
            if (familiaNombre) subtitleParts.push('Familia: ' + escapeHtml(familiaNombre));
            if (customRoutes.length > 0) subtitleParts.push('<span style="color:#7c3aed;font-weight:700">' + customRoutes.length + ' con ruta custom</span>');
            const subtitle = subtitleParts.length ? ' - ' + subtitleParts.join(' · ') : '';
            const tienePlano = !!(this._planos && this._planos[String(padre).toLowerCase()]);

            const acciones = `<span style="margin-left:auto;display:inline-flex;gap:5px;flex-wrap:wrap" onclick="event.stopPropagation()">
                <button class="rec-amenu-btn" title="Ver la receta completa del código" onclick="App.modules.prod_recetas.verRecetaCodigo('${escJs(padre)}')">👁 Ver receta</button>
                ${perm.crear ? `<button class="rec-amenu-btn" title="Agregar otra materia prima a este código" onclick="App.modules.prod_recetas.nuevaRecetaPara('${escJs(padre)}')">＋ Agregar MP</button>` : ''}
                ${tienePlano ? `<button class="rec-amenu-btn" title="Ver el plano de este código" onclick="App.modules.prod_recetas.verPlanoCodigo('${escJs(padre)}')">📎 Ver plano</button>` : ''}
                ${perm.eliminar ? `<button class="rec-amenu-btn" style="color:#dc2626" title="Eliminar todas las recetas de este código" onclick="App.modules.prod_recetas.deleteCodigo('${escJs(padre)}')">🗑</button>` : ''}
            </span>`;

            html += `<tr class="prec-row" style="background:#f8fafc;line-height:1.3;cursor:pointer" onclick="App.modules.prod_recetas.toggleGrupo('${escJs(padre)}')">
                <td colspan="7" style="padding:7px 12px">
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                        <span style="font-size:11px;color:#64748b;width:14px;flex-shrink:0">${abierto ? '▾' : '▸'}</span>
                        <strong style="color:var(--primary)">${escapeHtml(padre)}</strong>
                        <span style="font-size:11px;color:var(--text);font-weight:400">${subtitle}</span>
                        <span style="font-size:11px;color:var(--text-light)">(${items.length} ${items.length === 1 ? 'receta' : 'recetas'})</span>
                        ${acciones}
                    </div>
                </td></tr>`;

            cardsHtml += `<div style="background:#f8fafc;border-radius:8px;padding:10px 12px;margin-bottom:8px;border-left:3px solid var(--primary)">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <span style="cursor:pointer;font-size:11px;color:#64748b" onclick="App.modules.prod_recetas.toggleGrupo('${escJs(padre)}')">${abierto ? '▾' : '▸'}</span>
                    <div style="font-weight:700;font-size:13px;color:var(--primary)">${escapeHtml(padre)}</div>
                    ${acciones}
                </div>
                <div style="font-size:11px;color:#64748b;margin-top:4px">${subtitle || items.length + ' recetas'}</div>
            </div>`;

            if (abierto) items.forEach(r => {
                const rutaHtml = getRutaHtml(r);
                const tienePlano = !!(this._planos && this._planos[String(r.codigo_sap_padre).toLowerCase()]);
                html += `<tr class="prec-row" style="line-height:1.3">
                    <td style="padding:6px 12px"><strong style="font-size:13px;font-weight:700">${escapeHtml(padre)}</strong></td>
                    <td style="padding:6px 12px"><span style="background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">${escapeHtml(r.codigo_mp || '-')}</span> ${r.mp_nombre ? '<span style="color:#64748b;font-size:11px">· ' + escapeHtml(r.mp_nombre) + '</span>' : ''}${r.espesor_mm ? ' <span title="Espesor de la materia prima" style="background:#f1f5f9;color:#334155;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;border:1px solid #e2e8f0">' + Number(r.espesor_mm).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' mm</span>' : ''}</td>
                    <td style="padding:6px 12px;max-width:340px">${rutaHtml}</td>
                    <td style="padding:6px 12px;text-align:right"><strong>${Number(r.cantidad || 1).toLocaleString('es-CL', { maximumFractionDigits: 2 })}</strong></td>
                    <td style="padding:6px 12px;text-align:right">${r.ancho ? '<span style="background:#f3e8ff;color:#7c3aed;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">' + Number(Math.round(r.ancho)).toLocaleString('es-CL') + ' mm</span>' : '<span style="color:#cbd5e1">-</span>'}</td>
                    <td style="padding:6px 12px;text-align:right">${r.alto ? '<span style="background:#ede9fe;color:#5b21b6;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">' + Number(Math.round(r.alto)).toLocaleString('es-CL') + ' mm</span>' : '<span style="color:#cbd5e1">-</span>'}</td>
                    <td style="padding:6px 12px;white-space:nowrap">${puedeEditar ? `<span style="display:inline-flex;gap:4px">
                        ${perm.editar ? `<button class="rec-amenu-btn" title="Editar esta materia prima" onclick="App.modules.prod_recetas.edit(${r.id})">✏️</button>` : ''}
                        ${perm.eliminar ? `<button class="rec-amenu-btn" style="color:#dc2626" title="Eliminar esta materia prima" onclick="App.modules.prod_recetas.delete(${r.id})">🗑</button>` : ''}
                    </span>` : ''}</td>
                </tr>`;

                cardsHtml += `<div class="rec-mcard">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;width:100%">
                        <div style="flex:1">
                            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:4px">
                                <span style="background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">${escapeHtml(r.codigo_mp || '-')}</span>
                                <span style="font-size:11px;color:#64748b">${r.mp_nombre ? escapeHtml(r.mp_nombre) : ''}</span>
                                ${r.espesor_mm ? '<span style="background:#f1f5f9;color:#334155;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;border:1px solid #e2e8f0">' + Number(r.espesor_mm).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' mm</span>' : ''}
                            </div>
                            <div style="margin-bottom:4px">${rutaHtml}</div>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:11px;color:#64748b">
                                <span>Cant: <strong>${Number(r.cantidad || 1).toLocaleString('es-CL', { maximumFractionDigits: 2 })}</strong></span>
                                ${r.ancho ? '<span>Ancho: <strong>' + Number(Math.round(r.ancho)).toLocaleString('es-CL') + ' mm</strong></span>' : ''}
                                ${r.alto ? '<span>Alto: <strong>' + Number(Math.round(r.alto)).toLocaleString('es-CL') + ' mm</strong></span>' : ''}
                            </div>
                        </div>
                        <div style="display:flex;gap:4px;flex-shrink:0">
                            ${puedeEditar ? `
                            <div style="display:inline-flex;gap:4px">
                                ${perm.editar ? `<button class="rec-amenu-btn" title="Editar esta materia prima" onclick="App.modules.prod_recetas.edit(${r.id})">✏️</button>` : ''}
                                ${perm.eliminar ? `<button class="rec-amenu-btn" style="color:#dc2626" title="Eliminar esta materia prima" onclick="App.modules.prod_recetas.delete(${r.id})">🗑</button>` : ''}
                            </div>` : ''}
                        </div>
                    </div>
                </div>`;
            });
        }

        if (gruposArr.length > visibles.length) {
            const quedan = gruposArr.length - visibles.length;
            html += `<tr class="prec-row"><td colspan="7" style="text-align:center;padding:12px"><button class="rec-amenu-btn" onclick="App.modules.prod_recetas.mostrarMasGrupos()">Mostrar más códigos (quedan ${quedan})</button></td></tr>`;
            cardsHtml += `<div style="text-align:center;padding:10px"><button class="rec-amenu-btn" onclick="App.modules.prod_recetas.mostrarMasGrupos()">Mostrar más códigos (${quedan})</button></div>`;
        }

        tbody.innerHTML = html;
        if (cardsMobile) cardsMobile.innerHTML = cardsHtml;
    },

    // Abre/cierra las materias primas de un código (acordeón)
    toggleGrupo(padre) {
        const k = String(padre);
        if (this._gruposAbiertos.has(k)) this._gruposAbiertos.delete(k);
        else this._gruposAbiertos.add(k);
        this.renderTable(this._ultimaLista || this.recetas, this._ultimoExpandir);
    },

    mostrarMasGrupos() {
        this._gruposPagina = (this._gruposPagina || 80) + 80;
        this.renderTable(this._ultimaLista || this.recetas, this._ultimoExpandir);
    },

    // Receta COMPLETA del código: todas sus materias primas + rutas + plano
    verRecetaCodigo(padre) {
        const items = (this.recetas || []).filter(r => String(r.codigo_sap_padre) === String(padre));
        if (!items.length) return;
        const cod = (this.codigos || []).find(c => String(c.codigo) === String(padre));
        const desc = cod ? (cod.descripcion || '') : '';
        const fam = items.find(r => r.nombre_familia)?.nombre_familia || '';
        const estMap = {};
        (this.estaciones || []).forEach(e => {
            estMap[e.id] = e;
            if (e.orden_secuencia_defecto != null) estMap['o' + e.orden_secuencia_defecto] = e;
        });
        const rutaDe = (r) => {
            const procs = Array.isArray(r.procesos_especificos_json) ? r.procesos_especificos_json : [];
            if (procs.length > 0) {
                return procs.map((id, i) => {
                    const e = estMap[id] || estMap['o' + id];
                    return '<span style="display:inline-flex;align-items:center;gap:3px;background:#7c3aed15;color:#7c3aed;padding:2px 7px;border-radius:10px;font-size:10px;font-weight:600;margin-right:3px"><span style="font-size:10px;opacity:0.7">' + (i + 1) + '</span>' + escapeHtml(e ? e.nombre_estacion : ('#' + id)) + '</span>';
                }).join('');
            }
            return r.nombre_familia ? '<span style="color:#16a34a;font-size:11px">Familia: ' + escapeHtml(r.nombre_familia) + '</span>' : '<span style="color:#cbd5e1">-</span>';
        };
        const tienePlano = !!(this._planos && this._planos[String(padre).toLowerCase()]);
        const perm = this._perm();
        let ov = document.getElementById('recVerOverlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'recVerOverlay';
            ov.style.cssText = 'display:none;position:fixed;inset:0;z-index:99;align-items:center;justify-content:center;background:rgba(15,23,42,.5);backdrop-filter:blur(4px)';
            ov.addEventListener('click', () => { ov.style.display = 'none'; });
            document.body.appendChild(ov);
        }
        ov.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:94%;max-width:860px;max-height:86vh;overflow:auto;box-shadow:0 20px 60px rgba(15,23,42,.3)" onclick="event.stopPropagation()">
                <div style="padding:16px 22px;border-bottom:1px solid #e4e9f0;display:flex;align-items:center;justify-content:space-between;gap:10px">
                    <div>
                        <h3 style="margin:0;font-size:15px;font-weight:700">Receta BOM · ${escapeHtml(String(padre))}</h3>
                        <div style="font-size:11px;color:#64748b;margin-top:2px">${escapeHtml(desc)}${fam ? ' · Familia: ' + escapeHtml(fam) : ''} · ${items.length} materia${items.length === 1 ? '' : 's'} prima${items.length === 1 ? '' : 's'}</div>
                    </div>
                    <button onclick="document.getElementById('recVerOverlay').style.display='none'" style="width:28px;height:28px;border-radius:8px;border:none;background:#f1f5f9;color:#64748b;cursor:pointer">✕</button>
                </div>
                <div style="padding:14px 22px">
                    <table style="width:100%;border-collapse:collapse;font-size:12px">
                        <thead><tr>
                            <th style="text-align:left;padding:7px 8px;border-bottom:1px solid #e4e9f0;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#8494a8">Materia Prima</th>
                            <th style="text-align:right;padding:7px 8px;border-bottom:1px solid #e4e9f0;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#8494a8">Cant.</th>
                            <th style="text-align:right;padding:7px 8px;border-bottom:1px solid #e4e9f0;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#8494a8">Ancho</th>
                            <th style="text-align:right;padding:7px 8px;border-bottom:1px solid #e4e9f0;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#8494a8">Alto</th>
                            <th style="text-align:left;padding:7px 8px;border-bottom:1px solid #e4e9f0;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#8494a8">Ruta de procesos</th>
                        </tr></thead>
                        <tbody>
                        ${items.map(r => `<tr>
                            <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9"><span style="background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">${escapeHtml(r.codigo_mp || '-')}</span> ${r.mp_nombre ? escapeHtml(r.mp_nombre) : ''}${r.espesor_mm ? ' <span style="background:#f1f5f9;color:#334155;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;border:1px solid #e2e8f0">' + Number(r.espesor_mm).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' mm</span>' : ''}</td>
                            <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${Number(r.cantidad || 1).toLocaleString('es-CL', { maximumFractionDigits: 2 })}</td>
                            <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${r.ancho ? Number(Math.round(r.ancho)).toLocaleString('es-CL') + ' mm' : '-'}</td>
                            <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${r.alto ? Number(Math.round(r.alto)).toLocaleString('es-CL') + ' mm' : '-'}</td>
                            <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9">${rutaDe(r)}</td>
                        </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
                <div style="padding:14px 22px 18px;display:flex;gap:8px;justify-content:flex-end;border-top:1px solid #e4e9f0;flex-wrap:wrap">
                    <button class="btn btn-outline" onclick="document.getElementById('recVerOverlay').style.display='none'">Cerrar</button>
                    ${tienePlano ? `<button class="btn btn-outline" onclick="App.modules.prod_recetas.verPlanoCodigo('${escJs(padre)}')">📎 Ver plano</button>` : ''}
                    ${perm.crear ? `<button class="btn btn-primary" onclick="document.getElementById('recVerOverlay').style.display='none';App.modules.prod_recetas.nuevaRecetaPara('${escJs(padre)}')">＋ Agregar MP</button>` : ''}
                </div>
            </div>`;
        ov.style.display = 'flex';
    },

    // Elimina TODAS las recetas (materias primas) de un código
    deleteCodigo(padre) {
        const items = (this.recetas || []).filter(r => String(r.codigo_sap_padre) === String(padre));
        if (!items.length) return;
        this._confirmar('Eliminar receta del código',
            `Se eliminarán <strong>las ${items.length} receta${items.length === 1 ? '' : 's'}</strong> del código <strong>${escapeHtml(String(padre))}</strong>.<br><br>La importación SAP volverá a rechazarlo hasta recrear su receta.`,
            'Eliminar todas', async () => {
                try {
                    for (const r of items) {
                        await apiJson(await fetch('/api/produccion/recetas-bom/' + r.id, { method: 'DELETE', headers: this._headers() }));
                    }
                    App.toast('Receta del código eliminada');
                    await this.load();
                } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
            });
    },

    // Nueva receta con el codigo SAP ya escrito (agregar otra MP al codigo)
    nuevaRecetaPara(codigo) {
        this.showCreateModal();
        const el = document.getElementById('recCodigoPadre');
        if (el && codigo) el.value = codigo;
    },

    showCreateModal() {
        this.editingId = null;
        this._procesosTemporales = [];
        document.getElementById('recModalTitle').textContent = 'Nueva Receta BOM';
        document.getElementById('recCodigoPadre').value = '';
        document.getElementById('recCodigoPadre').disabled = false;
        document.getElementById('recMateriaPrima').value = '';
        document.getElementById('recCantidad').value = '1';
        document.getElementById('recAncho').value = '';
        document.getElementById('recAlto').value = '';
        document.getElementById('recUsarRutaCustom').checked = false;
        document.getElementById('recProcesosList').innerHTML = '';
        document.getElementById('recRutaContainer').style.display = 'none';
        this._resetPlano();
        this._setFormDisabled(false);
        this._footerModo('edit', null);
        document.getElementById('recCreateModal').classList.add('show');
    },

    // ── Plano del código (PDF o imagen) ──
    _resetPlano(tiene) {
        this._planoFile = null;
        this._planoQuitar = false;
        this._planoTiene = !!tiene;
        const f = document.getElementById('recPlanoFile');
        if (f) f.value = '';
        this._renderPlanoEstado();
    },
    _renderPlanoEstado() {
        const el = document.getElementById('recPlanoEstado');
        if (!el) return;
        const drop = document.getElementById('recPlanoDrop');
        if (drop) drop.classList.toggle('over', !!this._planoFile);
        if (this._planoFile) {
            const kb = Math.max(1, Math.round(this._planoFile.size / 1024));
            el.innerHTML = `<div class="rec-filecard">
                <div class="fic">📄</div>
                <div class="info"><strong>${escText(this._planoFile.name)}</strong><span>Listo para guardar · ${kb.toLocaleString('es-CL')} KB · se asocia al CÓDIGO SAP</span></div>
                <button type="button" class="btn btn-outline btn-sm" onclick="App.modules.prod_recetas.quitarPlano()">Quitar</button>
            </div>`;
        } else if (this._planoQuitar) {
            el.innerHTML = `<div class="rec-filecard warn">
                <div class="fic">🗑</div>
                <div class="info"><strong>El plano actual se quitará</strong><span>Se elimina del código al pulsar Guardar</span></div>
            </div>`;
        } else if (this._planoTiene) {
            el.innerHTML = `<div class="rec-filecard ok">
                <div class="fic">📎</div>
                <div class="info"><strong>Este código tiene plano adjunto</strong><span>Verlo o reemplazarlo subiendo otro archivo</span></div>
                <button type="button" class="btn btn-outline btn-sm" onclick="App.modules.prod_recetas.verPlano()">👁 Ver plano</button>
                <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;border-color:#fecaca" onclick="App.modules.prod_recetas.quitarPlano()">Quitar</button>
            </div>`;
        } else {
            el.innerHTML = '';
        }
    },
    _setupPlanoDrop() {
        const area = document.getElementById('recPlanoDrop');
        if (!area) return;
        area.addEventListener('dragover', e => { e.preventDefault(); area.classList.add('over'); });
        area.addEventListener('dragleave', () => area.classList.remove('over'));
        area.addEventListener('drop', e => {
            e.preventDefault();
            area.classList.remove('over');
            if (e.dataTransfer.files.length) this.onPlanoFile({ target: { files: e.dataTransfer.files } });
        });
    },
    onPlanoFile(input) {
        const file = input.files[0];
        if (!file) return;
        if (file.size > 20 * 1024 * 1024) {
            input.value = '';
            App.showAlert('El plano supera el máximo de 20 MB', 'danger');
            return;
        }
        this._planoFile = file;
        this._planoQuitar = false;
        this._renderPlanoEstado();
    },
    verPlano() {
        const codigo = document.getElementById('recCodigoPadre')?.value?.trim();
        if (!codigo) return;
        window.open('/api/produccion/codigos/' + encodeURIComponent(codigo) + '/plano', '_blank');
    },
    verPlanoCodigo(codigo) {
        this._cerrarMenus();
        window.open('/api/produccion/codigos/' + encodeURIComponent(codigo) + '/plano', '_blank');
    },
    quitarPlano() {
        this._planoFile = null;
        this._planoQuitar = true;
        const f = document.getElementById('recPlanoFile');
        if (f) f.value = '';
        this._renderPlanoEstado();
    },
    async _guardarPlano(codigo) {
        try {
            if (this._planoFile) {
                const user = JSON.parse(localStorage.getItem('unified_user') || '{}');
                // FormData: sin Content-Type (el navegador pone el boundary)
                const fd = new FormData();
                fd.append('plano', this._planoFile);
                const r = await fetch('/api/produccion/codigos/' + encodeURIComponent(codigo) + '/plano', {
                    method: 'POST',
                    headers: { 'X-User-Permisos': (user.permisos || []).join(','), 'X-User-Email': user.email || '' },
                    body: fd
                });
                if (r.ok) App.toast('Plano guardado');
                else { const d = await r.json().catch(() => ({})); App.showAlert(d.error || 'No se pudo guardar el plano', 'danger'); }
            } else if (this._planoQuitar && this._planoTiene) {
                const r = await fetch('/api/produccion/codigos/' + encodeURIComponent(codigo) + '/plano', { method: 'DELETE', headers: this._headers() });
                if (r.ok) App.toast('Plano quitado');
                else { const d = await r.json().catch(() => ({})); App.showAlert(d.error || 'No se pudo quitar el plano', 'danger'); }
            }
        } catch (e) { App.showAlert('Error con el plano: ' + e.message, 'danger'); }
    },

    hideCreateModal() { document.getElementById('recCreateModal').classList.remove('show'); },

    // El pie del modal se reconstruye segun el modo. Antes "Ver receta" lo
    // reemplazaba y destruia el boton Guardar para siempre: al segundo uso
    // recSaveBtn ya no existia, edit() lanzaba error y el modal no abria.
    _footerModo(modo, id) {
        const footer = document.querySelector('#recCreateModal .modal-footer');
        if (!footer) return;
        if (modo === 'ver') {
            footer.innerHTML = '<button class="btn btn-outline" onclick="App.modules.prod_recetas.hideCreateModal()">Cerrar</button>';
        } else {
            footer.innerHTML = '<button class="btn btn-outline" onclick="App.modules.prod_recetas.hideCreateModal()">Cancelar</button>'
                + '<button class="btn btn-primary" id="recSaveBtn">Guardar</button>';
            const btn = document.getElementById('recSaveBtn');
            if (btn) btn.onclick = () => this.save(id || null);
        }
    },

    // Activa/desactiva los campos del formulario (modo "Ver receta")
    _setFormDisabled(off) {
        const modal = document.getElementById('recCreateModal');
        if (!modal) return;
        modal.querySelectorAll('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button').forEach(el => { el.disabled = !!off; });
        const file = document.getElementById('recPlanoFile');
        if (file) file.disabled = !!off;
        const drop = document.getElementById('recPlanoDrop');
        if (drop) { drop.style.pointerEvents = off ? 'none' : ''; drop.style.opacity = off ? '0.6' : ''; }
    },

    // ── Menú de acciones (popover fijo: se sale del recorte de la tabla) ──
    toggleAcciones(e) {
        e.stopPropagation();
        const wrap = e.currentTarget.parentElement;
        const menu = wrap.querySelector('.rec-amenu-drop');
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
        document.querySelectorAll('.rec-amenu-drop').forEach(d => d.style.display = 'none');
    },
    _setupMenus() {
        if (this._menusBound) return;
        this._menusBound = true;
        document.addEventListener('click', () => this._cerrarMenus());
        window.addEventListener('scroll', () => this._cerrarMenus(), true);
        window.addEventListener('resize', () => this._cerrarMenus());
    },

    // ── Confirmación en modal (sin confirm() nativo) ──
    _confirmar(titulo, html, textoBoton, accion) {
        let overlay = document.getElementById('recConfirmOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'recConfirmOverlay';
            overlay.style.cssText = 'display:none;position:fixed;inset:0;z-index:99;align-items:center;justify-content:center;background:rgba(15,23,42,.5);backdrop-filter:blur(4px)';
            overlay.innerHTML = `
                <div style="background:#fff;border-radius:16px;width:92%;max-width:420px;box-shadow:0 20px 60px rgba(15,23,42,.3)" onclick="event.stopPropagation()">
                    <div style="padding:18px 24px;border-bottom:1px solid #e4e9f0;display:flex;align-items:center;justify-content:space-between">
                        <h3 id="recConfirmTitle" style="margin:0;font-size:15px;font-weight:700"></h3>
                        <button onclick="document.getElementById('recConfirmOverlay').style.display='none'" style="width:28px;height:28px;border-radius:8px;border:none;background:#f1f5f9;color:#64748b;cursor:pointer">✕</button>
                    </div>
                    <div style="padding:20px 24px"><p id="recConfirmText" style="font-size:13px;color:#475569;line-height:1.6;margin:0"></p></div>
                    <div style="padding:14px 24px 20px;display:flex;gap:8px;justify-content:flex-end;border-top:1px solid #e4e9f0">
                        <button onclick="document.getElementById('recConfirmOverlay').style.display='none'" style="padding:9px 16px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid #e4e9f0;background:#fff;color:#475569">Cancelar</button>
                        <button id="recConfirmBtn" style="padding:9px 16px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;background:#dc2626;color:#fff">Confirmar</button>
                    </div>
                </div>`;
            overlay.addEventListener('click', () => { overlay.style.display = 'none'; });
            document.body.appendChild(overlay);
        }
        document.getElementById('recConfirmTitle').textContent = titulo;
        document.getElementById('recConfirmText').innerHTML = html;
        document.getElementById('recConfirmBtn').onclick = () => { overlay.style.display = 'none'; accion(); };
        overlay.style.display = 'flex';
    },

    toggleRutaCustom() {
        const checked = document.getElementById('recUsarRutaCustom').checked;
        document.getElementById('recRutaContainer').style.display = checked ? 'block' : 'none';
        if (checked && this._procesosTemporales.length === 0) {
            this._procesosTemporales = [];
            this.addProcesoRow();
        }
    },

    addProcesoRow(estId) {
        const list = document.getElementById('recProcesosList');
        if (!list) return;
        const orden = list.children.length + 1;
        const estOpts = '<option value="">Seleccionar estación...</option>' + this.estaciones.map(e => `<option value="${e.id}" ${String(e.id) === String(estId) || String(e.orden_secuencia_defecto) === String(estId) ? 'selected' : ''}>${escapeHtml(e.nombre_estacion)} (#${e.id} · orden ${e.orden_secuencia_defecto || '-'})</option>`).join('');
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:6px;align-items:center';
        row.innerHTML = `<span style="background:#7c3aed;color:white;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0">${orden}</span>
            <select class="form-control rec-proc-sel" style="flex:1">${estOpts}</select>
            <button type="button" class="btn btn-sm btn-danger" title="Quitar"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>`;
        row.querySelector('button').onclick = () => { row.remove(); this.renumberProcesos(); };
        list.appendChild(row);
    },

    renumberProcesos() {
        const list = document.getElementById('recProcesosList');
        if (!list) return;
        Array.from(list.children).forEach((row, i) => {
            const badge = row.querySelector('span');
            if (badge) badge.textContent = i + 1;
        });
    },

    async verReceta(id) {
        // Modo lectura: mismo formulario pero deshabilitado y sin botón guardar
        await this.edit(id);
        document.getElementById('recModalTitle').textContent = 'Ver receta';
        this._setFormDisabled(true);
        this._footerModo('ver');
    },

    async edit(id) {
        const r = this.recetas.find(x => x.id === id);
        if (!r) return;
        this.editingId = id;
        this._procesosTemporales = Array.isArray(r.procesos_especificos_json) ? [...r.procesos_especificos_json] : [];
        document.getElementById('recModalTitle').textContent = 'Editar Receta · ' + r.codigo_sap_padre;
        document.getElementById('recCodigoPadre').value = r.codigo_sap_padre || '';
        document.getElementById('recCodigoPadre').disabled = true;
        document.getElementById('recMateriaPrima').value = r.materia_prima_id || '';
        document.getElementById('recCantidad').value = String(Number(r.cantidad || 1));
        document.getElementById('recAncho').value = r.ancho ? String(Number(r.ancho)) : '';
        document.getElementById('recAlto').value = r.alto ? String(Number(r.alto)) : '';
        const usarCustom = this._procesosTemporales.length > 0;
        document.getElementById('recUsarRutaCustom').checked = usarCustom;
        document.getElementById('recRutaContainer').style.display = usarCustom ? 'block' : 'none';
        const list = document.getElementById('recProcesosList');
        list.innerHTML = '';
        if (usarCustom) this._procesosTemporales.forEach(eid => this.addProcesoRow(eid));
        this._resetPlano(!!(this._planos && this._planos[String(r.codigo_sap_padre).toLowerCase()]));
        this._setFormDisabled(false);
        document.getElementById('recCodigoPadre').disabled = true;
        this._footerModo('edit', id);
        document.getElementById('recCreateModal').classList.add('show');
    },

    async save(id) {
        const codigo_sap_padre = document.getElementById('recCodigoPadre').value.trim();
        const materia_prima_id = document.getElementById('recMateriaPrima').value;
        const cantidad = Number(document.getElementById('recCantidad').value) || 1;
        const usarCustom = document.getElementById('recUsarRutaCustom').checked;
        let procesos_especificos_json = null;
        if (usarCustom) {
            const sels = document.querySelectorAll('.rec-proc-sel');
            const procs = [];
            sels.forEach(s => { const v = parseInt(s.value, 10); if (Number.isFinite(v) && v > 0) procs.push(v); });
            procesos_especificos_json = procs.length > 0 ? procs : null;
        }
        if (!codigo_sap_padre) { App.showAlert('El código SAP es requerido', 'danger'); return; }
        if (!materia_prima_id) { App.showAlert('La materia prima es requerida', 'danger'); return; }
        const ancho = Number(document.getElementById('recAncho').value) || null;
        const alto = Number(document.getElementById('recAlto').value) || null;
        try {
            const url = id ? `/api/produccion/recetas-bom/${id}` : '/api/produccion/recetas-bom';
            const method = id ? 'PUT' : 'POST';
            const r = await fetch(url, {
                method,
                headers: this._headers(),
                body: JSON.stringify({ codigo_sap_padre, materia_prima_id, cantidad, procesos_especificos_json, ancho, alto })
            });
            if (!r.ok) {
                const err = await r.json().catch(() => ({}));
                throw new Error(err.error || 'Error al guardar');
            }
            this.hideCreateModal();
            App.toast(id ? 'Receta actualizada' : 'Receta creada');
            await this._guardarPlano(codigo_sap_padre);
            await this.load();
        } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
    },

    delete(id) {
        const r = (this.recetas || []).find(x => x.id === id);
        this._confirmar('Eliminar receta',
            `Se eliminará esta receta BOM${r ? ' de <strong>' + escapeHtml(r.codigo_sap_padre) + '</strong>' : ''}.<br><br>Si era la única del código, la importación SAP volverá a rechazarlo.`,
            'Eliminar', async () => {
                try {
                    await apiJson(await fetch('/api/produccion/recetas-bom/' + id, { method: 'DELETE', headers: this._headers() }));
                    App.toast('Receta eliminada');
                    await this.load();
                } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
            });
    },

    deleteAll() {
        this._confirmar('Eliminar todas las recetas',
            'Se eliminarán <strong>TODAS las recetas BOM</strong>. <strong>Esta acción no se puede deshacer.</strong><br><br>La importación SAP dejará de reconocer todos los códigos hasta recrear sus recetas.',
            'Eliminar todas', async () => {
                try {
                    const r = await fetch('/api/produccion/recetas-bom/all', { method: 'DELETE', headers: this._headers() });
                    const data = await r.json();
                    if (r.ok) {
                        App.toast(data.eliminados + ' recetas eliminadas');
                        await this.load();
                    } else { App.showAlert(data.error || 'Error al eliminar', 'danger'); }
                } catch (e) { App.showAlert('Error: ' + e.message, 'danger'); }
            });
    },

    showImportModal() {
        document.getElementById('recImportFile').value = '';
        document.getElementById('recImportPreview').style.display = 'none';
        document.getElementById('recImportBtn').disabled = true;
        document.getElementById('recImportModal').classList.add('show');
    },

    hideImportModal() { document.getElementById('recImportModal').classList.remove('show'); },

    async doPreviewImport(file) {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const base64 = e.target.result.split(',')[1];
                const r = await fetch('/api/produccion/recetas-bom/preview', {
                    method: 'POST',
                    headers: { ...this._headers(), 'Content-Type': 'application/json' },
                    body: JSON.stringify({ excel_data: base64 })
                });
                const data = await r.json();
                if (!r.ok) { App.showAlert(data.error || 'Error al leer el archivo', 'danger'); return; }
                const preview = document.getElementById('recImportPreview');
                preview.style.display = 'block';
                document.getElementById('recImportBtn').disabled = data.validas === 0;

                let statsHtml = '<span style="background:#dbeafe;color:#1e40af;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:600">Total: ' + data.total + '</span>';
                statsHtml += '<span style="background:#dcfce7;color:#166534;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:600">Validas: ' + data.validas + '</span>';
                if (data.aActualizar > 0) statsHtml += '<span style="background:#fef3c7;color:#92400e;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:600">Se actualizaran: ' + data.aActualizar + ' (con ID existente)</span>';
                if (data.errores.length > 0) statsHtml += '<span style="background:#fef2f2;color:#991b1b;padding:4px 12px;border-radius:12px;font-size:11px;font-weight:600">Errores: ' + data.errores.length + '</span>';
                document.getElementById('recImportStats').innerHTML = statsHtml;

                if (data.errores.length > 0) {
                    let errHtml = '<div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:8px 12px;margin-bottom:8px;max-height:100px;overflow-y:auto"><strong style="font-size:11px;color:#991b1b">Errores:</strong><br>';
                    data.errores.slice(0, 10).forEach(err => {
                        errHtml += '<span style="font-size:11px;color:#991b1b">Fila ' + escText(err.fila) + ': ' + escText(err.error) + '</span><br>';
                    });
                    if (data.errores.length > 10) errHtml += '<span style="font-size:11px;color:#991b1b">... +' + (data.errores.length - 10) + ' mas</span>';
                    errHtml += '</div>';
                    document.getElementById('recImportErrors').innerHTML = errHtml;
                    document.getElementById('recImportErrors').style.display = 'block';
                } else {
                    document.getElementById('recImportErrors').innerHTML = '';
                    document.getElementById('recImportErrors').style.display = 'none';
                }

                let tableHtml = '';
                data.sample.forEach(s => {
                    tableHtml += '<tr><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;font-weight:700">' + escText(s.codigo_sap || '-') + '</td><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9">' + escText(s.codigo_mp || '-') + '</td><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:center">' + escText(s.cantidad || 1) + '</td><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9">' + escText(s.estaciones || '-') + '</td><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + escText(s.ancho || '-') + '</td><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + escText(s.alto || '-') + '</td></tr>';
                });
                document.getElementById('recImportTable').innerHTML = tableHtml;
            } catch (err) { App.showAlert('Error al procesar el archivo: ' + err.message, 'danger'); }
        };
        reader.readAsDataURL(file);
    },

    async doImport() {
        const fileInput = document.getElementById('recImportFile');
        if (!fileInput.files.length) { App.showAlert('Selecciona un archivo primero', 'danger'); return; }
        const file = fileInput.files[0];
        const btn = document.getElementById('recImportBtn');
        if (btn) { btn.disabled = true; btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;animation:spin 1s linear infinite"><circle cx="12" cy="12" r="10"/></svg> Importando...'; }
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const base64 = e.target.result.split(',')[1];
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 120000);
                const r = await fetch('/api/produccion/recetas-bom/importar', {
                    method: 'POST',
                    headers: { ...this._headers(), 'Content-Type': 'application/json' },
                    body: JSON.stringify({ excel_data: base64 }),
                    signal: controller.signal
                });
                clearTimeout(timeoutId);
                const data = await r.json();
                if (r.ok) {
                    const partes = [];
                    if (data.importadas) partes.push(data.importadas + ' nuevas');
                    if (data.actualizadas) partes.push(data.actualizadas + ' actualizadas');
                    if (data.saltadas) partes.push(data.saltadas + ' sin cambios');
                    App.toast((partes.length ? partes.join(', ') : 'Sin cambios') + (data.errores.length ? ' - ' + data.errores.length + ' con errores' : ''));
                    if (data.errores.length > 0) {
                        let errMsg = data.errores.slice(0, 5).map(e => 'Fila ' + e.fila + ': ' + e.error).join('\n');
                        if (data.errores.length > 5) errMsg += '\n... +' + (data.errores.length - 5) + ' mas';
                        App.showAlert('Algunas filas tuvieron errores: ' + errMsg.replace(/\n/g, ' · ').slice(0, 220), 'danger');
                    }
                    this.hideImportModal();
                    await this.load();
                } else { App.showAlert(data.error || 'Error al importar (HTTP ' + r.status + ')', 'danger'); }
            } catch (err) {
                if (err.name === 'AbortError') { App.showAlert('La importación tardó demasiado (>2 min). Intenta con menos filas.', 'danger'); }
                else { App.showAlert('Error: ' + err.message, 'danger'); }
            }
            if (btn) { btn.disabled = false; btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Importar'; }
        };
        reader.readAsDataURL(file);
    },

    // EXPORTAR a Excel: mismas columnas que el import + ID. El ciclo es
    // Exportar -> editar en Excel (por lotes) -> Importar: las filas con ID
    // existente se ACTUALIZAN y las nuevas (sin ID) se insertan.
    exportarExcel() {
        const XLSXLib = window.XLSX;
        if (!XLSXLib) { App.showAlert('Librer�a XLSX no cargada', 'danger'); return; }
        const items = this.recetas || [];
        if (!items.length) { App.showAlert('No hay recetas para exportar', 'warning'); return; }
        const rows = items.map(r => ({
            'ID': r.id,
            'Codigo SAP': r.codigo_sap_padre || '',
            'Codigo MP': r.codigo_mp || '',
            'Cantidad': Number(r.cantidad) || 1,
            'Familia': r.nombre_familia || '',
            'Estaciones': Array.isArray(r.procesos_especificos_json) ? r.procesos_especificos_json.join(',') : '',
            'Ancho': r.ancho != null ? Number(r.ancho) : '',
            'Alto': r.alto != null ? Number(r.alto) : ''
        }));
        const ws = XLSXLib.utils.json_to_sheet(rows);
        // Anchos de columna razonables para que Excel abra c�modo de editar
        ws['!cols'] = [{ wch: 8 }, { wch: 16 }, { wch: 12 }, { wch: 9 }, { wch: 14 }, { wch: 22 }, { wch: 9 }, { wch: 9 }];
        const wb = XLSXLib.utils.book_new();
        XLSXLib.utils.book_append_sheet(wb, ws, 'Recetas BOM');
        XLSXLib.writeFile(wb, 'recetas_bom_' + new Date().toISOString().split('T')[0] + '.xlsx');
        App.showAlert(rows.length + ' recetas exportadas. Edita en Excel y vuelve a Importar: las filas con ID se actualizan.');
    },

    // Plantilla XLSX con el formato exacto que lee el import (sin columnas
    // decorativas: la familia se resuelve sola desde el código)
    downloadTemplate() {
        const XLSXLib = window.XLSX;
        if (!XLSXLib) { App.showAlert('Librería XLSX no cargada', 'danger'); return; }
        const rows = [
            { 'Codigo SAP': '500', 'Codigo MP': 'MP-001', 'Cantidad': 1, 'Estaciones': '', 'Ancho': '', 'Alto': '' },
            { 'Codigo SAP': '500', 'Codigo MP': 'MP-002', 'Cantidad': 2, 'Estaciones': '', 'Ancho': '', 'Alto': '' },
            { 'Codigo SAP': '501', 'Codigo MP': 'MP-001', 'Cantidad': 1, 'Estaciones': '', 'Ancho': '', 'Alto': '' },
            { 'Codigo SAP': '502', 'Codigo MP': 'MP-003', 'Cantidad': 1, 'Estaciones': '1,3,5', 'Ancho': 1200, 'Alto': 800 },
            { 'Codigo SAP': '503', 'Codigo MP': 'MP-001', 'Cantidad': 1, 'Estaciones': '1,2,4,7,8', 'Ancho': 1500, 'Alto': 1000 }
        ];
        const ws = XLSXLib.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 14 }, { wch: 12 }, { wch: 9 }, { wch: 22 }, { wch: 9 }, { wch: 9 }];
        const wb = XLSXLib.utils.book_new();
        XLSXLib.utils.book_append_sheet(wb, ws, 'Plantilla');
        XLSXLib.writeFile(wb, 'plantilla_recetas_bom.xlsx');
    }
});

window.recetas_onFileSelect = (event) => {
    const file = event.target.files[0];
    if (file) App.modules.prod_recetas.doPreviewImport(file);
};
