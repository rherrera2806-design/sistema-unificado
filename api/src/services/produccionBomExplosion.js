const { query } = require('../config/database');

// Extrae los ids de estación de procesos_especificos_json (array de números,
// array de objetos {estacion_id} o string JSON). null si no define ruta.
const _idsProcesos = (raw) => {
    try {
        const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!Array.isArray(arr)) return null;
        const ids = arr.map(x => Number(typeof x === 'object' ? (x.estacion_id || x.id) : x))
            .filter(n => Number.isFinite(n) && n > 0);
        return ids.length ? ids : null;
    } catch (_) { return null; }
};

const buildReglasExtras = (r) => {
    const flags = [];
    if (r.radio) flags.push('Radio');
    if (r.pulido) flags.push('Pulido');
    if (r.perforado) flags.push('Perforado');
    if (r.destaje) flags.push('Destaje');
    if (r.sacado) flags.push('Sacado');
    if (r.ventana) flags.push('Ventana');
    if (r.pintado) flags.push('Pintado');
    if (r.pintado_car) flags.push('Pintado Car');
    return flags;
};

const explosionBOM = async (r, recetaBomMap, materiaPrimaMap, materiasPrimas, familia, estacionesFinales, m2, resultados, mecanizadoOperaciones, ordenToEstacionId) => {
    for (const comp of recetaBomMap[String(r.codigo || '').trim().toLowerCase()] || []) {
        let mp = comp.materia_prima_id ? materiaPrimaMap[comp.materia_prima_id] : null;
        if (!mp && comp.old_codigo) mp = materiasPrimas.find(m => m.codigo_mp === comp.old_codigo);
        if (!mp) continue;

        const costo_hh = familia ? Number(familia.costo_hh) : 0;
        const costo_energia = familia ? Number(familia.costo_energia) : 0;
        // DECISIÓN (semántica de cantidad/costo): el m2 que llega ya incluye la
        // cantidad del pedido (produccionImportar.js: m2 = area_unit * cantidad).
        // Por eso:
        //  - 'cantidad' guarda la cantidad del PEDIDO (consistente con m2/kilos,
        //    igual que crearOrdenSimple), no la cantidad del BOM (comp.cantidad),
        //  - costo_mp_total = costo_unitario_mp * m2_total, sin volver a multiplicar
        //    por comp.cantidad: ese era el doble conteo. costo_unitario_mp es costo
        //    por m² (misma semántica que costeoService.js: materia_prima = area * precio).
        //    Si un componente requiere un factor de consumo distinto (p.ej. merma de
        //    corte), debe reflejarse en m2 o en costo_unitario_mp, no en comp.cantidad.
        const costo_mp_total = (Number(mp.costo_unitario_mp) || 0) * m2;
        const costo_total = costo_hh + costo_energia + costo_mp_total;
        const margen = r.precio_unitario * r.cantidad - costo_total;
        const reglasExtras = buildReglasExtras(r);

        const espesorMM = Number(mp.espesor_mm) || Number(comp.espesor) || 6;
        const kilosHijo = Math.round(m2 * espesorMM * 2.5 * 100) / 100;

        const result = await query(
            // bom_padre_id = comp.id de recetas_bom (tabla nueva). Al leerlo después
            // hay que resolverlo contra recetas_bom, con fallback a la tabla antigua
            // produccion_recetas_bom por si el id viene de datos legacy.
            `INSERT INTO produccion_ordenes (pedido_sap_id, cliente, vendedor, codigo_producto, descripcion, ancho, alto, metros_cuadrados,
             es_compuesto, bom_padre_id, tipo_venta, item_numero, cantidad, familia_id, codigo_padre,
             costo_hh, costo_energia, costo_materia_prima, costo_total_estimado, precio_unitario_sap, margen_estimado,
             nota, posicion, orden_compra, tipo_entrega, kilos, created_at, mecanizado_operaciones, reglas_extras_json, espesor_mm, nivel_prioridad, fecha_ingreso_sap)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31) RETURNING id`,
            [r.pedido, r.cliente, r.vendedor || null, mp.codigo_mp, mp.nombre || r.descripcion, r.ancho, r.alto, m2,
             comp.id, r.tipo_venta, r.item, Math.round(Number(r.cantidad) || 1), familia?.id || null, r.codigo,
             costo_hh, costo_energia, costo_mp_total, costo_total, r.precio_unitario, margen,
             r.nota, r.posicion, r.orden_compra, r.tipo_entrega, kilosHijo,
             r.fecha_creacion || new Date().toISOString(), mecanizadoOperaciones || null,
             JSON.stringify(reglasExtras), espesorMM, Number(r.nivel_prioridad) || 1, r.fecha_creacion || new Date().toISOString()]
        );
        const ordenId = result.rows[0].id;
        // RUTA POR PIEZA: si la fila del BOM define sus propios procesos, manda
        // ELLA — cada pieza de un compuesto puede tener ruta distinta (ej: la
        // pieza 729 corta en Corte y la 819 laminada en Corte Laminado). Antes
        // todas las piezas heredaban la ruta calculada por CÓDIGO y quedaban
        // "pegadas" a la ruta de otra pieza. Solo si la pieza no define ruta,
        // se cae a la calculada por código/familia.
        const rutaPieza = _idsProcesos(comp.procesos_especificos_json) || estacionesFinales;
        for (let s = 0; s < rutaPieza.length; s++) {
            const estacionId = ordenToEstacionId ? (ordenToEstacionId[rutaPieza[s]] || rutaPieza[s]) : rutaPieza[s];
            if (!estacionId) continue;
            await query("INSERT INTO cola_produccion_pasos (orden_produccion_id, estacion_id, orden_secuencia, estado) VALUES ($1, $2, $3, 'PENDIENTE')",
                [ordenId, estacionId, s + 1]);
            resultados.pasos_creados++;
        }
        resultados.importadas++;
        resultados.costos_calculados++;
    }
};

