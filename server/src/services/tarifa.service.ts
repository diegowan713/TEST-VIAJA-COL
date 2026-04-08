// ============================================================
// Tarifa Service — Motor de cálculo de tarifas
// ============================================================

import { supabaseAdmin } from '../utils/supabase';
import type { TipoServicio } from '../types';

export interface ResultadoTarifa {
  duracion_min: number;
  tiempo_excedido_min: number;
  bloques_extra: number;
  tarifa_base: number;
  costo_extra: number;
  recargo_nocturno: number;
  recargo_festivo: number;
  recargo_total: number;
  tarifa_total: number;
  desglose: string[];
}

export class TarifaService {
  /**
   * Calcular tarifa dado un tipo de servicio, hora inicio y hora fin
   */
  static calcular(
    tipoServicio: TipoServicio,
    horaInicio: Date,
    horaFin: Date,
    esFestivo: boolean = false
  ): ResultadoTarifa {
    const desglose: string[] = [];

    // Duración en minutos
    const diffMs = horaFin.getTime() - horaInicio.getTime();
    const duracionMin = Math.round(diffMs / 60000);

    if (duracionMin < 0) {
      throw new Error('La hora de fin no puede ser anterior a la hora de inicio');
    }

    desglose.push(`Duración del servicio: ${duracionMin} minutos`);

    // Tiempo excedido
    const tiempoExcedido = Math.max(0, duracionMin - tipoServicio.tiempo_max_incluido_min);
    if (tiempoExcedido > 0) {
      desglose.push(`Tiempo excedido: ${tiempoExcedido} min (máximo incluido: ${tipoServicio.tiempo_max_incluido_min} min)`);
    }

    // Bloques extra
    let bloquesExtra = 0;
    if (tiempoExcedido > 0 && tipoServicio.bloque_extra_min > 0) {
      bloquesExtra = Math.ceil(tiempoExcedido / tipoServicio.bloque_extra_min);
      desglose.push(`Bloques adicionales: ${bloquesExtra} × ${tipoServicio.bloque_extra_min} min`);
    }

    const tarifaBase = tipoServicio.tarifa_base;
    const costoExtra = bloquesExtra * tipoServicio.costo_bloque_extra;

    desglose.push(`Tarifa base: $${tarifaBase.toLocaleString()}`);
    if (costoExtra > 0) {
      desglose.push(`Costo tiempo extra: ${bloquesExtra} × $${tipoServicio.costo_bloque_extra.toLocaleString()} = $${costoExtra.toLocaleString()}`);
    }

    // Recargo nocturno
    let recargoNocturno = 0;
    const horaInicioTime = horaInicio.getHours() * 100 + horaInicio.getMinutes();
    const [hInicioNocH, hInicioNocM] = tipoServicio.hora_inicio_nocturno.split(':').map(Number);
    const [hFinNocH, hFinNocM] = tipoServicio.hora_fin_nocturno.split(':').map(Number);
    const inicioNocturno = hInicioNocH * 100 + hInicioNocM;
    const finNocturno = hFinNocH * 100 + hFinNocM;

    const esNocturno = horaInicioTime >= inicioNocturno || horaInicioTime <= finNocturno;
    if (esNocturno && tipoServicio.recargo_nocturno_pct > 0) {
      recargoNocturno = tarifaBase * (tipoServicio.recargo_nocturno_pct / 100);
      desglose.push(`Recargo nocturno (${tipoServicio.recargo_nocturno_pct}%): $${recargoNocturno.toLocaleString()}`);
    }

    // Recargo festivo
    let recargoFestivo = 0;
    if (esFestivo && tipoServicio.recargo_festivo_pct > 0) {
      recargoFestivo = tarifaBase * (tipoServicio.recargo_festivo_pct / 100);
      desglose.push(`Recargo festivo (${tipoServicio.recargo_festivo_pct}%): $${recargoFestivo.toLocaleString()}`);
    }

    const recargoTotal = recargoNocturno + recargoFestivo;
    const tarifaTotal = tarifaBase + costoExtra + recargoTotal;

    desglose.push(`---`);
    desglose.push(`TOTAL: $${tarifaTotal.toLocaleString()}`);

    return {
      duracion_min: duracionMin,
      tiempo_excedido_min: tiempoExcedido,
      bloques_extra: bloquesExtra,
      tarifa_base: tarifaBase,
      costo_extra: costoExtra,
      recargo_nocturno: recargoNocturno,
      recargo_festivo: recargoFestivo,
      recargo_total: recargoTotal,
      tarifa_total: tarifaTotal,
      desglose,
    };
  }

  /**
   * Calcular tarifa para una asignación existente (usando DB)
   */
  static async calcularParaAsignacion(asignacionId: string): Promise<ResultadoTarifa> {
    const { data: asignacion, error: errAsig } = await supabaseAdmin
      .from('asignaciones')
      .select(`
        *,
        solicitud:solicitudes(
          *,
          tipo_servicio:tipos_servicio(*)
        )
      `)
      .eq('id', asignacionId)
      .single();

    if (errAsig || !asignacion) {
      throw new Error(`Asignación no encontrada: ${errAsig?.message}`);
    }

    if (!asignacion.hora_inicio_real || !asignacion.hora_fin_real) {
      throw new Error('La asignación no tiene hora de inicio y/o fin');
    }

    const tipoServicio = asignacion.solicitud.tipo_servicio as TipoServicio;
    const horaInicio = new Date(asignacion.hora_inicio_real);
    const horaFin = new Date(asignacion.hora_fin_real);
    const fechaServicio = new Date(asignacion.solicitud.fecha);
    const esFestivo = fechaServicio.getDay() === 0; // Domingos simplificado

    return this.calcular(tipoServicio, horaInicio, horaFin, esFestivo);
  }

  /**
   * Simular tarifa (para cotización previa)
   */
  static async simular(params: {
    tipo_servicio_id: string;
    duracion_estimada_min: number;
    hora_inicio: string;
    es_festivo?: boolean;
  }): Promise<ResultadoTarifa> {
    const { data: tipoServicio, error } = await supabaseAdmin
      .from('tipos_servicio')
      .select('*')
      .eq('id', params.tipo_servicio_id)
      .single();

    if (error || !tipoServicio) {
      throw new Error('Tipo de servicio no encontrado');
    }

    const horaInicio = new Date(`2024-01-01T${params.hora_inicio}`);
    const horaFin = new Date(horaInicio.getTime() + params.duracion_estimada_min * 60000);

    return this.calcular(
      tipoServicio as TipoServicio,
      horaInicio,
      horaFin,
      params.es_festivo ?? false
    );
  }
}
