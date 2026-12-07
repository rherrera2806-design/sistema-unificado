const { query } = require('../config/database');
const { findCol } = require('../utils/excelUtils');

// Configuración de producción: máquinas, códigos SAP, estaciones,
// familias, materias primas, recetas BOM y reglas de procesos extras

// ============ MÁQUINAS ============

const getMaquinas = async () => {
    const result = await query(`
        SELECT m.id, m.nombre, m.codigo, m.estado, m.estacion_id, e.nombre_estacion as estacion_nombre
        FROM produccion_maquinas m
        LEFT JOIN estaciones_maestras e ON m.estacion_id = e.id
        ORDER BY e.orden_secuencia_defecto ASC NULLS LAST, m.nombre ASC
    `);
    return result.rows;
};

const crearMaquina = async ({ nombre, codigo, estado, estacion_id }) => {
    const result = await query(
        'INSERT INTO produccion_maquinas (nombre, codigo, estado, estacion_id) VALUES ($1, $2, $3, $4) RETURNING *',
        [nombre, codigo, estado || 'ACTIVA', estacion_id || null]
    );
    return result.rows[0];
};

const importarMaquinas = async (maquinas) => {
    let inserted = 0, skipped = 0;
    const errors = [];
    for (const m of maquinas) {
        if (!m.codigo || !m.nombre) { skipped++; continue; }
        try {
            const existing = await query('SELECT id FROM produccion_maquinas WHERE codigo = $1', [m.codigo]);
            if (existing.rows.length > 0) { skipped++; continue; }
            await query(
                'INSERT INTO produccion_maquinas (nombre, codigo, capacidad_max_m2_dia, estado, tipo_proceso, num_operacion) VALUES ($1, $2, $3, $4, $5, $6)',
                [m.nombre, m.codigo, Number(m.capacidad_max_m2_dia) || 0, m.estado || 'ACTIVA', m.tipo_proceso || null, m.num_operacion || null]
            );
            inserted++;
        } catch (e) { errors.push(m.codigo + ': ' + e.message); }
    }
    return { inserted, skipped, errors, total: maquinas.length };
};

const editarMaquina = async (id, { nombre, codigo, estado, estacion_id }) => {
    // Actualización parcial: solo se modifican los campos presentes en el body
    // (antes los ausentes llegaban como undefined → NULL y borraban datos)
    const fields = [];
    const params = [];
    let idx = 1;
    if (nombre !== undefined) { fields.push(`nombre = $${idx++}`); params.push(nombre); }
    if (codigo !== undefined) { fields.push(`codigo = $${idx++}`); params.push(codigo); }
    if (estado !== undefined) { fields.push(`estado = $${idx++}`); params.push(estado || 'ACTIVA'); }
    if (estacion_id !== undefined) { fields.push(`estacion_id = $${idx++}`); params.push(estacion_id || null); }
    if (fields.length === 0) throw new Error('Sin campos para actualizar');
    params.push(id);
    await query(`UPDATE produccion_maquinas SET ${fields.join(', ')} WHERE id = $${idx}`, params);
};

const eliminarMaquina = async (id) => {
    await query('DELETE FROM produccion_maquinas WHERE id = $1', [id]);
};

// ============ CÓDIGOS SAP ============

const getCodigos = async (search, limit) => {
    // JOIN agregado en vez de subconsulta correlacionada por fila: antes cada
    // código ejecutaba su propio COUNT contra recetas_bom (lento con catálogos
    // grandes). Además el conteo ahora ignora mayúsculas/espacios.
    let sql = `SELECT c.*, COALESCE(rb.recetas_count, 0) AS recetas_count, fs.nombre_familia AS familia_padre
        FROM produccion_codigos c
        LEFT JOIN (
            SELECT LOWER(TRIM(codigo_sap_padre)) AS k, COUNT(*)::int AS recetas_count
            FROM recetas_bom GROUP BY 1
        ) rb ON rb.k = LOWER(TRIM(c.codigo))
        LEFT JOIN (
            SELECT DISTINCT ON (LOWER(TRIM(s.nombre))) LOWER(TRIM(s.nombre)) AS k, f.nombre_familia
            FROM familia_subfamilias s
            LEFT JOIN familias_producto f ON f.id = s.familia_id
        ) fs ON fs.k = LOWER(TRIM(c.familia))`;
    const params = [];
    if (search) {
        sql += ' WHERE c.codigo ILIKE $1 OR c.descripcion ILIKE $1 OR c.grupo ILIKE $1 OR c.familia ILIKE $1';
        params.push('%' + search + '%');
    }
    sql += ' ORDER BY c.codigo';
    if (limit > 0) {
        sql += ' LIMIT $' + (params.length + 1);
        params.push(limit);
    }
    const result = await query(sql, params);
    return result.rows;
};

