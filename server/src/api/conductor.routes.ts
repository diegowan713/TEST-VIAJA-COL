// ============================================================
// API Routes — ROL 2: Conductor
// ============================================================

import { Router, Request, Response } from 'express';
import { requireRole, auditLog } from '../middleware/auth.middleware';
import { supabaseAdmin } from '../utils/supabase';
import { TarifaService } from '../services/tarifa.service';
import { AlertaService } from '../services/alerta.service';
import { WhatsAppService } from '../services/whatsapp.service';
import type { IniciarServicioDTO } from '../types';

const router = Router();

router.use(requireRole('conductor'));

// ============================================================
// Helper: obtener conductor_id del usuario autenticado
// ============================================================
async function getConductorId(usuarioId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from('conductores')
    .select('id')
    .eq('usuario_id', usuarioId)
    .single();
  return data?.id || null;
}

// ============================================================
// SERVICIOS ASIGNADOS
// ============================================================

/**
 * GET /conductor/servicios-hoy
 * Lista de servicios asignados para hoy
 */
router.get('/servicios-hoy', async (req: Request, res: Response) => {
  try {
    const conductorId = await getConductorId(req.usuario!.id);
    if (!conductorId) {
      res.status(404).json({ error: 'Perfil de conductor no encontrado' });
      return;
    }

    const hoy = new Date().toISOString().split('T')[0];

    const { data, error } = await supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          *,
          empleado:empleados_autorizados(nombre, cedula, telefono_whatsapp, cargo),
          tipo_servicio:tipos_servicio(nombre, tarifa_base, tiempo_max_incluido_min),
          empresa_cliente:empresas_clientes(nombre)
        ),
        vehiculo:vehiculos(placa, marca, tipo, color)
      `)
      .eq('conductor_id', conductorId)
      .eq('solicitud.fecha', hoy)
      .order('solicitud(hora_programada)', { ascending: true });

    if (error) throw error;
    res.json({ servicios: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /conductor/servicios
 * Historial de servicios con filtros por fecha
 */
router.get('/servicios', async (req: Request, res: Response) => {
  try {
    const conductorId = await getConductorId(req.usuario!.id);
    if (!conductorId) {
      res.status(404).json({ error: 'Perfil de conductor no encontrado' });
      return;
    }

    const { fecha_inicio, fecha_fin, page = '1', limit = '20' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          *,
          empleado:empleados_autorizados(nombre, cedula),
          tipo_servicio:tipos_servicio(nombre),
          empresa_cliente:empresas_clientes(nombre)
        ),
        vehiculo:vehiculos(placa)
      `, { count: 'exact' })
      .eq('conductor_id', conductorId)
      .order('fecha_asignacion', { ascending: false })
      .range(offset, offset + Number(limit) - 1);

    if (fecha_inicio) query = query.gte('solicitud.fecha', fecha_inicio);
    if (fecha_fin) query = query.lte('solicitud.fecha', fecha_fin);

    const { data, error, count } = await query;
    if (error) throw error;

    res.json({ servicios: data, total: count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /conductor/servicio/:id
 * Detalle de un servicio específico
 */
router.get('/servicio/:id', async (req: Request, res: Response) => {
  try {
    const conductorId = await getConductorId(req.usuario!.id);

    const { data, error } = await supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          *,
          empleado:empleados_autorizados(nombre, cedula, telefono_whatsapp, cargo, email),
          tipo_servicio:tipos_servicio(*),
          empresa_cliente:empresas_clientes(nombre, telefono)
        ),
        vehiculo:vehiculos(*)
      `)
      .eq('id', req.params.id)
      .eq('conductor_id', conductorId)
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'Servicio no encontrado' });
      return;
    }

    res.json({ servicio: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// INICIAR SERVICIO
// ============================================================

/**
 * POST /conductor/iniciar-servicio
 * Confirma inicio con cédula del pasajero
 */
router.post('/iniciar-servicio', auditLog('iniciar_servicio', 'asignaciones'), async (req: Request, res: Response) => {
  try {
    const { asignacion_id, cedula_pasajero }: IniciarServicioDTO = req.body;
    const conductorId = await getConductorId(req.usuario!.id);

    // Verificar que la asignación pertenece al conductor
    const { data: asignacion, error } = await supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          *,
          empleado:empleados_autorizados(cedula, nombre, telefono_whatsapp)
        )
      `)
      .eq('id', asignacion_id)
      .eq('conductor_id', conductorId)
      .single();

    if (error || !asignacion) {
      res.status(404).json({ error: 'Asignación no encontrada o no pertenece a este conductor' });
      return;
    }

    if (asignacion.hora_inicio_real) {
      res.status(400).json({ error: 'Este servicio ya fue iniciado' });
      return;
    }

    // Validar cédula del pasajero
    const cedulaEmpleado = asignacion.solicitud.empleado.cedula;
    const cedulaValida = cedula_pasajero.trim() === cedulaEmpleado.trim();

    if (!cedulaValida) {
      // Registrar intento fallido pero permitir continuar con alerta
      await AlertaService.crear({
        tipo: 'inconsistencia_datos',
        asignacion_id,
        solicitud_id: asignacion.solicitud_id,
        mensaje: `Cédula no coincide al iniciar servicio. Esperada: ${cedulaEmpleado}, Ingresada: ${cedula_pasajero}`,
        datos_adicionales: { cedula_esperada: cedulaEmpleado, cedula_ingresada: cedula_pasajero },
      });

      res.status(400).json({
        error: 'La cédula ingresada no coincide con la del pasajero asignado',
        cedula_valida: false,
      });
      return;
    }

    // Registrar inicio
    const ahora = new Date().toISOString();
    await supabaseAdmin
      .from('asignaciones')
      .update({
        hora_inicio_real: ahora,
        cedula_confirmada: cedula_pasajero,
        cedula_valida: true,
      })
      .eq('id', asignacion_id);

    // Actualizar estado de la solicitud
    await supabaseAdmin
      .from('solicitudes')
      .update({ estado: 'en_curso' })
      .eq('id', asignacion.solicitud_id);

    // Notificar al pasajero
    await WhatsAppService.notificarPasajeroEstado({
      telefonoPasajero: asignacion.solicitud.empleado.telefono_whatsapp,
      estado: 'en_curso',
    });

    // Verificar retraso respecto a hora programada
    const horaProgramada = new Date(`${asignacion.solicitud.fecha}T${asignacion.solicitud.hora_programada}`);
    const diffMin = (new Date(ahora).getTime() - horaProgramada.getTime()) / 60000;

    if (diffMin > 30) {
      await AlertaService.crear({
        tipo: 'retraso_inicio',
        asignacion_id,
        solicitud_id: asignacion.solicitud_id,
        mensaje: `Servicio #${asignacion.solicitud.numero_solicitud} inició con ${Math.round(diffMin)} minutos de retraso.`,
        datos_adicionales: { minutos_retraso: Math.round(diffMin) },
      });
    }

    res.json({
      message: 'Servicio iniciado correctamente',
      hora_inicio: ahora,
      cedula_valida: true,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// FINALIZAR SERVICIO
// ============================================================

/**
 * POST /conductor/finalizar-servicio
 * Registra fin del servicio y calcula tarifa
 */
router.post('/finalizar-servicio', auditLog('finalizar_servicio', 'asignaciones'), async (req: Request, res: Response) => {
  try {
    const { asignacion_id } = req.body;
    const conductorId = await getConductorId(req.usuario!.id);

    // Verificar asignación
    const { data: asignacion } = await supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          numero_solicitud,
          empleado:empleados_autorizados(telefono_whatsapp)
        )
      `)
      .eq('id', asignacion_id)
      .eq('conductor_id', conductorId)
      .single();

    if (!asignacion) {
      res.status(404).json({ error: 'Asignación no encontrada' });
      return;
    }

    if (!asignacion.hora_inicio_real) {
      res.status(400).json({ error: 'No se puede finalizar un servicio que no ha sido iniciado' });
      return;
    }

    if (asignacion.hora_fin_real) {
      res.status(400).json({ error: 'Este servicio ya fue finalizado' });
      return;
    }

    // Registrar fin y calcular tarifa usando la función de DB
    const { data: resultado, error } = await supabaseAdmin
      .rpc('finalizar_y_calcular_servicio', {
        p_asignacion_id: asignacion_id,
      });

    if (error) throw error;

    // También calcular con el servicio de TypeScript para tener desglose
    const tarifaDetalle = await TarifaService.calcularParaAsignacion(asignacion_id);

    // Notificar al pasajero
    await WhatsAppService.notificarPasajeroEstado({
      telefonoPasajero: asignacion.solicitud.empleado.telefono_whatsapp,
      estado: 'finalizado',
    });

    res.json({
      message: 'Servicio finalizado correctamente',
      tarifa: tarifaDetalle,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
