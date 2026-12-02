const { query } = require('../config/database');

// Vocabulario real de estados de cola_produccion_pasos
const ESTADOS_PASO_VALIDOS = ['PENDIENTE', 'EN_PROCESO', 'PAUSADO', 'TERMINADO', 'MERMADO'];

// Traduccion de las letras de ruta del Access (campo procesos_plan, ej "C-P-F-T")
// a nombres de operacion. Confirmado con las maquinas reales de fabricacion.
const RUTA_LETRAS = {
    C: 'Corte', P: 'Pulido', F: 'Perforado', D: 'Destaje', S: 'Pintado',
    T: 'Templado', A: 'Armado', L: 'Laminado', R: 'Radio', G: 'Pulido huincha',
    M: 'Pulido manual', V: 'Ventana', N: 'Pulido CNC'
};
// La misma ruta vista como estaciones de VitroFlow (para filtros)
const RUTA_ESTACIONES = {
    C: 'Corte', P: 'Pulido Rectilinea Arq', F: 'Mecanizado', D: 'Mecanizado',
    S: 'Pintado Arq', T: 'Templado', A: 'Armado', L: 'Laminado VM',
    R: 'Radio o Pulido Manual', G: 'Radio o Pulido Manual', M: 'Radio o Pulido Manual',
    V: 'Ventana', N: 'Pulido CNC'
};
const rutaDesdePlan = (procesosPlan) => {
    if (!procesosPlan) return [];
    return String(procesosPlan).split('-').map(s => s.trim()).filter(Boolean).map((letra, i) => ({
        id: null,
        orden_secuencia: i + 1,
        estacion_id: null,
        estado: 'TERMINADO',
        hora_inicio: null,
        hora_fin: null,
        nombre_estacion: RUTA_LETRAS[letra.toUpperCase()] || letra
    }));
};

const getPasos = async (ordenId) => {
    const result = await query(`
        SELECT p.*, e.nombre_estacion, e.orden_secuencia_defecto,
               m.nombre AS maquina_nombre,
               TO_CHAR(p.fecha_turno, 'DD-MM-YYYY') as fecha_fmt,
               TO_CHAR(COALESCE(p.hora_inicio, p.fecha_turno), 'DD-MM-YYYY HH24:MI') as ingreso_fmt,
               TO_CHAR(p.hora_inicio, 'HH24:MI') as hr_ini_fmt,
               TO_CHAR(p.hora_fin, 'HH24:MI') as hr_fin_fmt
        FROM cola_produccion_pasos p
        LEFT JOIN estaciones_maestras e ON p.estacion_id = e.id
        LEFT JOIN produccion_maquinas m ON m.id = p.maquina_id
        WHERE p.orden_produccion_id = $1
        ORDER BY p.orden_secuencia, p.id
    `, [ordenId]);
    if (result.rows.length > 0) {
        // TRAZABILIDAD de la orden normal: cada fila de cola (incluidos los
        // registros parciales) se muestra como registro con fecha/hora, maquina,
        // operador y unidades producidas.
        for (const r of result.rows) {
            r.registros = (r.hora_inicio || r.hora_fin || r.maquina_nombre || r.operario_nombre || r.operario_email)
                ? [{
                    fecha_fmt: r.fecha_fmt, ingreso_fmt: r.ingreso_fmt,
                    maquina: r.maquina_nombre || null, turno: r.turno || null,
                    operador: r.operario_nombre || r.operario_email || null,
                    hr_ini_fmt: r.hr_ini_fmt, hr_fin_fmt: r.hr_fin_fmt,
                    unidades: r.cantidad_real != null ? Number(r.cantidad_real) : null
                }]
                : [];
        }
        return result.rows;
    }
    // Orden HISTORICA migrada de Access: sus pasos no viven en la cola
    // operativa. Se arma la ruta desde procesos_plan ("C-P-F-T") y a cada
    // proceso se le pegan sus REGISTROS REALES de fabricacion (fecha, hora,
    // maquina, operador, unidades) = trazabilidad completa.
    const ord = await query('SELECT es_historico, procesos_plan, enlace_access FROM produccion_ordenes WHERE id = $1', [ordenId]);
    if (ord.rows.length === 0 || !ord.rows[0].es_historico) return result.rows;

    const letras = String(ord.rows[0].procesos_plan || '').split('-').map(s => s.trim().toUpperCase()).filter(Boolean);
    const pasos = letras.map((l, i) => ({
        id: null,
        orden_secuencia: i + 1,
        estacion_id: null,
        estado: 'TERMINADO',
        hora_inicio: null,
        hora_fin: null,
        nombre_estacion: RUTA_LETRAS[l] || l,
        registros: []
    }));
    // Registros reales de fabricacion de esta pieza (OV'Item), ya con la
    // fecha/hora formateadas para no lidiar con zonas horarias en el front.
    const regs = await query(`
        SELECT maquina, turno, operador, unidades, estacion_id,
               TO_CHAR(fecha, 'DD-MM-YYYY') as fecha_fmt,
               TO_CHAR(hr_ingreso, 'DD-MM-YYYY HH24:MI') as ingreso_fmt,
               TO_CHAR(hr_inicio, 'HH24:MI') as hr_ini_fmt,
               TO_CHAR(hr_termino, 'HH24:MI') as hr_fin_fmt
        FROM fabricacion_historica WHERE enlace = $1
        ORDER BY fecha, hr_ingreso`, [ord.rows[0].enlace_access || '']);
    // Estaciones de cada letra (P incluye Arq y Carr, S incluye Pintado Arq/Car...)
    const idsPorLetra = {
        C: [1], P: [2, 18], F: [4], D: [4], S: [6, 12], T: [7],
        A: [8], L: [11, 9], R: [3], G: [3], M: [3], V: [5], N: [17]
    };
    for (const r of regs.rows) {
        let idx = -1;
        for (let i = 0; i < pasos.length; i++) {
            const l = letras[i];
            if ((idsPorLetra[l] || []).includes(r.estacion_id)) { idx = i; break; }
        }
        if (idx >= 0) pasos[idx].registros.push(r);
        else {
            // Registro de una estacion fuera de la ruta planificada: se muestra
            pasos.push({
                id: null, orden_secuencia: pasos.length + 1, estacion_id: r.estacion_id,
                estado: 'TERMINADO', hora_inicio: null, hora_fin: null,
                nombre_estacion: r.maquina || 'Estación', registros: [r]
            });
        }
    }
    for (const p of pasos) {
        if (p.registros.length) {
            p.hora_inicio = p.registros[0].ingreso_fmt || null;
            p.hora_fin = p.registros[p.registros.length - 1].ingreso_fmt || null;
        }
    }
    return pasos;
};

