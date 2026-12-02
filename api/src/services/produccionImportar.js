const { query } = require('../config/database');
const { explosionBOM, crearOrdenSimple } = require('./produccionBomExplosion');

// El campo "tipo de venta" de la planilla SAP define la PRIORIDAD del pedido:
// Normal=1 · Express=2 · Urgencia=3 · Reposición=4 (lo no contemplado = Normal)
const prioridadDesdeTipoVenta = (texto) => {
    const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (t.includes('repo')) return 4;
    if (t.includes('express') || t.includes('expres')) return 2;
    if (t.includes('urgen')) return 3;
    return 1;
};

// Normaliza claves de código para comparar SIN distinguir mayúsculas ni
// espacios: "V4761", "v4761 " y "V4761" deben encontrar la misma receta.
const ck = (codigo) => String(codigo || '').trim().toLowerCase();

// ============ FECHA DE LA OV (FIngreso en SAP) ============
// La fecha en que se GENERA la OV en SAP. Antes solo se miraba la columna
// "fecha_creacion/fecha" y si el Excel traia "FIngreso" se perdia; ademas el
// string crudo "04-01-2022" podia interpretarse mal en Postgres (MDY = 1 de
// abril). Se busca por prioridad y se normaliza SIEMPRE a yyyy-mm-dd.
const normKey = (s) => String(s || '').toLowerCase().replace(/[\s._]/g, '');
const pickFecha = (row) => {
    const prioridad = ['fingreso', 'fechaingreso', 'fechacreacion', 'fechagenov', 'fechageneracion', 'fecha'];
    const map = {};
    for (const k of Object.keys(row)) map[normKey(k)] = row[k];
    for (const p of prioridad) {
        const v = map[p];
        if (v != null && String(v).trim() !== '') return v;
    }
    return '';
};
const parseFechaSap = (valor) => {
    if (valor == null || valor === '') return null;
    if (valor instanceof Date && !isNaN(valor)) return valor.toISOString().slice(0, 10);
    const s = String(valor).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m) {
        let dia = Number(m[1]), mes = Number(m[2]);
        const anio = m[3].length === 2 ? '20' + m[3] : m[3];
        if (dia > 12 && mes <= 12) { /* ok: dd-mm-yyyy */ }
        else if (mes > 12 && dia <= 12) { const t = dia; dia = mes; mes = t; }
        return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    }
    const n = Number(s);
    if (Number.isFinite(n) && n > 20000 && n < 80000) {
        return new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);
    }
    const d = new Date(s);
    return isNaN(d) ? null : d.toISOString().slice(0, 10);
};

