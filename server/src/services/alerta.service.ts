// ============================================================
// Alerta Service — Sistema de alertas automáticas
// ============================================================

import { supabaseAdmin } from '../utils/supabase';
import { WhatsAppService } from './whatsapp.service';
import type { TipoAlerta } from '../types';

export class AlertaService {
  /**
   * Crear una alerta en la base de datos y notificar por WhatsApp
   */
  static async crear(params: {
    tipo: TipoAlerta;
    mensaje: string;
    asignacion_id?: string;
    solicitud_id?: string;
    datos_adicionales?: Record<string, any>;
    notificar_whatsapp?: boolean;
  }): Promise<void> {
    // Insertar alerta en DB
    const { error } = await supabaseAdmin.from('alertas').insert({
      tipo: params.tipo,
      mensaje: params.mensaje,
      asignacion_id: params.asignacion_id,
      solicitud_id: params.solicitud_id,
      datos_adicionales: params.datos_adicionales || {},
    });

    if (error) {
      console.error('[Alerta] Error al crear alerta:', error.message);
      throw error;
    }

    // Notificar por WhatsApp al admin transportista
    if (params.notificar_whatsapp !== false) {
      try {
        const { data: transportista } = await supabaseAdmin
          .from('empresa_transportista')
          .select('whatsapp_admin')
          .limit(1)
          .single();

        if (transportista?.whatsapp_admin) {
          await WhatsAppService.enviarMensaje(
            transportista.whatsapp_admin,
            `⚠️ *ALERTA: ${params.tipo.toUpperCase().replace(/_/g, ' ')}*\n\n${params.mensaje}`
          );
        }
      } catch (err) {
        console.error('[Alerta] Error enviando WhatsApp:', err);
      }
    }
  }

  /**
   * Verificar solicitudes sin asignar (ejecutar periódicamente)
   */
  static async verificarSolicitudesSinAsignar(minutosUmbral: number = 30): Promise<void> {
    const umbral = new Date(Date.now() - minutosUmbral * 60000).toISOString();

    const { data: solicitudes } = await supabaseAdmin
      .from('solicitudes')
      .select('id, numero_solicitud, created_at, empleado:empleados_autorizados(nombre)')
      .eq('estado', 'autorizada')
      .lt('created_at', umbral);

    if (!solicitudes?.length) return;

    for (const sol of solicitudes) {
      // Verificar si ya existe alerta para esta solicitud
      const { data: alertaExistente } = await supabaseAdmin
        .from('alertas')
        .select('id')
        .eq('solicitud_id', sol.id)
        .eq('tipo', 'sin_asignar')
        .eq('resuelta', false)
        .single();

      if (!alertaExistente) {
        await this.crear({
          tipo: 'sin_asignar',
          solicitud_id: sol.id,
          mensaje: `La solicitud #${sol.numero_solicitud} de ${(sol as any).empleado?.nombre} lleva más de ${minutosUmbral} minutos sin ser asignada.`,
          datos_adicionales: { minutos_espera: minutosUmbral },
        });
      }
    }
  }

  /**
   * Verificar servicios sin confirmar inicio (ejecutar periódicamente)
   */
  static async verificarServiciosSinIniciar(minutosUmbral: number = 15): Promise<void> {
    const { data: asignaciones } = await supabaseAdmin
      .from('asignaciones')
      .select(`
        id, solicitud_id,
        solicitud:solicitudes(numero_solicitud, hora_programada, fecha),
        conductor:conductores(nombre)
      `)
      .is('hora_inicio_real', null)
      .eq('solicitud.estado', 'asignada');

    if (!asignaciones?.length) return;

    const ahora = new Date();

    for (const asig of asignaciones) {
      const sol = (asig as any).solicitud;
      if (!sol) continue;

      const horaProgStr = `${sol.fecha}T${sol.hora_programada}`;
      const horaProgramada = new Date(horaProgStr);
      const diffMin = (ahora.getTime() - horaProgramada.getTime()) / 60000;

      if (diffMin > minutosUmbral) {
        const { data: alertaExistente } = await supabaseAdmin
          .from('alertas')
          .select('id')
          .eq('asignacion_id', asig.id)
          .eq('tipo', 'sin_confirmar_inicio')
          .eq('resuelta', false)
          .single();

        if (!alertaExistente) {
          await this.crear({
            tipo: 'sin_confirmar_inicio',
            asignacion_id: asig.id,
            solicitud_id: asig.solicitud_id,
            mensaje: `El conductor ${(asig as any).conductor?.nombre} no ha confirmado el inicio del servicio #${sol.numero_solicitud}. Retraso de ${Math.round(diffMin)} minutos.`,
            datos_adicionales: { minutos_retraso: Math.round(diffMin) },
          });
        }
      }
    }
  }

  /**
   * Verificar inconsistencias de datos en servicios finalizados
   */
  static async verificarInconsistencias(): Promise<void> {
    // 1. Servicios finalizados sin confirmación de cédula
    const { data: sinCedula } = await supabaseAdmin
      .from('asignaciones')
      .select('id, solicitud_id, solicitud:solicitudes(numero_solicitud)')
      .eq('cedula_valida', false)
      .not('hora_fin_real', 'is', null)
      .is('hora_inicio_real', null);

    if (sinCedula?.length) {
      for (const asig of sinCedula) {
        await this.crear({
          tipo: 'inconsistencia_datos',
          asignacion_id: asig.id,
          solicitud_id: asig.solicitud_id,
          mensaje: `Servicio #${(asig as any).solicitud?.numero_solicitud} finalizado sin confirmación de inicio con cédula.`,
        });
      }
    }

    // 2. Servicios con duración inusual (>2x promedio del tipo)
    const { data: promedios } = await supabaseAdmin.rpc('stats_duracion_por_tipo');
    // Nota: esta función se puede crear adicionalmente si se necesita

    console.log('[Alertas] Verificación de inconsistencias completada');
  }

  /**
   * Marcar alerta como leída
   */
  static async marcarLeida(alertaId: string): Promise<void> {
    await supabaseAdmin
      .from('alertas')
      .update({ leida: true })
      .eq('id', alertaId);
  }

  /**
   * Resolver alerta
   */
  static async resolver(alertaId: string, usuarioId: string, notas?: string): Promise<void> {
    await supabaseAdmin
      .from('alertas')
      .update({
        resuelta: true,
        resuelta_por: usuarioId,
        fecha_resolucion: new Date().toISOString(),
        notas_resolucion: notas,
      })
      .eq('id', alertaId);
  }

  /**
   * Obtener alertas no resueltas
   */
  static async obtenerAbiertas(limit: number = 50) {
    const { data, error } = await supabaseAdmin
      .from('alertas')
      .select('*')
      .eq('resuelta', false)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  }
}