const actualizarPaso = async (id, { estado, operario_id }) => {
    // El estado debe pertenecer al vocabulario de la tabla
    if (!ESTADOS_PASO_VALIDOS.includes(estado)) {
        throw new Error('Estado invalido. Permitidos: ' + ESTADOS_PASO_VALIDOS.join(', '));
    }
    const updates = ['estado = $1'];
    const params = [estado];
    let idx = 2;
    if (estado === 'EN_PROCESO') updates.push('hora_inicio = COALESCE(hora_inicio, NOW())');
    if (estado === 'TERMINADO') updates.push('hora_fin = NOW()');
    if (operario_id !== undefined) { updates.push(`operario_id = $${idx}`); params.push(operario_id); idx++; }
    params.push(id);
    const result = await query(`UPDATE cola_produccion_pasos SET ${updates.join(', ')} WHERE id = $${idx} RETURNING orden_produccion_id`, params);
    // El estado de la orden se deriva del avance de sus pasos. Se usa require
    // diferido porque produccionOrdenes.js requiere este módulo (evitar ciclo).
    if (result.rows.length > 0) {
        try {
            const { sincronizarEstadoOrden } = require('./produccionOrdenes');
            await sincronizarEstadoOrden(result.rows[0].orden_produccion_id);
        } catch (e) { /* la sincronización no debe romper la actualización del paso */ }
    }
};

const eliminarPaso = async (id) => {
    await query('DELETE FROM cola_produccion_pasos WHERE id = $1', [id]);
};

const agregarPaso = async (ordenId, estacion_id) => {
    const existente = await query(
        'SELECT id FROM cola_produccion_pasos WHERE orden_produccion_id = $1 AND estacion_id = $2',
        [ordenId, estacion_id]
    );
    if (existente.rows.length > 0) throw new Error('Esa estacion ya esta en la ruta');

    await query(
        "INSERT INTO cola_produccion_pasos (orden_produccion_id, estacion_id, orden_secuencia, estado) VALUES ($1, $2, 0, 'PENDIENTE')",
        [ordenId, estacion_id]
    );
    await query(`
        UPDATE cola_produccion_pasos SET orden_secuencia = sub.nueva_seq
        FROM (
            SELECT p.id, ROW_NUMBER() OVER (ORDER BY e.orden_secuencia_defecto ASC NULLS LAST) as nueva_seq
            FROM cola_produccion_pasos p
            JOIN estaciones_maestras e ON p.estacion_id = e.id
            WHERE p.orden_produccion_id = $1
        ) sub
        WHERE cola_produccion_pasos.id = sub.id
    `, [ordenId]);
};

const crearPasos = async (ordenId, estacionesBaseIds, q = query) => {
    // q permite ejecutar dentro de una transacción (ver crearOrden)
    for (let s = 0; s < estacionesBaseIds.length; s++) {
        await q(
            'INSERT INTO cola_produccion_pasos (orden_produccion_id, estacion_id, orden_secuencia, estado) VALUES ($1,$2,$3,$4)',
            [ordenId, estacionesBaseIds[s], s + 1, 'PENDIENTE']
        );
    }
};

module.exports = { getPasos, actualizarPaso, eliminarPaso, agregarPaso, crearPasos, rutaDesdePlan, RUTA_ESTACIONES };