const cargarDatosMaestros = async () => {
    const [estacionesRes, familiasRes, reglasRes, recetasBomRes, materiasRes, oldRecetasRes] = await Promise.all([
        query('SELECT * FROM estaciones_maestras WHERE activa = TRUE'),
        query('SELECT * FROM familias_producto WHERE activa = TRUE'),
        query('SELECT * FROM reglas_procesos_extras WHERE activa = TRUE'),
        query('SELECT id, codigo_sap_padre, materia_prima_id, familia_id, cantidad, ancho, alto, procesos_especificos_json FROM recetas_bom ORDER BY id'),
        query('SELECT * FROM materias_primas'),
        query('SELECT * FROM produccion_recetas_bom')
    ]);

    const estacionMap = {};
    estacionesRes.rows.forEach(e => { estacionMap[e.nombre_estacion] = e; });

    const ordenToEstacionId = {};
    estacionesRes.rows.forEach(e => { ordenToEstacionId[e.orden_secuencia_defecto] = e.id; });

    const familiaMap = {};
    familiasRes.rows.forEach(f => { familiaMap[f.codigo_familia] = f; });

    const reglaMap = {};
    reglasRes.rows.forEach(r => { reglaMap[r.nombre_flag] = r; });

    // Claves de receta normalizadas (trim + minúsculas): si la receta se guardó
    // como "v4761" y el Excel SAP trae "V4761", antes jamás coincidían y el
    // sistema decía "no tiene receta BOM" aunque existiera.
    const recetaBomMap = {};
    recetasBomRes.rows.forEach(r => {
        const key = ck(r.codigo_sap_padre);
        if (!recetaBomMap[key]) recetaBomMap[key] = [];
        recetaBomMap[key].push(r);
    });

    if (Object.keys(recetaBomMap).length === 0 && oldRecetasRes.rows.length > 0) {
        console.log('[PROD] Usando recetas de produccion_recetas_bom (tabla antigua)');
        oldRecetasRes.rows.forEach(r => {
            const codigo = ck(r.codigo_sap_padre);
            if (!recetaBomMap[codigo]) recetaBomMap[codigo] = [];
            recetaBomMap[codigo].push({
                codigo_sap_padre: codigo,
                materia_prima_id: null,
                cantidad: r.cantidad || 1,
                old_codigo: r.codigo_materia_prima,
                old_descripcion: r.descripcion,
                old_espesor: r.espesor
            });
        });
    }

    const materiaPrimaMap = {};
    materiasRes.rows.forEach(m => { materiaPrimaMap[m.id] = m; });

    const famEstRes = await query(`
        SELECT feb.familia_id, array_agg(feb.estacion_id ORDER BY em.orden_secuencia_defecto) as estacion_ids
        FROM familia_estaciones_base feb
        JOIN estaciones_maestras em ON feb.estacion_id = em.id
        GROUP BY feb.familia_id
    `);
    const familiaEstacionesMap = {};
    famEstRes.rows.forEach(r => { familiaEstacionesMap[r.familia_id] = r.estacion_ids; });

    const recetaProcesosMap = {};
    recetasBomRes.rows.forEach(r => {
        const key = ck(r.codigo_sap_padre);
        let procs = [];
        try {
            const raw = r.procesos_especificos_json;
            if (Array.isArray(raw)) procs = raw.map(Number).filter(n => Number.isFinite(n) && n > 0);
            else if (typeof raw === 'string') {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) procs = parsed.map(Number).filter(n => Number.isFinite(n) && n > 0);
            }
        } catch (e) { procs = []; }
        if (procs.length > 0) recetaProcesosMap[key] = procs;
    });

    return {
        estacionesMaestras: estacionesRes.rows,
        familias: familiasRes.rows,
        materiasPrimas: materiasRes.rows,
        estacionMap, familiaMap, reglaMap, recetaBomMap, materiaPrimaMap, familiaEstacionesMap,
        recetaProcesosMap, ordenToEstacionId
    };
};

