// ═══════════════════════════════════════════════════════
// VitroFlow - Módulo de Reclamos y Devoluciones
// ═══════════════════════════════════════════════════════

const Reclamos = {
    _data: [],
    _responsables: [],
    _motivosCache: {},
    _currentFilter: 'TODOS',
    _editingId: null,
    _reclamoForm: null,      // Reclamo COMPLETO cargado en showForm (GET /api/reclamos/:id)
    _ocupado: false,         // Guard anti doble-submit (guardar/eliminar/estados/motivos)
    _busqTimer: null,        // Timer del debounce del buscador de la lista
    _docBound: false,        // Listener global de clic: se registra UNA sola vez
    _escBound: false,        // Listener de Escape: se registra UNA sola vez
    _verCleanup: null,       // Limpieza de la ficha "Ver" abierta (overlay + Escape)
    _codBusqCache: {},       // Caché de códigos POR búsqueda (nunca una caché global)

    // ──────────────────────────── Helpers locales ────────────────────────────

    // Usuario de sesión. Nunca lanzar si el JSON de localStorage está corrupto.
    _user() {
        try {
            return JSON.parse(localStorage.getItem('unified_user') || '{}') || {};
        } catch (e) { return {}; }
    },

    // Contadores de las stats: siempre número con separador de miles es-CL.
    _num(n) {
        const v = Number(n);
        return isNaN(v) ? '0' : v.toLocaleString('es-CL');
    },

    async render() {
        const page = document.getElementById('page-reclamos');
        if (!page) return;
        // Permisos reales (App.canCreate resuelve admin)
        const puedeCrear = App.canCreate('reclamos');

        page.innerHTML = `
            <style>
                .rc-hero{background:linear-gradient(135deg,#0f172a 0%,#1e3a5f 50%,#7c3aed 100%);border-radius:14px;padding:16px 20px;margin-bottom:16px;position:relative;overflow:hidden}
                .rc-hero-inner{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
                .rc-filter-btn{padding:6px 14px;font-size:11px;font-weight:600;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:rgba(255,255,255,0.7);cursor:pointer;transition:all 0.15s}
                .rc-filter-btn:hover{background:rgba(255,255,255,0.2);color:white}
                .rc-filter-btn.active{background:white;color:#1e293b;border-color:white;box-shadow:0 2px 8px rgba(0,0,0,0.2)}
                .rc-section{background:white;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:16px;overflow:hidden}
                .rc-section-header{padding:12px 16px;display:flex;align-items:center;gap:10px;border-bottom:1px solid #f1f5f9}
                .rc-section-body{padding:16px}
                .rc-form-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
                .rc-form-grid>div{min-width:0}
                .rc-form-grid label{display:block;font-size:10px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px}
                .rc-form-grid input,.rc-form-grid select,.rc-form-grid textarea{width:100%;box-sizing:border-box;padding:9px 12px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;outline:none;transition:all 0.15s;font-family:inherit}
                .rc-form-grid input:focus,.rc-form-grid select:focus,.rc-form-grid textarea:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,0.1)}
                .rc-form-grid input[readonly]{background:#f8fafc;color:#64748b}
                .rc-badge{display:inline-flex;align-items:center;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:600;letter-spacing:0.3px}
                .rc-badge-pendiente{background:#fef3c7;color:#92400e}
                .rc-badge-revision{background:#dbeafe;color:#1e40af}
                .rc-badge-finalizado{background:#d1fae5;color:#059669}
                .rc-badge-neutral{background:#f1f5f9;color:#64748b}
                .rc-stat-card{background:white;border:1px solid #e2e8f0;border-radius:12px;padding:14px;display:flex;align-items:center;gap:12px;transition:all 0.2s}
                .rc-stat-card:hover{transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,0.08)}
                .rc-stat-icon{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
                .rc-stat-value{font-size:20px;font-weight:800;line-height:1}
                .rc-stat-label{font-size:10px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.5px}
                .rc-fotos-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:10px}
                .rc-foto-thumb{width:100%;aspect-ratio:4/3;border-radius:9px;object-fit:cover;border:1px solid #e4e9f0;cursor:pointer;transition:all 0.15s;display:block}
                .rc-foto-thumb:hover{border-color:#2563eb}
                @media(max-width:768px){
                    .rc-form-grid{grid-template-columns:1fr}
                    .rc-hero-inner{flex-direction:column;align-items:stretch}
                    .rc-stats-grid{grid-template-columns:repeat(2,1fr)!important}
                }
                @media(min-width:769px) and (max-width:1024px){
                    .rc-form-grid{grid-template-columns:repeat(2,1fr)}
                }
                .rc-codigo-wrap{position:relative}
                .rc-codigo-drop{position:fixed;max-height:220px;overflow-y:auto;background:white;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.18);z-index:99999;display:none}
                .rc-codigo-drop.show{display:block}
                .rc-codigo-drop input{width:100%;box-sizing:border-box;padding:8px 10px;font-size:13px;border:none;border-bottom:1px solid #e2e8f0;outline:none}
                .rc-codigo-item{padding:7px 10px;font-size:11px;cursor:pointer;display:flex;gap:8px;align-items:center;border-bottom:1px solid #f8fafc}
                .rc-codigo-item:hover{background:#eff6ff}
                .rc-codigo-item .rc-cod{font-weight:700;color:#3b82f6;min-width:50px}
                .rc-codigo-item .rc-desc{color:#475569;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
                .rc-codigo-item .rc-grp{font-size:10px;color:#94a3b8;white-space:nowrap}
                /*── Menú de acciones (clon del patrón .ped-* de pedidos.js) ──
                   Botón ⋮ 32×32 · dropdown flotante · items con tono por significado
                   (ok=verde, warn=ámbar, danger=rojo reservado a Eliminar). */
                .rc-actions-btn{width:32px;height:32px;border-radius:8px;border:1px solid #e2e8f0;background:white;cursor:pointer;font-size:15px;color:#64748b;display:inline-flex;align-items:center;justify-content:center;transition:all 0.15s}
                .rc-actions-btn:hover{background:#f1f5f9;color:#0f172a;border-color:#cbd5e1}
                .rc-dropdown{display:none;background:white;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,0.16);z-index:9999;min-width:186px;padding:6px;overflow:hidden}
                .rc-dropdown.open{display:block}
                .rc-drop-item{display:flex;align-items:center;gap:9px;min-height:38px;padding:8px 12px;font-size:13px;font-weight:500;color:#334155;cursor:pointer;border-radius:8px;transition:background 0.15s,color 0.15s}
                .rc-drop-item:hover{background:#f1f5f9}
                .rc-drop-item svg{flex-shrink:0;opacity:0.8}
                .rc-drop-ok{color:#15803d}
                .rc-drop-ok:hover{background:#f0fdf4}
                .rc-drop-warn{color:#b45309}
                .rc-drop-warn:hover{background:#fdf8f1}
                .rc-drop-danger{color:#dc2626}
                .rc-drop-danger:hover{background:#fef2f2}
                .rc-drop-sep{height:1px;background:#eef2f7;margin:5px 8px}
                /*── Ficha "Ver" (solo lectura) — mockup diseno-reclamos-ver-v1 ──
                   Prefijo rc-ver- (mapeo del mockup: .tl-step→.rc-ver-tl-step,
                   .node→.rc-ver-node, .done→.rc-ver-done, .current→.rc-ver-current).
                   Tipografía en escala del sistema: 15 títulos · 13 datos ·
                   11 labels/chips · 10 notas. Sin monoespaciadas. */
                .rc-ver-overlay{position:fixed;inset:0;background:rgba(15,23,42,0.5);backdrop-filter:blur(4px);z-index:100000;overflow-y:auto;padding:24px 12px;display:flex;align-items:flex-start;justify-content:center}
                .rc-ver-modal{background:#fff;border-radius:16px;width:620px;max-width:95vw;box-shadow:0 25px 60px rgba(0,0,0,0.18);overflow:hidden;animation:rcVerIn 0.25s ease both}
                @keyframes rcVerIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
                .rc-ver-head{padding:20px 24px;border-bottom:1px solid #e4e9f0;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
                .rc-ver-head-ic{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;flex-shrink:0}
                .rc-ver-head h3{margin:0;font-size:15px;font-weight:700;color:#0f172a}
                .rc-ver-sub{font-size:11px;color:#8494a8;margin-top:1px}
                .rc-ver-chips{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
                .rc-ver-chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;letter-spacing:0.3px;padding:3px 10px;border-radius:20px;text-transform:uppercase}
                .rc-ver-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0}
                .rc-ver-chip-amber{color:#b45309;background:#fdf8f1;border:1px solid #f0d9b5}
                .rc-ver-chip-amber .rc-ver-dot{background:#b45309}
                .rc-ver-chip-blue{color:#2563eb;background:#eff6ff;border:1px solid #bfdbfe}
                .rc-ver-chip-blue .rc-ver-dot{background:#2563eb}
                .rc-ver-chip-purple{color:#7c3aed;background:#f5f3ff;border:1px solid #ddd6fe}
                .rc-ver-chip-purple .rc-ver-dot{background:#7c3aed}
                .rc-ver-chip-green{color:#15803d;background:#f0fdf4;border:1px solid #bbf7d0}
                .rc-ver-chip-green .rc-ver-dot{background:#15803d}
                .rc-ver-chip-red{color:#dc2626;background:#fef2f2;border:1px solid #fecaca}
                .rc-ver-chip-red .rc-ver-dot{background:#dc2626}
                .rc-ver-chip-gray{color:#64748b;background:#f1f5f9;border:1px solid #e2e8f0}
                .rc-ver-chip-gray .rc-ver-dot{background:#94a3b8}
                .rc-ver-body{padding:20px 24px}
                .rc-ver-sec{margin-bottom:22px}
                .rc-ver-sec:last-child{margin-bottom:0}
                .rc-ver-sec-title{font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#8494a8;margin-bottom:10px;display:flex;align-items:center;gap:8px}
                .rc-ver-sec-title::after{content:'';flex:1;height:1px;background:#e4e9f0}
                .rc-ver-kv-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px}
                .rc-ver-kv .rc-ver-k{font-size:10px;font-weight:600;letter-spacing:0.6px;text-transform:uppercase;color:#8494a8;margin-bottom:2px}
                .rc-ver-kv .rc-ver-v{font-size:13px;font-weight:600;color:#0f172a}
                .rc-ver-kv .rc-ver-v-num{color:#2563eb}
                .rc-ver-timeline{display:flex;gap:0;margin:6px 0 4px}
                .rc-ver-tl-step{flex:1;text-align:center;position:relative;padding-top:26px}
                .rc-ver-tl-step::before{content:'';position:absolute;top:8px;left:50%;right:-50%;height:3px;background:#e4e9f0}
                .rc-ver-tl-step:last-child::before{display:none}
                .rc-ver-node{position:absolute;top:0;left:50%;transform:translateX(-50%);width:19px;height:19px;border-radius:50%;background:#fff;border:3px solid #e4e9f0;z-index:1}
                .rc-ver-tl-step.rc-ver-done .rc-ver-node{background:#15803d;border-color:#15803d}
                .rc-ver-tl-step.rc-ver-done::before{background:#15803d}
                .rc-ver-tl-step.rc-ver-current .rc-ver-node{background:#fff;border-color:#2563eb;box-shadow:0 0 0 4px #eff6ff}
                .rc-ver-tl-t{font-size:11px;font-weight:700;color:#0f172a}
                .rc-ver-tl-d{font-size:10px;color:#8494a8;margin-top:2px}
                .rc-ver-items{width:100%;border-collapse:collapse}
                .rc-ver-items th{font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:#8494a8;text-align:left;padding:8px 10px;border-bottom:1px solid #e4e9f0}
                .rc-ver-items td{font-size:13px;padding:9px 10px;border-bottom:1px solid #eef2f7;color:#475569}
                .rc-ver-items .rc-ver-num{text-align:right}
                .rc-ver-items .rc-ver-cod{font-weight:600;color:#0f172a}
                .rc-ver-items tfoot td{font-weight:700;color:#0f172a;border-bottom:none;background:#f8fafc}
                .rc-ver-items-mov{display:none}
                .rc-ver-mov-d{font-size:10px;color:#8494a8;margin-top:2px}
                .rc-ver-texto{background:#f8fafc;border:1px solid #e4e9f0;border-radius:10px;padding:12px 14px;font-size:13px;color:#475569;line-height:1.6;white-space:pre-wrap;word-break:break-word}
                .rc-ver-fotos{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
                .rc-ver-foto{aspect-ratio:4/3;border-radius:10px;overflow:hidden;border:1px solid #e4e9f0;background:#f1f5f9;cursor:zoom-in}
                .rc-ver-foto img{width:100%;height:100%;object-fit:cover;display:block}
                .rc-ver-zoom{position:fixed;inset:0;background:rgba(15,23,42,0.82);z-index:100001;display:flex;align-items:center;justify-content:center;cursor:zoom-out;padding:16px}
                .rc-ver-zoom img{max-width:100%;max-height:90vh;border-radius:10px;box-shadow:0 25px 60px rgba(0,0,0,0.4)}
                .rc-ver-res{border:1px solid #bbf7d0;background:#f0fdf4;border-radius:12px;padding:14px 16px;display:flex;gap:12px;align-items:center}
                .rc-ver-res-rechazada{border-color:#fecaca;background:#fef2f2}
                .rc-ver-res-pendiente{border-color:#e4e9f0;background:#f8fafc}
                .rc-ver-res-ic{width:36px;height:36px;border-radius:9px;background:#dcfce7;color:#15803d;display:flex;align-items:center;justify-content:center;flex-shrink:0}
                .rc-ver-res-rechazada .rc-ver-res-ic{background:#fee2e2;color:#dc2626}
                .rc-ver-res-pendiente .rc-ver-res-ic{background:#eef2f7;color:#64748b}
                .rc-ver-res-t{font-size:13px;font-weight:700;color:#0f172a}
                .rc-ver-res-s{font-size:11px;color:#475569;margin-top:1px}
                .rc-ver-foot{padding:14px 24px;border-top:1px solid #e4e9f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc}
                /*── Formulario Nueva / Editar Devolución — mockup diseno-reclamos-form-v1 ──
                   Mismo lenguaje que la ficha "Ver": limpio, sin gradientes ni
                   iconos cuadrados de sección. Escala 20/15/13/11/10. Prefijo rc-form-. */
                .rc-form-card{background:#fff;border:1px solid #e4e9f0;border-radius:16px;margin-bottom:16px;overflow:hidden;box-shadow:0 10px 30px rgba(15,23,42,0.06)}
                .rc-form-head{padding:18px 24px;border-bottom:1px solid #e4e9f0;display:flex;align-items:center;gap:12px}
                .rc-form-head-ic{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;flex-shrink:0}
                .rc-form-head h3{margin:0;font-size:15px;font-weight:700;color:#0f172a}
                .rc-form-sub{font-size:11px;color:#8494a8;margin-top:1px}
                .rc-form-head-close{margin-left:auto}
                .rc-form-body{padding:22px 24px}
                .rc-form-sec{margin-bottom:24px}
                .rc-form-sec-title{font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#8494a8;margin:0 0 12px;display:flex;align-items:center;gap:8px}
                .rc-form-sec-title::after{content:'';flex:1;height:1px;background:#e4e9f0}
                /* Información no editable: pills, nunca inputs grises */
                .rc-form-info-row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
                .rc-form-pill{display:flex;align-items:center;gap:7px;background:#f8fafc;border:1px solid #e4e9f0;border-radius:20px;padding:6px 13px}
                .rc-form-pill-k{font-size:10px;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;color:#8494a8}
                .rc-form-pill-v{font-size:13px;font-weight:600;color:#0f172a}
                .rc-form-chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;letter-spacing:0.3px;padding:3px 10px;border-radius:20px;text-transform:uppercase}
                /* Campos */
                .rc-form-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px}
                .rc-form-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px 14px}
                .rc-form-fld label{display:block;font-size:10px;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;color:#8494a8;margin-bottom:4px}
                .rc-form-fld input,.rc-form-fld select,.rc-form-fld textarea{width:100%;box-sizing:border-box;padding:10px 12px;font-size:13px;border:1px solid #e4e9f0;border-radius:8px;font-family:inherit;color:#0f172a;background:#fff}
                .rc-form-fld input:focus,.rc-form-fld select:focus,.rc-form-fld textarea:focus{outline:none;border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,0.1)}
                .rc-form-fld input[readonly],.rc-form-fld textarea[readonly],.rc-form-fld select:disabled{background:#f8fafc;color:#64748b}
                .rc-form-fld textarea{resize:vertical;line-height:1.6}
                .rc-form-req{color:#dc2626}
                /* Items en TARJETAS (reemplaza la tabla de 13 columnas) */
                .rc-form-item-card{border:1px solid #e4e9f0;border-radius:12px;padding:14px 16px;margin-bottom:12px;background:#fff}
                .rc-form-item-head{display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap}
                .rc-form-item-num{width:26px;height:26px;border-radius:8px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0}
                .rc-form-item-title{font-size:13px;font-weight:700;color:#0f172a}
                .rc-form-item-ref{display:flex;align-items:center;gap:6px}
                .rc-form-item-ref span{font-size:10px;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;color:#8494a8}
                .rc-form-item-ref input{width:76px;box-sizing:border-box;padding:5px 8px;font-size:13px;border:1px solid #e4e9f0;border-radius:8px;font-family:inherit;color:#0f172a}
                .rc-form-item-del{margin-left:auto;display:flex;align-items:center;gap:4px;color:#dc2626;font-size:11px;font-weight:600;cursor:pointer;background:none;border:none;font-family:inherit;padding:5px 8px;border-radius:6px}
                .rc-form-item-del:hover{background:#fef2f2}
                .rc-form-item-grid{display:grid;grid-template-columns:1.3fr 1fr 1fr 1fr;gap:10px 12px}
                .rc-form-item-grid .rc-form-span2{grid-column:span 2}
                .rc-form-calc{padding:9px 12px;background:#f8fafc;border:1px solid #e4e9f0;border-radius:8px}
                .rc-form-calc-sub{display:block;font-size:10px;color:#8494a8;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;margin-bottom:2px}
                .rc-form-calc input{width:100%;box-sizing:border-box;border:none;background:transparent;padding:0;font-size:13px;font-weight:700;color:#0f172a;outline:none;font-family:inherit}
                .rc-form-items-vacio{padding:18px;text-align:center;color:#94a3b8;font-size:13px;border:1px dashed #e4e9f0;border-radius:12px;background:#fbfcfe}
                /* "+ Agregar producto" y barra de totales */
                .rc-form-add-item{width:100%;padding:11px 14px;border:1.5px dashed #cbd5e1;border-radius:10px;background:#fbfcfe;color:#475569;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;transition:all 0.15s}
                .rc-form-add-item:hover{border-color:#2563eb;color:#2563eb;background:#eff6ff}
                .rc-form-totales{display:flex;justify-content:flex-end;gap:22px;align-items:center;background:#f8fafc;border:1px solid #e4e9f0;border-radius:10px;padding:12px 18px;margin-top:12px}
                .rc-form-tot-k{font-size:10px;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;color:#8494a8}
                .rc-form-tot-n{font-size:15px;font-weight:700;color:#0f172a}
                .rc-form-tot-v{width:170px;box-sizing:border-box;border:none;background:transparent;padding:0;outline:none;font-family:inherit;font-size:20px;font-weight:700;color:#2563eb;text-align:right}
                /* Fotos: dropzone dashed + miniaturas */
                .rc-form-drop{border:2px dashed #e4e9f0;border-radius:12px;padding:22px;text-align:center;background:#fbfcfe;cursor:pointer;transition:all 0.15s}
                .rc-form-drop:hover{border-color:#2563eb;background:#eff6ff}
                .rc-form-drop-t{font-size:13px;font-weight:600;color:#475569;display:flex;align-items:center;justify-content:center;gap:8px}
                .rc-form-drop-s{font-size:11px;color:#8494a8;margin-top:3px}
                .rc-form-fotos-count{font-size:11px;color:#8494a8;margin-top:8px}
                /* Footer del formulario */
                .rc-form-foot{padding:16px 24px;border-top:1px solid #e4e9f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc}
                /*── Móvil (mockup 390px): timeline 2×2, fotos 2 columnas, kv 2 columnas,
                   tabla compacta (código · descripción en una sola celda). ── */
                @media(max-width:768px){
                    .rc-ver-overlay{padding:12px 8px}
                    .rc-ver-modal{width:100%}
                    .rc-ver-sub-fecha{display:none}
                    .rc-ver-kv-grid{grid-template-columns:1fr 1fr;gap:10px 12px}
                    .rc-ver-timeline{flex-wrap:wrap;gap:8px}
                    .rc-ver-tl-step{flex:1 1 45%;padding-top:24px}
                    .rc-ver-tl-step::before{display:none}
                    .rc-ver-tl-p{display:none}
                    .rc-ver-items-full{display:none}
                    .rc-ver-items-mov{display:table}
                    .rc-ver-fotos{grid-template-columns:1fr 1fr}
                    /* Formulario: grids a 2 columnas, fotos 3 columnas, footer a ancho completo */
                    .rc-form-sub-a{display:none}
                    .rc-form-head{padding:14px 16px}
                    .rc-form-body{padding:16px}
                    .rc-form-sec{margin-bottom:18px}
                    .rc-form-foot{padding:12px 16px;flex-direction:column}
                    .rc-form-foot-btn{width:100%}
                    .rc-form-grid2,.rc-form-grid3,.rc-form-item-grid{grid-template-columns:1fr 1fr}
                    .rc-form-item-grid .rc-form-span2{grid-column:span 2}
                    .rc-form-calc-sub{display:none}
                    .rc-form-totales{flex-direction:column;align-items:stretch;gap:10px}
                    .rc-form-tot-v{width:100%}
                    .rc-fotos-grid{grid-template-columns:repeat(3,1fr)}
                }
            </style>

            <div class="rc-hero">
                <div style="position:absolute;top:-40px;right:-40px;width:200px;height:200px;background:radial-gradient(circle,rgba(124,58,237,0.3) 0%,transparent 70%);border-radius:50%"></div>
                <div class="rc-hero-inner">
                    <div>
                        <h2 style="margin:0;font-size:15px;font-weight:800;color:white">Reclamos y Devoluciones</h2>
                        <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,0.7)">Gestión de control de calidad y reclamos de clientes</p>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                        <button class="rc-filter-btn active" data-filter="TODOS" onclick="App.modules.reclamos.filtrar('TODOS')">Todos</button>
                        <button class="rc-filter-btn" data-filter="PENDIENTE" onclick="App.modules.reclamos.filtrar('PENDIENTE')">Pendientes</button>
                        <button class="rc-filter-btn" data-filter="EN REVISION" onclick="App.modules.reclamos.filtrar('EN REVISION')">En Revisión</button>
                        <button class="rc-filter-btn" data-filter="FINALIZADO" onclick="App.modules.reclamos.filtrar('FINALIZADO')">Finalizados</button>
                    </div>
                </div>
            </div>

            <div id="rc-stats" class="rc-stats-grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px"></div>

            <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;align-items:center">
                <div style="position:relative;flex:1;min-width:180px">
                    <svg style="position:absolute;left:10px;top:50%;transform:translateY(-50%)" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    <input type="text" id="rcBuscar" placeholder="Buscar por cliente, OV, código o folio..." oninput="App.modules.reclamos.buscarDebounced()" style="padding:9px 12px 9px 34px;width:100%;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;outline:none">
                </div>
                ${puedeCrear ? `<button onclick="App.modules.reclamos.showForm()" class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:13px">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    Nuevo
                </button>` : ''}
                <button onclick="App.modules.reclamos.showMatriz()" class="btn btn-accent" style="white-space:nowrap;padding:8px 14px;font-size:13px">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                    Configuración
                </button>
            </div>

            <div id="rc-form-container" style="display:none"></div>
            <div id="rc-list-container"></div>
        `;

        // Listeners globales: se registran UNA sola vez (guard de flags). Antes
        // el de clic se agregaba en cada showForm y se acumulaban handlers.
        this._bindGlobalListeners();

        await this.cargarDatos();
    },

    // Registra una única vez los listeners de documento del módulo:
    //   · clic fuera → cierra el buscador de códigos y los menús de acciones
    //   · Escape     → cierra el menú de acciones (accesibilidad por teclado)
    _bindGlobalListeners() {
        if (!this._docBound) {
            this._docBound = true;
            document.addEventListener('click', (e) => {
                this.closeAllDropdowns();
                const t = e.target;
                if (t && t.closest && !t.closest('#rcCodigoGlobalDrop') && !t.closest('[id^=rcCodigo_]')) {
                    this._closeCodigoSearch();
                }
            });
        }
        if (!this._escBound) {
            this._escBound = true;
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    this.closeAllDropdowns();
                    this._closeCodigoSearch();
                }
            });
        }
    },

    async cargarDatos() {
        try {
            const [reclamos, stats, responsables] = await Promise.all([
                authFetch('/api/reclamos').then(r => r.json()).catch(() => []),
                authFetch('/api/reclamos/dashboard/stats').then(r => r.json()).catch(() => ({})),
                authFetch('/api/reclamos/responsables/lista').then(r => r.json()).catch(() => [])
            ]);
            this._data = Array.isArray(reclamos) ? reclamos : [];
            this._responsables = Array.isArray(responsables) ? responsables : [];
            this.renderStats(stats || {});
            this.renderLista();
        } catch(e) { console.error('Error:', e); }
    },

    renderStats(s) {
        const el = document.getElementById('rc-stats');
        if (!el) return;
        el.innerHTML = `
            <div class="rc-stat-card" style="cursor:pointer" onclick="App.modules.reclamos.filtrar('TODOS')" title="Ver todos los reclamos">
                <div class="rc-stat-icon" style="background:linear-gradient(135deg,#eff6ff,#dbeafe)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
                <div><div class="rc-stat-value" style="color:#3b82f6">${this._num(s.total)}</div><div class="rc-stat-label">Total</div></div>
            </div>
            <div class="rc-stat-card" style="cursor:pointer" onclick="App.modules.reclamos.filtrar('PENDIENTE')" title="Ver solo los pendientes">
                <div class="rc-stat-icon" style="background:linear-gradient(135deg,#fffbeb,#fef3c7)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
                <div><div class="rc-stat-value" style="color:#f59e0b">${this._num(s.pendientes)}</div><div class="rc-stat-label">Pendientes</div></div>
            </div>
            <div class="rc-stat-card" style="cursor:pointer" onclick="App.modules.reclamos.filtrar('EN REVISION')" title="Ver los que están en revisión">
                <div class="rc-stat-icon" style="background:linear-gradient(135deg,#eff6ff,#dbeafe)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></div>
                <div><div class="rc-stat-value" style="color:#3b82f6">${this._num(s.en_revision)}</div><div class="rc-stat-label">En Revisión</div></div>
            </div>
            <div class="rc-stat-card" style="cursor:pointer" onclick="App.modules.reclamos.filtrar('FINALIZADO')" title="Ver los finalizados">
                <div class="rc-stat-icon" style="background:linear-gradient(135deg,#f0fdf4,#dcfce7)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg></div>
                <div><div class="rc-stat-value" style="color:#22c55e">${this._num(s.finalizados)}</div><div class="rc-stat-label">Finalizados</div></div>
            </div>
        `;
    },

    renderLista() {
        const el = document.getElementById('rc-list-container');
        if (!el) return;

        const buscar = (document.getElementById('rcBuscar')?.value || '').toLowerCase();
        let data = this._data;

        if (this._currentFilter !== 'TODOS') {
            data = data.filter(r => r.estado === this._currentFilter);
        }
        if (buscar) {
            data = data.filter(r => {
                const items = Array.isArray(r.items) ? r.items : [];
                const itemsText = items.map(it => (it.codigo + ' ' + it.descripcion + ' ' + it.item).toLowerCase()).join(' ');
                return (r.cliente || '').toLowerCase().includes(buscar) ||
                    (r.numero_orden || '').toLowerCase().includes(buscar) ||
                    (r.descripcion || '').toLowerCase().includes(buscar) ||
                    String(r.numero_reclamo || '').includes(buscar) ||
                    itemsText.includes(buscar);
            });
        }

        if (data.length === 0) {
            el.innerHTML = '<div style="text-align:center;padding:48px;background:white;border-radius:12px;border:1px solid #e2e8f0"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><h4 style="margin:12px 0 4px;color:#334155">Sin registros</h4><p style="margin:0;color:#94a3b8;font-size:13px">No hay reclamos con este filtro</p></div>';
            return;
        }

        // Tabla desktop: utilidad inv-table-scroll (encabezado fijo, mobile.css)
        // que reemplaza el overflow-x:auto redundante.
        let html = '<div style="background:white;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden"><div class="m-table-wrap inv-table-scroll"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0">';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Folio</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Fecha Ingreso</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Cliente</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">OV</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Subido por</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Estado</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Resolución</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Fecha Respuesta</th>';
        html += '<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Duración</th>';
        html += '<th style="padding:10px 14px;text-align:center;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase">Acciones</th>';
        html += '</tr></thead><tbody>';

        data.forEach(r => {
            const id = Number(r.id) || 0;
            // Badges: PENDIENTE ámbar · EN REVISION azul · FINALIZADO verde ·
            // estado legado/desconocido (ej. 'EN PROCESO') → neutro
            const badge = r.estado === 'PENDIENTE' ? 'rc-badge-pendiente' : r.estado === 'EN REVISION' ? 'rc-badge-revision' : r.estado === 'FINALIZADO' ? 'rc-badge-finalizado' : 'rc-badge-neutral';
            const resColor = r.resolucion === 'Rechazada' ? '#ef4444' : r.resolucion ? '#22c55e' : '#94a3b8';
            // Acciones desde _acciones (fuente única) → menú dropdown estilo pedidos
            const accs = this._acciones(r);
            const dropItems = accs.map((a, ix) =>
                (a.tone === 'danger' && ix > 0 ? '<div class="rc-drop-sep"></div>' : '')
                + '<div role="menuitem" tabindex="0" class="rc-drop-item' + (a.tone ? ' rc-drop-' + a.tone : '') + '" onclick="event.stopPropagation();App.modules.reclamos.' + a.fn + '">' + (a.icon || '') + '<span>' + a.txt + '</span></div>'
            ).join('');
            html += '<tr style="border-bottom:1px solid #f1f5f9">';
            html += '<td style="padding:12px 14px"><strong style="color:#7c3aed;font-size:13px">#' + escText(r.numero_reclamo || '-') + '</strong></td>';
            html += '<td style="padding:12px 14px;color:#475569;font-size:13px">' + this.fmtDateTime(r.fecha_ingreso) + '</td>';
            html += '<td style="padding:12px 14px"><strong style="color:#1e293b">' + escText(r.cliente || '-') + '</strong></td>';
            html += '<td style="padding:12px 14px;color:#475569">' + escText(r.numero_orden || '-') + '</td>';
            html += '<td style="padding:12px 14px"><span style="font-size:13px;color:#475569">' + escText(r.responsable_ingreso || '-') + '</span></td>';
            html += '<td style="padding:12px 14px"><span class="rc-badge ' + badge + '">' + escText(r.estado) + '</span></td>';
            html += '<td style="padding:12px 14px"><span style="font-weight:600;color:' + resColor + ';font-size:13px">' + escText(r.resolucion || '-') + '</span></td>';
            html += '<td style="padding:12px 14px;color:#475569;font-size:13px">' + (r.fecha_fin ? this.fmtDateTime(r.fecha_fin) : '-') + '</td>';
            html += '<td style="padding:12px 14px;font-size:13px;color:#475569">' + this.calcDuracion(r) + '</td>';
            html += '<td style="padding:12px 14px;text-align:center;white-space:nowrap;position:relative">';
            html += '<button onclick="App.modules.reclamos.toggleActions(event,' + id + ')" class="rc-actions-btn" aria-haspopup="menu" aria-label="Acciones del reclamo">⋮</button>';
            html += '<div class="rc-dropdown" id="rcDrop' + id + '" role="menu">' + dropItems + '</div>';
            html += '</td></tr>';
        });

        html += '</tbody></table></div></div>';

        // Cards móvil (mismas acciones que el dropdown, con tonos de pedidos)
        html += '<div class="m-cards-mobile" style="display:none">';
        data.forEach(r => {
            // Badges: PENDIENTE ámbar · EN REVISION azul · FINALIZADO verde ·
            // estado legado/desconocido (ej. 'EN PROCESO') → neutro
            const badge = r.estado === 'PENDIENTE' ? 'rc-badge-pendiente' : r.estado === 'EN REVISION' ? 'rc-badge-revision' : r.estado === 'FINALIZADO' ? 'rc-badge-finalizado' : 'rc-badge-neutral';
            const borderColor = r.estado === 'PENDIENTE' ? '#f59e0b' : r.estado === 'EN REVISION' ? '#3b82f6' : '#22c55e';
            const items = Array.isArray(r.items) ? r.items : [];
            const itemsCount = items.length;
            html += '<div style="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:10px;border-left:4px solid ' + borderColor + '">';
            html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">';
            html += '<span style="font-weight:800;color:#7c3aed;font-size:15px">#' + escText(r.numero_reclamo || '-') + '</span>';
            html += '<span class="rc-badge ' + badge + '">' + escText(r.estado) + '</span>';
            html += '</div>';
            html += '<div style="font-weight:700;color:#0f172a;font-size:13px;margin-bottom:4px">' + escText(r.cliente || '-') + '</div>';
            html += '<div style="font-size:11px;color:#64748b;margin-bottom:6px">OV: ' + escText(r.numero_orden || '-') + ' · ' + itemsCount + ' item(s)</div>';
            if (items.length > 0) {
                // Resumen de items fuera del editor: código + medida (si está)
                html += '<div style="font-size:11px;color:#64748b;margin-bottom:6px">' + items.map(it => {
                    const base = it.codigo || it.descripcion || '';
                    const medida = this._medidaItem(it);
                    return escText(base ? (medida ? base + ' · ' + medida : base) : '');
                }).filter(Boolean).join(', ') + '</div>';
            }
            if (r.resolucion) html += '<div style="font-size:11px;font-weight:600;color:' + (r.resolucion === 'Rechazada' ? '#ef4444' : '#22c55e') + ';margin-bottom:8px">Resolución: ' + escText(r.resolucion) + '</div>';
            // Botones desde _acciones (fuente única): danger→btn-danger, ok→btn-primary,
            // warn→ámbar inline, resto→btn-outline.
            html += '<div style="display:flex;gap:6px;flex-wrap:wrap">';
            html += this._acciones(r).map(a => {
                const cls = a.tone === 'danger' ? 'btn-danger' : (a.tone === 'ok' ? 'btn-primary' : 'btn-outline');
                const est = a.tone === 'warn' ? ' style="flex:1;min-width:90px;color:#b45309;border-color:#f0d9b5;background:#fdf8f1"' : ' style="flex:1;min-width:90px"';
                return '<button onclick="event.stopPropagation();App.modules.reclamos.' + a.fn + '" class="btn btn-sm ' + cls + '"' + est + '>' + a.txt + '</button>';
            }).join('');
            html += '</div></div>';
        });
        html += '</div>';

        el.innerHTML = html;
    },

    // ──────────────── Menú de acciones (patrón de pedidos.js) ────────────────
    // Acciones disponibles para un reclamo según su estado y los permisos del
    // usuario. Fuente única para el dropdown de la tabla y las cards móviles.
    //   · Ver / Editar / Historial / Generar PDF / Enviar Mail → tono neutral
    //   · Eliminar → tono danger (único rojo, con separador antes)
    _acciones(r) {
        const id = Number(r.id) || 0;
        const puedeEditar = App.canEdit('reclamos');
        const puedeEliminar = App.canDelete('reclamos');
        // Iconos SVG 15px, trazo 2
        const ico = {
            eye: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
            edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>',
            clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
            doc: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>',
            mail: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
            trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'
        };
        const acc = [];
        // "Ver": ficha de consulta en cualquier estado y sin exigir permisos
        acc.push({ txt: 'Ver', fn: 'verReclamo(' + id + ')', icon: ico.eye, tone: '' });
        if (puedeEditar) acc.push({ txt: 'Editar', fn: 'showForm(' + id + ')', icon: ico.edit, tone: '' });
        acc.push({ txt: 'Historial', fn: 'showHistorial(' + id + ')', icon: ico.clock, tone: '' });
        if (r.estado === 'FINALIZADO') acc.push({ txt: 'Generar PDF', fn: 'generarPDF(' + id + ')', icon: ico.doc, tone: '' });
        if (r.estado === 'FINALIZADO') acc.push({ txt: 'Enviar Mail', fn: 'enviarEmail(' + id + ')', icon: ico.mail, tone: '' });
        if (puedeEliminar) acc.push({ txt: 'Eliminar', fn: 'eliminar(' + id + ')', icon: ico.trash, tone: 'danger' });
        return acc;
    },

    // Abre/cierra el menú de acciones de una fila (posicionamiento fixed).
    toggleActions(evt, id) {
        if (evt) evt.stopPropagation();
        const drop = document.getElementById('rcDrop' + id);
        if (!drop) return;
        const wasOpen = drop.classList.contains('open');
        this.closeAllDropdowns();
        if (!wasOpen) {
            const rect = drop.parentElement.getBoundingClientRect();
            drop.style.position = 'fixed';
            drop.style.top = (rect.bottom + 4) + 'px';
            drop.style.left = Math.max(8, rect.right - 186) + 'px';
            drop.style.right = 'auto';
            drop.classList.add('open');
            const close = (e) => {
                if (!drop.contains(e.target)) {
                    drop.classList.remove('open');
                    drop.style.position = '';
                    drop.style.top = '';
                    drop.style.left = '';
                    drop.style.right = '';
                    document.removeEventListener('click', close);
                }
            };
            setTimeout(() => document.addEventListener('click', close), 0);
        }
    },

    closeAllDropdowns() {
        document.querySelectorAll('.rc-dropdown.open').forEach(d => d.classList.remove('open'));
    },

    filtrar(f) {
        this._currentFilter = f;
        document.querySelectorAll('.rc-filter-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.filter === f);
        });
        this.renderLista();
    },

    // Búsqueda con debounce 200ms (antes re-renderizaba en cada tecla).
    buscarDebounced() {
        clearTimeout(this._busqTimer);
        this._busqTimer = setTimeout(() => this.renderLista(), 200);
    },

    buscar() {
        this.renderLista();
    },

    // Carga el reclamo COMPLETO desde el backend (contrato nuevo: GET
    // /api/reclamos/:id devuelve fotos e items; el listado ya no trae fotos).
    // Verifica res.ok y muestra el mensaje real del backend si falla.
    async _cargarReclamo(id) {
        const r = await apiJson(await authFetch('/api/reclamos/' + id));
        // El driver puede devolver items/fotos como texto JSON: normalizar.
        if (typeof r.items === 'string') { try { r.items = JSON.parse(r.items); } catch (e) { r.items = []; } }
        if (typeof r.fotos === 'string') { try { r.fotos = JSON.parse(r.fotos); } catch (e) { r.fotos = []; } }
        if (!Array.isArray(r.items)) r.items = [];
        if (!Array.isArray(r.fotos)) r.fotos = [];
        return r;
    },

    async showForm(id, opts) {
        opts = opts || {};
        this._editingId = id || null;
        let r = {};
        if (id) {
            // Siempre datos frescos del backend (evita datos stale del listado)
            try {
                r = await this._cargarReclamo(id);
            } catch (e) {
                App.toast('Error al cargar el reclamo: ' + e.message, 'error');
                this._editingId = null;
                return;
            }
        }
        this._reclamoForm = r;

        // Permisos reales (App.canCreate / App.canEdit resuelven admin)
        const canCreate = App.canCreate('reclamos');
        const canEdit = App.canEdit('reclamos');
        this._canCreate = canCreate;
        this._canEdit = canEdit;

        const container = document.getElementById('rc-form-container');
        container.style.display = 'block';
        const listEl = document.getElementById('rc-list-container');
        if (listEl) listEl.style.display = 'none';

        // Cargar responsables si no están
        if (this._responsables.length === 0) {
            try {
                this._responsables = await authFetch('/api/reclamos/responsables/lista').then(r => r.json());
            } catch(e) {}
        }

        const respLista = Array.isArray(this._responsables) ? this._responsables : [];
        const respOptions = respLista.map(resp => '<option value="' + escAttr(resp) + '"' + (r.responsable_falla === resp ? ' selected' : '') + '>' + escText(resp) + '</option>').join('')
            + (r.responsable_falla && !respLista.includes(r.responsable_falla)
                ? '<option value="' + escAttr(r.responsable_falla) + '" selected>' + escText(r.responsable_falla) + ' (legado)</option>' : '');
        const resolucionOptions = ['', 'Aceptada Fabricacion nueva', 'Aceptada Reproceso', 'Rechazada'].map(v =>
            '<option value="' + escAttr(v) + '"' + (r.resolucion === v ? ' selected' : '') + '>' + escText(v || 'Seleccionar...') + '</option>'
        ).join('');

        // Auto-cambiar estado a EN REVISION al editar si está PENDIENTE.
        // Solo con permiso de edición, y NO cuando se llega desde
        // "Volver a Pendiente" (opts.sinAutoEstado, ver cambiarEstado).
        if (id && r.estado === 'PENDIENTE' && canEdit && !opts.sinAutoEstado) {
            try {
                await apiJson(await authFetch('/api/reclamos/' + id + '/estado', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ estado: 'EN REVISION' })
                }));
                // Solo se muta el estado local si el backend confirmó el cambio
                r.estado = 'EN REVISION';
                const idx = this._data.findIndex(x => x.id === id);
                if (idx >= 0) this._data[idx].estado = 'EN REVISION';
            } catch (e) {
                App.toast('No se pudo iniciar la revisión: ' + e.message, 'error');
            }
        }


        // Pills de información no editable (en vez de inputs grises)
        const fechaIngreso = id ? this.fmtDate(r.fecha_ingreso) : this.fmtDate(new Date());
        const responsableIngreso = (id ? (r.responsable_ingreso || '') : (this._user().nombre || this._user().email || '')) || '-';
        const estadoForm = r.estado || 'PENDIENTE';

        container.innerHTML = `
            <div class="rc-form-card">
                <!-- Cabecera limpia: icono azul suave + título + ayuda + Cerrar -->
                <div class="rc-form-head">
                    <div class="rc-form-head-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg></div>
                    <div>
                        <h3>${id ? 'Editar devolución #' + escText(r.numero_reclamo || '') : 'Nueva devolución'}</h3>
                        <div class="rc-form-sub"><span class="rc-form-sub-a">Completa los datos del reclamo · </span>los campos con * son obligatorios</div>
                    </div>
                    <button type="button" onclick="App.modules.reclamos.hideForm()" class="btn btn-sm btn-outline rc-form-head-close">Cerrar</button>
                </div>

                <form onsubmit="App.modules.reclamos.guardar(event)">
                    <div class="rc-form-body">
                        <!-- Información no editable: pills informativas -->
                        <div class="rc-form-info-row">
                            <div class="rc-form-pill"><span class="rc-form-pill-k">Ingreso</span><span class="rc-form-pill-v">${escAttr(fechaIngreso)}</span></div>
                            <div class="rc-form-pill"><span class="rc-form-pill-k">Responsable</span><span class="rc-form-pill-v">${escAttr(responsableIngreso)}</span></div>
                            <div class="rc-form-pill">${this._formChipEstado(estadoForm)}</div>
                        </div>

                        ${id && canEdit ? this._renderWorkflowBar(r) : ''}

                        <!-- DATOS GENERALES -->
                        <div class="rc-form-sec">
                            <div class="rc-form-sec-title">Datos generales</div>
                            <div class="rc-form-grid2">
                                <div class="rc-form-fld">
                                    <label>N° Orden de Venta (OV) <span class="rc-form-req">*</span></label>
                                    <input type="text" id="rcOrden" value="${escAttr(r.numero_orden || '')}" required placeholder="Escribe el número y el cliente se llena solo" oninput="App.modules.reclamos._onOvInput()" ${!canCreate ? 'readonly' : ''} ${id ? '' : 'autofocus'}>
                                </div>
                                <div class="rc-form-fld">
                                    <label>Cliente <span style="color:#94a3b8;font-weight:400">(automático desde la OV)</span></label>
                                    <input type="text" id="rcCliente" value="${escAttr(r.cliente || '')}" required placeholder="Se llena solo al escribir la OV" ${!canCreate ? 'readonly' : ''}>
                                </div>
                            </div>
                        </div>

                        <!-- PRODUCTOS: tarjetas por producto (las pinta renderItems) -->
                        <div class="rc-form-sec">
                            <div class="rc-form-sec-title">Productos de la devolución</div>
                            <div id="rcItemsBody"></div>
                            <input type="hidden" id="rcItemsData" value='${escAttr(JSON.stringify(r.items || []))}'>
                            ${canCreate ? '<button type="button" class="rc-form-add-item" onclick="App.modules.reclamos.addItem()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Agregar producto</button>' : ''}
                            <div class="rc-form-totales">
                                <div class="rc-form-tot"><div class="rc-form-tot-k">Productos</div><div class="rc-form-tot-n" id="rcItemsCount">0</div></div>
                                <div class="rc-form-tot"><div class="rc-form-tot-k">Costo total</div><input type="text" id="rcCostoTotal" class="rc-form-tot-v" value="${escAttr(r.costo_total ? '$' + Number(r.costo_total).toLocaleString('es-CL') : '$0')}" readonly></div>
                            </div>
                        </div>

                        <!-- DETALLE DEL RECLAMO -->
                        <div class="rc-form-sec">
                            <div class="rc-form-sec-title">Detalle del reclamo</div>
                            <div class="rc-form-fld">
                                <textarea id="rcDetalle" rows="4" required placeholder="Describe el problema reportado por el cliente...">${escText(r.detalle_reclamo || '')}</textarea>
                            </div>
                        </div>

                        <!-- FOTOS -->
                        <div class="rc-form-sec">
                            <div class="rc-form-sec-title">Fotos adjuntas</div>
                            <input type="file" id="rcFotosInput" accept="image/*" multiple style="display:none" onchange="App.modules.reclamos.handleFotos(this)">
                            <div class="rc-form-drop" onclick="document.getElementById('rcFotosInput').click()">
                                <div class="rc-form-drop-t"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg> Agregar fotos del producto</div>
                                <div class="rc-form-drop-s">JPG o PNG · desde galería o cámara · máx. 10 fotos</div>
                            </div>
                            <div id="rcFotosPreview" class="rc-fotos-grid"></div>
                            <div class="rc-form-fotos-count" id="rcFotosCount">${(r.fotos || []).length} foto(s) adjunta(s)</div>
                            <input type="hidden" id="rcFotosData" value='${escAttr(JSON.stringify(r.fotos || []))}'>
                        </div>

                        <!-- ANÁLISIS Y RESOLUCIÓN -->
                        <div class="rc-form-sec" style="margin-bottom:0">
                            <div class="rc-form-sec-title">Análisis y resolución</div>
                            <div class="rc-form-grid3">
                                <div class="rc-form-fld">
                                    <label>Responsable de Falla</label>
                                    <select id="rcResponsableFalla" onchange="App.modules.reclamos.onResponsableChange()" ${!canEdit ? 'disabled' : ''}>
                                        <option value="">Seleccionar...</option>
                                        ${respOptions}
                                    </select>
                                </div>
                                <div class="rc-form-fld">
                                    <label>Área involucrada <span style="color:#94a3b8;font-weight:400">(opcional)</span></label>
                                    <select id="rcAreaFalla" onchange="App.modules.reclamos.onAreaChange()" ${!canEdit ? 'disabled' : ''}>
                                        <option value="">Seleccionar...</option>
                                    </select>
                                </div>
                                <div class="rc-form-fld">
                                    <label>Tipo de problema / causa</label>
                                    <select id="rcMotivo" ${!canEdit ? 'disabled' : ''}>
                                        <option value="">Seleccionar responsable primero...</option>
                                    </select>
                                </div>
                                <div class="rc-form-fld">
                                    <label>Resolución</label>
                                    <select id="rcResolucion" ${!canEdit ? 'disabled' : ''}>${resolucionOptions}</select>
                                </div>
                            </div>
                            <div class="rc-form-fld" style="margin-top:12px">
                                <label>Observación / Análisis Técnico</label>
                                <textarea id="rcObservacion" rows="4" placeholder="Análisis técnico del problema, respuesta al cliente, acciones correctivas..." ${!canEdit ? 'readonly' : ''}>${escText(r.observacion_analisis || '')}</textarea>
                            </div>
                        </div>
                    </div>

                    <!-- FOOTER -->
                    <div class="rc-form-foot">
                        <button type="button" onclick="App.modules.reclamos.hideForm()" class="btn btn-outline rc-form-foot-btn">Cancelar</button>
                        ${(canCreate || canEdit) ? '<button type="submit" class="btn btn-primary rc-form-foot-btn">' + (id ? 'Guardar cambios' : 'Guardar devolución') + '</button>' : ''}
                    </div>
                </form>
            </div>
        `;

        // Renderizar items existentes
        this.renderItems();
        // Con la OV se trae el CLIENTE solo y los ITEMS para elegir
        this._cargarItemsOv();

        // Renderizar fotos existentes
        let fotosInit = [];
        try { fotosInit = JSON.parse(document.getElementById('rcFotosData').value || '[]'); } catch(e) {}
        if (fotosInit.length > 0) {
            this.renderFotosPreview(fotosInit);
        }

        // (El clic fuera del buscador de códigos se registra UNA sola vez en
        // _bindGlobalListeners: antes se agregaba un listener por showForm.)

        // Cargar áreas/motivos si hay responsable seleccionado (3 niveles)
        if (r.responsable_falla) {
            await this.onResponsableChange();
            const areaSel = document.getElementById('rcAreaFalla');
            if (areaSel && r.area_involucrada) {
                if (![...areaSel.options].some(o => o.value === r.area_involucrada)) {
                    areaSel.innerHTML += '<option value="' + escAttr(r.area_involucrada) + '">' + escText(r.area_involucrada) + '</option>';
                }
                areaSel.value = r.area_involucrada;
                this.onAreaChange();
            }
            if (r.motivo) {
                const mSel = document.getElementById('rcMotivo');
                if (mSel && ![...mSel.options].some(o => o.value === r.motivo)) {
                    mSel.innerHTML += '<option value="' + escAttr(r.motivo) + '">' + escText(r.motivo) + '</option>';
                }
                if (mSel) mSel.value = r.motivo;
            }
        }

        // Scroll al formulario
        container.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    hideForm() {
        const container = document.getElementById('rc-form-container');
        if (container) {
            container.style.display = 'none';
            container.innerHTML = '';
        }
        const listEl = document.getElementById('rc-list-container');
        if (listEl) listEl.style.display = '';
        this._editingId = null;
        this._reclamoForm = null;
    },

    // ═══════════════════════════════════════════════════
    // FICHA "VER" — consulta visual en solo lectura
    // (mockup diseno-reclamos-ver-v1)
    // ═══════════════════════════════════════════════════

    // Nombre corto para la línea de tiempo: "Sergio Morales" → "S. Morales"
    _nombreCorto(nombre) {
        const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
        if (partes.length === 0) return '';
        if (partes.length === 1) return partes[0];
        return partes[0].charAt(0).toUpperCase() + '. ' + partes[partes.length - 1];
    },

    // Fecha corta para la línea de tiempo: dd-mm HH:mm
    fmtDateCorta(d) {
        const dt = this._parseFecha(d);
        if (!dt) return '';
        return String(dt.getDate()).padStart(2, '0') + '-' + String(dt.getMonth() + 1).padStart(2, '0')
            + ' ' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
    },

    // Medida de un item en formato "ancho×alto" (mm). Vacío si falta alguno.
    // Sin separador de miles: "3600×2500" (el punto decimal sería ambiguo).
    _medidaItem(it) {
        const ancho = Number(it && it.ancho) || 0;
        const alto = Number(it && it.alto) || 0;
        return (ancho && alto) ? (ancho + '×' + alto) : '';
    },

    // Tono del chip según la máquina de estados real (SOLO 3 estados):
    //   PENDIENTE → ámbar · EN REVISION → azul · FINALIZADO → verde.
    // Cualquier valor legado (ej. 'EN PROCESO') o desconocido → neutro (gris),
    // para no romper la ficha con datos antiguos.
    _tonoEstado(estado) {
        if (estado === 'FINALIZADO') return 'green';
        if (estado === 'EN REVISION') return 'blue';
        if (estado === 'PENDIENTE') return 'amber';
        return 'gray';
    },

    // Chip de estado de la cabecera de la ficha "Ver"
    _chipEstado(estado) {
        return '<span class="rc-ver-chip rc-ver-chip-' + this._tonoEstado(estado) + '"><span class="rc-ver-dot"></span>' + escText(estado || 'PENDIENTE') + '</span>';
    },

    // Chip de estado del formulario (mismo look; reutiliza los tonos rc-ver-chip-*)
    _formChipEstado(estado) {
        return '<span class="rc-form-chip rc-ver-chip-' + this._tonoEstado(estado) + '"><span class="rc-ver-dot"></span>' + escText(estado || 'PENDIENTE') + '</span>';
    },

    // Chip de resolución (verde si empieza por "Aceptada", rojo si "Rechazada")
    _chipResolucion(resolucion) {
        if (!resolucion) return '';
        const tono = resolucion === 'Rechazada' ? 'red' : (String(resolucion).indexOf('Aceptada') === 0 ? 'green' : 'purple');
        return '<span class="rc-ver-chip rc-ver-chip-' + tono + '"><span class="rc-ver-dot"></span>' + escText(resolucion) + '</span>';
    },

    // Abre la ficha "Ver": devolución completa en modo solo lectura.
    async verReclamo(id) {
        let r;
        try {
            r = await this._cargarReclamo(id);   // GET /:id con fotos e items
        } catch (e) {
            App.toast('Error al cargar el reclamo: ' + e.message, 'error');
            return;
        }
        this.cerrarVer();   // por si quedara una ficha abierta

        const overlay = document.createElement('div');
        overlay.id = 'rcVerOverlay';
        overlay.className = 'rc-ver-overlay';
        overlay.innerHTML = '<div class="rc-ver-modal" role="dialog" aria-modal="true">' + this._verHtml(r) + '</div>';
        document.body.appendChild(overlay);

        // Cierre por clic fuera de la ficha (sobre el fondo del overlay)
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) this.cerrarVer();
        });
        // Cierre con Escape (listener propio; se remueve al cerrar la ficha)
        const onKey = (e) => { if (e.key === 'Escape') this.cerrarVer(); };
        document.addEventListener('keydown', onKey);
        this._verCleanup = () => {
            document.removeEventListener('keydown', onKey);
            overlay.remove();
        };
    },

    cerrarVer() {
        if (this._verCleanup) {
            this._verCleanup();
            this._verCleanup = null;
        }
        this.cerrarZoomVer();
    },

    // Cierra la ficha "Ver" y abre el formulario de edición.
    editarDesdeVer(id) {
        this.cerrarVer();
        this.showForm(Number(id) || 0);
    },

    // Ampliación simple de una foto de la ficha (clic para cerrar).
    ampliarFotoVer(el) {
        const imgOrigen = el && el.querySelector ? el.querySelector('img') : null;
        const src = imgOrigen ? imgOrigen.getAttribute('src') : '';
        if (!src) return;
        this.cerrarZoomVer();
        const zoom = document.createElement('div');
        zoom.id = 'rcVerZoom';
        zoom.className = 'rc-ver-zoom';
        const img = document.createElement('img');
        img.alt = 'Foto adjunta';
        img.src = src;   // por propiedad: sin riesgo de inyección de HTML
        zoom.appendChild(img);
        zoom.addEventListener('click', () => this.cerrarZoomVer());
        document.body.appendChild(zoom);
    },

    cerrarZoomVer() {
        const zoom = document.getElementById('rcVerZoom');
        if (zoom) zoom.remove();
    },

    // HTML de la ficha "Ver" (estructura exacta del mockup, todo escapado).
    _verHtml(r) {
        const id = Number(r.id) || 0;
        const items = Array.isArray(r.items) ? r.items : [];
        const fotos = Array.isArray(r.fotos) ? r.fotos : [];
        const estado = r.estado || 'PENDIENTE';
        // Costo total: el del registro o el recalculado desde los items
        const totalItems = items.reduce((s, it) => s + (Number(it.valor_unitario) || 0) * (Number(it.cantidad) || 1), 0);
        const costoTotal = Number(r.costo_total) || totalItems;

        // ── Cabecera: icono ojo + título + subtítulo + chips ──
        let html = '<div class="rc-ver-head">'
            + '<div class="rc-ver-head-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></div>'
            + '<div><h3>Devolución #' + escText(r.numero_reclamo || id || '-') + '</h3>'
            + '<div class="rc-ver-sub"><span class="rc-ver-sub-fecha">Ingreso ' + this.fmtDate(r.fecha_ingreso) + ' · </span>' + escText(r.cliente || '-') + ' · ' + escText(r.numero_orden || '-') + '</div></div>'
            + '<div class="rc-ver-chips">' + this._chipEstado(estado) + this._chipResolucion(r.resolucion) + '</div>'
            + '</div>';

        html += '<div class="rc-ver-body">';

        // ── Flujo de atención: línea de tiempo de 3 pasos ──
        // Máquina de estados real: PENDIENTE → EN REVISION → FINALIZADO.
        // NO existe "En proceso": los datos legados con ese estado se muestran
        // (chip neutro) pero sin paso propio en la línea de tiempo.
        const pasos = [
            { t: 'Pendiente', fecha: r.fecha_ingreso, resp: r.responsable_ingreso, estado: 'PENDIENTE' },
            { t: 'En revisión', fecha: r.fecha_revision, resp: r.responsable_revision, estado: 'EN REVISION' },
            { t: 'Finalizado', fecha: r.fecha_fin, resp: r.responsable_fin, estado: 'FINALIZADO' }
        ];
        const tlHtml = pasos.map(p => {
            const cls = ['rc-ver-tl-step'];
            if (p.fecha) cls.push('rc-ver-done');                // etapa completada → verde
            if (p.estado === estado) cls.push('rc-ver-current');  // estado actual → azul + halo
            const detalle = (p.fecha ? this.fmtDateCorta(p.fecha) : '—')
                + (p.resp ? ' <span class="rc-ver-tl-p">· ' + escText(this._nombreCorto(p.resp)) + '</span>' : '');
            return '<div class="' + cls.join(' ') + '"><div class="rc-ver-node"></div>'
                + '<div class="rc-ver-tl-t">' + p.t + '</div>'
                + '<div class="rc-ver-tl-d">' + detalle + '</div></div>';
        }).join('');
        html += '<div class="rc-ver-sec"><div class="rc-ver-sec-title">Flujo de atención</div>'
            + '<div class="rc-ver-timeline">' + tlHtml + '</div></div>';

        // ── Datos generales (ficha clave-valor a 2 columnas) ──
        // Presentacion normalizada: los datos suelen venir en MAYUSCULAS
        // (como se escribieron). Se capitaliza SIN inventar acentos.
        const titulo = (s) => String(s || '').toLowerCase().split(' ').map(p => p ? p.charAt(0).toUpperCase() + p.slice(1) : p).join(' ');
        const frase = (s) => { const t = String(s || '').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
        const kv = (k, v, extraClass) => '<div class="rc-ver-kv"><div class="rc-ver-k">' + k + '</div>'
            + '<div class="rc-ver-v' + (extraClass ? ' ' + extraClass : '') + '">' + v + '</div></div>';
        html += '<div class="rc-ver-sec"><div class="rc-ver-sec-title">Datos generales</div>'
            + '<div class="rc-ver-kv-grid">'
            + kv('Cliente', escText(r.cliente ? titulo(r.cliente) : '-'))
            + kv('Orden de venta', escText(r.numero_orden || '-'))
            + kv('Ingresado por', escText(r.responsable_ingreso || '-'))
            + kv('Responsable de falla', escText(r.responsable_falla ? titulo(r.responsable_falla) : '-'))
            + kv('Motivo', escText(r.motivo ? frase(r.motivo) : '-'))
            + kv('Costo total', escText(this._fmtCLP(costoTotal)), 'rc-ver-v-num')
            + '</div></div>';

        // ── Productos de la devolución ──
        // Desktop: Ítem · Código · Descripción · Medida (ancho×alto mm) ·
        // Cantidad · Valor unit. · Total. Móvil: compacto a 2 líneas
        // ("1 · 658 · TEMP.6 MM" / "794×265 · Cant 8" | $58.968).
        let filas = '';
        let filasMov = '';
        items.forEach(it => {
            const cant = Number(it.cantidad) || 0;
            const vu = Number(it.valor_unitario) || 0;
            const tot = vu * cant;
            const medida = this._medidaItem(it) || '-';
            filas += '<tr>'
                + '<td class="rc-ver-num rc-ver-cod">' + escText(it.item || '-') + '</td>'
                + '<td class="rc-ver-cod">' + escText(it.codigo || '-') + '</td>'
                + '<td>' + escText(it.descripcion || '-') + '</td>'
                + '<td>' + escText(medida) + '</td>'
                + '<td class="rc-ver-num">' + this._num(cant) + '</td>'
                + '<td class="rc-ver-num">' + (vu ? escText(this._fmtCLP(vu)) : '-') + '</td>'
                + '<td class="rc-ver-num">' + (tot ? escText(this._fmtCLP(tot)) : '-') + '</td>'
                + '</tr>';
            filasMov += '<tr>'
                + '<td class="rc-ver-cod"><div>' + escText(it.item || '-') + ' · ' + escText(it.codigo || '-') + ' · ' + escText(it.descripcion || '-') + '</div>'
                + '<div class="rc-ver-mov-d">' + escText(medida) + ' · Cant ' + this._num(cant) + '</div></td>'
                + '<td class="rc-ver-num">' + (tot ? escText(this._fmtCLP(tot)) : '-') + '</td>'
                + '</tr>';
        });
        const tablaFull = '<table class="rc-ver-items rc-ver-items-full"><thead><tr>'
            + '<th class="rc-ver-num">Ítem</th><th>Código</th><th>Descripción</th><th>Medida</th><th class="rc-ver-num">Cantidad</th><th class="rc-ver-num">Valor unit.</th><th class="rc-ver-num">Total</th>'
            + '</tr></thead><tbody>'
            + (items.length ? filas : '<tr><td colspan="7" style="text-align:center;color:#94a3b8">Sin productos registrados</td></tr>')
            + '</tbody><tfoot><tr><td colspan="6" class="rc-ver-num">Total</td><td class="rc-ver-num">' + escText(this._fmtCLP(totalItems)) + '</td></tr></tfoot></table>';
        const tablaMov = '<table class="rc-ver-items rc-ver-items-mov"><tbody>'
            + (items.length ? filasMov : '<tr><td colspan="2" style="text-align:center;color:#94a3b8">Sin productos registrados</td></tr>')
            + '</tbody><tfoot><tr><td>Total</td><td class="rc-ver-num">' + escText(this._fmtCLP(totalItems)) + '</td></tr></tfoot></table>';
        html += '<div class="rc-ver-sec"><div class="rc-ver-sec-title">Productos de la devolución</div>' + tablaFull + tablaMov + '</div>';

        // ── Detalle del reclamo ──
        html += '<div class="rc-ver-sec"><div class="rc-ver-sec-title">Detalle del reclamo</div>'
            + '<div class="rc-ver-texto">' + escText(r.detalle_reclamo || 'Sin detalle registrado') + '</div></div>';

        // ── Fotos adjuntas (galería de 4 columnas) ──
        const fotosHtml = fotos.length > 0
            ? '<div class="rc-ver-fotos">' + fotos.map((f, i) =>
                '<div class="rc-ver-foto" onclick="App.modules.reclamos.ampliarFotoVer(this)" title="Click para ampliar">'
                + '<img src="' + escAttr(f) + '" alt="Foto ' + (i + 1) + '"></div>').join('') + '</div>'
            : '<div class="rc-ver-texto" style="color:#94a3b8">Sin fotos adjuntas</div>';
        html += '<div class="rc-ver-sec"><div class="rc-ver-sec-title">Fotos adjuntas (' + fotos.length + ')</div>' + fotosHtml + '</div>';

        // ── Análisis y resolución ──
        const icCheck = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>';
        const icX = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
        const icClock = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
        const resolucion = String(r.resolucion || '');
        let resBox;
        if (resolucion && estado === 'FINALIZADO') {
            // Aceptada* → verde con check · Rechazada → roja con ×
            const rechazada = resolucion === 'Rechazada';
            const sub = 'Definida el ' + this.fmtDateTime(r.fecha_fin) + (r.responsable_fin ? ' por ' + escText(r.responsable_fin) : '');
            resBox = '<div class="rc-ver-res' + (rechazada ? ' rc-ver-res-rechazada' : '') + '">'
                + '<div class="rc-ver-res-ic">' + (rechazada ? icX : icCheck) + '</div>'
                + '<div><div class="rc-ver-res-t">Resolución: ' + escText(resolucion) + '</div>'
                + '<div class="rc-ver-res-s">' + sub + '</div></div></div>';
        } else {
            // Sin resolución o reclamo aún no finalizado → caja neutra
            const sub = resolucion
                ? 'Resolución seleccionada: ' + escText(resolucion) + ' · pendiente de cierre del reclamo'
                : 'El reclamo aún no tiene resolución definida';
            resBox = '<div class="rc-ver-res rc-ver-res-pendiente">'
                + '<div class="rc-ver-res-ic">' + icClock + '</div>'
                + '<div><div class="rc-ver-res-t">Pendiente de resolución</div>'
                + '<div class="rc-ver-res-s">' + sub + '</div></div></div>';
        }
        html += '<div class="rc-ver-sec"><div class="rc-ver-sec-title">Análisis y resolución</div>'
            + '<div class="rc-ver-texto" style="margin-bottom:10px">' + escText(r.observacion_analisis || 'Sin análisis registrado') + '</div>'
            + resBox + '</div>';

        html += '</div>';   // fin .rc-ver-body

        // ── Footer: Cerrar / Editar ──
        html += '<div class="rc-ver-foot">'
            + '<button type="button" class="btn btn-outline" onclick="App.modules.reclamos.cerrarVer()">Cerrar</button>'
            + (App.canEdit('reclamos') ? '<button type="button" class="btn btn-primary" onclick="App.modules.reclamos.editarDesdeVer(' + id + ')">Editar</button>' : '')
            + '</div>';

        return html;
    },

    async onResponsableChange() {
        const resp = document.getElementById('rcResponsableFalla')?.value;
        const areaSel = document.getElementById('rcAreaFalla');
        const motivoSel = document.getElementById('rcMotivo');
        if (!motivoSel) return;

        if (!resp) {
            if (areaSel) areaSel.innerHTML = '<option value="">Seleccionar...</option>';
            motivoSel.innerHTML = '<option value="">Seleccionar responsable primero...</option>';
            return;
        }

        // Cache de motivos del responsable (trae también el área: 3 niveles)
        if (!this._motivosCache[resp]) {
            try {
                const data = await authFetch('/api/reclamos/motivos/' + encodeURIComponent(resp)).then(r => r.json());
                this._motivosCache[resp] = Array.isArray(data) ? data : [];
            } catch (e) { this._motivosCache[resp] = []; }
        }

        const filas = this._motivosCache[resp] || [];
        if (areaSel) {
            const areas = [...new Set(filas.map(f => f.area || '').filter(Boolean))].sort();
            const prev = areaSel.value;
            areaSel.innerHTML = '<option value="">(sin área)</option>'
                + areas.map(a => '<option value="' + escAttr(a) + '">' + escText(a) + '</option>').join('');
            if ([...areaSel.options].some(o => o.value === prev)) areaSel.value = prev;
        }
        this.onAreaChange();
    },

    onAreaChange() {
        const resp = document.getElementById('rcResponsableFalla')?.value;
        const area = document.getElementById('rcAreaFalla')?.value || '';
        const motivoSel = document.getElementById('rcMotivo');
        if (!motivoSel) return;
        const filas = (this._motivosCache && this._motivosCache[resp]) || [];
        // Con área elegida: sus causas. Sin área: todas (con el área al lado)
        const motivos = area ? filas.filter(f => (f.area || '') === area) : filas;
        motivoSel.innerHTML = '<option value="">Seleccionar causa...</option>'
            + motivos.map(m => '<option value="' + escAttr(m.motivo) + '">'
                + escText(m.motivo) + (!area && m.area ? ' · ' + escText(m.area) : '') + '</option>').join('');
    },

    handleFotos(input) {
        const files = input.files;
        if (!files || files.length === 0) return;

        const preview = document.getElementById('rcFotosPreview');
        const countEl = document.getElementById('rcFotosCount');
        const dataEl = document.getElementById('rcFotosData');
        let fotos = [];
        try { fotos = JSON.parse(dataEl.value || '[]'); } catch(e) {}

        Array.from(files).forEach(file => {
            const reader = new FileReader();
            reader.onload = (e) => {
                fotos.push(e.target.result);
                dataEl.value = JSON.stringify(fotos);
                countEl.textContent = fotos.length + ' foto(s) adjunta(s)';
                this.renderFotosPreview(fotos);
            };
            reader.readAsDataURL(file);
        });
    },

    renderFotosPreview(fotos) {
        const preview = document.getElementById('rcFotosPreview');
        if (!preview) return;
        preview.innerHTML = fotos.map((f, i) =>
            '<div style="position:relative;display:inline-block">'
            + '<img src="' + escAttr(f) + '" class="rc-foto-thumb" onclick="App.modules.reclamos.verFoto(' + i + ')" title="Click para ver">'
            + '<button type="button" onclick="event.stopPropagation();App.modules.reclamos.removeFoto(' + i + ')" style="position:absolute;top:-4px;right:-4px;width:18px;height:18px;border-radius:50%;background:#ef4444;color:white;border:2px solid white;font-size:10px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,0.3)" title="Eliminar foto">&times;</button>'
            + '</div>'
        ).join('');
    },

    verFoto(idx) {
        let fotos = [];
        try { fotos = JSON.parse(document.getElementById('rcFotosData').value || '[]'); } catch(e) {}
        const src = fotos[idx];
        if (!src) return;
        App.showModal(
            '<div style="text-align:center"><img src="' + escAttr(src) + '" style="max-width:100%;max-height:70vh;border-radius:8px"></div>',
            { title: 'Foto ' + (idx + 1) + ' de ' + fotos.length }
        );
    },

    removeFoto(idx) {
        const dataEl = document.getElementById('rcFotosData');
        const countEl = document.getElementById('rcFotosCount');
        let fotos = [];
        try { fotos = JSON.parse(dataEl.value || '[]'); } catch(e) {}
        fotos.splice(idx, 1);
        dataEl.value = JSON.stringify(fotos);
        countEl.textContent = fotos.length + ' foto(s) adjunta(s)';
        this.renderFotosPreview(fotos);
    },

    // ═══════════════════════════════════════════════════
    // ITEMS DINAMICOS
    // ═══════════════════════════════════════════════════
    _lookupTimers: {},

    _itemDefaults() {
        return { item: '', codigo: '', descripcion: '', cantidad: 1, ancho: 0, alto: 0, espesor: 0, m2: 0, kg: 0, valor_unitario: 0 };
    },

    _getItems() {
        try { return JSON.parse(document.getElementById('rcItemsData').value || '[]'); } catch(e) { return []; }
    },

    _setItems(items) {
        const el = document.getElementById('rcItemsData');
        if (el) el.value = JSON.stringify(items);
    },

    // ── Captura rápida: la OV trae CLIENTE e ITEMS; solo se capta cantidad ──
    _ovItems: null,
    _ovTimer: null,
    _clienteAuto: '',

    _onOvInput() {
        clearTimeout(this._ovTimer);
        this._ovTimer = setTimeout(() => this._cargarItemsOv(), 350);
    },

    async _cargarItemsOv() {
        const ov = (document.getElementById('rcOrden')?.value || '').trim();
        this._ovItems = [];
        if (ov) {
            try {
                const data = await authFetch('/api/reclamos/ov/' + encodeURIComponent(ov) + '/items').then(r => r.json());
                this._ovItems = (data && Array.isArray(data.items)) ? data.items : [];
                // Cliente automático desde la OV (si el usuario no escribió otro)
                const cli = (data && data.cliente) || '';
                const cliEl = document.getElementById('rcCliente');
                if (cli && cliEl && (!cliEl.value || cliEl.value === this._clienteAuto)) {
                    cliEl.value = cli;
                    this._clienteAuto = cli;
                }
            } catch (e) { this._ovItems = []; }
        }
        this.renderItems();
    },

    // Elige el ítem de la OV: llena TODO (código, medidas, kg, valor)
    _onItemSel(i, itemNum) {
        const items = this._getItems();
        const it = items[i];
        if (!it) return;
        const o = (this._ovItems || []).find(x => String(x.item) === String(itemNum));
        if (o) {
            it.item = String(o.item);
            it.codigo = o.codigo || '';
            it.descripcion = o.descripcion || '';
            it.ancho = Number(o.ancho) || 0;
            it.alto = Number(o.alto) || 0;
            it.valor_unitario = Number(o.valor_unitario) || 0;
        } else {
            it.item = String(itemNum || '');
        }
        this._setItems(items);
        this.renderItems();
        this._calcItemAuto(i);
    },

    // Recalcula M²/Kg/costo del ítem SOLO con la cantidad (datos de la OV)
    _calcItemAuto(i) {
        const items = this._getItems();
        const it = items[i];
        if (!it) return;
        const cant = this._parse(document.getElementById('rcCantidad_' + i)?.value) || 1;
        it.cantidad = cant;
        const o = (this._ovItems || []).find(x => String(x.item) === String(it.item));
        if (o) {
            const n = Number(o.cantidad) || 1;
            const kgUn = (Number(o.kilos) || 0) / n;
            const m2Un = (Number(o.m2) || ((Number(o.ancho) || 0) * (Number(o.alto) || 0) / 1e6)) / n;
            it.m2 = Math.round(m2Un * cant * 10000) / 10000;
            it.kg = Math.round(kgUn * cant * 100) / 100;
        }
        this._setItems(items);
        const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
        set('rcM2_' + i, it.m2 || '');
        set('rcKg_' + i, it.kg || '');
        const costo = (it.valor_unitario || 0) * cant;
        set('rcCostoTotal_' + i, costo ? this._fmtCLP(costo) : '');
        const costoInput = document.getElementById('rcCostoTotal');
        if (costoInput && !costoInput._userEdited) {
            const total = items.reduce((s, x) => s + (x.valor_unitario || 0) * (x.cantidad || 1), 0);
            costoInput.value = total > 0 ? this._fmtCLP(total) : '';
        }
    },

    _fmt(n) {
        if (!n && n !== 0) return '';
        return Number(n).toLocaleString('es-CL');
    },

    _parse(s) {
        if (!s) return 0;
        return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0;
    },

    _fmtCLP(n) {
        if (!n && n !== 0) return '';
        return '$' + Number(n).toLocaleString('es-CL');
    },

    addItem() {
        const items = this._getItems();
        items.push(this._itemDefaults());
        this._setItems(items);
        this.renderItems();
    },

    removeItem(idx) {
        const items = this._getItems();
        items.splice(idx, 1);
        this._setItems(items);
        this.renderItems();
    },

    _syncItemFromRow(idx) {
        const items = this._getItems();
        if (!items[idx]) return;
        const get = (id) => document.getElementById(id)?.value || '';
        items[idx].item = get('rcItem_' + idx);
        items[idx].codigo = get('rcCodigo_' + idx);
        items[idx].descripcion = get('rcDesc_' + idx);
        items[idx].cantidad = this._parse(get('rcCantidad_' + idx)) || 1;
        items[idx].ancho = this._parse(get('rcAncho_' + idx));
        items[idx].alto = this._parse(get('rcAlto_' + idx));
        items[idx].espesor = this._parse(get('rcEspesor_' + idx));
        items[idx].m2 = this._parse(get('rcM2_' + idx));
        items[idx].kg = this._parse(get('rcKg_' + idx));
        items[idx].valor_unitario = this._parse(get('rcValor_' + idx));
        this._setItems(items);
    },

    _calcItem(idx) {
        const items = this._getItems();
        const it = items[idx];
        if (!it) return;
        const ancho = this._parse(document.getElementById('rcAncho_' + idx)?.value);
        const alto = this._parse(document.getElementById('rcAlto_' + idx)?.value);
        const espesor = this._parse(document.getElementById('rcEspesor_' + idx)?.value);
        const cantidad = this._parse(document.getElementById('rcCantidad_' + idx)?.value) || 1;
        it.ancho = ancho;
        it.alto = alto;
        it.espesor = espesor;
        it.cantidad = cantidad;
        const m2Unit = ancho && alto ? parseFloat(((ancho * alto) / 1000000).toFixed(4)) : 0;
        const kgUnit = m2Unit && espesor ? parseFloat((m2Unit * espesor * 2.5).toFixed(2)) : 0;
        it.m2 = parseFloat((m2Unit * cantidad).toFixed(4));
        it.kg = parseFloat((kgUnit * cantidad).toFixed(2));
        this._setItems(items);
        const m2El = document.getElementById('rcM2_' + idx);
        const kgEl = document.getElementById('rcKg_' + idx);
        const ctEl = document.getElementById('rcCostoTotal_' + idx);
        if (m2El) m2El.value = it.m2 || '';
        if (kgEl) kgEl.value = it.kg || '';
        // Cordon de seguridad: el vidrio va entre 2 y 40 kg por m2 (1 mm de
        // espesor = 2,5 kg/m2). Fuera de ese rango lo mas probable es un error
        // de unidades al digitar (mm/cm/m). Si el item corresponde a una OV,
        // el sistema igual recalcula kg y m2 desde la orden al guardar.
        const ratio = it.m2 > 0 && it.kg > 0 ? it.kg / it.m2 : 0;
        const raro = ratio > 0 && (ratio < 2 || ratio > 40);
        const aviso = raro ? 'Revisa las unidades: el vidrio va entre 2 y 40 kg por m² (medidas en mm y espesor en mm)' : '';
        if (m2El) { m2El.style.borderColor = raro ? '#dc2626' : ''; m2El.title = aviso; }
        if (kgEl) { kgEl.style.borderColor = raro ? '#dc2626' : ''; kgEl.title = aviso; }
        if (ctEl) {
            const total = (it.valor_unitario || 0) * cantidad;
            ctEl.value = total ? this._fmtCLP(total) : '';
        }
    },

    _onCodigoInput(idx) {
        clearTimeout(this._lookupTimers[idx]);
        this._lookupTimers[idx] = setTimeout(() => this._lookupCodigo(idx), 400);
    },

    // Búsqueda de códigos contra /api/reclamos/codigos (el endpoint de ESTE
    // módulo, antes se mezclaba con /api/produccion/codigos). Se pasa ?search=
    // para que el backend pueda limitar los resultados. Caché POR búsqueda: la
    // clave es el término buscado (una consulta no envenena a las demás).
    async _buscarCodigos(query) {
        const key = (query || '').trim().toLowerCase();
        if (this._codBusqCache[key]) return this._codBusqCache[key];
        try {
            const data = await apiJson(await authFetch('/api/reclamos/codigos?search=' + encodeURIComponent(key)));
            const lista = Array.isArray(data) ? data : [];
            this._codBusqCache[key] = lista;
            return lista;
        } catch (e) {
            return [];
        }
    },

    async _lookupCodigo(idx) {
        const input = document.getElementById('rcCodigo_' + idx);
        const codigo = input?.value?.trim();
        if (!codigo || codigo.length < 1) return;

        try {
            const lista = await this._buscarCodigos(codigo);
            const match = lista.find(c => (c.codigo || '').toLowerCase() === codigo.toLowerCase());
            if (match) {
                const descEl = document.getElementById('rcDesc_' + idx);
                if (descEl && !descEl.value) descEl.value = match.descripcion || '';
                const items = this._getItems();
                if (items[idx]) {
                    items[idx].descripcion = match.descripcion || '';
                    this._setItems(items);
                }
            }
        } catch(e) {}
    },

    // ═══════════════════════════════════════════════════
    // DROPDOWN BÚSQUEDA DE CÓDIGO
    // ═══════════════════════════════════════════════════
    _openCodigoSearch(idx) {
        this._closeCodigoSearch();
        const input = document.getElementById('rcCodigo_' + idx);
        if (!input) return;
        const rect = input.getBoundingClientRect();
        const w = Math.max(rect.width, 280);

        let drop = document.getElementById('rcCodigoGlobalDrop');
        if (!drop) {
            drop = document.createElement('div');
            drop.id = 'rcCodigoGlobalDrop';
            drop.className = 'rc-codigo-drop';
            document.body.appendChild(drop);
        }
        drop.style.width = w + 'px';
        drop.style.left = rect.left + 'px';
        drop.style.top = (rect.bottom + 2) + 'px';
        drop.innerHTML = '<input type="text" placeholder="🔍 Buscar código o descripción..." oninput="App.modules.reclamos._searchCodigo(this.value,' + idx + ')">'
            + '<div id="rcCodigoResults_' + idx + '" style="max-height:180px;overflow-y:auto"></div>';
        drop.classList.add('show');
        this._codigoSearchIdx = idx;
        const searchInput = drop.querySelector('input');
        setTimeout(() => searchInput.focus(), 50);
        this._searchCodigo('', idx);
    },

    _closeCodigoSearch() {
        const drop = document.getElementById('rcCodigoGlobalDrop');
        if (drop) drop.classList.remove('show');
    },

    async _searchCodigo(query, idx) {
        const resultsEl = document.getElementById('rcCodigoResults_' + idx);
        if (!resultsEl) return;

        const q = (query || '').toLowerCase().trim();
        // Fuente única: /api/reclamos/codigos con ?search= (caché por búsqueda)
        let results = await this._buscarCodigos(q);
        // Filtro local de respaldo por si el backend aún no aplica ?search=
        if (q) {
            results = results.filter(c =>
                (c.codigo || '').toLowerCase().includes(q) ||
                (c.descripcion || '').toLowerCase().includes(q) ||
                (c.grupo || '').toLowerCase().includes(q)
            );
        }
        results = results.slice(0, 50);

        if (results.length === 0) {
            resultsEl.innerHTML = '<div style="padding:12px;text-align:center;color:#94a3b8;font-size:11px">Sin resultados</div>';
            return;
        }

        // Literal JS dentro del onclick → escJs; texto visible → escText
        resultsEl.innerHTML = results.map(c =>
            '<div class="rc-codigo-item" role="option" onclick="App.modules.reclamos._selectCodigo(' + idx + ',\'' + escJs(c.codigo || '') + '\',\'' + escJs(c.descripcion || '') + '\')">'
            + '<span class="rc-cod">' + escText(c.codigo || '') + '</span>'
            + '<span class="rc-desc">' + escText(c.descripcion || '') + '</span>'
            + (c.grupo ? '<span class="rc-grp">' + escText(c.grupo) + '</span>' : '')
            + '</div>'
        ).join('');
    },

    _selectCodigo(idx, codigo, descripcion) {
        const codEl = document.getElementById('rcCodigo_' + idx);
        const descEl = document.getElementById('rcDesc_' + idx);
        if (codEl) codEl.value = codigo;
        if (descEl) descEl.value = descripcion;
        const items = this._getItems();
        if (items[idx]) {
            items[idx].codigo = codigo;
            items[idx].descripcion = descripcion;
            this._setItems(items);
        }
        this._closeCodigoSearch();
    },

    _onValorBlur(idx) {
        const input = document.getElementById('rcValor_' + idx);
        if (!input) return;
        const raw = this._parse(input.value);
        const items = this._getItems();
        if (items[idx]) {
            items[idx].valor_unitario = raw;
            this._setItems(items);
        }
        input.value = raw ? this._fmtCLP(raw) : '';
        const ctEl = document.getElementById('rcCostoTotal_' + idx);
        if (ctEl) {
            const total = raw * (items[idx]?.cantidad || 1);
            ctEl.value = total ? this._fmtCLP(total) : '';
        }
    },

    _onValorInput(idx) {
        const input = document.getElementById('rcValor_' + idx);
        if (!input) return;
        const items = this._getItems();
        if (items[idx]) {
            items[idx].valor_unitario = this._parse(input.value);
            this._setItems(items);
        }
    },

    _onDimBlur(idx) {
        const items = this._getItems();
        const it = items[idx];
        if (!it) return;
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ? this._fmt(v) : ''; };
        setVal('rcAncho_' + idx, it.ancho);
        setVal('rcAlto_' + idx, it.alto);
        setVal('rcM2_' + idx, it.m2 || '');
        setVal('rcKg_' + idx, it.kg || '');
        const ctEl = document.getElementById('rcCostoTotal_' + idx);
        if (ctEl) {
            const total = (it.valor_unitario || 0) * (it.cantidad || 1);
            ctEl.value = total ? this._fmtCLP(total) : '';
        }
    },

    // Pinta los productos como TARJETAS (mockup diseno-reclamos-form-v1),
    // reemplazando la tabla de 13 columnas. Se conservan EXACTAMENTE los IDs
    // y handlers por fila (rcItem_/rcCodigo_/rcDesc_/rcCantidad_/rcAncho_/
    // rcAlto_/rcEspesor_/rcM2_/rcKg_/rcValor_/rcCostoTotal_), de modo que
    // _getItems/_syncItemFromRow/_calcItem/etc. siguen funcionando sin cambios.
    renderItems() {
        const cont = document.getElementById('rcItemsBody');
        if (!cont) return;
        const items = this._getItems();

        const canCreate = this._canCreate !== false;
        const roInp = canCreate ? '' : 'readonly';

        if (items.length === 0) {
            cont.innerHTML = '<div class="rc-form-items-vacio">Sin productos todavía · usa "+ Agregar producto" para comenzar.</div>';
        } else {
            // Campo editable normal
            const fld = (label, inner, span) => '<div class="rc-form-fld' + (span ? ' rc-form-span2' : '') + '"><label>' + label + '</label>' + inner + '</div>';
            // Caja "auto": valor derivado con input readonly (conserva su id)
            const calc = (label, inner) => '<div class="rc-form-fld"><label>' + label + '</label><div class="rc-form-calc"><span class="rc-form-calc-sub">auto</span>' + inner + '</div></div>';

            cont.innerHTML = items.map((it, i) => {
                const ovs = this._ovItems || [];
                if (ovs.length) return this._itemCardRapida(it, i, ovs);
                const v = (x) => (x || x === 0) ? x : '';
                const onCalc = 'App.modules.reclamos._calcItem(' + i + ')';
                const onSync = 'App.modules.reclamos._syncItemFromRow(' + i + ')';
                const onValorIn = 'App.modules.reclamos._onValorInput(' + i + ')';
                const onValorBl = 'App.modules.reclamos._onValorBlur(' + i + ')';
                const onDimBl = 'App.modules.reclamos._onDimBlur(' + i + ')';
                const costoTotal = (it.valor_unitario || 0) * (it.cantidad || 1);
                return '<div class="rc-form-item-card">'
                    + '<div class="rc-form-item-head">'
                    + '<div class="rc-form-item-num">' + (i + 1) + '</div>'
                    + '<div class="rc-form-item-title">Producto ' + (i + 1) + '</div>'
                    + '<div class="rc-form-item-ref"><span>Ítem</span><input id="rcItem_' + i + '" value="' + escAttr(v(it.item)) + '" placeholder="#" oninput="' + onSync + '" ' + roInp + '></div>'
                    + (canCreate ? '<button type="button" class="rc-form-item-del" onclick="App.modules.reclamos.removeItem(' + i + ')" title="Quitar producto"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Quitar</button>' : '')
                    + '</div>'
                    + '<div class="rc-form-item-grid">'
                    + fld('Código', '<input id="rcCodigo_' + i + '" value="' + escAttr(v(it.codigo)) + '" style="cursor:pointer" placeholder="Código SAP" readonly onclick="App.modules.reclamos._openCodigoSearch(' + i + ')">')
                    + fld('Descripción', '<input id="rcDesc_' + i + '" value="' + escAttr(v(it.descripcion)) + '" placeholder="Descripción" readonly>', true)
                    + fld('Cantidad', '<input id="rcCantidad_' + i + '" type="text" inputmode="numeric" value="' + escAttr(v(it.cantidad || 1)) + '" placeholder="1" oninput="' + onCalc + '" ' + roInp + '>')
                    + fld('Ancho (mm)', '<input id="rcAncho_' + i + '" type="text" inputmode="numeric" value="' + escAttr(v(this._fmt(it.ancho))) + '" placeholder="0" oninput="' + onCalc + '" onblur="' + onDimBl + '" ' + roInp + '>')
                    + fld('Alto (mm)', '<input id="rcAlto_' + i + '" type="text" inputmode="numeric" value="' + escAttr(v(this._fmt(it.alto))) + '" placeholder="0" oninput="' + onCalc + '" onblur="' + onDimBl + '" ' + roInp + '>')
                    + fld('Espesor (mm)', '<input id="rcEspesor_' + i + '" type="text" inputmode="decimal" value="' + escAttr(v(it.espesor || '')) + '" placeholder="0" oninput="' + onCalc + '" onblur="' + onDimBl + '" ' + roInp + '>')
                    + calc('M²', '<input id="rcM2_' + i + '" type="text" value="' + escAttr(v(it.m2 || '')) + '" readonly>')
                    + calc('Kg', '<input id="rcKg_' + i + '" type="text" value="' + escAttr(v(it.kg || '')) + '" readonly>')
                    + fld('Valor unitario', '<input id="rcValor_' + i + '" type="text" inputmode="numeric" value="' + escAttr(v(it.valor_unitario ? this._fmtCLP(it.valor_unitario) : '')) + '" placeholder="$0" oninput="' + onValorIn + '" onblur="' + onValorBl + '" ' + roInp + '>')
                    + calc('Costo total', '<input id="rcCostoTotal_' + i + '" type="text" value="' + escAttr(v(costoTotal ? this._fmtCLP(costoTotal) : '')) + '" readonly>')
                    + '</div></div>';
            }).join('');
        }

        // Barra de totales: "Productos: N" + "Costo total: $X" (formato es-CL).
        // El costo sigue viviendo en #rcCostoTotal (lo lee guardar()).
        const countEl = document.getElementById('rcItemsCount');
        if (countEl) countEl.textContent = String(items.length);
        const costoInput = document.getElementById('rcCostoTotal');
        if (costoInput && !costoInput._userEdited) {
            const totalItems = items.reduce((sum, it) => sum + (it.valor_unitario || 0) * (it.cantidad || 1), 0);
            costoInput.value = totalItems > 0 ? this._fmtCLP(totalItems) : '';
        }
    },

    // Tarjeta de CAPTURA RÁPIDA: el ítem elegido de la OV trae todo (código,
    // descripción, medidas, kg, valor); lo único editable es la cantidad
    // devuelta. Si la OV no existe en el sistema se usa la tarjeta manual.
    _itemCardRapida(it, i, ovs) {
        const canCreate = this._canCreate !== false;
        const roInp = canCreate ? '' : 'readonly';
        const o = ovs.find(x => String(x.item) === String(it.item));
        const n = o ? (Number(o.cantidad) || 1) : 1;
        const kgUn = o ? (Number(o.kilos) || 0) / n : 0;
        const m2Un = o ? (Number(o.m2) || ((Number(o.ancho) || 0) * (Number(o.alto) || 0) / 1e6)) / n : 0;
        const costo = (it.valor_unitario || 0) * (it.cantidad || 1);
        const opts = '<option value="">Seleccionar ítem de la OV...</option>' + ovs.map(o2 =>
            '<option value="' + escAttr(String(o2.item)) + '"' + (String(it.item) === String(o2.item) ? ' selected' : '') + '>'
            + 'Ítem ' + escAttr(String(o2.item)) + ' · ' + escAttr(o2.codigo || '')
            + (o2.descripcion ? ' — ' + escAttr(String(o2.descripcion).slice(0, 42)) : '') + '</option>').join('');
        const info = (k, v2) => '<div><div style="font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#8494a8;margin-bottom:2px">' + k + '</div>'
            + '<div style="font-size:12.5px;font-weight:600;color:#0f172a">' + v2 + '</div></div>';
        return '<div class="rc-form-item-card">'
            + '<div class="rc-form-item-head">'
            + '<div class="rc-form-item-num">' + (i + 1) + '</div>'
            + '<div class="rc-form-item-title">Producto ' + (i + 1) + '</div>'
            + (canCreate ? '<button type="button" class="rc-form-item-del" onclick="App.modules.reclamos.removeItem(' + i + ')" title="Quitar producto"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Quitar</button>' : '')
            + '</div>'
            + '<div class="rc-form-fld"><label>Ítem de la OV <span class="rc-form-req">*</span></label>'
            + '<select id="rcItemSel_' + i + '" onchange="App.modules.reclamos._onItemSel(' + i + ', this.value)" ' + (canCreate ? '' : 'disabled') + '>' + opts + '</select></div>'
            + (o ? '<div class="rc-form-item-grid" style="margin-top:10px">'
                + info('Código SAP', escText(o.codigo || '—'))
                + info('Descripción', escText(o.descripcion || '—'))
                + info('Medidas', escText(this._fmt(o.ancho) + ' × ' + this._fmt(o.alto) + ' mm'))
                + info('Valor unitario', escText(o.valor_unitario ? this._fmtCLP(o.valor_unitario) : 's/precio'))
                + '</div>'
                : (it.item ? '<div style="font-size:11px;color:#b45309;margin-top:8px">El ítem no se encontró en la OV: revisa el número.</div>' : ''))
            + '<div class="rc-form-item-grid" style="margin-top:10px">'
            + '<div class="rc-form-fld"><label>Cantidad devuelta <span class="rc-form-req">*</span></label><input id="rcCantidad_' + i + '" type="text" inputmode="numeric" value="' + escAttr(it.cantidad || 1) + '" placeholder="1" oninput="App.modules.reclamos._calcItemAuto(' + i + ')" ' + roInp + '></div>'
            + '<div class="rc-form-fld"><label>M²</label><div class="rc-form-calc"><span class="rc-form-calc-sub">auto</span><input id="rcM2_' + i + '" value="' + escAttr(it.m2 || '') + '" readonly></div></div>'
            + '<div class="rc-form-fld"><label>Kg</label><div class="rc-form-calc"><span class="rc-form-calc-sub">auto</span><input id="rcKg_' + i + '" value="' + escAttr(it.kg || '') + '" readonly></div></div>'
            + '<div class="rc-form-fld"><label>Costo total</label><div class="rc-form-calc"><span class="rc-form-calc-sub">auto</span><input id="rcCostoTotal_' + i + '" value="' + escAttr(costo ? this._fmtCLP(costo) : '') + '" readonly></div></div>'
            + '</div>'
            + '<div style="font-size:10px;color:#94a3b8;margin-top:8px">Por unidad: ' + escText(this._fmt(kgUn)) + ' kg · ' + escText(m2Un.toFixed(2)) + ' m² — todo lo demás viene de la orden; solo captura la cantidad devuelta.</div>'
            + '</div>';
    },

    // Validación de items SEGÚN EL MODO. En captura rápida (ítem elegido de la
    // OV) el código, medidas y valor vienen de la orden y el espesor ni siquiera
    // viaja en ella: solo se exige el ítem y la cantidad. En modo manual se
    // exigen los datos que se capturan a mano. Espesor y V. Unitario nunca son
    // obligatorios (hay productos sin espesor informado y sin precio SAP).
    _validarItems(items) {
        const errores = [];
        const modoRapido = (this._ovItems || []).length > 0;
        if (items.length === 0) errores.push('Al menos 1 Item');
        items.forEach((it, i) => {
            const et = 'Item ' + (i + 1);
            if (!it.cantidad || it.cantidad <= 0) errores.push(et + ': Cantidad');
            if (modoRapido) {
                if (!String(it.item || '').trim()) errores.push(et + ': elegir Ítem de la OV');
                return;
            }
            if (!it.codigo || !it.codigo.trim()) errores.push(et + ': Código');
            if (!it.descripcion || !it.descripcion.trim()) errores.push(et + ': Descripción');
            if (!it.ancho || it.ancho <= 0) errores.push(et + ': Ancho');
            if (!it.alto || it.alto <= 0) errores.push(et + ': Alto');
        });
        return errores;
    },

    async guardar(e) {
        e.preventDefault();
        if (this._ocupado) return;   // anti doble-submit
        let fotos = [];
        try { fotos = JSON.parse(document.getElementById('rcFotosData').value || '[]'); } catch(e) {}

        // Sincronizar todos los items desde la tabla
        const items = this._getItems();

        // Validar campos obligatorios solo al crear
        if (!this._editingId) {
            const cliente = document.getElementById('rcCliente').value.trim();
            const ov = document.getElementById('rcOrden').value.trim();
            const detalle = document.getElementById('rcDetalle').value.trim();
            const errores = [];
            if (!cliente) errores.push('Cliente');
            if (!ov) errores.push('N° Orden de Venta');
            if (!detalle) errores.push('Detalle del Reclamo');
            errores.push(...this._validarItems(items));
            if (errores.length > 0) {
                App.toast('Campos obligatorios: ' + errores.join(', '), 'error');
                return;
            }
        }

        // Contrato nuevo: PUT /api/reclamos/:id ya NO acepta estado/resolucion;
        // la resolución viaja con el cambio de estado (PUT /:id/estado).
        const data = {
            cliente: document.getElementById('rcCliente').value,
            numero_orden: document.getElementById('rcOrden').value,
            items: items,
            descripcion: items.map(it => it.descripcion).filter(Boolean).join(', '),
            detalle_reclamo: document.getElementById('rcDetalle').value,
            fotos: fotos,
            responsable_falla: document.getElementById('rcResponsableFalla').value,
            area_involucrada: document.getElementById('rcAreaFalla') ? document.getElementById('rcAreaFalla').value : '',
            motivo: document.getElementById('rcMotivo').value,
            observacion_analisis: document.getElementById('rcObservacion').value,
            costo_total: (() => { const v = (document.getElementById('rcCostoTotal').value || '').replace(/\./g,'').replace(',','.').replace(/[^0-9.]/g,''); return parseFloat(v) || 0; })()
        };
        const resolucion = document.getElementById('rcResolucion').value;
        const esEdicion = !!this._editingId;

        this._ocupado = true;
        try {
            // 1) Guardar datos con verificación de respuesta: los 400 del backend
            //    (items inválidos, límites de texto) se muestran tal cual y NO se
            //    avanza ni se muta el estado local.
            try {
                if (esEdicion) {
                    await apiJson(await authFetch('/api/reclamos/' + this._editingId, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(data)
                    }));
                } else {
                    await apiJson(await authFetch('/api/reclamos', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(data)
                    }));
                }
            } catch (err) {
                App.toast('Error: ' + err.message, 'error');
                return;
            }

            // 2) Resolución → se aplica con el cambio de estado (auto-finalizar).
            //    El backend valida las transiciones (400/409): se muestra su mensaje.
            if (esEdicion && resolucion) {
                const estadoActual = (this._reclamoForm && this._reclamoForm.estado) || 'PENDIENTE';
                const resolAnterior = (this._reclamoForm && this._reclamoForm.resolucion) || '';
                if (estadoActual !== 'FINALIZADO' || resolucion !== resolAnterior) {
                    try {
                        await apiJson(await authFetch('/api/reclamos/' + this._editingId + '/estado', {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                estado: 'FINALIZADO',
                                resolucion: resolucion,
                                responsable_falla: data.responsable_falla,
                                motivo: data.motivo,
                                observacion_analisis: data.observacion_analisis
                            })
                        }));
                    } catch (err) {
                        App.toast('Reclamo guardado, pero no se pudo aplicar la resolución: ' + err.message, 'error');
                    }
                }
            }

            App.toast(esEdicion ? 'Reclamo actualizado' : 'Reclamo registrado');
            this.hideForm();
            await this.cargarDatos();
        } finally {
            this._ocupado = false;
        }
    },

    async eliminar(id) {
        if (this._ocupado) return;
        const r = this._data.find(x => x.id === id);
        const folio = r && r.numero_reclamo ? ' <strong>#' + escText(r.numero_reclamo) + '</strong>' : '';
        // App.confirm (modal del sistema) en vez de confirm() nativo
        const ok = await App.confirm('¿Eliminar el reclamo' + folio + '?<br>Esta acción no se puede deshacer.');
        if (!ok) return;
        this._ocupado = true;
        try {
            await apiJson(await authFetch('/api/reclamos/' + id, { method: 'DELETE' }));
            App.toast('Reclamo eliminado');
            await this.cargarDatos();
        } catch(e) {
            // Mensaje real del backend: no se muestra éxito si la API falló
            App.toast('Error: ' + e.message, 'error');
        } finally {
            this._ocupado = false;
        }
    },

    // Orden OFICIAL de responsables (3 niveles: Responsable -> Área involucrada
    // -> Tipo de problema/causa). Los valores antiguos que sigan en la matriz
    // se muestran al final, sin perder nada.
    _RESP_FIJOS: ['Bodega', 'Instalación', 'Cliente', 'Planificación', 'Producción', 'Proveedor', 'Transporte', 'Ventas'],

    async showMatriz() {
        let matriz = [];
        try {
            const resp = await authFetch('/api/reclamos/matriz');
            if (!resp.ok) {
                App.toast('Error al cargar configuración: ' + resp.status, 'error');
                return;
            }
            const data = await resp.json();
            matriz = Array.isArray(data) ? data : [];
        } catch (e) {
            App.toast('Error de conexión al cargar configuración', 'error');
            return;
        }

        const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const orden = {};
        this._RESP_FIJOS.forEach((r, i) => { orden[norm(r)] = i; });
        // Árbol: responsable -> área -> causas
        const arbol = {};
        matriz.forEach(m => {
            const rk = norm(m.responsable) || '(sin responsable)';
            if (!arbol[rk]) arbol[rk] = { nombre: m.responsable || '(sin responsable)', areas: {} };
            const ak = norm(m.area) || '';
            if (!arbol[rk].areas[ak]) arbol[rk].areas[ak] = { nombre: m.area || '', motivos: [] };
            arbol[rk].areas[ak].motivos.push(m);
        });
        const claves = Object.keys(arbol).sort((a, b) => {
            const ia = (a in orden) ? orden[a] : 900;
            const ib = (b in orden) ? orden[b] : 900;
            return (ia - ib) || arbol[a].nombre.localeCompare(arbol[b].nombre);
        });

        let bodyHtml = '<div style="max-height:400px;overflow-y:auto">';
        claves.forEach(rk => {
            const r = arbol[rk];
            const areas = Object.keys(r.areas).sort((a, b) => (a === '' ? -1 : b === '' ? 1 : r.areas[a].nombre.localeCompare(r.areas[b].nombre)));
            const total = areas.reduce((n, ak) => n + r.areas[ak].motivos.length, 0);
            bodyHtml += '<div style="margin-bottom:12px;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">';
            bodyHtml += '<div style="padding:8px 12px;background:#f8fafc;font-weight:700;font-size:13px;color:#1e293b;display:flex;align-items:center;gap:6px">';
            bodyHtml += '<span style="width:8px;height:8px;border-radius:50%;background:#7c3aed"></span>' + escText(r.nombre);
            bodyHtml += '<span style="margin-left:auto;font-size:10px;font-weight:600;color:#94a3b8">' + total + ' causa' + (total === 1 ? '' : 's') + '</span>';
            bodyHtml += '</div>';
            areas.forEach(ak => {
                const a = r.areas[ak];
                if (a.nombre) {
                    bodyHtml += '<div style="padding:5px 12px 5px 26px;font-size:10.5px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#7c3aed;background:#faf9ff;border-top:1px solid #f1f5f9">▸ ' + escText(a.nombre) + '</div>';
                }
                a.motivos.forEach(m => {
                    bodyHtml += '<div style="padding:6px 12px 6px ' + (a.nombre ? '38px' : '26px') + ';font-size:13px;color:#475569;display:flex;align-items:center;justify-content:space-between;border-top:1px solid #f1f5f9">';
                    bodyHtml += '<span>' + escText(m.motivo) + '</span>';
                    bodyHtml += '<button onclick="App.modules.reclamos.eliminarMotivo(' + (Number(m.id) || 0) + ')" style="background:none;border:none;cursor:pointer;color:#ef4444;padding:2px" title="Eliminar"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>';
                    bodyHtml += '</div>';
                });
            });
            bodyHtml += '</div>';
        });
        bodyHtml += '</div>';

        if (claves.length === 0) {
            bodyHtml += '<div style="padding:24px;text-align:center;color:#94a3b8;font-size:11px">No hay responsables configurados. Agrega uno abajo.</div>';
        }

        // Listas para los datalist del formulario (áreas y causas existentes)
        const areasSet = [...new Set(matriz.map(m => m.area).filter(Boolean))].sort();
        const motivosSet = [...new Set(matriz.map(m => m.motivo).filter(Boolean))].sort();
        const respExtra = [...new Set(matriz.map(m => m.responsable).filter(Boolean))]
            .filter(r => !this._RESP_FIJOS.some(f => norm(f) === norm(r)));

        // Formulario: Responsable (select fijo) -> Área (opcional) -> Causa
        bodyHtml += '<div style="margin-top:16px;padding-top:12px;border-top:1px solid #e2e8f0">';
        bodyHtml += '<h4 style="margin:0 0 2px;font-size:13px;font-weight:700;color:#1e293b">Agregar nueva causa</h4>';
        bodyHtml += '<div style="font-size:10.5px;color:#94a3b8;margin-bottom:8px">Ejemplo: <b>Producción</b> → <b>Mecanizado</b> → <b>Error de destaje</b> (el área es opcional)</div>';
        bodyHtml += '<datalist id="matrizAreasList">' + areasSet.map(a => '<option value="' + escAttr(a) + '">').join('') + '</datalist>';
        bodyHtml += '<datalist id="matrizMotivosList">' + motivosSet.map(a => '<option value="' + escAttr(a) + '">').join('') + '</datalist>';
        bodyHtml += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:8px;align-items:end">';
        bodyHtml += '<div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#64748b;margin-bottom:3px">Responsable</label>'
            + '<select id="matrizResp" style="width:100%;padding:8px 10px;font-size:13px;border:1px solid #e2e8f0;border-radius:6px;background:#fff">'
            + this._RESP_FIJOS.map(r => '<option value="' + escAttr(r) + '">' + escText(r) + '</option>').join('')
            + respExtra.map(r => '<option value="' + escAttr(r) + '">' + escText(r) + ' (legado)</option>').join('')
            + '</select></div>';
        bodyHtml += '<div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#64748b;margin-bottom:3px">Área involucrada</label>'
            + '<input type="text" id="matrizArea" list="matrizAreasList" placeholder="Ej: Mecanizado (opcional)" style="width:100%;padding:8px 10px;font-size:13px;border:1px solid #e2e8f0;border-radius:6px"></div>';
        bodyHtml += '<div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#64748b;margin-bottom:3px">Tipo de problema / causa</label>'
            + '<input type="text" id="matrizMotivo" list="matrizMotivosList" placeholder="Ej: Error de destaje" style="width:100%;padding:8px 10px;font-size:13px;border:1px solid #e2e8f0;border-radius:6px"></div>';
        bodyHtml += '<button onclick="App.modules.reclamos.agregarMotivo()" class="btn btn-primary btn-sm" style="font-size:11px;height:36px">＋ Agregar</button>';
        bodyHtml += '</div></div>';

        App.showModal(bodyHtml, { title: 'Configuración - Responsables y Motivos' });
    },

    async agregarMotivo() {
        if (this._ocupado) return;
        const resp = document.getElementById('matrizResp').value.trim();
        const area = document.getElementById('matrizArea').value.trim();
        const motivo = document.getElementById('matrizMotivo').value.trim();
        if (!resp || !motivo) { App.toast('Completa responsable y causa', 'error'); return; }

        this._ocupado = true;
        try {
            await apiJson(await authFetch('/api/reclamos/matriz', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ responsable: resp, area: area, motivo: motivo })
            }));
            App.toast('Causa agregada');
            this._motivosCache = {};
            this.showMatriz();
        } catch (e) {
            App.toast('Error: ' + e.message, 'error');
        } finally {
            this._ocupado = false;
        }
    },

    async eliminarMotivo(id) {
        if (this._ocupado) return;
        const ok = await App.confirm('¿Eliminar este motivo?');
        if (!ok) return;
        this._ocupado = true;
        try {
            await apiJson(await authFetch('/api/reclamos/matriz/' + id, { method: 'DELETE' }));
            App.toast('Motivo eliminado');
            this._motivosCache = {};
            this.showMatriz();
        } catch(e) {
            App.toast('Error: ' + e.message, 'error');
        } finally {
            this._ocupado = false;
        }
    },

    _renderWorkflowBar(r) {
        const id = Number(r.id) || 0;
        const estado = r.estado || 'PENDIENTE';

        // Iconos SVG 15px (trazo 2) y tono por significado:
        //   Finalizar = ok (verde) · Volver a Pendiente = warn (ámbar) ·
        //   Iniciar Revisión e Historial = neutral. Sin emojis.
        const ico = {
            buscar: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
            check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
            volver: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
            clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
        };
        const tonos = {
            ok: 'border-color:#bbf7d0;background:#f0fdf4;color:#15803d',
            warn: 'border-color:#f0d9b5;background:#fdf8f1;color:#b45309',
            '': 'border-color:#e2e8f0;background:white;color:#334155'
        };

        // Máquina de estados real (SOLO 3 estados): PENDIENTE → EN REVISION →
        // FINALIZADO. Estas son las ÚNICAS transiciones válidas; ningún texto
        // menciona "En proceso" (ese estado ya no existe). Un estado legado
        // como 'EN PROCESO' no tiene transiciones y no muestra acciones.
        const transitions = {
            'PENDIENTE': [
                { next: 'EN REVISION', label: 'Iniciar Revisión', icon: ico.buscar, tone: '' }
            ],
            'EN REVISION': [
                { next: 'FINALIZADO', label: 'Finalizar', icon: ico.check, tone: 'ok' },
                { next: 'PENDIENTE', label: 'Volver a Pendiente', icon: ico.volver, tone: 'warn' }
            ],
            'FINALIZADO': []
        };

        const actions = transitions[estado] || [];
        if (actions.length === 0) return '';

        // Sección con el estilo nuevo del formulario (título + línea divisora,
        // sin gradientes ni iconos cuadrados)
        let html = '<div class="rc-form-sec" style="margin-bottom:0">';
        html += '<div class="rc-form-sec-title">Flujo de atención</div>';
        html += '<div style="display:flex;gap:8px;flex-wrap:wrap">';

        actions.forEach(a => {
            html += '<button type="button" onclick="App.modules.reclamos.cambiarEstado(' + id + ',\'' + a.next + '\')" '
                + 'style="padding:8px 16px;font-size:13px;font-weight:600;border-radius:8px;border:1px solid;' + tonos[a.tone] + ';cursor:pointer;display:flex;align-items:center;gap:6px;transition:all 0.15s">'
                + a.icon + ' ' + a.label + '</button>';
        });

        html += '<button type="button" onclick="App.modules.reclamos.showHistorial(' + id + ')" '
            + 'style="padding:8px 16px;font-size:13px;font-weight:600;border-radius:8px;border:1px solid;' + tonos[''] + ';cursor:pointer;display:flex;align-items:center;gap:6px">'
            + ico.clock + ' Historial</button>';

        html += '</div>';

        // Timeline de estados
        const timestamps = [
            { label: 'Ingreso', fecha: r.fecha_ingreso, resp: r.responsable_ingreso },
            { label: 'Revisión', fecha: r.fecha_revision, resp: r.responsable_revision },
            { label: 'Fin', fecha: r.fecha_fin, resp: r.responsable_fin }
        ].filter(t => t.fecha);

        if (timestamps.length > 0) {
            html += '<div style="margin-top:12px;display:flex;gap:12px;flex-wrap:wrap">';
            timestamps.forEach((t) => {
                html += '<div style="font-size:10px;color:#64748b"><span style="font-weight:700;color:#475569">' + t.label + ':</span> ' + this.fmtDateTime(t.fecha);
                if (t.resp) html += ' <span style="color:#94a3b8">(' + escText(t.resp) + ')</span>';
                html += '</div>';
            });
            html += '</div>';
        }

        // Cierra .rc-form-sec (la sección envuelve botones + timeline)
        return html + '</div>';
    },

    async cambiarEstado(id, nuevoEstado) {
        if (this._ocupado) return;
        const msg = nuevoEstado === 'FINALIZADO' ? '¿Marcar como FINALIZADO?' : '¿Cambiar estado a ' + nuevoEstado + '?';
        // App.confirm (modal del sistema) en vez de confirm() nativo
        const ok = await App.confirm(msg);
        if (!ok) return;

        this._ocupado = true;
        try {
            await apiJson(await authFetch('/api/reclamos/' + id + '/estado', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ estado: nuevoEstado })
            }));
            App.toast('Estado cambiado a ' + nuevoEstado);
            await this.cargarDatos();
            // Recargar formulario si está abierto. Al volver a PENDIENTE se
            // reabre con opts.sinAutoEstado: si no, el auto-estado del form lo
            // pasaría de inmediato otra vez a EN REVISION.
            const container = document.getElementById('rc-form-container');
            if (container && container.style.display !== 'none') {
                await this.showForm(id, nuevoEstado === 'PENDIENTE' ? { sinAutoEstado: true } : {});
            }
        } catch(e) {
            // 400 estado inválido / 409 transición inválida: mensaje real del backend
            App.toast('Error: ' + e.message, 'error');
        } finally {
            this._ocupado = false;
        }
    },

    async showHistorial(id) {
        let historial = [];
        try {
            const resp = await authFetch('/api/reclamos/' + id + '/historial').then(r => r.json());
            historial = Array.isArray(resp) ? resp : [];
        } catch(e) {}

        let bodyHtml = '';
        if (historial.length === 0) {
            bodyHtml = '<div style="text-align:center;padding:24px;color:#94a3b8">Sin historial de cambios</div>';
        } else {
            bodyHtml = '<div style="max-height:400px;overflow-y:auto">';
            historial.forEach(h => {
                const color = h.estado_despues === 'FINALIZADO' ? '#22c55e' : h.estado_despues === 'EN REVISION' ? '#3b82f6' : '#64748b';
                bodyHtml += '<div style="display:flex;gap:10px;padding:10px 0;border-bottom:1px solid #f1f5f9">';
                bodyHtml += '<div style="width:8px;height:8px;border-radius:50%;background:' + color + ';margin-top:5px;flex-shrink:0"></div>';
                bodyHtml += '<div style="flex:1">';
                bodyHtml += '<div style="font-size:13px;font-weight:600;color:#1e293b">' + escText(h.accion) + '</div>';
                if (h.estado_antes) bodyHtml += '<div style="font-size:11px;color:#64748b">' + escText(h.estado_antes) + ' → ' + escText(h.estado_despues) + '</div>';
                if (h.responsable) bodyHtml += '<div style="font-size:11px;color:#94a3b8">' + escText(h.responsable) + '</div>';
                if (h.observacion) bodyHtml += '<div style="font-size:11px;color:#475569;margin-top:4px;font-style:italic">"' + escText(h.observacion) + '"</div>';
                bodyHtml += '<div style="font-size:10px;color:#cbd5e1;margin-top:2px">' + this.fmtDateTime(h.created_at) + '</div>';
                bodyHtml += '</div></div>';
            });
            bodyHtml += '</div>';
        }

        App.showModal(bodyHtml, { title: 'Historial del Reclamo #' + id });
    },

    async generarPDF(id, soloCrear) {
        // El listado ya no trae fotos (contrato nuevo): se carga el reclamo
        // completo. Si falla, se usa la copia del listado como respaldo.
        let r = this._data.find(x => x.id === id) || null;
        try {
            r = await this._cargarReclamo(id);
        } catch (e) {
            if (!r) {
                App.toast('Error al cargar el reclamo: ' + e.message, 'error');
                return null;
            }
        }

        try {
            if (typeof window.jspdf === 'undefined') {
                await new Promise((resolve, reject) => {
                    const s = document.createElement('script');
                    s.src = '/js/libs/jspdf.umd.min.js';
                    s.onload = resolve;
                    s.onerror = () => reject(new Error('No se pudo cargar jsPDF'));
                    document.head.appendChild(s);
                    setTimeout(() => reject(new Error('Timeout cargando jsPDF')), 8000);
                });
            }
        } catch(e) {
            App.toast('Error: ' + e.message, 'error');
            return null;
        }

        try {
            const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        const pw = doc.internal.pageSize.getWidth();
        const ph = doc.internal.pageSize.getHeight();
        const mx = 15;
        let y = 0;

        // ── ENCABEZADO CON BORDE INFERIOR ──
        doc.setFillColor(30, 58, 95);
        doc.rect(0, 0, pw, 32, 'F');
        doc.setTextColor(255);
        doc.setFontSize(20);
        doc.setFont('helvetica', 'bold');
        doc.text('TEMPLAGLASS', mx, 15);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text('Soluciones en Vidrio Templado', mx, 21);
        doc.setFontSize(18);
        doc.text('INFORME DE RECLAMO', pw - mx, 15, { align: 'right' });
        doc.setFontSize(10);
        doc.text('Folio N° ' + (r.numero_reclamo || id), pw - mx, 21, { align: 'right' });
        y = 38;

        // ── LÍNEA SEPARADORA ──
        doc.setDrawColor(30, 58, 95);
        doc.setLineWidth(0.5);
        doc.line(mx, y, pw - mx, y);
        y += 8;

        // ── FECHA Y ESTADO ──
        doc.setTextColor(100);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text('Fecha de emisión: ' + new Date().toLocaleDateString('es-CL', { year: 'numeric', month: 'long', day: 'numeric' }), mx, y);
        doc.setFont('helvetica', 'bold');
        const estadoColor = r.estado === 'FINALIZADO' ? [5, 150, 105] : r.estado === 'EN REVISION' ? [30, 64, 175] : [146, 64, 14];
        doc.setTextColor(...estadoColor);
        doc.text('Estado: ' + (r.estado || ''), pw - mx, y, { align: 'right' });
        y += 8;

        // ── DATOS DEL CLIENTE ──
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(mx, y, pw - mx * 2, 28, 2, 2, 'F');
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 58, 95);
        doc.text('DATOS DEL CLIENTE', mx + 4, y + 6);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(60);
        doc.setFontSize(9);
        doc.text('Cliente:', mx + 4, y + 13);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0);
        doc.text(String(r.cliente || '-'), mx + 28, y + 13);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(60);
        doc.text('N° OV:', mx + 4, y + 20);
        doc.text(String(r.numero_orden || '-'), mx + 28, y + 20);
        doc.text('Fecha Ingreso:', pw / 2, y + 13);
        doc.text(this.fmtDateTime(r.fecha_ingreso), pw / 2 + 30, y + 13);
        doc.text('Registrado por:', pw / 2, y + 20);
        doc.text(String(r.responsable_ingreso || '-'), pw / 2 + 30, y + 20);
        y += 34;

        // ── DESCRIPCIÓN DEL RECLAMO ──
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 58, 95);
        doc.text('DESCRIPCIÓN DEL RECLAMO', mx, y);
        y += 5;
        doc.setDrawColor(30, 58, 95);
        doc.setLineWidth(0.3);
        doc.line(mx, y, pw - mx, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(60);
        const detLines = doc.splitTextToSize(r.detalle_reclamo || 'Sin detalle', pw - mx * 2);
        doc.text(detLines, mx, y);
        y += detLines.length * 4 + 6;

        // ── ITEMS ──
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 58, 95);
        doc.text('ITEMS AFECTADOS', mx, y);
        y += 5;
        doc.line(mx, y, pw - mx, y);
        y += 5;

        const items = Array.isArray(r.items) ? r.items : [];
        if (items.length > 0) {
            const cols = ['Item', 'Código', 'Descripción', 'Cant.', 'Ancho', 'Alto', 'Espesor', 'm²', 'Kg', 'V.Unit.', 'Costo Total'];
            const widths = [12, 18, 38, 10, 14, 14, 14, 13, 13, 16, 18];

            doc.setFillColor(30, 58, 95);
            doc.rect(mx, y - 4, pw - mx * 2, 7, 'F');
            doc.setTextColor(255);
            doc.setFontSize(6.5);
            doc.setFont('helvetica', 'bold');
            let x = mx + 1;
            cols.forEach((c, i) => { doc.text(c, x, y); x += widths[i]; });
            y += 5;

            doc.setTextColor(40);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.5);
            let totalGeneral = 0;
            items.forEach((it, i) => {
                if (i % 2 === 0) { doc.setFillColor(248, 250, 252); doc.rect(mx, y - 4, pw - mx * 2, 5, 'F'); }
                x = mx + 1;
                const costoTotal = (it.valor_unitario || 0) * (it.cantidad || 1);
                totalGeneral += costoTotal;
                const row = [it.item || String(i + 1), it.codigo || '', it.descripcion || '', String(it.cantidad || 1), String(it.ancho || ''), String(it.alto || ''), String(it.espesor || ''), String(it.m2 || ''), String(it.kg || ''), it.valor_unitario ? '$' + Number(it.valor_unitario).toLocaleString('es-CL') : '', costoTotal ? '$' + Number(costoTotal).toLocaleString('es-CL') : ''];
                row.forEach((v, j) => { doc.text(v.substring(0, 30), x, y); x += widths[j]; });
                y += 5;
            });
            if (totalGeneral > 0) {
                y += 1;
                doc.setDrawColor(30, 58, 95);
                doc.setLineWidth(0.3);
                doc.line(mx, y - 1, pw - mx, y - 1);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7);
                doc.setTextColor(30, 58, 95);
                const totalText = '$' + Number(totalGeneral).toLocaleString('es-CL');
                const totalLabelW = doc.getTextWidth('COSTO TOTAL RECLAMO: ');
                doc.text('COSTO TOTAL RECLAMO:', pw - mx - totalLabelW - doc.getTextWidth(totalText) - 2, y + 2);
                doc.text(totalText, pw - mx, y + 2, { align: 'right' });
                y += 5;
            }
        } else {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text('Sin items registrados', mx, y);
            y += 5;
        }
        y += 6;

        // ── ANÁLISIS Y RESOLUCIÓN (columnas) ──
        const midX = pw / 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 58, 95);
        doc.text('ANÁLISIS TÉCNICO', mx, y);
        doc.text('RESOLUCIÓN', midX + 5, y);
        y += 5;
        doc.line(mx, y, pw - mx, y);
        y += 5;

        const colW = (pw - mx * 2 - 10) / 2;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(60);

        const addMiniField = (label, val, baseX, maxY) => {
            doc.setFont('helvetica', 'bold');
            doc.text(label + ':', baseX, y);
            doc.setFont('helvetica', 'normal');
            const valLines = doc.splitTextToSize(String(val || '-'), colW - 25);
            doc.text(valLines, baseX + 25, y);
            y += valLines.length * 3.5 + 1;
        };

        const yStart = y;
        addMiniField('Responsable', r.responsable_falla, mx, yStart + colW);
        addMiniField('Motivo', r.motivo, mx, yStart + colW);
        const yAfterLeft = y;
        y = yStart;
        addMiniField('Resolución', r.resolucion, midX + 5, yStart + colW);
        const yAfterRight = y;
        y = Math.max(yAfterLeft, yAfterRight) + 4;

        // ── OBSERVACIONES ──
        if (r.observacion_analisis) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(30, 58, 95);
            doc.text('OBSERVACIONES / ACCIONES CORRECTIVAS', mx, y);
            y += 5;
            doc.line(mx, y, pw - mx, y);
            y += 5;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(60);
            const obsLines = doc.splitTextToSize(r.observacion_analisis, pw - mx * 2);
            doc.text(obsLines, mx, y);
            y += obsLines.length * 3.5 + 6;
        }

        // ── FOTOS ──
        const fotos = Array.isArray(r.fotos) ? r.fotos : [];
        if (fotos.length > 0 && y < ph - 60) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(30, 58, 95);
            doc.text('EVIDENCIA FOTOGRÁFICA (' + fotos.length + ' foto(s))', mx, y);
            y += 5;
            doc.line(mx, y, pw - mx, y);
            y += 5;

            const photoW = 40;
            const photoH = 30;
            let px = mx;
            for (let i = 0; i < fotos.length && y + photoH < ph - 20; i++) {
                if (px + photoW > pw - mx) { px = mx; y += photoH + 4; }
                try { doc.addImage(fotos[i], 'JPEG', px, y, photoW, photoH); } catch(e) {}
                px += photoW + 5;
            }
            y += photoH + 8;
        }

        // ── PIE DE PÁGINA ──
        doc.setDrawColor(30, 58, 95);
        doc.setLineWidth(0.3);
        doc.line(mx, ph - 18, pw - mx, ph - 18);
        doc.setFontSize(7);
        doc.setTextColor(130);
        doc.setFont('helvetica', 'normal');
        doc.text('Templaglass — Soluciones en Vidrio Templado', mx, ph - 13);
        doc.text('Documento generado automáticamente el ' + new Date().toLocaleString('es-CL'), pw - mx, ph - 13, { align: 'right' });
        doc.text('Página 1', pw / 2, ph - 8, { align: 'center' });

        if (!soloCrear) {
            doc.save('Informe_Reclamo_' + (r.numero_reclamo || id) + '.pdf');
            App.toast('Informe PDF generado');
        }
        return doc;
        } catch(e) {
            App.toast('Error al generar PDF: ' + e.message, 'error');
            console.error('generarPDF error:', e);
            return null;
        }
    },

    async enviarEmail(id) {
        const r = this._data.find(x => x.id === id);
        if (!r) return;

        try {
            const asunto = 'Informe de Reclamo N° ' + (r.numero_reclamo || id) + ' — ' + (r.cliente || '');
            const cuerpo = 'Estimado(a),\n\n'
                + 'Adjunto informe de reclamo N° ' + (r.numero_reclamo || id) + ' correspondiente al cliente ' + (r.cliente || '-') + '.\n\n'
                + 'Folio: #' + (r.numero_reclamo || id) + '\n'
                + 'N° OV: ' + (r.numero_orden || '-') + '\n'
                + 'Resolución: ' + (r.resolucion || 'Pendiente') + '\n\n'
                + 'Quedo atento a cualquier consulta.\n\n'
                + 'Saludos cordiales,\n'
                + (this._user().nombre || '');

            const emailUser = r.correo_electronico || this._user().email || '';
            const ccEmails = 'fdiaz@templaglass.cl,adiaz@templaglass.cl,rherrera@templaglass.cl,lvallejos@templaglass.cl,rgonzalez@templaglass.cl,bodega@templaglass.cl,despacho@templaglass.cl,aosorio@templaglass.cl,conta01@templaglass.cl,dvillaroel@templaglass.cl,smorales@templaglass.cl,produccion@templaglass.cl';

            window.location.href = 'mailto:' + emailUser + '?cc=' + encodeURIComponent(ccEmails) + '&subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpo);

            authFetch('/api/reclamos/' + id + '/enviar-mail', { method: 'POST' }).catch(() => {});
            App.toast('Correo abierto. Adjunte el PDF desde Descargas.', 'info');
        } catch(e) {
            App.toast('Error al abrir correo: ' + e.message, 'error');
            console.error('enviarEmail error:', e);
        }
    },

    // Duración: SIEMPRE las 2 unidades más significativas con espacio —
    // "5 min", "2 h 30 min", "2 d 4 h" (mismo patrón que pedidos.js).
    calcDuracion(r) {
        if (r.estado !== 'FINALIZADO' || !r.fecha_fin) return '-';
        const diff = new Date(r.fecha_fin) - new Date(r.fecha_ingreso);
        if (isNaN(diff) || diff < 0) return '-';
        const mins = Math.floor(diff / 60000);
        const d = Math.floor(mins / 1440);
        const h = Math.floor((mins % 1440) / 60);
        const m = mins % 60;
        if (d > 0) return d + ' d ' + h + ' h';
        if (h > 0) return h + ' h ' + m + ' min';
        return m + ' min';
    },

    // Parsea fechas del backend sin desfase de zona horaria: un string
    // 'yyyy-mm-dd' (sin hora) NO se pasa por new Date() directamente (que lo
    // interpreta como UTC y podría correr el día en Chile).
    _parseFecha(d) {
        if (!d) return null;
        const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const dt = new Date(d);
        return isNaN(dt) ? null : dt;
    },

    // Regla de formato del sistema: fecha dd-mm-yyyy · hora HH:mm (24h).
    fmtDate(d) {
        const dt = this._parseFecha(d);
        if (!dt) return '-';
        return String(dt.getDate()).padStart(2, '0') + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + dt.getFullYear();
    },

    fmtDateTime(d) {
        const dt = this._parseFecha(d);
        if (!dt) return '-';
        return this.fmtDate(d) + ' ' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
    }
};

// Registrar módulo
if (typeof App !== 'undefined') {
    App.registerModule('reclamos', Reclamos);
}
