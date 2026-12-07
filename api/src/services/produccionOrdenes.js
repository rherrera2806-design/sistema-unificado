const { query } = require('../config/database');
const { transaction } = require('../config/dbPool');
const { getPasos, actualizarPaso, eliminarPaso, agregarPaso, crearPasos, rutaDesdePlan, RUTA_ESTACIONES } = require('./produccionPasos');

/**
 * Deriva el estado de la orden desde el avance real de sus pasos
 * (cola_produccion_pasos.estado) y lo refleja en produccion_ordenes.estado_programacion:
 *  - algún paso EN_PROCESO/PAUSADO            → 'EN_PROCESO'
 *  - todos los pasos TERMINADO/MERMADO (>= 1) → 'TERMINADO'
 *  - en cualquier otro caso se conserva el estado actual (PENDIENTE/PROGRAMADO)
 * Una orden 'CERRADO' nunca se toca. Si cambia, se devuelve el estado nuevo;
 * si no existe la orden se devuelve null.
 */
// ===== Mantenimiento MANUAL (no corre al arrancar): resincronizar estados =====
// Aplica a las órdenes existentes la regla "con registro de fabricación =
// EN_PROCESO; todo terminado/mermado = TERMINADO". Corrige órdenes creadas
// antes de esa regla.
const resincronizarEstados = async () => {
    const ords = await query(`
        SELECT o.id, o.estado_programacion,
               COUNT(p.id) as total,
               COUNT(*) FILTER (WHERE p.estado IN ('TERMINADO','MERMADO')) as cerrados,
               COUNT(*) FILTER (WHERE p.estado IN ('EN_PROCESO','PAUSADO')) as activos
        FROM produccion_ordenes o
        JOIN cola_produccion_pasos p ON p.orden_produccion_id = o.id
        WHERE o.estado_programacion IS DISTINCT FROM 'CERRADO'
        GROUP BY o.id, o.estado_programacion`);
    let cambiadas = 0;
    for (const r of ords.rows) {
        let nuevo = r.estado_programacion;
        if (Number(r.total) > 0 && Number(r.cerrados) === Number(r.total)) nuevo = 'TERMINADO';
        else if (Number(r.activos) > 0 || Number(r.cerrados) > 0) nuevo = 'EN_PROCESO';
        if (nuevo !== r.estado_programacion) {
            await query('UPDATE produccion_ordenes SET estado_programacion = $1 WHERE id = $2', [nuevo, r.id]);
            cambiadas++;
        }
    }
    return { revisadas: ords.rows.length, cambiadas };
};

const sincronizarEstadoOrden = async (ordenId) => {
    if (!ordenId) return null;
    const ordenRes = await query('SELECT estado_programacion FROM produccion_ordenes WHERE id = $1', [ordenId]);
    if (ordenRes.rows.length === 0) return null;
    const estadoActual = ordenRes.rows[0].estado_programacion;
    if (estadoActual === 'CERRADO') return estadoActual;

    const pasosRes = await query('SELECT estado FROM cola_produccion_pasos WHERE orden_produccion_id = $1', [ordenId]);
    const estados = pasosRes.rows.map(r => r.estado);

    let estadoNuevo = estadoActual;
    if (estados.length > 0 && estados.every(e => e === 'TERMINADO' || e === 'MERMADO')) {
        estadoNuevo = 'TERMINADO';
    } else if (estados.some(e => e === 'EN_PROCESO' || e === 'PAUSADO' || e === 'TERMINADO' || e === 'MERMADO')) {
        // Con que exista ALGÚN registro de fabricación (paso terminado o
        // mermado) o un paso activo, la orden está EN_PROCESO aunque queden
        // pasos pendientes. Solo queda TERMINADO cuando ya no queda nada.
        estadoNuevo = 'EN_PROCESO';
    }

    if (estadoNuevo !== estadoActual) {
        await query('UPDATE produccion_ordenes SET estado_programacion = $1 WHERE id = $2', [estadoNuevo, ordenId]);
    }
    return estadoNuevo;
};