const mergearFilas = (rows) => {
    const merged = {};
    const mergeOrder = [];

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const codigo = String(row['codigo'] || row['Codigo'] || row['CODIGO'] || row['ItemCode'] || '').trim();
        const pedido = String(row['pedido'] || row['Pedido'] || row['PEDIDO'] || row['DocEntry'] || '').trim();
        const item = Number(row['item'] || row['Item'] || row['ITEM'] || i + 1);
        const key = `${pedido}|${item}|${codigo}`;
        const ancho = Number(row['anho'] || row['ancho'] || row['Ancho'] || row['ANHO'] || row['ANCHO'] || row['Width'] || row['width'] || row['Largo'] || row['largo'] || 0);
        const alto = Number(row['alto'] || row['Alto'] || row['ALTO'] || row['Height'] || row['height'] || row['Profundidad'] || row['profundidad'] || 0);

        if (!codigo) continue;

        if (!merged[key]) {
            merged[key] = {
                codigo, pedido, item,
                cliente: String(row['cliente'] || row['Cliente'] || row['CLIENTE'] || row['CardName'] || '').trim().toUpperCase(),
                // vendedor: columna opcional de la planilla SAP (también se
                // rescata desde Pedidos en el backfill si viene vacía)
                vendedor: String(row['vendedor'] || row['Vendedor'] || row['VENDEDOR'] || row['Vend'] || row['VEND'] || '').trim(),
                descripcion: String(row['descripcion'] || row['Descripcion'] || row['ItemName'] || '').trim(),
                ancho, alto,
                cantidad: Number(row['cantidad'] || row['Cantidad'] || row['CANTIDAD'] || row['cant'] || row['Cant'] || row['CANT'] || 1),
                precio_unitario: Number(row['precio'] || row['Precio'] || row['precio_unitario'] || row['Price'] || 0),
                radio: Number(row['radio'] || row['Radio'] || row['RADIO'] || 0) === 1,
                pulido: Number(row['pulido'] || row['Pulido'] || row['PULIDO'] || 0) === 1,
                perforado: Number(row['perforado'] || row['Perforado'] || row['PERFORADO'] || row['perforaciones'] || row['Perforaciones'] || 0) > 0,
                destaje: Number(row['destaje'] || row['Destaje'] || row['DESTAJE'] || 0) > 0,
                sacado: Number(row['sacado'] || row['Sacado'] || row['SACADO'] || 0) > 0,
                mecanizado: Number(row['mecanizado'] || row['Mecanizado'] || row['MECANIZADO'] || row['perforaciones'] || row['Perforaciones'] || 0) > 0,
                ventana: Number(row['ventana'] || row['Ventana'] || row['VENTANA'] || 0) === 1,
                pintado: Number(row['pintado'] || row['Pintado'] || row['PINTADO'] || 0) === 1,
                pintado_car: Number(row['pintado car'] || row['pintado_car'] || row['PintadoCar'] || row['PINTADO CAR'] || row['pintado_carroceros'] || row['PINTADO_CARROCEROS'] || 0) === 1,
                tipo_venta: String(row['tipo de venta'] || row['tipo_de_venta'] || row['TipoVenta'] || row['TIPO VENTA'] || row['TIPO_DE_VENTA'] || 'Normal').trim(),
                nivel_prioridad: prioridadDesdeTipoVenta(row['tipo de venta'] || row['tipo_de_venta'] || row['TipoVenta'] || row['TIPO VENTA'] || row['TIPO_DE_VENTA'] || 'Normal'),
                familia_codigo: String(row['familia'] || row['Familia'] || row['FAMILIA'] || row['grupo'] || row['Grupo'] || '').trim(),
                fecha_creacion: parseFechaSap(pickFecha(row)) || new Date().toISOString().slice(0, 10),
                nota: String(row['nota'] || row['Nota'] || row['NOTA'] || row['observacion'] || row['Observacion'] || '').trim() || null,
                posicion: String(row['posicion'] || row['Posicion'] || row['POSICION'] || row['position'] || '').trim() || null,
                orden_compra: String(row['orden de compra'] || row['orden_compra'] || row['OrdenCompra'] || row['ORDEN DE COMPRA'] || row['OC'] || row['oc'] || row['O/C'] || row['o/c'] || '').trim() || null,
                tipo_entrega: String(row['tipo de entrega'] || row['tipo_entrega'] || row['TipoEntrega'] || row['TIPO DE ENTREGA'] || 'Despacho').trim(),
                kilos: Number(row['kilos'] || row['Kilos'] || row['KILOS'] || row['peso'] || row['Peso'] || row['PESO'] || 0)
            };
            mergeOrder.push(key);
        } else {
            merged[key].cantidad += Number(row['cantidad'] || row['Cantidad'] || row['CANTIDAD'] || 1);
            // Filas fusionadas: si la primera no traía vendedor pero ésta sí, completar
            if (!merged[key].vendedor) {
                merged[key].vendedor = String(row['vendedor'] || row['Vendedor'] || row['VENDEDOR'] || row['Vend'] || row['VEND'] || '').trim();
            }
        }
    }

    return { merged, mergeOrder };
};

const buscarFamiliaParaFila = async (r, maestros) => {
    const { familias, familiaMap } = maestros;

    if (r.familia_codigo) {
        let familia = familiaMap[r.familia_codigo] || null;
        if (!familia) {
            familia = familias.find(f => f.nombre_familia.toLowerCase().includes(r.familia_codigo.toLowerCase()));
        }
        if (familia) return familia;
    }

    for (const f of familias) {
        if (r.descripcion && r.descripcion.toLowerCase().includes(f.nombre_familia.toLowerCase())) return f;
    }

    const codFam = await query('SELECT familia, grupo FROM produccion_codigos WHERE codigo = $1', [r.codigo]);
    if (codFam.rows.length) {
        const row = codFam.rows[0];
        const candidatos = [row.familia, row.grupo].filter(Boolean);
        for (const candidato of candidatos) {
            const match = familias.find(f => f.nombre_familia.toLowerCase() === candidato.toLowerCase());
            if (match) return match;
        }
    }

    if (r.codigo_padre) {
        const codPadreFam = await query('SELECT familia, grupo FROM produccion_codigos WHERE codigo = $1', [r.codigo_padre]);
        if (codPadreFam.rows.length) {
            const row = codPadreFam.rows[0];
            const candidatos = [row.familia, row.grupo].filter(Boolean);
            for (const candidato of candidatos) {
                const match = familias.find(f => f.nombre_familia.toLowerCase() === candidato.toLowerCase());
                if (match) return match;
            }
        }
    }
    return null;
};

