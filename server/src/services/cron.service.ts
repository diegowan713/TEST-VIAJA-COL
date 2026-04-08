// ============================================================
// Cron Service — Tareas programadas periódicas
// ============================================================

import { AlertaService } from './alerta.service';
import { supabaseAdmin } from '../utils/supabase';

export class CronService {
  private intervalIds: NodeJS.Timeout[] = [];

  /**
   * Iniciar todas las tareas programadas
   */
  start(): void {
    console.log('[Cron] Iniciando tareas programadas...');

    // Cada 5 minutos: verificar solicitudes sin asignar
    this.intervalIds.push(
      setInterval(async () => {
        try {
          console.log('[Cron] Verificando solicitudes sin asignar...');
          await AlertaService.verificarSolicitudesSinAsignar(30);
        } catch (err) {
          console.error('[Cron] Error en verificarSolicitudesSinAsignar:', err);
        }
      }, 5 * 60 * 1000)
    );

    // Cada 5 minutos: verificar servicios sin confirmar inicio
    this.intervalIds.push(
      setInterval(async () => {
        try {
          console.log('[Cron] Verificando servicios sin iniciar...');
          await AlertaService.verificarServiciosSinIniciar(15);
        } catch (err) {
          console.error('[Cron] Error en verificarServiciosSinIniciar:', err);
        }
      }, 5 * 60 * 1000)
    );

    // Cada 15 minutos: verificar inconsistencias
    this.intervalIds.push(
      setInterval(async () => {
        try {
          console.log('[Cron] Verificando inconsistencias...');
          await AlertaService.verificarInconsistencias();
        } catch (err) {
          console.error('[Cron] Error en verificarInconsistencias:', err);
        }
      }, 15 * 60 * 1000)
    );

    // Cada hora: limpiar sesiones de WhatsApp expiradas (>30 min sin actividad)
    this.intervalIds.push(
      setInterval(async () => {
        try {
          const umbral = new Date(Date.now() - 30 * 60 * 1000).toISOString();
          await supabaseAdmin
            .from('whatsapp_sessions')
            .update({
              estado_conversacion: 'inicio',
              datos_temporales: {},
            })
            .lt('ultimo_mensaje_at', umbral)
            .neq('estado_conversacion', 'inicio');

          console.log('[Cron] Sesiones WhatsApp expiradas limpiadas');
        } catch (err) {
          console.error('[Cron] Error limpiando sesiones:', err);
        }
      }, 60 * 60 * 1000)
    );

    // Primer día del mes a medianoche: reset contadores mensuales
    this.intervalIds.push(
      setInterval(async () => {
        const now = new Date();
        if (now.getDate() === 1 && now.getHours() === 0 && now.getMinutes() < 5) {
          try {
            await supabaseAdmin.rpc('reset_servicios_mensuales');
            console.log('[Cron] Contadores mensuales reseteados');
          } catch (err) {
            console.error('[Cron] Error reseteando contadores:', err);
          }
        }
      }, 5 * 60 * 1000)
    );

    console.log('[Cron] Tareas programadas iniciadas correctamente');
  }

  /**
   * Detener todas las tareas
   */
  stop(): void {
    this.intervalIds.forEach(clearInterval);
    this.intervalIds = [];
    console.log('[Cron] Tareas programadas detenidas');
  }
}