const crearOrdenSimple = async (r, familia, estacionesFinales, m2, resultados, mecanizadoOperaciones, ordenToEstacionId) => {
    const costo_hh = familia ? Number(familia.costo_hh) : 0;
    const costo_energia = familia ? Number(familia.costo_energia) : 0;
    const costo_total = costo_hh + costo_energia;
    const margen = r.precio_unitario * r.cantidad - costo_total;
    const reglasExtras = buildReglasExtras(r);
    const espesorMM = Number(r.espesor_mm) || 6;

    const result = await query(
        `INSERT INTO produccion_ordenes (pedido_sap_id, cliente, vendedor, codigo_producto, descripcion, ancho, alto, metros_cuadrados,
         es_compuesto, tipo_venta, item_numero, cantidad, familia_id, codigo_padre,
         costo_hh, costo_energia, costo_materia_prima, costo_total_estimado, precio_unitario_sap, margen_estimado,
         nota, posicion, orden_compra, tipo_entrega, kilos, created_at, mecanizado_operaciones, reglas_extras_json, espesor_mm, nivel_prioridad, fecha_ingreso_sap)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30) RETURNING id`,
        [r.pedido, r.cliente, r.vendedor || null, r.codigo, r.descripcion, r.ancho, r.alto, m2,
         r.tipo_venta, r.item, r.cantidad, familia?.id || null, r.codigo,
         costo_hh, costo_energia, 0, costo_total, r.precio_unitario, margen,
         r.nota, r.posicion, r.orden_compra, r.tipo_entrega, Number(r.kilos || 0),
         r.fecha_creacion || new Date().toISOString(), mecanizadoOperaciones || null,
         JSON.stringify(reglasExtras), espesorMM, Number(r.nivel_prioridad) || 1, r.fecha_creacion || new Date().toISOString()]
    );
    const ordenId = result.rows[0].id;
    for (let s = 0; s < estacionesFinales.length; s++) {
        const estacionId = ordenToEstacionId ? (ordenToEstacionId[estacionesFinales[s]] || estacionesFinales[s]) : estacionesFinales[s];
        if (!estacionId) continue;
        await query("INSERT INTO cola_produccion_pasos (orden_produccion_id, estacion_id, orden_secuencia, estado) VALUES ($1, $2, $3, 'PENDIENTE')",
            [ordenId, estacionId, s + 1]);
        resultados.pasos_creados++;
    }
    resultados.importadas++;
    if (familia) resultados.costos_calculados++;
};

module.exports = { explosionBOM, crearOrdenSimple };