const getOrdenes = async (opts = {}) => {
    // El historico migrado de Access es INFORMACION VALIDA (incluye pedidos
    // hasta hoy) y NO se excluye. Para que la pagina responda con ~190k ordenes,
    // por defecto se trae lo ACTIVO (no cerrado) + los ultimos 3 meses;
    // ?desde=&hasta= amplian el rango. Maximo 5000 filas por respuesta.
    const condiciones = [];
    const paramsOrd = [];
    const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (esFecha(opts.desde)) {
        condiciones.push(`COALESCE(o.fecha_ingreso_sap, o.created_at) >= $${paramsOrd.length + 1}::date`);
        paramsOrd.push(opts.desde);
    }
    if (esFecha(opts.hasta)) {
        condiciones.push(`COALESCE(o.fecha_ingreso_sap, o.created_at) < ($${paramsOrd.length + 1}::date + 1)`);
        paramsOrd.push(opts.hasta);
    }
    if (!condiciones.length) {
        condiciones.push(`(o.estado_programacion NOT IN ('CERRADO','TERMINADO','MERMADO')
            OR COALESCE(o.fecha_ingreso_sap, o.created_at) >= (CURRENT_DATE - INTERVAL '3 months'))`);
    }
    const whereOrd = 'WHERE ' + condiciones.join(' AND ');
    // Receta BOM del catalogo: da la COMPOSICION de las ordenes historicas
    // (materias primas del codigo) que se migraron sin explosion BOM.
    const recetasRes = await query(`
        SELECT LOWER(TRIM(rb.codigo_sap_padre)) AS cod, mp.codigo_mp, mp.nombre, mp.espesor_mm, rb.cantidad
        FROM recetas_bom rb JOIN materias_primas mp ON mp.id = rb.materia_prima_id
        ORDER BY rb.id`);
    const bomMap = {};
    for (const r of recetasRes.rows) {
        if (!bomMap[r.cod]) bomMap[r.cod] = [];
        bomMap[r.cod].push({ codigo: r.codigo_mp, nombre: r.nombre, espesor_mm: r.espesor_mm, cantidad: r.cantidad });
    }
    // vendedor_nombre: usa PRIMERO la columna guardada en la orden (se carga
    // desde el Excel de SAP, se edita a mano y viene del backfill de Pedidos)
    // y solo si está vacía cae al rescate en vivo desde Pedidos
    // (produccion_ordenes.pedido_sap_id = pedidos.numero_pedido). El LEFT JOIN
    // no puede duplicar filas: numero_pedido y usuarios.email son UNIQUE.
    const result = await query(`
        SELECT o.*,
            COALESCE(NULLIF(TRIM(o.vendedor), ''), COALESCE(u.nombre, ped.vendedor)) as vendedor_nombre,
            (SELECT COUNT(*) FROM (SELECT DISTINCT p.orden_secuencia, p.estacion_id FROM cola_produccion_pasos p WHERE p.orden_produccion_id = o.id) t) as total_pasos,
            (SELECT COUNT(*) FROM (SELECT p.orden_secuencia, p.estacion_id
             FROM cola_produccion_pasos p WHERE p.orden_produccion_id = o.id
             GROUP BY p.orden_secuencia, p.estacion_id
             HAVING BOOL_AND(p.estado IN ('TERMINADO','MERMADO'))) t) as pasos_terminados,
            CASE WHEN o.codigo_padre IS NOT NULL THEN
                COALESCE(
                    (SELECT cc.descripcion FROM produccion_codigos cc WHERE cc.codigo = o.codigo_padre),
                    o.codigo_padre
                )
            ELSE NULL END as nombre_codigo_padre,
            COALESCE(
                (SELECT CASE WHEN mp.espesor_mm IS NOT NULL THEN mp.nombre || ' ' || CAST(CAST(mp.espesor_mm AS INT) AS VARCHAR) || 'mm'
                 ELSE mp.nombre END
                 FROM materias_primas mp
                 WHERE mp.codigo_mp = o.codigo_producto LIMIT 1),
                -- Fallback: la MP de la RECETA BOM del codigo (antes las filas de
                -- producto mostraban '-' aunque su codigo SI tuviera receta)
                (SELECT STRING_AGG(mp2.codigo_mp || ' · ' ||
                         CASE WHEN mp2.espesor_mm IS NOT NULL THEN mp2.nombre || ' ' || CAST(CAST(mp2.espesor_mm AS INT) AS VARCHAR) || 'mm'
                              ELSE COALESCE(mp2.nombre, '') END, ' + ')
                 FROM recetas_bom rb JOIN materias_primas mp2 ON mp2.id = rb.materia_prima_id
                 WHERE LOWER(TRIM(rb.codigo_sap_padre)) = LOWER(TRIM(o.codigo_producto)))
            ) as nombre_mp,
            (SELECT f.nombre_familia FROM familias_producto f WHERE f.id = o.familia_id) as familia_nombre,
            (SELECT em.nombre_estacion FROM cola_produccion_pasos cp
             JOIN estaciones_maestras em ON cp.estacion_id = em.id
             WHERE cp.orden_produccion_id = o.id AND em.cuello_botella = TRUE
             AND (
                 SELECT COUNT(*) FROM produccion_ordenes o2
                 WHERE o2.id != o.id
                   AND o2.codigo_producto = o.codigo_producto
                   AND o2.cliente = o.cliente
                   AND o2.item_numero = o.item_numero
                   AND o2.fecha_programada IS NOT NULL
             ) > 0
             ORDER BY em.cap_max ASC LIMIT 1) as cuello_botella,
            ARRAY(
                SELECT em.nombre_estacion FROM cola_produccion_pasos cp
                JOIN estaciones_maestras em ON cp.estacion_id = em.id
                WHERE cp.orden_produccion_id = o.id
                ORDER BY cp.orden_secuencia
            ) as estaciones
        FROM produccion_ordenes o
        LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
        LEFT JOIN usuarios u ON u.email = ped.vendedor
        ${whereOrd}
        ORDER BY o.created_at DESC
        LIMIT 5000
    `, paramsOrd);
    for (const row of result.rows) {
        // Sin estaciones repetidas por pasos partidos (registros parciales)
        row.estaciones = (row.estaciones || []).filter((v, i, a) => i === 0 || v !== a[i - 1]);
        if (row.es_historico) {
            // Orden HISTORICA migrada de Access: su ruta real viene del campo
            // procesos_plan ("C-P-F-T") y su composicion de la receta BOM del
            // codigo - antes solo mostraba la cascara sin ruta ni BOM.
            if (!row.estaciones || row.estaciones.length === 0) {
                const plan = String(row.procesos_plan || '').split('-').map(s => s.trim().toUpperCase()).filter(Boolean);
                row.estaciones = [...new Set(plan.map(l => RUTA_ESTACIONES[l] || null).filter(Boolean))];
            }
            row.bom_receta = bomMap[String(row.codigo_producto || '').trim().toLowerCase()] || null;
        }
    }
    return result.rows;
};

