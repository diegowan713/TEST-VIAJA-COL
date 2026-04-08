// ============================================================
// API Routes — ROL 4: Autorizador (Empresa Cliente)
// ============================================================

import { Router, Request, Response } from 'express';
import { requireRole, auditLog } from '../middleware/auth.middleware';
import { supabaseAdmin } from '../utils/supabase';
import { WhatsAppService } from '../services/whatsapp.service';
import type { AutorizarServicioDTO } from '../types';

const router = Router();

router.use(requireRole('autorizador'));

// ============================================================
// SOLICITUDES DE SU EMPRESA
// ============================================================

/**
 * GET /autorizador/solicitudes
 * Listar solicitudes de empleados de su empresa
 */
router.get('/solicitudes', async (req: Request, res: Response) => {
  try {
    const empresaId = req.usuario!.empresa_cliente_id;
    if (!empresaId) {
      res.status(400).json({ error: 'Usuario no asociado a una empresa cliente' });
      return;
    }

    const { estado, fecha, empleado_id, page = '1', limit = '20' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = supabaseAdmin
      .from('solicitudes')
      .select(`
        *,
        empleado:empleados_autorizados(nombre, cedula, cargo),
        tipo_servicio:tipos_servicio(nombre, tarifa_base),
        asignacion:asignaciones(
          hora_inicio_real, hora_fin_real, duracion_min,
          tarifa_total, tiempo_excedido_min, bloques_extra, costo_extra,
          conductor:conductores(nombre),
          vehiculo:vehiculos(placa)
        )
      `, { count: 'exact' })
      .eq('empresa_cliente_id', empresaId)
      .order('created_at', { ascending: false })
      .range(offset, offset + Number(limit) - 1);

    if (estado) query = query.eq('estado', estado);
    if (fecha) query = query.eq('fecha', fecha);
    if (empleado_id) query = query.eq('empleado_id', empleado_id);

    const { data, error, count } = await query;
    if (error) throw error;

    res.json({ solicitudes: data, total: count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /autorizador/autorizar
 * Autorizar o rechazar una solicitud
 */
router.post('/autorizar', auditLog('autorizar_solicitud', 'solicitudes'), async (req: Request, res: Response) => {
  try {
    const { solicitud_id, autorizado, observaciones }: AutorizarServicioDTO = req.body;
    const empresaId = req.usuario!.empresa_cliente_id;

    // Verificar que la solicitud pertenece a la empresa del autorizador
    const { data: solicitud, error: errSol } = await supabaseAdmin
      .from('solicitudes')
      .select(`
        *,
        empleado:empleados_autorizados(nombre, telefono_whatsapp),
        tipo_servicio:tipos_servicio(nombre),
        empresa_cliente:empresas_clientes(nombre)
      `)
      .eq('id', solicitud_id)
      .eq('empresa_cliente_id', empresaId)
      .single();

    if (errSol || !solicitud) {
      res.status(404).json({ error: 'Solicitud no encontrada o no pertenece a su empresa' });
      return;
    }

    if (solicitud.estado !== 'pendiente_autorizacion') {
      res.status(400).json({ error: `La solicitud no está pendiente de autorización. Estado: ${solicitud.estado}` });
      return;
    }

    const nuevoEstado = autorizado ? 'autorizada' : 'rechazada';

    // Actualizar solicitud
    await supabaseAdmin
      .from('solicitudes')
      .update({
        estado: nuevoEstado,
        autorizado_por: req.usuario!.id,
        fecha_autorizacion: new Date().toISOString(),
        motivo_rechazo: autorizado ? null : observaciones,
        observaciones: autorizado ? observaciones : solicitud.observaciones,
      })
      .eq('id', solicitud_id);

    // Notificar al pasajero
    await WhatsAppService.notificarPasajeroEstado({
      telefonoPasajero: solicitud.empleado.telefono_whatsapp,
      estado: autorizado ? 'autorizado' : 'rechazado',
      detalles: {
        motivoRechazo: observaciones,
      },
    });

    // Si fue autorizada, notificar al admin transportista
    if (autorizado) {
      const { data: transportista } = await supabaseAdmin
        .from('empresa_transportista')
        .select('whatsapp_admin')
        .limit(1)
        .single();

      if (transportista?.whatsapp_admin) {
        await WhatsAppService.alertaNuevaSolicitud({
          telefonoAdmin: transportista.whatsapp_admin,
          nombrePasajero: solicitud.empleado.nombre,
          empresa: solicitud.empresa_cliente.nombre,
          tipoServicio: solicitud.tipo_servicio.nombre,
          direccionRecogida: solicitud.direccion_recogida,
          direccionDestino: solicitud.direccion_destino,
          fecha: solicitud.fecha,
          hora: solicitud.hora_programada,
          numeroSolicitud: solicitud.numero_solicitud,
        });
      }
    }

    res.json({
      message: `Solicitud ${autorizado ? 'autorizada' : 'rechazada'} exitosamente`,
      estado: nuevoEstado,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// ESTADÍSTICAS
// ============================================================

/**
 * GET /autorizador/estadisticas
 */
router.get('/estadisticas', async (req: Request, res: Response) => {
  try {
    const empresaId = req.usuario!.empresa_cliente_id;
    const fechaInicio = (req.query.fecha_inicio as string) || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    const fechaFin = (req.query.fecha_fin as string) || new Date().toISOString().split('T')[0];

    const { data, error } = await supabaseAdmin.rpc('stats_empresa_cliente', {
      p_empresa_id: empresaId,
      p_fecha_inicio: fechaInicio,
      p_fecha_fin: fechaFin,
    });

    if (error) throw error;

    // Desglose por tipo de servicio
    const { data: porTipo } = await supabaseAdmin
      .from('solicitudes')
      .select('tipo_servicio:tipos_servicio(nombre), estado')
      .eq('empresa_cliente_id', empresaId)
      .gte('fecha', fechaInicio)
      .lte('fecha', fechaFin);

    // Desglose por empleado
    const { data: porEmpleado } = await supabaseAdmin
      .from('solicitudes')
      .select(`
        empleado:empleados_autorizados(nombre, cedula),
        asignacion:asignaciones(tarifa_total)
      `)
      .eq('empresa_cliente_id', empresaId)
      .eq('estado', 'finalizada')
      .gte('fecha', fechaInicio)
      .lte('fecha', fechaFin);

    res.json({
      resumen: data,
      por_tipo: porTipo,
      por_empleado: porEmpleado,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// GESTIÓN DE EMPLEADOS
// ============================================================

/**
 * GET /autorizador/empleados
 * Lista de empleados autorizados de su empresa
 */
router.get('/empleados', async (req: Request, res: Response) => {
  try {
    const empresaId = req.usuario!.empresa_cliente_id;
    const { data, error } = await supabaseAdmin
      .from('empleados_autorizados')
      .select('*')
      .eq('empresa_cliente_id', empresaId)
      .order('nombre');

    if (error) throw error;
    res.json({ empleados: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /autorizador/empleados
 */
router.post('/empleados', auditLog('crear_empleado', 'empleados_autorizados'), async (req: Request, res: Response) => {
  try {
    const empresaId = req.usuario!.empresa_cliente_id;
    const { data, error } = await supabaseAdmin
      .from('empleados_autorizados')
      .insert({ ...req.body, empresa_cliente_id: empresaId })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ empleado: data });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * PUT /autorizador/empleados/:id
 */
router.put('/empleados/:id', auditLog('editar_empleado', 'empleados_autorizados'), async (req: Request, res: Response) => {
  try {
    const empresaId = req.usuario!.empresa_cliente_id;
    const { data, error } = await supabaseAdmin
      .from('empleados_autorizados')
      .update(req.body)
      .eq('id', req.params.id)
      .eq('empresa_cliente_id', empresaId)
      .select()
      .single();

    if (error) throw error;
    res.json({ empleado: data });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
