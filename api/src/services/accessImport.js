// ============================================================
// IMPORTACION DE TABLAS DE ACCESS (SYSPROD) desde el sistema
// Cada tabla se importa completa y de forma RE-EJECUTABLE (borra y
// reescribe su contenido historico): 01 ordenes, 02 fabricacion,
// 03 producto terminado, 04 catalogo de motivos, 09 reposiciones.
// ============================================================
const { query, pool } = require('../config/database');

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const txt = (v) => String(v == null ? '' : v).trim();
const fecha = (v) => {
    if (v == null || v === '') return null;
    // Date real (leido de una tabla intermedia): se formatea en hora LOCAL
    // (toISOString lo correria de dia por la zona horaria)
    if (v instanceof Date && !isNaN(v)) {
        const p2 = (n) => String(n).padStart(2, '0');
        return v.getFullYear() + '-' + p2(v.getMonth() + 1) + '-' + p2(v.getDate())
            + ' ' + p2(v.getHours()) + ':' + p2(v.getMinutes()) + ':' + p2(v.getSeconds());
    }
    const s = txt(v);
    if (!s) return null;
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d) ? null : s.slice(0, 19).replace('T', ' ');
};
// 'HH:MM:SS' desde un timestamp de la BD (Date) o un texto con hora
const hhmmss = (v) => {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) {
        const p2 = (n) => String(n).padStart(2, '0');
        return p2(v.getHours()) + ':' + p2(v.getMinutes()) + ':' + p2(v.getSeconds());
    }
    const m = String(v).match(/(\d{2}):(\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] + ':' + m[3] : null;
};

// Mapeo de la maquina/area del Access a estaciones_maestras (id)
function mapEstacion(texto) {
    const t = txt(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t || t === 'no encontrado' || t.includes('gastado')) return null;
    if (t.includes('laminado') && (t.includes('corle') || t.includes('corte'))) return 11;
    if (t.includes('corte')) return 1;
    if (t.includes('templado') || t.includes('horno')) return 7;
    if (t.includes('perf') || t.includes('taladro') || t.includes('mecanizado')) return 4;
    if ((t.includes('pulido') && t.includes('cnc')) || t.includes('cnc glassman') || t.includes('cnc denver')) return 17;
    if (t.includes('rect')) return t.includes('deway') ? 18 : 2;
    if (t.includes('radio') || t.includes('pulpo') || t.includes('huincha') || t.includes('somaca') || t === 'pulido') return 3;
    if (t.includes('pintado') && (t.includes('car') || t.includes('carroc'))) return 12;
    if (t.includes('pintado')) return 6;
    if (t.includes('armado')) return 8;
    if (t.includes('laminado') || t.includes('vmglass') || t === 'laminado vm') return 9;
    return null;
}
function normCausa(v) {
    let c = txt(v);
    if (!c) return 'Sin causa';
    const alias = { 'fala de templado': 'Falla de templado', 'materia prima': 'Materia prima', 'dimensiona': 'Dimensional', 'error de plano': 'Error de plano', 'quiebre': 'Quiebre', 'raya': 'Raya', 'laminado': 'Laminado' };
    const key = c.toLowerCase();
    if (alias[key]) return alias[key];
    return c.charAt(0).toUpperCase() + c.slice(1);
}

async function insertarLotes(client, sql, filas, tamLote, armarParams) {
    let insertadas = 0;
    for (let i = 0; i < filas.length; i += tamLote) {
        const lote = filas.slice(i, i + tamLote);
        const params = [];
        const values = lote.map((f) => {
            const p = armarParams(f);
            p.forEach(v => params.push(v));
            return `(${p.map((_, k) => `$${params.length - p.length + k + 1}`).join(',')})`;
        }).join(',');
        const r = await client.query(sql + values, params);
        insertadas += r.rowCount;
    }
    return insertadas;
}