const buscarFamilia = async (codigo) => {
    const codInfo = await query('SELECT familia, grupo FROM produccion_codigos WHERE codigo = $1', [codigo]);
    if (!codInfo.rows.length) return null;
    const row = codInfo.rows[0];
    const candidatos = [row.familia, row.grupo].filter(Boolean);
    for (const candidato of candidatos) {
        const famRes = await query(
            'SELECT * FROM familias_producto WHERE UPPER(nombre_familia) = UPPER($1) OR UPPER(codigo_familia) = UPPER($1)',
            [candidato]
        );
        if (famRes.rows.length > 0) return famRes.rows[0];
    }
    return null;
};

const getEstacionesBase = async (familia, perforaciones, pintado, codigoSap) => {
    if (codigoSap) {
        const custRes = await query(
            `SELECT r.procesos_especificos_json, r.familia_id
             FROM recetas_bom r
             WHERE LOWER(TRIM(r.codigo_sap_padre)) = LOWER(TRIM($1))
               AND r.procesos_especificos_json IS NOT NULL
             LIMIT 1`,
            [String(codigoSap).trim()]
        );
        if (custRes.rows.length > 0) {
            let ids = [];
            try {
                const raw = custRes.rows[0].procesos_especificos_json;
                if (Array.isArray(raw)) ids = raw.map(Number).filter(n => Number.isFinite(n) && n > 0);
                else if (typeof raw === 'string') {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) ids = parsed.map(Number).filter(n => Number.isFinite(n) && n > 0);
                }
            } catch (e) { ids = []; }
            if (ids.length > 0) {
                const ordenRes = await query(
                    'SELECT id FROM estaciones_maestras WHERE id = ANY($1) ORDER BY orden_secuencia_defecto',
                    [ids]
                );
                return ordenRes.rows.map(r => r.id);
            }
        }
    }

    let ids = [];
    if (familia) {
        const febRes = await query(`
            SELECT feb.estacion_id FROM familia_estaciones_base feb
            JOIN estaciones_maestras e ON feb.estacion_id = e.id
            WHERE feb.familia_id = $1 ORDER BY e.orden_secuencia_defecto
        `, [familia.id]);
        ids = febRes.rows.map(r => r.estacion_id);
    }

    if (ids.length === 0 && codigoSap) {
        const bomFamRes = await query(
            `SELECT DISTINCT r.familia_id FROM recetas_bom r
             WHERE LOWER(TRIM(r.codigo_sap_padre)) = LOWER(TRIM($1)) AND r.familia_id IS NOT NULL`,
            [String(codigoSap).trim()]
        );
        for (const row of bomFamRes.rows) {
            const bomEstRes = await query(`
                SELECT feb.estacion_id FROM familia_estaciones_base feb
                JOIN estaciones_maestras e ON feb.estacion_id = e.id
                WHERE feb.familia_id = $1 ORDER BY e.orden_secuencia_defecto
            `, [row.familia_id]);
            if (bomEstRes.rows.length > 0) {
                ids = bomEstRes.rows.map(r => r.estacion_id);
                break;
            }
        }
    }

    if (ids.length === 0) {
        const defRes = await query(
            "SELECT id FROM estaciones_maestras WHERE nombre_estacion IN ('Corte','Pulido','Templado') ORDER BY orden_secuencia_defecto"
        );
        ids = defRes.rows.map(r => r.id);
    }

    if (perforaciones) {
        const mec = await query("SELECT id FROM estaciones_maestras WHERE nombre_estacion = 'Mecanizado'");
        if (mec.rows.length && !ids.includes(mec.rows[0].id)) {
            ids.splice(Math.max(0, ids.length - 1), 0, mec.rows[0].id);
        }
    }
    if (pintado) {
        const pint = await query("SELECT id FROM estaciones_maestras WHERE nombre_estacion = 'Pintado'");
        if (pint.rows.length && !ids.includes(pint.rows[0].id)) {
            ids.splice(Math.max(0, ids.length - 1), 0, pint.rows[0].id);
        }
    }

    if (ids.length > 0) {
        const ordenRes = await query(
            'SELECT id FROM estaciones_maestras WHERE id = ANY($1) ORDER BY orden_secuencia_defecto',
            [ids]
        );
        ids = ordenRes.rows.map(r => r.id);
    }

    return ids;
};

