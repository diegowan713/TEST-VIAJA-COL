-- ============================================================
-- MIGRATION 003: Database Functions & Triggers
-- ============================================================

-- ============================================================
-- FUNCTION: Calcular tarifa de un servicio finalizado
-- ============================================================
CREATE OR REPLACE FUNCTION calcular_tarifa(p_asignacion_id UUID)
RETURNS TABLE(
  duracion_min INT,
  tiempo_excedido_min INT,
  bloques_extra INT,
  tarifa_base DECIMAL,
  costo_extra DECIMAL,
  recargo DECIMAL,
  tarifa_total DECIMAL
) AS $$
DECLARE
  v_hora_inicio TIMESTAMPTZ;
  v_hora_fin TIMESTAMPTZ;
  v_duracion INT;
  v_tipo_servicio tipos_servicio%ROWTYPE;
  v_hora_inicio_time TIME;
  v_tiempo_excedido INT;
  v_bloques INT;
  v_tarifa_base DECIMAL;
  v_costo_extra DECIMAL;
  v_recargo DECIMAL;
  v_es_nocturno BOOLEAN;
  v_es_festivo BOOLEAN;
  v_solicitud_fecha DATE;
BEGIN
  -- Obtener datos de la asignación
  SELECT a.hora_inicio_real, a.hora_fin_real, s.tipo_servicio_id, s.fecha
  INTO v_hora_inicio, v_hora_fin, v_tipo_servicio.id, v_solicitud_fecha
  FROM asignaciones a
  JOIN solicitudes s ON a.solicitud_id = s.id
  WHERE a.id = p_asignacion_id;

  IF v_hora_inicio IS NULL OR v_hora_fin IS NULL THEN
    RAISE EXCEPTION 'La asignación no tiene hora de inicio y/o fin registrada';
  END IF;

  -- Obtener tipo de servicio
  SELECT * INTO v_tipo_servicio FROM tipos_servicio WHERE id = v_tipo_servicio.id;

  -- Calcular duración en minutos
  v_duracion := EXTRACT(EPOCH FROM (v_hora_fin - v_hora_inicio)) / 60;

  IF v_duracion < 0 THEN
    RAISE EXCEPTION 'La hora de fin es anterior a la hora de inicio';
  END IF;

  -- Calcular tiempo excedido
  v_tiempo_excedido := GREATEST(0, v_duracion - v_tipo_servicio.tiempo_max_incluido_min);

  -- Calcular bloques extra
  IF v_tiempo_excedido > 0 AND v_tipo_servicio.bloque_extra_min > 0 THEN
    v_bloques := CEIL(v_tiempo_excedido::DECIMAL / v_tipo_servicio.bloque_extra_min);
  ELSE
    v_bloques := 0;
  END IF;

  v_tarifa_base := v_tipo_servicio.tarifa_base;
  v_costo_extra := v_bloques * v_tipo_servicio.costo_bloque_extra;

  -- Verificar recargo nocturno
  v_hora_inicio_time := v_hora_inicio::TIME;
  v_es_nocturno := (
    v_hora_inicio_time >= v_tipo_servicio.hora_inicio_nocturno
    OR v_hora_inicio_time <= v_tipo_servicio.hora_fin_nocturno
  );

  -- Verificar si es festivo (simplificado: domingos)
  v_es_festivo := (EXTRACT(DOW FROM v_solicitud_fecha) = 0);

  v_recargo := 0;
  IF v_es_nocturno THEN
    v_recargo := v_recargo + (v_tarifa_base * v_tipo_servicio.recargo_nocturno_pct / 100);
  END IF;
  IF v_es_festivo THEN
    v_recargo := v_recargo + (v_tarifa_base * v_tipo_servicio.recargo_festivo_pct / 100);
  END IF;

  RETURN QUERY SELECT
    v_duracion,
    v_tiempo_excedido,
    v_bloques,
    v_tarifa_base,
    v_costo_extra,
    v_recargo,
    v_tarifa_base + v_costo_extra + v_recargo;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: Actualizar asignación con tarifa calculada
-- ============================================================
CREATE OR REPLACE FUNCTION finalizar_y_calcular_servicio(
  p_asignacion_id UUID,
  p_hora_fin TIMESTAMPTZ DEFAULT NOW()
)
RETURNS asignaciones AS $$
DECLARE
  v_result RECORD;
  v_asignacion asignaciones%ROWTYPE;
BEGIN
  -- Registrar hora fin
  UPDATE asignaciones SET hora_fin_real = p_hora_fin WHERE id = p_asignacion_id;

  -- Calcular tarifa
  SELECT * INTO v_result FROM calcular_tarifa(p_asignacion_id);

  -- Actualizar asignación con los cálculos
  UPDATE asignaciones SET
    duracion_min = v_result.duracion_min,
    tiempo_excedido_min = v_result.tiempo_excedido_min,
    bloques_extra = v_result.bloques_extra,
    tarifa_base_aplicada = v_result.tarifa_base,
    costo_extra = v_result.costo_extra,
    recargo_aplicado = v_result.recargo,
    tarifa_total = v_result.tarifa_total,
    alerta_generada = (v_result.tiempo_excedido_min > 0)
  WHERE id = p_asignacion_id
  RETURNING * INTO v_asignacion;

  -- Actualizar estado de la solicitud
  UPDATE solicitudes SET estado = 'finalizada'
  WHERE id = v_asignacion.solicitud_id;

  -- Generar alerta si tiempo excedido
  IF v_result.tiempo_excedido_min > 0 THEN
    INSERT INTO alertas (asignacion_id, solicitud_id, tipo, mensaje, datos_adicionales)
    SELECT
      p_asignacion_id,
      v_asignacion.solicitud_id,
      'tiempo_excedido',
      format('Servicio #%s excedió el tiempo máximo por %s minutos (%s bloques extra = $%s)',
        s.numero_solicitud, v_result.tiempo_excedido_min, v_result.bloques_extra, v_result.costo_extra),
      jsonb_build_object(
        'duracion_min', v_result.duracion_min,
        'tiempo_excedido_min', v_result.tiempo_excedido_min,
        'bloques_extra', v_result.bloques_extra,
        'costo_extra', v_result.costo_extra
      )
    FROM solicitudes s WHERE s.id = v_asignacion.solicitud_id;
  END IF;

  RETURN v_asignacion;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: Estadísticas por empresa cliente