// Las tablas y como se importa cada una
const TABLAS = {
    '01_orden_e': { label: '01 · Órdenes de trabajo (E) — encabezados de pedido' },
    '01_orden_d': { label: '01 · Órdenes de trabajo (D) — items/productos' },
    '01_orden_n': { label: '01 · Órdenes de trabajo (N) — notas' },
    '02_fab_e': { label: '02 · Registro de fabricación (E) — partes por estación' },
    '02_fab_d': { label: '02 · Registro de fabricación (D) — detalle fabricado' },
    '03_pt_e': { label: '03 · Producto terminado (E) — partes a bodega' },
    '03_pt_d': { label: '03 · Producto terminado (D) — detalle entregado' },
    '04_reclamos': { label: '04 · Reclamos — catálogo de motivos' },
    '09_repo_e': { label: '09 · Reposición interna (E) — partes de merma' },
    '09_repo_d': { label: '09 · Reposición interna (D) — detalle de merma' },
    '10_motivo': { label: '10 · Reclamos — catálogo de motivos (10_Motivo)' },
    '10_detalle': { label: '10 · Reclamos y devoluciones — DETALLE (los reclamos)' }
};

// Deteccion automatica de la tabla por el nombre del archivo exportado
function detectarTabla(nombreArchivo) {
    const n = String(nombreArchivo || '').toLowerCase();
    if (n.includes('10_motivo') || n.includes('10 motivo')) return '10_motivo';
    if (n.includes('10_detalle') || n.includes('10 detalle')) return '10_detalle';
    if (n.includes('04')) return '04_reclamos';
    if (n.includes('09')) return n.includes('(e)') || n.includes('_e') || n.includes('encabez') ? '09_repo_e' : '09_repo_d';
    if (n.includes('02')) return n.includes('(e)') || n.includes('_e') || n.includes('encabez') ? '02_fab_e' : '02_fab_d';
    if (n.includes('03')) return n.includes('(e)') || n.includes('_e') || n.includes('encabez') ? '03_pt_e' : '03_pt_d';
    if (n.includes('01')) {
        if (n.includes('(n)') || n.includes('_n')) return '01_orden_n';
        return n.includes('(e)') || n.includes('_e') || n.includes('encabez') ? '01_orden_e' : '01_orden_d';
    }
    return null;
}

// Restaura las mermas historicas respaldadas (re-vinculadas por enlace)
const SQL_RESTAURAR_MERMAS = `
    INSERT INTO mermas (orden_produccion_id, estacion_id, causa, subcausa, area_texto, responsable_area, responsable_nombre, cantidad, observacion, m2_mermados, creado_por, created_at)
    SELECT o.id, b.estacion_id, b.causa, b.subcausa, b.area_texto, b.responsable_area, b.responsable_nombre, b.cantidad, b.observacion, b.m2_mermados, b.creado_por, b.created_at
    FROM _mermas_hist_bak b
    JOIN (SELECT enlace_access, MIN(id) AS id FROM produccion_ordenes
          WHERE es_historico = TRUE GROUP BY 1) o ON o.enlace_access = b.enlace`;

// ===== LLAVES NATURALES (importar SOLO lo nuevo) =====
// Cada tabla se compara contra lo ya importado usando las columnas que vienen
// del Access. LA MISMA receta vive en el frontend (prod_config._accLlave) para
// armar la vista previa: si se cambia aqui, cambiarla alla tambien.
const txt0 = (v) => String(v == null ? '' : v).trim();
function llaveDeFila(tabla, f, ctx = {}) {
    switch (tabla) {
        case '01_orden_e': return txt0(f.OV);
        case '01_orden_d': return txt0(f.Enlace) || (txt0(f.IdOV) + "'" + txt0(f.Item));
        case '01_orden_n': return [txt0(f.Id_Pedidos), fecha(f.Fecha) || '', txt0(f.Responsable), txt0(f.Nota)].join('|');
        case '02_fab_d': return [txt0(f.ID_ERDF), txt0(f.OV), txt0(f.Item), txt0(f.Enlace), fecha(f['Hr_ingreso']) || ''].join('|');
        case '03_pt_d': return [txt0(f.Id), txt0(f.Ov), txt0(f.Item), txt0(f.Enlace)].join('|');
        case '09_repo_d': return [txt0(f.Enlace), (ctx.fechasPartes || {})[txt0(f.Idrepo)] || ''].join('|');
        case '10_motivo':
        case '10_detalle': return txt0(f.Id);
        default: return null; // tablas (E): solo refrescan los datos de apoyo
    }
}

