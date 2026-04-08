// ============================================================
// API Routes — Reportes y Exportación (Transversal)
// ============================================================

import { Router, Request, Response } from 'express';
import { requireRole } from '../middleware/auth.middleware';
import { supabaseAdmin } from '../utils/supabase';
import { TarifaService } from '../services/tarifa.service';

const router = Router();

// Accesible para admin_transportista y autorizador
router.use(requireRole('admin_transportista', 'autorizador'));

// ============================================================
// Servicios por día (para gráficas)
// ============================================================
router.get('/servicios-por-dia', async (req: Request, res: Response) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query;
    const empresaId = req.usuario!.empresa_cliente_id;

    let query = supabaseAdmin
      .from('solicitudes')
      .select('fecha, estado');

    if (fecha_inicio) query = query.gte('fecha', fecha_inicio);
    if (fecha_fin) query = query.lte('fecha', fecha_fin);

    // Si es autorizador, solo su empresa
    if (req.usuario!.rol === 'autorizador' && empresaId) {
      query = query.eq('empresa_cliente_id', empresaId);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Agrupar por fecha
    const agrupado: Record<string, { total: number; finalizados: number; cancelados: number }> = {};
    for (const s of data || []) {
      if (!agrupado[s.fecha]) {
        agrupado[s.fecha] = { total: 0, finalizados: 0, cancelados: 0 };
      }
      agrupado[s.fecha].total++;
      if (s.estado === 'finalizada') agrupado[s.fecha].finalizados++;
      if (s.estado === 'cancelada') agrupado[s.fecha].cancelados++;
    }

    const resultado = Object.entries(agrupado)
      .map(([fecha, stats]) => ({ fecha, ...stats }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    res.json({ datos: resultado });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// Distribución por tipo de servicio
// ============================================================
router.get('/por-tipo-servicio', async (req: Request, res: Response) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query;
    const empresaId = req.usuario!.empresa_cliente_id;

    let query = supabaseAdmin
      .from('solicitudes')
      .select(`
        tipo_servicio:tipos_servicio(nombre),
        asignacion:asignaciones(tarifa_total, duracion_min)
      `)
      .eq('estado', 'finalizada');

    if (fecha_inicio) query = query.gte('fecha', fecha_inicio as string);
    if (fecha_fin) query = query.lte('fecha', fecha_fin as string);
    if (req.usuario!.rol === 'autorizador' && empresaId) {
      query = query.eq('empresa_cliente_id', empresaId);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Agrupar por tipo
    const agrupado: Record<string, { cantidad: number; costo_total: number; duracion_total: number }> = {};
    for (const s of data || []) {
      const nombre = (s as any).tipo_servicio?.nombre || 'Sin tipo';
      if (!agrupado[nombre]) {
        agrupado[nombre] = { cantidad: 0, costo_total: 0, duracion_total: 0 };
      }
      agrupado[nombre].cantidad++;
      agrupado[nombre].costo_total += Number((s as any).asignacion?.tarifa_total || 0);
      agrupado[nombre].duracion_total += Number((s as any).asignacion?.duracion_min || 0);
    }

    const resultado = Object.entries(agrupado).map(([tipo, stats]) => ({
      tipo,
      ...stats,
      duracion_promedio: stats.cantidad > 0 ? Math.round(stats.duracion_total / stats.cantidad) : 0,
      costo_promedio: stats.cantidad > 0 ? Math.round(stats.costo_total / stats.cantidad) : 0,
    }));

    res.json({ datos: resultado });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// Servicios con tiempo excedido
// ============================================================
router.get('/excedentes', async (req: Request, res: Response) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query;

    let query = supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          numero_solicitud, fecha,
          empleado:empleados_autorizados(nombre),
          tipo_servicio:tipos_servicio(nombre),
          empresa_cliente:empresas_clientes(nombre)
        ),
        conductor:conductores(nombre)
      `)
      .gt('tiempo_excedido_min', 0)
      .order('tiempo_excedido_min', { ascending: false });

    const { data, error } = await query;
    if (error) throw error;

    res.json({ excedentes: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// Simular tarifa (cotización)
// ============================================================
router.post('/simular-tarifa', async (req: Request, res: Response) => {
  try {
    const { tipo_servicio_id, duracion_estimada_min, hora_inicio, es_festivo } = req.body;

    const resultado = await TarifaService.simular({
      tipo_servicio_id,
      duracion_estimada_min,
      hora_inicio,
      es_festivo,
    });

    res.json({ tarifa: resultado });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ============================================================
// Exportar datos (JSON para que el frontend genere Excel/PDF)
// ============================================================
router.get('/exportar', async (req: Request, res: Response) => {
  try {
    const { fecha_inicio, fecha_fin, formato = 'json' } = req.query;
    const empresaId = req.usuario!.empresa_cliente_id;

    let query = supabaseAdmin
      .from('solicitudes')
      .select(`
        numero_solicitud, estado, fecha, hora_programada,
        direccion_recogida, direccion_destino, observaciones,
        empleado:empleados_autorizados(nombre, cedula, cargo),
        tipo_servicio:tipos_servicio(nombre, tarifa_base),
        empresa_cliente:empresas_clientes(nombre),
        asignacion:asignaciones(
          hora_inicio_real, hora_fin_real, duracion_min,
          tarifa_base_aplicada, costo_extra, recargo_aplicado, tarifa_total,
          bloques_extra, tiempo_excedido_min,
          conductor:conductores(nombre),
          vehiculo:vehiculos(placa)
        )
      `)
      .order('fecha', { ascending: false });

    if (fecha_inicio) query = query.gte('fecha', fecha_inicio as string);
    if (fecha_fin) query = query.lte('fecha', fecha_fin as string);
    if (req.usuario!.rol === 'autorizador' && empresaId) {
      query = query.eq('empresa_cliente_id', empresaId);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Aplanar datos para exportación
    const registros = (data || []).map((s: any) => ({
      numero: s.numero_solicitud,
      estado: s.estado,
      fecha: s.fecha,
      hora_programada: s.hora_programada,
      pasajero: s.empleado?.nombre,
      cedula: s.empleado?.cedula,
      cargo: s.empleado?.cargo,
      empresa: s.empresa_cliente?.nombre,
      tipo_servicio: s.tipo_servicio?.nombre,
      direccion_recogida: s.direccion_recogida,
      direccion_destino: s.direccion_destino,
      conductor: s.asignacion?.conductor?.nombre || '',
      vehiculo: s.asignacion?.vehiculo?.placa || '',
      hora_inicio: s.asignacion?.hora_inicio_real || '',
      hora_fin: s.asignacion?.hora_fin_real || '',
      duracion_min: s.asignacion?.duracion_min || '',
      tarifa_base: s.asignacion?.tarifa_base_aplicada || '',
      costo_extra: s.asignacion?.costo_extra || '',
      recargo: s.asignacion?.recargo_aplicado || '',
      tarifa_total: s.asignacion?.tarifa_total || '',
      bloques_extra: s.asignacion?.bloques_extra || '',
      tiempo_excedido: s.asignacion?.tiempo_excedido_min || '',
    }));

    res.json({ registros, total: registros.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