const buscarRecetasBom = async (codigo) => {
    const bomNew = await query(`
        SELECT rb.*, mp.codigo_mp, mp.nombre as mp_nombre
        FROM recetas_bom rb
        LEFT JOIN materias_primas mp ON rb.materia_prima_id = mp.id
        WHERE LOWER(TRIM(rb.codigo_sap_padre)) = LOWER(TRIM($1))
    `, [codigo]);

    if (bomNew.rows.length > 0) return bomNew.rows;

    const bomOld = await query(`
        SELECT *, codigo_materia_prima as codigo_mp, descripcion as mp_nombre
        FROM produccion_recetas_bom WHERE LOWER(TRIM(codigo_sap_padre)) = LOWER(TRIM($1))
    `, [codigo]);
    return bomOld.rows;
};

const crearOrden = async (body) => {
    const { pedido_sap_id, cliente, vendedor, codigo_producto, ancho, alto, perforaciones, perforado, destaje, sacado, pintado, tipo_venta, item_numero, cantidad, fecha_creacion, tipo_entrega, orden_compra, posicion, nota } = body;

    const cant = Number(cantidad) || 1;
    const m2 = ((Number(ancho) * Number(alto)) / 1000000) * cant;
    const codigo = String(codigo_producto).trim();

    const ops = [];
    if (perforado) ops.push('Perforado');
    if (destaje) ops.push('Destaje');
    if (sacado) ops.push('Sacado');
    if (ops.length === 0 && perforaciones) ops.push('Mecanizado');
    const mecanizadoOperaciones = ops.length > 0 ? 'Operaciones: ' + ops.join(', ') : null;
    const tieneMecanizado = ops.length > 0 || perforaciones;

    const familia = await buscarFamilia(codigo);
    const estacionesBaseIds = await getEstacionesBase(familia, tieneMecanizado, pintado, codigo);
    const recetas = await buscarRecetasBom(codigo);

    console.log('[PROD] Manual:', codigo, 'familia:', familia?.nombre_familia, 'BOM:', recetas.length, 'estaciones:', estacionesBaseIds.length);

    // Transacción: orden + pasos se crean juntos (no queda una orden sin ruta si
    // algo falla). Además se calculan espesor, kilos y grupo al crear la orden,
    // para que los backfills de las vistas de planificación no tengan que
    // corregirlas después.
    const recalcularOrden = async (q, ordenId) => {
        // 1) espesor (recetas_bom → materias_primas.espesor_mm; fallback tabla
        //    antigua produccion_recetas_bom que sí tiene columna espesor) y grupo
        await q(`
            UPDATE produccion_ordenes o SET
                espesor_mm = COALESCE(o.espesor_mm,
                    (SELECT NULLIF(mp.espesor_mm, 0) FROM materias_primas mp WHERE mp.codigo_mp = o.codigo_producto),
                    (SELECT NULLIF(mp.espesor_mm, 0) FROM recetas_bom rb JOIN materias_primas mp ON mp.id = rb.materia_prima_id
                     WHERE LOWER(TRIM(rb.codigo_sap_padre)) = LOWER(TRIM(COALESCE(o.codigo_padre, o.codigo_producto))) LIMIT 1),
                    (SELECT NULLIF(rb_old.espesor, 0) FROM produccion_recetas_bom rb_old
                     WHERE LOWER(TRIM(rb_old.codigo_sap_padre)) = LOWER(TRIM(COALESCE(o.codigo_padre, o.codigo_producto))) LIMIT 1),
                    6),
                grupo = COALESCE(o.grupo,
                    (SELECT cc.grupo FROM produccion_codigos cc WHERE cc.codigo = o.codigo_padre),
                    (SELECT cc.grupo FROM produccion_codigos cc WHERE cc.codigo = o.codigo_producto))
            WHERE o.id = $1
        `, [ordenId]);
        // 2) kilos (usa el espesor recién calculado, por eso es una segunda sentencia)
        await q(
            'UPDATE produccion_ordenes SET kilos = ROUND(COALESCE(metros_cuadrados,0) * 2.5 * COALESCE(espesor_mm,6)::numeric, 2) WHERE id = $1',
            [ordenId]
        );
    };

    const ids = await transaction(async ({ query: q }) => {
        const creados = [];
        if (recetas.length > 0) {
            for (const comp of recetas) {
                const result = await q(
                    `INSERT INTO produccion_ordenes (pedido_sap_id, cliente, vendedor, codigo_producto, descripcion, ancho, alto, metros_cuadrados,
                     es_compuesto, tipo_venta, item_numero, cantidad, familia_id, codigo_padre, nota, posicion, orden_compra, tipo_entrega, created_at, mecanizado_operaciones)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
                    [pedido_sap_id, cliente || null, String(vendedor || '').trim().slice(0, 200), comp.codigo_mp || codigo, comp.mp_nombre || '', ancho, alto, m2,
                     tipo_venta || 'Normal', item_numero || 1, cant, familia?.id || null, codigo,
                     nota || null, posicion || null, orden_compra || null, tipo_entrega || 'Despacho', fecha_creacion || new Date().toISOString(), mecanizadoOperaciones]
                );
                creados.push(result.rows[0].id);
                await crearPasos(result.rows[0].id, estacionesBaseIds, q);
                await recalcularOrden(q, result.rows[0].id);
            }
        } else {
            const result = await q(
                `INSERT INTO produccion_ordenes (pedido_sap_id, cliente, vendedor, codigo_producto, descripcion, ancho, alto, metros_cuadrados,
                 tipo_venta, item_numero, cantidad, familia_id, nota, posicion, orden_compra, tipo_entrega, created_at, mecanizado_operaciones)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
                [pedido_sap_id, cliente || null, String(vendedor || '').trim().slice(0, 200), codigo, null, ancho, alto, m2,
                 tipo_venta || 'Normal', item_numero || 1, cant, familia?.id || null,
                 nota || null, posicion || null, orden_compra || null, tipo_entrega || 'Despacho', fecha_creacion || new Date().toISOString(), mecanizadoOperaciones]
            );
            creados.push(result.rows[0].id);
            await crearPasos(result.rows[0].id, estacionesBaseIds, q);
            await recalcularOrden(q, result.rows[0].id);
        }
        return creados;
    });

    return { ordenes_creadas: ids.length, ids };
};

const cerrarOrden = async (id, nota) => {
    // Se verifica existencia: si no existe se señala con status 404 para que la
    // ruta/middleware pueda responder 404 en lugar de un éxito vacío
    const result = await query('UPDATE produccion_ordenes SET estado_programacion = $1, cerrado_nota = $2 WHERE id = $3', ['CERRADO', nota, id]);
    if (result.rowCount === 0) {
        const err = new Error('Orden no encontrada');
        err.status = 404;
        throw err;
    }
};

const editarOrden = async (id, body) => {
    const fields = [];
    const values = [];
    let idx = 1;
    if (body.cantidad !== undefined) { fields.push(`cantidad = $${idx++}`); values.push(Number(body.cantidad) || 1); }
    if (body.metros_cuadrados !== undefined) { fields.push(`metros_cuadrados = $${idx++}`); values.push(Number(body.metros_cuadrados)); }
    if (body.nivel_prioridad !== undefined) { fields.push(`nivel_prioridad = $${idx++}`); values.push(Math.min(4, Math.max(1, Number(body.nivel_prioridad) || 1))); }
    // vendedor: texto libre (se usa el mismo desplegable del catálogo de
    // vendedores). Se guarda tal cual, sin validar contra el catálogo, para
    // permitir nombres de la planilla SAP que aún no estén dados de alta.
    if (body.vendedor !== undefined) { fields.push(`vendedor = $${idx++}`); values.push(String(body.vendedor).trim().slice(0, 200)); }
    if (fields.length === 0) throw new Error('Sin campos para actualizar');

    values.push(id);
    await query(`UPDATE produccion_ordenes SET ${fields.join(', ')} WHERE id = $${idx}`, values);
    // Espesor: bom_padre_id resuelve primero contra recetas_bom (vía
    // materias_primas.espesor_mm, que es donde vive el espesor en la tabla nueva)
    // y cae a la tabla antigua produccion_recetas_bom como fallback
    await query(`UPDATE produccion_ordenes o SET espesor_mm = COALESCE(
        (SELECT NULLIF(mp.espesor_mm, 0) FROM recetas_bom rb JOIN materias_primas mp ON mp.id = rb.materia_prima_id WHERE rb.id = o.bom_padre_id),
        (SELECT NULLIF(rb_old.espesor, 0) FROM produccion_recetas_bom rb_old WHERE rb_old.id = o.bom_padre_id),
        o.espesor_mm, 6) WHERE o.id = $1`, [id]);
    await query('UPDATE produccion_ordenes SET kilos = ROUND(COALESCE(metros_cuadrados,0) * 2.5 * COALESCE(espesor_mm,6)::numeric, 2) WHERE id = $1', [id]);

    const result = await query('SELECT * FROM produccion_ordenes WHERE id = $1', [id]);
    return result.rows[0];
};

const eliminarOrden = async (id) => {
    const result = await query('DELETE FROM produccion_ordenes WHERE id = $1', [id]);
    if (result.rowCount === 0) {
        const err = new Error('Orden no encontrada');
        err.status = 404;
        throw err;
    }
};

module.exports = {
    getOrdenes,
    crearOrden,
    cerrarOrden,
    editarOrden,
    eliminarOrden,
    sincronizarEstadoOrden,
    resincronizarEstados,
    getPasos,
    actualizarPaso,
    eliminarPaso,
    agregarPaso,
    query
};