// Expresion SQL de la MISMA llave sobre la tabla ya importada
const LLAVES_SQL = {
    '01_orden_e': 'SELECT numero_pedido AS k FROM pedidos',
    '01_orden_d': `SELECT enlace_access AS k FROM produccion_ordenes
        WHERE es_historico = TRUE AND enlace_access IS NOT NULL`,
    '01_orden_n': `SELECT (COALESCE(p.id_access::text, '') || '|' || COALESCE(h.campos_despues->>'fecha', '')
            || '|' || COALESCE(h.usuario, '') || '|' || COALESCE(h.campos_despues->>'nota', '')) AS k
        FROM pedido_historial h JOIN pedidos p ON p.id = h.pedido_id
        WHERE h.accion = 'NOTA_HISTORICA_ACCESS'`,
    '02_fab_d': `SELECT (COALESCE(parte_id::text, '') || '|' || COALESCE(ov, '') || '|' || COALESCE(item::text, '')
            || '|' || COALESCE(enlace, '') || '|' || COALESCE(to_char(hr_ingreso, 'YYYY-MM-DD HH24:MI:SS'), '')) AS k
        FROM fabricacion_historica`,
    '03_pt_d': `SELECT (COALESCE(parte_id::text, '') || '|' || COALESCE(ov, '') || '|' || COALESCE(item::text, '')
            || '|' || COALESCE(enlace, '')) AS k
        FROM producto_terminado_hist`,
    '09_repo_d': `SELECT (COALESCE(o.enlace_access, '') || '|' || COALESCE(to_char(m.created_at, 'YYYY-MM-DD HH24:MI:SS'), '')) AS k
        FROM mermas m JOIN produccion_ordenes o ON o.id = m.orden_produccion_id
        WHERE m.creado_por = 'MIGRACION_ACCESS'`,
    '10_motivo': `SELECT COALESCE(id_access::text, '') AS k FROM reclamos_motivos WHERE id_access IS NOT NULL`,
    '10_detalle': `SELECT COALESCE(id_access::text, '') AS k FROM reclamos_devoluciones WHERE id_access IS NOT NULL`
};

// Llaves ya importadas de una tabla (para la vista previa del frontend)
async function llavesExistentes(tabla) {
    const sql = LLAVES_SQL[tabla];
    if (!sql) return [];
    const r = await query(sql);
    return r.rows.map(x => String(x.k));
}

// Deja SOLO las filas que aun no estan importadas (comparacion por llave con
// conteo: si una llave ya existe N veces, solo pasan las copias de mas).
async function filtrarNuevas(client, tabla, filas) {
    const sql = LLAVES_SQL[tabla];
    if (!sql || !filas.length) return filas;
    let ctx = {};
    if (tabla === '09_repo_d') {
        // La llave lleva la FECHA del parte (repo E); vive en _repo_e_bak
        const b = await client.query('SELECT id, fecha FROM _repo_e_bak').catch(() => ({ rows: [] }));
        ctx.fechasPartes = {};
        for (const r of b.rows) ctx.fechasPartes[txt0(r.id)] = fecha(r.fecha) || '';
    }
    const existentes = await client.query(sql);
    const cuenta = new Map();
    for (const r of existentes.rows) {
        const k = String(r.k);
        cuenta.set(k, (cuenta.get(k) || 0) + 1);
    }
    const vistas = new Map();
    const nuevas = [];
    for (const f of filas) {
        const k = String(llaveDeFila(tabla, f, ctx) || '');
        const n = (vistas.get(k) || 0) + 1;
        vistas.set(k, n);
        if (n > (cuenta.get(k) || 0)) nuevas.push(f);
    }
    return nuevas;
}

