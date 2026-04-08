// ============================================================
// API Routes — ROL 1: Administrador Transportista
// ============================================================

import { Router, Request, Response } from 'express';
import { requireRole, auditLog } from '../middleware/auth.middleware';
import { supabaseAdmin } from '../utils/supabase';
import { WhatsAppService } from '../services/whatsapp.service';
import { AlertaService } from '../services/alerta.service';
import type { AsignarServicioDTO } from '../types';

const router = Router();

// Todas las rutas requieren rol admin_transportista
router.use(requireRole('admin_transportista'));

// ============================================================
// DASHBOARD
// ============================================================

/**
 * GET /admin/dashboard
 * Estadísticas generales del dashboard
 */
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const fechaInicio = (req.query.fecha_inicio as string) || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    const fechaFin = (req.query.fecha_fin as string) || new Date().toISOString().split('T')[0];

    const { data, error } = await supabaseAdmin.rpc('stats_admin_transportista', {
      p_fecha_inicio: fechaInicio,
      p_fecha_fin: fechaFin,
    });

    if (error) throw error;
    res.json({ stats: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /admin/ranking-conductores
 */
router.get('/ranking-conductores', async (req: Request, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin.rpc('ranking_conductores', {
      p_limit: Number(req.query.limit) || 10,
    });
    if (error) throw error;
    res.json({ ranking: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// SOLICITUDES
// ============================================================

/**
 * GET /admin/solicitudes
 * Listar solicitudes con filtros
 */
router.get('/solicitudes', async (req: Request, res: Response) => {
  try {
    const { estado, fecha, empresa_id, page = '1', limit = '20' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = supabaseAdmin
      .from('solicitudes')
      .select(`
        *,
        empleado:empleados_autorizados(nombre, cedula, telefono_whatsapp),
        tipo_servicio:tipos_servicio(nombre, tarifa_base),
        empresa_cliente:empresas_clientes(nombre),
        asignacion:asignaciones(
          *,
          conductor:conductores(nombre, telefono_whatsapp),
          vehiculo:vehiculos(placa, marca, tipo)
        )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + Number(limit) - 1);

    if (estado) query = query.eq('estado', estado);
    if (fecha) query = query.eq('fecha', fecha);
    if (empresa_id) query = query.eq('empresa_cliente_id', empresa_id);

    const { data, error, count } = await query;
    if (error) throw error;

    res.json({
      solicitudes: data,
      total: count,
      pagina: Number(page),
      por_pagina: Number(limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /admin/asignar-servicio
 * Asignar conductor y vehículo a una solicitud autorizada
 */
router.post('/asignar-servicio', auditLog('asignar_servicio', 'asignaciones'), async (req: Request, res: Response) => {
  try {
    const { solicitud_id, conductor_id, vehiculo_id }: AsignarServicioDTO = req.body;

    // Validar que la solicitud esté autorizada
    const { data: solicitud, error: errSol } = await supabaseAdmin
      .from('solicitudes')
      .select(`
        *,
        empleado:empleados_autorizados(nombre, cedula, telefono_whatsapp),
        tipo_servicio:tipos_servicio(nombre),
        empresa_cliente:empresas_clientes(nombre)
      `)
      .eq('id', solicitud_id)
      .single();

    if (errSol || !solicitud) {
      res.status(404).json({ error: 'Solicitud no encontrada' });
      return;
    }

    if (solicitud.estado !== 'autorizada') {
      res.status(400).json({ error: `La solicitud no está en estado "autorizada". Estado actual: ${solicitud.estado}` });
      return;
    }

    // Obtener datos del conductor y vehículo
    const [conductorRes, vehiculoRes] = await Promise.all([
      supabaseAdmin.from('conductores').select('*').eq('id', conductor_id).eq('estado', 'activo').single(),
      supabaseAdmin.from('vehiculos').select('*').eq('id', vehiculo_id).eq('estado', 'activo').single(),
    ]);

    if (!conductorRes.data) {
      res.status(400).json({ error: 'Conductor no encontrado o inactivo' });
      return;
    }
    if (!vehiculoRes.data) {
      res.status(400).json({ error: 'Vehículo no encontrado o inactivo' });
      return;
    }

    const conductor = conductorRes.data;
    const vehiculo = vehiculoRes.data;

    // Crear asignación
    const { data: asignacion, error: errAsig } = await supabaseAdmin
      .from('asignaciones')
      .insert({
        solicitud_id,
        conductor_id,
        vehiculo_id,
      })
      .select()
      .single();

    if (errAsig) throw errAsig;

    // Actualizar estado de la solicitud
    await supabaseAdmin
      .from('solicitudes')
      .update({ estado: 'asignada' })
      .eq('id', solicitud_id);

    // Notificar al conductor por WhatsApp
    await WhatsAppService.notificarAsignacionConductor({
      telefonoConductor: conductor.telefono_whatsapp,
      nombrePasajero: solicitud.empleado.nombre,
      direccionRecogida: solicitud.direccion_recogida,
      direccionDestino: solicitud.direccion_destino,
      horaProgamada: solicitud.hora_programada,
      fecha: solicitud.fecha,
      tipoServicio: solicitud.tipo_servicio.nombre,
      placa: vehiculo.placa,
    });

    // Notificar al pasajero
    await WhatsAppService.notificarPasajeroEstado({
      telefonoPasajero: solicitud.empleado.telefono_whatsapp,
      estado: 'asignado',
      detalles: {
        conductorNombre: conductor.nombre,
        conductorTelefono: conductor.telefono_whatsapp,
        placa: vehiculo.placa,
        vehiculoTipo: vehiculo.tipo,
      },
    });

    res.json({ message: 'Servicio asignado exitosamente', asignacion });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// GESTIÓN DE FLOTA (Vehículos)
// ============================================================

router.get('/vehiculos', async (_req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('vehiculos').select('*').order('placa');
  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json({ vehiculos: data });
});

router.post('/vehiculos', auditLog('crear_vehiculo', 'vehiculos'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('vehiculos').insert(req.body).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.status(201).json({ vehiculo: data });
});

router.put('/vehiculos/:id', auditLog('editar_vehiculo', 'vehiculos'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('vehiculos').update(req.body).eq('id', req.params.id).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.json({ vehiculo: data });
});

// ============================================================
// GESTIÓN DE CONDUCTORES
// ============================================================

router.get('/conductores', async (_req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('conductores').select('*').order('nombre');
  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json({ conductores: data });
});

router.post('/conductores', auditLog('crear_conductor', 'conductores'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('conductores').insert(req.body).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.status(201).json({ conductor: data });
});

router.put('/conductores/:id', auditLog('editar_conductor', 'conductores'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('conductores').update(req.body).eq('id', req.params.id).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.json({ conductor: data });
});

// ============================================================
// TIPOS DE SERVICIO Y TARIFAS
// ============================================================

router.get('/tipos-servicio', async (_req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('tipos_servicio').select('*').order('nombre');
  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json({ tipos_servicio: data });
});

router.post('/tipos-servicio', auditLog('crear_tipo_servicio', 'tipos_servicio'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('tipos_servicio').insert(req.body).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.status(201).json({ tipo_servicio: data });
});

router.put('/tipos-servicio/:id', auditLog('editar_tipo_servicio', 'tipos_servicio'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('tipos_servicio').update(req.body).eq('id', req.params.id).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.json({ tipo_servicio: data });
});

// ============================================================
// ALERTAS
// ============================================================

router.get('/alertas', async (req: Request, res: Response) => {
  try {
    const soloAbiertas = req.query.abiertas === 'true';
    let query = supabaseAdmin
      .from('alertas')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (soloAbiertas) {
      query = query.eq('resuelta', false);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json({ alertas: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/alertas/:id/resolver', async (req: Request, res: Response) => {
  try {
    await AlertaService.resolver(req.params.id, req.usuario!.id, req.body.notas);
    res.json({ message: 'Alerta resuelta' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// EMPRESAS CLIENTES
// ============================================================

router.get('/empresas', async (_req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('empresas_clientes').select('*').order('nombre');
  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json({ empresas: data });
});

router.post('/empresas', auditLog('crear_empresa', 'empresas_clientes'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('empresas_clientes').insert(req.body).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.status(201).json({ empresa: data });
});

router.put('/empresas/:id', auditLog('editar_empresa', 'empresas_clientes'), async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin.from('empresas_clientes').update(req.body).eq('id', req.params.id).select().single();
  if (error) { res.status(400).json({ error: error.message }); return; }
  res.json({ empresa: data });
});

export default router;