// ============ SUB-FUNCIONES PARA calcularEstaciones ============

/**
 * Busca estaciones por ruta custom en recetaBomMap.
 */
const buscarRutaCustom = (codigoKey, recetaProcesosMap) => {
    if (codigoKey && Array.isArray(recetaProcesosMap[codigoKey]) && recetaProcesosMap[codigoKey].length > 0) {
        return [...recetaProcesosMap[codigoKey]];
    }
    return null;
};

/**
 * Busca estaciones por familia directa.
 */
const buscarPorFamilia = (familia, familiaEstacionesMap) => {
    if (familia && familiaEstacionesMap[familia.id]) {
        return [...familiaEstacionesMap[familia.id]];
    }
    return null;
};

/**
 * Busca familia desde recetaBomMap si no se proporcionó.
 */
const buscarFamiliaDesdeBom = (codigoKey, familia, recetaBomMap, familiaMap, maestros) => {
    if (familia) return familia;
    if (!codigoKey || !recetaBomMap[codigoKey] || recetaBomMap[codigoKey].length === 0) return null;
    
    const famId = recetaBomMap[codigoKey][0].familia_id;
    if (!famId) return null;
    
    return (familiaMap && Object.keys(familiaMap).length > 0)
        ? Object.values(familiaMap).find(f => f.id === famId)
        : maestros.familias.find(f => f.id === famId);
};

/**
 * Busca estaciones desde BOM directamente.
 */
const buscarEstacionesDesdeBom = (codigoKey, recetaBomMap, familiaEstacionesMap) => {
    if (!codigoKey || !recetaBomMap[codigoKey] || recetaBomMap[codigoKey].length === 0) return null;
    
    for (const bom of recetaBomMap[codigoKey]) {
        if (bom.familia_id && familiaEstacionesMap[bom.familia_id]) {
            return [...familiaEstacionesMap[bom.familia_id]];
        }
    }
    return null;
};

/**
 * Busca estaciones consultando la base de datos por familia.
 */
const buscarEstacionesEnDB = async (familiaIds, familiaEstacionesMap) => {
    for (const famId of familiaIds) {
        try {
            const dbRes = await query(`
                SELECT array_agg(feb.estacion_id ORDER BY em.orden_secuencia_defecto) as estacion_ids
                FROM familia_estaciones_base feb
                JOIN estaciones_maestras em ON feb.estacion_id = em.id
                WHERE feb.familia_id = $1
            `, [famId]);
            if (dbRes.rows.length && dbRes.rows[0].estacion_ids && dbRes.rows[0].estacion_ids.length > 0) {
                familiaEstacionesMap[famId] = dbRes.rows[0].estacion_ids;
                return [...dbRes.rows[0].estacion_ids];
            }
        } catch (e) { /* silencioso */ }
    }
    return null;
};

/**
 * Obtiene estaciones por defecto (Corte -> Pulido -> Templado).
 */
const getDefaultEstaciones = (estacionMap) => {
    return [estacionMap['Corte']?.id, estacionMap['Pulido']?.id, estacionMap['Templado']?.id].filter(Boolean);
};

/**
 * Aplica reglas extras (radio, pulido, ventana, pintado, etc.) a las estaciones.
 */
const aplicarReglasExtras = (r, estaciones, reglaMap) => {
    const flagsMap = { radio: 'radio', pulido: 'pulido', ventana: 'ventana', pintado: 'pintado', pintado_car: 'pintado_car' };
    for (const [flag, nombre] of Object.entries(flagsMap)) {
        if (r[flag] && reglaMap[nombre]) {
            const estId = reglaMap[nombre].estacion_id;
            if (!estaciones.includes(estId)) estaciones.push(estId);
        }
    }
    return estaciones;
};