-- ============================================================
CREATE OR REPLACE FUNCTION stats_empresa_cliente(
  p_empresa_id UUID,
  p_fecha_inicio DATE DEFAULT date_trunc('month', CURRENT_DATE)::DATE,
  p_fecha_fin DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE(
  total_servicios BIGINT,
  servicios_finalizados BIGINT,
  servicios_cancelados BIGINT,
  costo_total DECIMAL,
  costo_promedio DECIMAL,
  duracion_promedio_min DECIMAL,
  servicios_con_excedente BIGINT,
  costo_excedentes DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(s.id),
    COUNT(s.id) FILTER (WHERE s.estado = 'finalizada'),
    COUNT(s.id) FILTER (WHERE s.estado = 'cancelada'),
    COALESCE(SUM(a.tarifa_total), 0),
    COALESCE(AVG(a.tarifa_total) FILTER (WHERE a.tarifa_total IS NOT NULL), 0),
    COALESCE(AVG(a.duracion_min) FILTER (WHERE a.duracion_min IS NOT NULL), 0),
    COUNT(a.id) FILTER (WHERE a.tiempo_excedido_min > 0),
    COALESCE(SUM(a.costo_extra) FILTER (WHERE a.costo_extra > 0), 0)
  FROM solicitudes s
  LEFT JOIN asignaciones a ON a.solicitud_id = s.id
  WHERE s.empresa_cliente_id = p_empresa_id
    AND s.fecha BETWEEN p_fecha_inicio AND p_fecha_fin;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: Estadísticas generales (admin transportista)
-- ============================================================
CREATE OR REPLACE FUNCTION stats_admin_transportista(
  p_fecha_inicio DATE DEFAULT date_trunc('month', CURRENT_DATE)::DATE,
  p_fecha_fin DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE(
  total_servicios BIGINT,
  servicios_hoy BIGINT,
  pendientes_asignar BIGINT,
  en_curso BIGINT,
  finalizados BIGINT,
  ingreso_total DECIMAL,
  ingreso_promedio DECIMAL,
  duracion_promedio_min DECIMAL,
  alertas_abiertas BIGINT,
  conductores_activos BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM solicitudes WHERE fecha BETWEEN p_fecha_inicio AND p_fecha_fin),
    (SELECT COUNT(*) FROM solicitudes WHERE fecha = CURRENT_DATE),
    (SELECT COUNT(*) FROM solicitudes WHERE estado = 'autorizada' AND fecha >= CURRENT_DATE),
    (SELECT COUNT(*) FROM solicitudes WHERE estado = 'en_curso'),
    (SELECT COUNT(*) FROM solicitudes WHERE estado = 'finalizada' AND fecha BETWEEN p_fecha_inicio AND p_fecha_fin),
    COALESCE((SELECT SUM(tarifa_total) FROM asignaciones a JOIN solicitudes s ON a.solicitud_id = s.id WHERE s.fecha BETWEEN p_fecha_inicio AND p_fecha_fin), 0),
    COALESCE((SELECT AVG(tarifa_total) FROM asignaciones a JOIN solicitudes s ON a.solicitud_id = s.id WHERE s.fecha BETWEEN p_fecha_inicio AND p_fecha_fin AND tarifa_total IS NOT NULL), 0),
    COALESCE((SELECT AVG(duracion_min) FROM asignaciones WHERE duracion_min IS NOT NULL), 0),
    (SELECT COUNT(*) FROM alertas WHERE resuelta = FALSE),
    (SELECT COUNT(*) FROM conductores WHERE estado = 'activo');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: Ranking de conductores
-- ============================================================
CREATE OR REPLACE FUNCTION ranking_conductores(
  p_fecha_inicio DATE DEFAULT date_trunc('month', CURRENT_DATE)::DATE,
  p_fecha_fin DATE DEFAULT CURRENT_DATE,
  p_limit INT DEFAULT 10
)
RETURNS TABLE(
  conductor_id UUID,
  nombre VARCHAR,
  total_servicios BIGINT,
  duracion_promedio DECIMAL,
  ingreso_generado DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.nombre,
    COUNT(a.id),
    COALESCE(AVG(a.duracion_min), 0),
    COALESCE(SUM(a.tarifa_total), 0)
  FROM conductores c
  LEFT JOIN asignaciones a ON a.conductor_id = c.id
  LEFT JOIN solicitudes s ON a.solicitud_id = s.id AND s.fecha BETWEEN p_fecha_inicio AND p_fecha_fin
  WHERE c.estado = 'activo'
  GROUP BY c.id, c.nombre
  ORDER BY COUNT(a.id) DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- TRIGGER: Reset servicios_usados_mes al inicio de cada mes
-- (ejecutar con pg_cron o edge function programada)
-- ============================================================
CREATE OR REPLACE FUNCTION reset_servicios_mensuales()
RETURNS void AS $$
BEGIN
  UPDATE empleados_autorizados SET servicios_usados_mes = 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