// Importa una tabla completa. opts.lote / opts.lotes dividen tablas enormes
// en varias peticiones: la limpieza de lo anterior solo corre en el primer
// lote y el cierre (restaurar mermas) en el ultimo, asi la re-ejecucion
// completa sigue siendo segura y sin duplicados.
// opts.modo = 'novedades' importa SOLO lo que no existe (sin tocar lo ya
// importado); por defecto 'reemplazo' (espejo completo del archivo).
async function importarTabla(tabla, filas, opts = {}) {
    const lotes = Number.isInteger(opts.lotes) && opts.lotes > 0 ? opts.lotes : 1;
    const lote = Number.isInteger(opts.lote) ? Math.min(Math.max(opts.lote, 0), lotes - 1) : 0;
    const primero = lote === 0;
    const ultimo = lote === lotes - 1;
    const novedades = opts.modo === 'novedades';
    const limpiar = primero && !novedades;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        let resumen = { tabla, insertadas: 0 };
        if (novedades) {
            filas = await filtrarNuevas(client, tabla, filas);
            resumen.novedades = true;
            if (!filas.length) {
                await client.query('COMMIT');
                resumen.sin_novedades = true;
                return resumen;
            }
        }

        if (tabla === '01_orden_e') {
            // Encabezados de pedido: inserta nuevos y completa los existentes
            const existentes = await client.query('SELECT numero_pedido FROM pedidos');
            const vistos = new Set(existentes.rows.map(r => txt(r.numero_pedido)));
            const nuevos = [];
            const completar = [];
            for (const e of filas) {
                const numero = txt(e.OV);
                if (!numero) continue;
                if (vistos.has(numero)) { completar.push(e); continue; }
                vistos.add(numero);
                nuevos.push(e);
            }
            resumen.insertadas = await insertarLotes(client,
                `INSERT INTO pedidos (numero_pedido, cliente, vendedor, estado, fecha_subida, fecha_ingreso_sap, fecha_termino, fecha_revision, revisado_por, observacion, direccion, comuna, obra, zona, oc, tipo_orden, ruta, ov_repo, falla, cargo, id_access, es_historico) VALUES `,
                nuevos, 400,
                p => [txt(p.OV), txt(p.Cliente), txt(p.Vendedor) || 'SIN VENDEDOR', 'aprobado', fecha(p.FIngreso), fecha(p.FIngreso),
                      fecha(p.FTermino), fecha(p.FProgramacion), txt(p.Estado) || null,
                      [txt(p['Observación']), txt(p.Nota)].filter(Boolean).join(' | ') || null,
                      txt(p.Direccion) || null, txt(p.Comuna) || null, txt(p.Obra) || null, txt(p.Zona) || null,
                      txt(p.OC) || null, txt(p['Tipo_Orden']) || null, txt(p.Ruta) || null,
                      txt(p.OVrepo) || null, txt(p.Falla) || null, txt(p.Cargo) || null, num(p.Id_Pedidos), true]);
            // Completa los pedidos que ya existian en VitroFlow (sin pisar datos)
            for (let i = 0; i < completar.length; i += 400) {
                const lote = completar.slice(i, i + 400);
                const params = [];
                const values = lote.map((e) => {
                    const p = [txt(e.OV), fecha(e.FIngreso), fecha(e.FTermino), txt(e.Direccion) || null,
                        txt(e.Comuna) || null, txt(e.Obra) || null, txt(e.Zona) || null, txt(e.OC) || null,
                        txt(e['Tipo_Orden']) || null, txt(e.Ruta) || null, txt(e.OVrepo) || null,
                        txt(e.Falla) || null, txt(e.Cargo) || null, num(e.Id_Pedidos)];
                    p.forEach(v => params.push(v));
                    return `(${p.map((_, k) => `$${params.length - p.length + k + 1}`).join(',')})`;
                }).join(',');
                await client.query(`
                    UPDATE pedidos ped SET
                        fecha_ingreso_sap = COALESCE(ped.fecha_ingreso_sap, NULLIF(v.fing, '')::timestamp),
                        fecha_termino = COALESCE(ped.fecha_termino, NULLIF(v.fter, '')::timestamp),
                        direccion = COALESCE(ped.direccion, v.dir), comuna = COALESCE(ped.comuna, v.com),
                        obra = COALESCE(ped.obra, v.obra), zona = COALESCE(ped.zona, v.zona),
                        oc = COALESCE(ped.oc, v.oc), tipo_orden = COALESCE(ped.tipo_orden, v.tipo),
                        ruta = COALESCE(ped.ruta, v.ruta), ov_repo = COALESCE(ped.ov_repo, v.ovr),
                        falla = COALESCE(ped.falla, v.falla), cargo = COALESCE(ped.cargo, v.cargo),
                        id_access = COALESCE(ped.id_access, NULLIF(v.ida, '')::integer)
                    FROM (VALUES ${values}) AS v(num, fing, fter, dir, com, obra, zona, oc, tipo, ruta, ovr, falla, cargo, ida)
                    WHERE ped.numero_pedido = v.num AND COALESCE(ped.es_historico, FALSE) = FALSE`, params);
            }
            resumen.completados = completar.length;

        } else if (tabla === '01_orden_d') {
            // Items: se RE-IMPORTAN todas las ordenes historicas (protegiendo
            // las mermas que las referencian por ON DELETE CASCADE). En modo
            // 'novedades' no se toca nada de lo ya importado.
            if (limpiar) {
                // Si una importacion anterior quedo a medias, primero se
                // restauran sus mermas pendientes (si no, se perderian)
                const existe = await client.query("SELECT to_regclass('_mermas_hist_bak') AS t");
                if (existe.rows[0].t) {
                    const pend = await client.query('SELECT COUNT(*)::int AS n FROM _mermas_hist_bak');
                    if (pend.rows[0].n > 0) {
                        await client.query(SQL_RESTAURAR_MERMAS);
                    }
                }
                await client.query('DROP TABLE IF EXISTS _mermas_hist_bak');
                await client.query(`CREATE TABLE _mermas_hist_bak AS
                    SELECT m.*, o.enlace_access AS enlace FROM mermas m
                    JOIN produccion_ordenes o ON o.id = m.orden_produccion_id
                    WHERE m.creado_por = 'MIGRACION_ACCESS'`);
                await client.query('DELETE FROM produccion_ordenes WHERE es_historico = TRUE');
            }
            // Datos del encabezado (cliente/vendedor/fechas) por Id_Pedidos
            const ordenes = await insertarLotes(client,
                `INSERT INTO produccion_ordenes (pedido_sap_id, item_numero, codigo_producto, descripcion, cantidad, ancho, alto, metros_cuadrados, cliente, vendedor, fecha_ingreso_sap, fecha_entrega_pactada, estado_programacion, nota, orden_compra, procesos_plan, enlace_access, nivel_prioridad, es_compuesto, es_historico, created_at) VALUES `,
                filas, 800,
                d => {
                    const ancho = num(d.Ancho) || 0, alto = num(d.Alto) || 0, cantidad = num(d.Un) || 1;
                    return [txt(d.IdOV), num(d.Item) || 1, txt(d.IdSap), null, cantidad, ancho, alto,
                        ((ancho / 1000) * (alto / 1000)) * cantidad,
                        txt(d.Cliente) || '', txt(d.Vendedor) || null,
                        fecha(d.FIngreso), fecha(d.FTermino), 'CERRADO',
                        txt(d['Obs_detalle']) || null, txt(d['O/C']) || null,
                        txt(d.Procesos) || null, txt(d.Enlace) || null,
                        (num(d.Prioridad) >= 1 && num(d.Prioridad) <= 4) ? num(d.Prioridad) : 1,
                        false, true, fecha(d.FIngreso)];
                });
            resumen.insertadas = ordenes;
            if (ultimo) {
                // Kilos estimados con receta BOM (suma de espesores): una sola
                // vez al final, sobre todas las ordenes insertadas
                await client.query(`
                    UPDATE produccion_ordenes o SET kilos = ROUND((o.metros_cuadrados * r.esp_total * 2.5)::numeric, 2)
                    FROM (
                        SELECT rb.codigo_sap_padre, SUM(mp.espesor_mm * COALESCE(rb.cantidad, 1)) AS esp_total
                        FROM recetas_bom rb JOIN materias_primas mp ON mp.id = rb.materia_prima_id
                        GROUP BY 1
                    ) r
                    WHERE o.es_historico = TRUE AND (o.kilos IS NULL OR o.kilos = 0)
                      AND LOWER(TRIM(r.codigo_sap_padre)) = LOWER(TRIM(o.codigo_producto))`);
                if (!novedades) {
                    // Restaurar las mermas protegidas (re-vinculadas por enlace)
                    const resMer = await client.query(SQL_RESTAURAR_MERMAS);
                    await client.query('DROP TABLE IF EXISTS _mermas_hist_bak');
                    resumen.mermas_restauradas = resMer.rowCount;
                }
            }

        } else if (tabla === '01_orden_n') {
            if (limpiar) await client.query(`DELETE FROM pedido_historial WHERE accion = 'NOTA_HISTORICA_ACCESS'`);
            const pedMap = new Map();
            const pedDb = await client.query('SELECT id, id_access FROM pedidos WHERE id_access IS NOT NULL');
            for (const p of pedDb.rows) pedMap.set(num(p.id_access), p.id);
            const notas = filas.map(n => ({
                pedidoId: pedMap.get(num(n.Id_Pedidos)),
                fecha: fecha(n.Fecha),
                resp: txt(n.Responsable),
                nota: txt(n.Nota)
            })).filter(n => n.pedidoId);
            resumen.insertadas = await insertarLotes(client,
                `INSERT INTO pedido_historial (pedido_id, accion, campos_despues, usuario, created_at) VALUES `,
                notas, 200,
                n => [n.pedidoId, 'NOTA_HISTORICA_ACCESS', JSON.stringify({ fecha: n.fecha, nota: n.nota }), n.resp, n.fecha]);

        } else if (tabla === '02_fab_e' || tabla === '02_fab_d' || tabla === '03_pt_e' || tabla === '03_pt_d') {
            // 02 y 03 se importan JUNTAS (el detalle referencia su encabezado)
            const fabE = tabla === '02_fab_e' ? filas : null;
            const fabD = tabla === '02_fab_d' ? filas : null;
            const ptE = tabla === '03_pt_e' ? filas : null;
            const ptD = tabla === '03_pt_d' ? filas : null;
            if (fabE) {
                if (limpiar) await client.query('DELETE FROM fabricacion_historica WHERE es_historico = TRUE');
                await client.query(`CREATE TABLE IF NOT EXISTS _fab_e_bak (id INTEGER, fecha TIMESTAMP, maquina VARCHAR(255), turno VARCHAR(255), hr_inicio TIMESTAMP, hr_termino TIMESTAMP, operador VARCHAR(255))`);
                if (primero) await client.query('DELETE FROM _fab_e_bak');
                resumen.insertadas = await insertarLotes(client,
                    'INSERT INTO _fab_e_bak (id, fecha, maquina, turno, hr_inicio, hr_termino, operador) VALUES ',
                    fabE, 500,
                    e => [num(e.Id), fecha(e.Fecha), txt(e.Maquina), txt(e.Turno), fecha(e['HrInicio']), fecha(e['HrTermino']), txt(e.Operador)]);
            } else if (fabD) {
                const partes = new Map();
                const pDb = await client.query('SELECT id, fecha, maquina, turno, hr_inicio, hr_termino, operador FROM _fab_e_bak');
                for (const p of pDb.rows) partes.set(num(p.id), p);
                resumen.insertadas = await insertarLotes(client,
                    `INSERT INTO fabricacion_historica (parte_id, fecha, turno, maquina, estacion_id, operador, hr_inicio, hr_termino, ov, item, unidades, hr_ingreso, enlace) VALUES `,
                    fabD, 1500,
                    d => {
                        const e = partes.get(num(d.ID_ERDF)) || {};
                        return [num(d.ID_ERDF), fecha(e.fecha) || null, e.turno || null, e.maquina || null,
                            mapEstacion(e.maquina), e.operador || null,
                            hhmmss(e.hr_inicio), hhmmss(e.hr_termino),
                            txt(d.OV), num(d.Item) || 1, num(d.Unfab) || 0, fecha(d['Hr_ingreso']), txt(d.Enlace) || null];
                    });
            } else if (ptE) {
                await client.query(`CREATE TABLE IF NOT EXISTS _pt_e_bak (id INTEGER, fecha TIMESTAMP, hora TIMESTAMP, responsable VARCHAR(100), atril VARCHAR(50))`);
                if (primero) await client.query('DELETE FROM _pt_e_bak');
                resumen.insertadas = await insertarLotes(client,
                    'INSERT INTO _pt_e_bak (id, fecha, hora, responsable, atril) VALUES ',
                    ptE, 500,
                    e => [num(e.Id), fecha(e.Fecha), fecha(e.Hora), txt(e.Responsable), txt(e.Atril)]);
            } else if (ptD) {
                if (limpiar) await client.query('DELETE FROM producto_terminado_hist WHERE es_historico = TRUE');
                const partes = new Map();
                const pDb = await client.query('SELECT id, fecha, hora, responsable, atril FROM _pt_e_bak');
                for (const p of pDb.rows) partes.set(num(p.id), p);
                resumen.insertadas = await insertarLotes(client,
                    `INSERT INTO producto_terminado_hist (parte_id, fecha, hora, responsable, atril, ov, item, cantidad, enlace) VALUES `,
                    ptD, 1500,
                    d => {
                        const e = partes.get(num(d.Id)) || {};
                        return [num(d.Id), fecha(e.fecha) || null, fecha(e.hora) || null, e.responsable || null,
                            e.atril || null, txt(d.Ov), num(d.Item) || 1, num(d.Entrega) || 0, txt(d.Enlace) || null];
                    });
            }

        } else if (tabla === '10_motivo' || tabla === '04_reclamos') {
            await client.query(`CREATE TABLE IF NOT EXISTS reclamos_motivos (
                id SERIAL PRIMARY KEY, id_access INTEGER, area VARCHAR(100) DEFAULT '',
                detalle VARCHAR(255) NOT NULL, responsable VARCHAR(150) DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
            if (limpiar) await client.query('DELETE FROM reclamos_motivos');
            resumen.insertadas = await insertarLotes(client,
                'INSERT INTO reclamos_motivos (id_access, area, detalle, responsable) VALUES ',
                filas, 200, r => [num(r.Id), txt(r.Area), txt(r.Detalle), txt(r.IdResponsable)]);

        } else if (tabla === '09_repo_e') {
            await client.query(`CREATE TABLE IF NOT EXISTS _repo_e_bak (id INTEGER, fecha TIMESTAMP)`);
            if (primero) await client.query('DELETE FROM _repo_e_bak');
            resumen.insertadas = await insertarLotes(client,
                'INSERT INTO _repo_e_bak (id, fecha) VALUES ',
                filas, 500, e => [num(e.Id), fecha(e.Fecha)]);

        } else if (tabla === '09_repo_d') {
            await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS subcausa VARCHAR(150)');
            await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS area_texto VARCHAR(150)');
            await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS responsable_area VARCHAR(100)');
            await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS responsable_nombre VARCHAR(255)');
            if (limpiar) await client.query(`DELETE FROM mermas WHERE creado_por = 'MIGRACION_ACCESS'`);
            const partes = new Map();
            const pDb = await client.query('SELECT id, fecha FROM _repo_e_bak');
            for (const p of pDb.rows) partes.set(num(p.id), p);
            const ordMap = new Map();
            const ordDb = await client.query('SELECT id, enlace_access, metros_cuadrados, cantidad FROM produccion_ordenes WHERE es_historico = TRUE');
            for (const o of ordDb.rows) {
                const k = txt(o.enlace_access);
                if (k && !ordMap.has(k)) ordMap.set(k, o);
            }
            let sinOrden = 0;
            const filasOk = [];
            for (const d of filas) {
                const e = partes.get(num(d.Idrepo)) || {};
                const orden = ordMap.get(txt(d.Enlace));
                if (!orden) { sinOrden++; continue; }
                const cantidad = num(d.Cantidad) || 1;
                const m2Unidad = Number(orden.cantidad) > 0 ? Number(orden.metros_cuadrados) / Number(orden.cantidad) : 0;
                const obs = [txt(d.SubCausa), txt(d.Responsable) ? txt(d.Responsable) + ': ' + txt(d['NombreResponsable']) : txt(d['NombreResponsable']),
                             txt(d.Area) ? 'Área: ' + txt(d.Area) : '', txt(d.Cara) ? 'Cara ' + txt(d.Cara) : ''].filter(Boolean).join(' | ');
                filasOk.push([orden.id, mapEstacion(d.Area), normCausa(d.Causa), txt(d.SubCausa) || null, txt(d.Area) || null,
                    txt(d.Responsable) || null, txt(d['NombreResponsable']) || null, cantidad, obs,
                    Math.round(m2Unidad * cantidad * 10000) / 10000, 'MIGRACION_ACCESS', fecha(e.fecha)]);
            }
            resumen.insertadas = await insertarLotes(client,
                `INSERT INTO mermas (orden_produccion_id, estacion_id, causa, subcausa, area_texto, responsable_area, responsable_nombre, cantidad, observacion, m2_mermados, creado_por, created_at) VALUES `,
                filasOk, 400, p => p);
            resumen.sin_orden = sinOrden;

        } else if (tabla === '10_detalle') {
            // LOS RECLAMOS Y DEVOLUCIONES: cada fila es un item de reclamo con
            // fecha, motivo, responsable, estado y VALOR. Se cruzan con las
            // ordenes para las medidas (4 unidades) y el cliente.
            await client.query('ALTER TABLE reclamos_devoluciones ADD COLUMN IF NOT EXISTS id_access INTEGER');
            if (limpiar) await client.query('DELETE FROM reclamos_devoluciones WHERE id_access IS NOT NULL');
            const ordMap = new Map();
            const oDb = await client.query(`SELECT pedido_sap_id, item_numero, cliente, ancho, alto, cantidad, kilos
                FROM produccion_ordenes WHERE pedido_sap_id IS NOT NULL`);
            for (const o of oDb.rows) {
                const k = txt(o.pedido_sap_id) + '|' + String(num(o.item_numero) || 1);
                if (!ordMap.has(k)) ordMap.set(k, o);
            }
            const reclamos = [];
            for (const d of filas) {
                const u = num(d.Cantidad_Devuelta) || 1;
                const ord = ordMap.get(txt(d.Ov) + '|' + String(num(d.Item) || 1)) || {};
                const ancho = num(ord.ancho) || 0, alto = num(ord.alto) || 0;
                const m2u = (ancho / 1000) * (alto / 1000);
                const kgu = Number(ord.cantidad) > 0 ? (Number(ord.kilos) || 0) / Number(ord.cantidad) : 0;
                const items = [{
                    item: txt(d.Item), cantidad: u, ancho, alto,
                    m2: Math.round(m2u * u * 10000) / 10000,
                    kg: Math.round(kgu * u * 100) / 100,
                    // valor UNITARIO: el total dividido por la cantidad (la
                    // formula canonica del sistema es cantidad x valor_unitario)
                    valor_unitario: Math.round(((num(d.Valor_Devolucion) || 0) / u) * 100) / 100,
                    descripcion: ''
                }];
                reclamos.push({
                    idAccess: num(d.Id), fecha: fecha(d.Fecha_Devolucion),
                    respIng: txt(d.Responsable_Ingreso) || null,
                    cliente: txt(ord.cliente) || '',
                    ov: txt(d.Ov), items: JSON.stringify(items),
                    obs: txt(d.Observacion) || null,
                    falla: txt(d.Responsable_Devolucion) || null,
                    motivo: txt(d.Motivo) || null,
                    // Estado de la devolucion del Access -> resolucion del sistema
                    // (el campo tiene CHECK: '' | Aceptada Fabricacion nueva |
                    //  Aceptada Reproceso | Rechazada)
                    resolucion: ((e) => {
                        const t = e.toLowerCase();
                        return t.includes('rechaz') ? 'Rechazada'
                            : t.includes('repro') ? 'Aceptada Reproceso'
                            : t.includes('acept') ? 'Aceptada Fabricacion nueva' : '';
                    })(txt(d.Estado_Devolucion)),
                    estado: txt(d.Estado_Devolucion) ? 'FINALIZADO' : 'PENDIENTE',
                    costo: num(d.Valor_Devolucion) || 0,
                    fotos: txt(d.Registro) ? JSON.stringify([txt(d.Registro)]) : '[]'
                });
            }
            resumen.insertadas = await insertarLotes(client,
                `INSERT INTO reclamos_devoluciones (id_access, fecha_ingreso, responsable_ingreso, cliente, numero_orden, items, descripcion, detalle_reclamo, fotos, estado, responsable_falla, motivo, observacion_analisis, resolucion, costo_total) VALUES `,
                reclamos, 200,
                f => [f.idAccess, f.fecha, f.respIng, f.cliente, f.ov, f.items,
                      f.obs, f.obs, f.fotos, f.estado, f.falla, f.motivo, f.obs, f.resolucion, f.costo]);

        } else {
            throw new Error('Tabla desconocida: ' + tabla);
        }

        await client.query('COMMIT');
        return resumen;
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
    } finally {
        client.release();
    }
}

module.exports = { TABLAS, detectarTabla, importarTabla, llavesExistentes, llaveDeFila };