const crearCodigo = async ({ codigo, descripcion, grupo, familia, bloqueo_tela }) => {
    const result = await query(
        'INSERT INTO produccion_codigos (codigo, descripcion, grupo, familia, bloqueo_tela) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [codigo, descripcion || '', grupo || '', familia || '', bloqueo_tela === true || bloqueo_tela === 'si']
    );
    return result.rows[0];
};

const eliminarCodigo = async (id) => {
    await query('DELETE FROM produccion_codigos WHERE id = $1', [id]);
};

const editarCodigo = async (id, { descripcion, grupo, familia }) => {
    const result = await query(
        'UPDATE produccion_codigos SET descripcion = $1, grupo = $2, familia = $3 WHERE id = $4 RETURNING *',
        [descripcion || '', grupo || '', familia || '', id]
    );
    return result.rows[0];
};

const eliminarTodosCodigos = async () => {
    const result = await query('DELETE FROM produccion_codigos');
    return result.rowCount;
};
const previewCodigos = (rows) => {
    const columnasDetectadas = rows.length > 0 ? Object.keys(rows[0]) : [];
    let conCodigo = 0, sinCodigo = 0, duplicados = 0;
    const seen = new Set();
    const muestra = [];
    for (let i = 0; i < rows.length; i++) {
        const codigo = findCol(rows[i], ['Codigo', 'ItemCode', 'Cod']);
        if (codigo) {
            if (seen.has(codigo)) { duplicados++; continue; }
            seen.add(codigo);
            conCodigo++;
            if (muestra.length < 5) {
                muestra.push({
                    codigo,
                    descripcion: findCol(rows[i], ['Descripcion', 'ItemName', 'Nombre', 'Detalle', 'Desc', 'Description']),
                    grupo: findCol(rows[i], ['Grupo', 'Group', 'Categoria', 'Category']),
                    familia: findCol(rows[i], ['Subfamilia', 'Sub-Familia', 'Familia', 'Family', 'Tipo', 'Type'])
                });
            }
        } else { sinCodigo++; }
    }
    return { total: rows.length, con_codigo: conCodigo, sin_codigo: sinCodigo, duplicados, columnas_detectadas: columnasDetectadas, muestra };
};

const importarCodigos = async (rows) => {
    const resultados = { importados: 0, errores: [] };

    const BATCH = 200;
    const bulk = [];
    const seen = new Set();

    for (let i = 0; i < rows.length; i++) {
        try {
            const row = rows[i];
            if (i === 0) console.log('[CODIGOS] Columnas Excel:', Object.keys(row).join(', '));
            const codigo = findCol(row, ['Codigo', 'ItemCode', 'Cod']);
            const descripcion = findCol(row, ['Descripcion', 'ItemName', 'Nombre', 'Detalle', 'Desc', 'Description']);
            const grupo = findCol(row, ['Grupo', 'Group', 'Categoria', 'Category']);
            const familia = findCol(row, ['Subfamilia', 'Sub-Familia', 'Familia', 'Family', 'Tipo', 'Type']);

            let bloqueoRaw = '';
            for (const key of Object.keys(row)) {
                const kl = key.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
                if (kl.includes('bloqueo') || kl.includes('bloque') || kl.includes('tela')) {
                    bloqueoRaw = String(row[key] || '').trim();
                    break;
                }
            }
            const bloqueo = bloqueoRaw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
            const bloqueo_tela_val = ['si', 's', '1', 'true', 'x'].includes(bloqueo);

            if (!codigo) { resultados.errores.push({ fila: i + 1, error: 'Sin codigo' }); continue; }
            if (seen.has(codigo)) continue;
            seen.add(codigo);
            bulk.push([codigo, descripcion, grupo, familia, bloqueo_tela_val]);
        } catch (e) { resultados.errores.push({ fila: i + 1, error: e.message }); }
    }

    console.log(`[CODIGOS] Total filas Excel: ${rows.length}, con codigo: ${bulk.length}, duplicados omitidos: ${rows.length - bulk.length - resultados.errores.length}`);

    for (let b = 0; b < bulk.length; b += BATCH) {
        const chunk = bulk.slice(b, b + BATCH);
        const values = [];
        const params = [];
        let idx = 1;
        for (const [codigo, desc, grupo, fam, bloqueo] of chunk) {
            values.push(`($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`);
            params.push(codigo, desc, grupo, fam, bloqueo);
        }
        try {
            await query(
                `INSERT INTO produccion_codigos (codigo, descripcion, grupo, familia, bloqueo_tela)
                 VALUES ${values.join(', ')} ON CONFLICT (codigo) DO UPDATE SET
                 descripcion = EXCLUDED.descripcion, grupo = EXCLUDED.grupo,
                 familia = EXCLUDED.familia, bloqueo_tela = EXCLUDED.bloqueo_tela`,
                params
            );
            resultados.importados += chunk.length;
            console.log(`[CODIGOS] Lote ${Math.floor(b/BATCH)+1}: ${chunk.length} registros OK (${resultados.importados}/${bulk.length})`);
        } catch (e) {
            console.error(`[CODIGOS] Error lote ${Math.floor(b/BATCH)+1}:`, e.message);
            resultados.errores.push({ fila: b + 1, error: 'Error lote: ' + e.message });
        }
    }

    return resultados;
};