/**
 * Procesa operaciones de mecanizado (perforado, destaje, sacado).
 */
const procesarMecanizado = (r, estaciones, reglaMap) => {
    const ops = [];
    if (r.perforado) ops.push('Perforado');
    if (r.destaje) ops.push('Destaje');
    if (r.sacado) ops.push('Sacado');
    if (ops.length === 0 && r.mecanizado) ops.push('Mecanizado');
    
    const mecanizadoOperaciones = ops.length > 0 ? 'Operaciones: ' + ops.join(', ') : null;
    const tieneMecanizado = ops.length > 0 || r.mecanizado;
    
    if (tieneMecanizado && reglaMap['mecanizado']) {
        const estId = reglaMap['mecanizado'].estacion_id;
        if (!estaciones.includes(estId)) estaciones.push(estId);
    }
    
    return { estaciones, mecanizadoOperaciones };
};

/**
 * Ordena estaciones por secuencia.
 */
const ordenarEstaciones = (estaciones, estacionesMaestras) => {
    return estaciones.sort((a, b) => {
        const ea = estacionesMaestras.find(e => e.id === a);
        const eb = estacionesMaestras.find(e => e.id === b);
        return (ea?.orden_secuencia_defecto || 99) - (eb?.orden_secuencia_defecto || 99);
    });
};

/**
 * Convierte IDs de orden a IDs de estación.
 */
const convertirOrdenAEstacion = (estaciones, estacionesMaestras, ordenToEstacionId) => {
    return estaciones.map(v => {
        if (estacionesMaestras.find(e => e.id === v)) return v;
        if (ordenToEstacionId[v]) return ordenToEstacionId[v];
        return v;
    });
};

// ============ FUNCIÓN PRINCIPAL SIMPLIFICADA ============

const calcularEstaciones = async (r, familia, maestros) => {
    const { estacionesMaestras, estacionMap, reglaMap, familiaEstacionesMap, recetaBomMap, recetaProcesosMap, ordenToEstacionId } = maestros;
    const codigoKey = ck(r.codigo);

    // 1. Buscar ruta custom
    let estacionesFinales = buscarRutaCustom(codigoKey, recetaProcesosMap);
    if (estacionesFinales) {
        return { estaciones: ordenarEstaciones(estacionesFinales, estacionesMaestras), mecanizadoOperaciones: null };
    }

    // 2. Buscar familia desde BOM si no se proporcionó
    const familiaParaRuta = buscarFamiliaDesdeBom(codigoKey, familia, recetaBomMap, maestros.familiaMap, maestros);

    // 3. Buscar por familia directa
    estacionesFinales = buscarPorFamilia(familiaParaRuta, familiaEstacionesMap);

    // 4. Buscar desde BOM
    if (!estacionesFinales) {
        estacionesFinales = buscarEstacionesDesdeBom(codigoKey, recetaBomMap, familiaEstacionesMap);
    }

    // 5. Buscar en base de datos
    if (!estacionesFinales) {
        const buscarFamilias = [];
        if (familiaParaRuta) buscarFamilias.push(familiaParaRuta.id);
        if (codigoKey && recetaBomMap[codigoKey]) {
            for (const bom of recetaBomMap[codigoKey]) {
                if (bom.familia_id && !buscarFamilias.includes(bom.familia_id)) {
                    buscarFamilias.push(bom.familia_id);
                }
            }
        }
        estacionesFinales = await buscarEstacionesEnDB(buscarFamilias, familiaEstacionesMap);
    }

    // 6. Default: Corte -> Pulido -> Templado
    if (!estacionesFinales || estacionesFinales.length === 0) {
        estacionesFinales = getDefaultEstaciones(estacionMap);
    }

    // 7. Convertir orden a estación
    estacionesFinales = convertirOrdenAEstacion(estacionesFinales, estacionesMaestras, ordenToEstacionId);

    // 8. Aplicar reglas extras
    estacionesFinales = aplicarReglasExtras(r, estacionesFinales, reglaMap);

    // 9. Procesar mecanizado
    const { estaciones, mecanizadoOperaciones } = procesarMecanizado(r, estacionesFinales, reglaMap);

    // 10. Ordenar
    const estacionesOrdenadas = ordenarEstaciones(estaciones, estacionesMaestras);

    return { estaciones: estacionesOrdenadas, mecanizadoOperaciones };
};