// ============ ESTACIONES MAESTRAS ============

const getEstaciones = async () => {
    const result = await query('SELECT * FROM estaciones_maestras ORDER BY orden_secuencia_defecto');
    return result.rows;
};

const crearEstacion = async ({ nombre_estacion, orden_secuencia_defecto, activa, cap_max, cuello_botella, letra }) => {
    const result = await query(
        'INSERT INTO estaciones_maestras (nombre_estacion, orden_secuencia_defecto, activa, cap_max, cuello_botella, letra) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
        [nombre_estacion.trim(), orden_secuencia_defecto, activa !== false, cap_max || 100, cuello_botella || false, String(letra || '').trim().toUpperCase().slice(0, 2)]
    );
    return result.rows[0];
};

const editarEstacion = async (id, { nombre_estacion, orden_secuencia_defecto, activa, cap_max, cuello_botella, letra }) => {
    // Actualización parcial: solo se modifican los campos presentes en el body
    const fields = [];
    const params = [];
    let idx = 1;
    if (nombre_estacion !== undefined) { fields.push(`nombre_estacion = $${idx++}`); params.push(nombre_estacion); }
    if (orden_secuencia_defecto !== undefined) { fields.push(`orden_secuencia_defecto = $${idx++}`); params.push(orden_secuencia_defecto); }
    if (activa !== undefined) { fields.push(`activa = $${idx++}`); params.push(activa !== false); }
    if (cap_max !== undefined) { fields.push(`cap_max = $${idx++}`); params.push(cap_max || 100); }
    if (cuello_botella !== undefined) { fields.push(`cuello_botella = $${idx++}`); params.push(cuello_botella || false); }
    if (letra !== undefined) { fields.push(`letra = $${idx++}`); params.push(String(letra || '').trim().toUpperCase().slice(0, 2)); }
    if (fields.length === 0) throw new Error('Sin campos para actualizar');
    params.push(id);
    const result = await query(
        `UPDATE estaciones_maestras SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
        params
    );
    return result.rows[0];
};

const eliminarEstacion = async (id) => {
    await query('DELETE FROM estaciones_maestras WHERE id = $1', [id]);
};

// ============ FAMILIAS DE PRODUCTO ============

const getFamilias = async () => {
    const result = await query(`
        SELECT f.*,
            COALESCE(json_agg(json_build_object('estacion_id', feb.estacion_id, 'nombre_estacion', em.nombre_estacion, 'orden', em.orden_secuencia_defecto)
            ORDER BY em.orden_secuencia_defecto) FILTER (WHERE feb.estacion_id IS NOT NULL), '[]') as estaciones_base
        FROM familias_producto f
        LEFT JOIN familia_estaciones_base feb ON f.id = feb.familia_id
        LEFT JOIN estaciones_maestras em ON feb.estacion_id = em.id
        GROUP BY f.id ORDER BY f.codigo_familia
    `);
    return result.rows;
};

const crearFamilia = async ({ codigo_familia, nombre_familia, costo_hh, costo_energia, estacion_ids }) => {
    const result = await query(
        'INSERT INTO familias_producto (codigo_familia, nombre_familia, costo_hh, costo_energia) VALUES ($1, $2, $3, $4) RETURNING *',
        [codigo_familia.trim(), nombre_familia.trim(), costo_hh || 0, costo_energia || 0]
    );
    const fam = result.rows[0];
    if (Array.isArray(estacion_ids)) {
        for (const eid of estacion_ids) {
            await query('INSERT INTO familia_estaciones_base (familia_id, estacion_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [fam.id, eid]);
        }
    }
    return fam;
};

const editarFamilia = async (id, { codigo_familia, nombre_familia, costo_hh, costo_energia, estacion_ids }) => {
    // Actualización parcial: solo se modifican los campos presentes en el body
    const fields = [];
    const params = [];
    let idx = 1;
    if (codigo_familia !== undefined) { fields.push(`codigo_familia = $${idx++}`); params.push(codigo_familia); }
    if (nombre_familia !== undefined) { fields.push(`nombre_familia = $${idx++}`); params.push(nombre_familia); }
    if (costo_hh !== undefined) { fields.push(`costo_hh = $${idx++}`); params.push(costo_hh || 0); }
    if (costo_energia !== undefined) { fields.push(`costo_energia = $${idx++}`); params.push(costo_energia || 0); }
    if (fields.length > 0) {
        params.push(id);
        await query(`UPDATE familias_producto SET ${fields.join(', ')} WHERE id = $${idx}`, params);
    }
    if (Array.isArray(estacion_ids)) {
        await query('DELETE FROM familia_estaciones_base WHERE familia_id = $1', [id]);
        for (const eid of estacion_ids) {
            await query('INSERT INTO familia_estaciones_base (familia_id, estacion_id) VALUES ($1, $2)', [id, eid]);
        }
    }
    if (fields.length === 0 && !Array.isArray(estacion_ids)) throw new Error('Sin campos para actualizar');
};

const eliminarFamilia = async (id) => {
    await query('DELETE FROM familias_producto WHERE id = $1', [id]);
};

// ---------------- EXCEPCIONES DE CAPACIDAD (mantención / fallas) ----------------
// Capacidad de una estación en una fecha puntual (0 = fuera de servicio).
const getExcepciones = async (inicio, fin) => {
    const result = await query(
        `SELECT x.*, e.nombre_estacion FROM estacion_excepciones x
         JOIN estaciones_maestras e ON e.id = x.estacion_id
         WHERE x.fecha >= $1::date AND x.fecha <= $2::date
         ORDER BY x.fecha, e.orden_secuencia_defecto`,
        [inicio, fin]
    );
    return result.rows;
};
const guardarExcepcion = async ({ estacion_id, fecha, capacidad_m2_dia = 0, motivo = '' }) => {
    const result = await query(
        `INSERT INTO estacion_excepciones (estacion_id, fecha, capacidad_m2_dia, motivo)
         VALUES ($1, $2::date, $3, $4)
         ON CONFLICT (estacion_id, fecha)
         DO UPDATE SET capacidad_m2_dia = EXCLUDED.capacidad_m2_dia, motivo = EXCLUDED.motivo
         RETURNING *`,
        [estacion_id, fecha, Number(capacidad_m2_dia) || 0, String(motivo || '').slice(0, 200)]
    );
    return result.rows[0];
};
const eliminarExcepcion = async (id) => {
    await query('DELETE FROM estacion_excepciones WHERE id = $1', [id]);
    return { ok: true };
};

module.exports = {
    getMaquinas, crearMaquina, importarMaquinas, editarMaquina, eliminarMaquina,
    getCodigos, crearCodigo, editarCodigo, eliminarCodigo, eliminarTodosCodigos, importarCodigos, previewCodigos,
    getEstaciones, crearEstacion, editarEstacion, eliminarEstacion,
    getFamilias, crearFamilia, editarFamilia, eliminarFamilia,
    getExcepciones, guardarExcepcion, eliminarExcepcion
};