const importarOrdenes = async (rows) => {
    const maestros = await cargarDatosMaestros();
    const { merged, mergeOrder } = mergearFilas(rows);
    const { recetaBomMap, materiaPrimaMap, materiasPrimas } = maestros;

    const errores = [];

    for (const key of mergeOrder) {
        const r = merged[key];
        const tieneBOM = recetaBomMap[ck(r.codigo)] && recetaBomMap[ck(r.codigo)].length > 0;

        if (!tieneBOM) {
            // Distinguir el caso real para que el usuario sepa QUÉ crear:
            // ¿el código no existe en Configuración → Códigos, o solo le falta la receta?
            const codDb = await query('SELECT 1 FROM produccion_codigos WHERE LOWER(TRIM(codigo)) = $1 LIMIT 1', [ck(r.codigo)]);
            const existeCodigo = codDb.rows.length > 0;
            errores.push({
                fila: key,
                codigo: r.codigo,
                pedido: r.pedido,
                error: existeCodigo
                    ? `El código "${r.codigo}" existe en Configuración → Códigos pero le falta la RECETA BOM (materia prima + medidas). Créela en Configuración → Recetas BOM y vuelva a importar.`
                    : `El código "${r.codigo}" no existe en el sistema. Créelo en Configuración → Códigos y además defina su Receta BOM en Configuración → Recetas BOM.`
            });
            continue;
        }

        let ancho = r.ancho;
        let alto = r.alto;
        if (!ancho || !alto) {
            const receta = recetaBomMap[ck(r.codigo)].find(rc => rc.ancho && rc.alto) || recetaBomMap[ck(r.codigo)][0];
            if (!ancho && receta.ancho) ancho = Number(receta.ancho);
            if (!alto && receta.alto) alto = Number(receta.alto);
        }
        r.ancho = ancho || 0;
        r.alto = alto || 0;

        if (!r.ancho || !r.alto) {
            errores.push({
                fila: key,
                codigo: r.codigo,
                pedido: r.pedido,
                error: `Código "${r.codigo}" tiene receta BOM pero sin dimensiones (ancho/alto). Defina dimensiones en la receta.`
            });
        }
    }

    if (errores.length > 0) {
        console.log('[PROD] Importacion bloqueada por errores:', errores.length);
        return { importadas: 0, errores, pasos_creados: 0, fusiones: rows.length - mergeOrder.length, costos_calculados: 0 };
    }

    const resultados = { importadas: 0, errores: [], pasos_creados: 0, fusiones: rows.length - mergeOrder.length, costos_calculados: 0 };

    for (const key of mergeOrder) {
        try {
            const r = merged[key];
            const tieneBOM = recetaBomMap[ck(r.codigo)] && recetaBomMap[ck(r.codigo)].length > 0;

            if (!tieneBOM) continue;

            const m2 = ((r.ancho / 1000) * (r.alto / 1000)) * r.cantidad;

            if (!r.kilos || r.kilos === 0) {
                const recetas = recetaBomMap[ck(r.codigo)] || [];
                for (const rec of recetas) {
                    const mp = rec.materia_prima_id ? materiaPrimaMap[rec.materia_prima_id] : null;
                    if (mp && mp.espesor_mm) {
                        r.kilos = Math.round(m2 * Number(mp.espesor_mm) * 2.5 * 100) / 100;
                        break;
                    }
                }
            }

            const familia = await buscarFamiliaParaFila(r, maestros);
            const { estaciones: estacionesFinales, mecanizadoOperaciones } = await calcularEstaciones(r, familia, maestros);

            await explosionBOM(r, recetaBomMap, materiaPrimaMap, materiasPrimas, familia, estacionesFinales, m2, resultados, mecanizadoOperaciones, maestros.ordenToEstacionId);
        } catch (eRow) {
            console.error('[PROD] Error en fila', key, ':', eRow.message);
            resultados.errores.push({ fila: key, error: eRow.message });
        }
    }

    console.log('[PROD] Importacion completada:', resultados);
    return resultados;
};

module.exports = { importarOrdenes };
