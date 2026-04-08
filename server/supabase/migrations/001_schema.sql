-- ============================================================
-- MIGRATION 001: Schema completo - Transporte Preferencial
-- ============================================================

-- Extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ENUM types
CREATE TYPE rol_usuario AS ENUM ('admin_transportista', 'conductor', 'autorizador', 'pasajero');
CREATE TYPE estado_solicitud AS ENUM ('pendiente_autorizacion', 'autorizada', 'rechazada', 'asignada', 'en_curso', 'finalizada', 'cancelada');
CREATE TYPE estado_general AS ENUM ('activo', 'inactivo');
CREATE TYPE tipo_alerta AS ENUM (
  'tiempo_excedido',
  'inconsistencia_datos',
  'sin_asignar',
  'sin_confirmar_inicio',
  'retraso_inicio',
  'duracion_inusual',
  'nueva_solicitud'
);

-- ============================================================
-- TABLA: empresas_clientes
-- Empresas que contratan el servicio de transporte
-- ============================================================
CREATE TABLE empresas_clientes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre VARCHAR(200) NOT NULL,
  nit VARCHAR(50) UNIQUE NOT NULL,
  direccion TEXT,
  telefono VARCHAR(30),
  email VARCHAR(150),
  estado estado_general DEFAULT 'activo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: empresa_transportista
-- La empresa que presta el servicio de transporte
-- ============================================================
CREATE TABLE empresa_transportista (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre VARCHAR(200) NOT NULL,
  nit VARCHAR(50) UNIQUE NOT NULL,
  direccion TEXT,
  telefono VARCHAR(30),
  email VARCHAR(150),
  whatsapp_admin VARCHAR(30),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: usuarios
-- Todos los usuarios del sistema con su rol
-- ============================================================
CREATE TABLE usuarios (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  telefono_whatsapp VARCHAR(30),
  rol rol_usuario NOT NULL,
  empresa_cliente_id UUID REFERENCES empresas_clientes(id) ON DELETE SET NULL,
  empresa_transportista_id UUID REFERENCES empresa_transportista(id) ON DELETE SET NULL,
  estado estado_general DEFAULT 'activo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: empleados_autorizados
-- Pasajeros autorizados por la empresa cliente
-- ============================================================
CREATE TABLE empleados_autorizados (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  empresa_cliente_id UUID NOT NULL REFERENCES empresas_clientes(id) ON DELETE CASCADE,
  nombre VARCHAR(200) NOT NULL,
  cedula VARCHAR(30) UNIQUE NOT NULL,
  cargo VARCHAR(100),
  telefono_whatsapp VARCHAR(30) NOT NULL,
  email VARCHAR(150),
  limite_servicios_mensual INT DEFAULT NULL,
  servicios_usados_mes INT DEFAULT 0,
  estado estado_general DEFAULT 'activo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_empleados_telefono ON empleados_autorizados(telefono_whatsapp);
CREATE INDEX idx_empleados_cedula ON empleados_autorizados(cedula);

-- ============================================================
-- TABLA: conductores
-- ============================================================
CREATE TABLE conductores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  usuario_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  nombre VARCHAR(200) NOT NULL,
  cedula VARCHAR(30) UNIQUE NOT NULL,
  telefono_whatsapp VARCHAR(30) NOT NULL,
  licencia VARCHAR(50),
  categoria_licencia VARCHAR(10),
  estado estado_general DEFAULT 'activo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: vehiculos
-- ============================================================
CREATE TABLE vehiculos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  placa VARCHAR(20) UNIQUE NOT NULL,
  marca VARCHAR(50),
  modelo VARCHAR(50),
  anio INT,
  capacidad INT DEFAULT 4,
  tipo VARCHAR(50) DEFAULT 'Sedán',
  color VARCHAR(30),
  estado estado_general DEFAULT 'activo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: tipos_servicio
-- Catálogo de tipos de servicio con sus tarifas
-- ============================================================
CREATE TABLE tipos_servicio (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  tarifa_base DECIMAL(12,2) NOT NULL,
  tiempo_max_incluido_min INT NOT NULL DEFAULT 59,
  costo_bloque_extra DECIMAL(12,2) NOT NULL DEFAULT 0,
  bloque_extra_min INT NOT NULL DEFAULT 20,
  distancia_max_km DECIMAL(8,2) DEFAULT NULL,
  recargo_nocturno_pct DECIMAL(5,2) DEFAULT 0,
  recargo_festivo_pct DECIMAL(5,2) DEFAULT 0,
  hora_inicio_nocturno TIME DEFAULT '20:00',
  hora_fin_nocturno TIME DEFAULT '06:00',
  estado estado_general DEFAULT 'activo',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: solicitudes
-- Solicitudes de servicio de transporte
-- ============================================================
CREATE TABLE solicitudes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  numero_solicitud SERIAL,
  empleado_id UUID NOT NULL REFERENCES empleados_autorizados(id),
  empresa_cliente_id UUID NOT NULL REFERENCES empresas_clientes(id),
  tipo_servicio_id UUID NOT NULL REFERENCES tipos_servicio(id),
  direccion_recogida TEXT NOT NULL,
  direccion_destino TEXT NOT NULL,
  fecha DATE NOT NULL,
  hora_programada TIME NOT NULL,
  estado estado_solicitud DEFAULT 'pendiente_autorizacion',
  observaciones TEXT,
  -- Autorización
  autorizado_por UUID REFERENCES usuarios(id),
  fecha_autorizacion TIMESTAMPTZ,
  motivo_rechazo TEXT,
  -- Canal de origen
  canal_solicitud VARCHAR(20) DEFAULT 'whatsapp',
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_solicitudes_estado ON solicitudes(estado);
CREATE INDEX idx_solicitudes_fecha ON solicitudes(fecha);
CREATE INDEX idx_solicitudes_empresa ON solicitudes(empresa_cliente_id);

-- ============================================================
-- TABLA: asignaciones
-- Asignación de conductor y vehículo a una solicitud
-- ============================================================
CREATE TABLE asignaciones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  solicitud_id UUID UNIQUE NOT NULL REFERENCES solicitudes(id),
  conductor_id UUID NOT NULL REFERENCES conductores(id),
  vehiculo_id UUID NOT NULL REFERENCES vehiculos(id),
  fecha_asignacion TIMESTAMPTZ DEFAULT NOW(),
  -- Control de tiempos
  hora_inicio_real TIMESTAMPTZ,
  hora_fin_real TIMESTAMPTZ,
  cedula_confirmada VARCHAR(30),
  cedula_valida BOOLEAN DEFAULT FALSE,
  -- Cálculos
  duracion_min INT,
  tiempo_excedido_min INT DEFAULT 0,
  bloques_extra INT DEFAULT 0,
  tarifa_base_aplicada DECIMAL(12,2),
  costo_extra DECIMAL(12,2) DEFAULT 0,
  recargo_aplicado DECIMAL(12,2) DEFAULT 0,
  tarifa_total DECIMAL(12,2),
  -- Alertas
  alerta_generada BOOLEAN DEFAULT FALSE,
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_asignaciones_conductor ON asignaciones(conductor_id);
CREATE INDEX idx_asignaciones_fecha ON asignaciones(fecha_asignacion);

-- ============================================================
-- TABLA: alertas
-- Sistema de alertas automáticas
-- ============================================================
CREATE TABLE alertas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asignacion_id UUID REFERENCES asignaciones(id),
  solicitud_id UUID REFERENCES solicitudes(id),
  tipo tipo_alerta NOT NULL,
  mensaje TEXT NOT NULL,
  datos_adicionales JSONB DEFAULT '{}',
  leida BOOLEAN DEFAULT FALSE,
  resuelta BOOLEAN DEFAULT FALSE,
  resuelta_por UUID REFERENCES usuarios(id),
  fecha_resolucion TIMESTAMPTZ,
  notas_resolucion TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_alertas_tipo ON alertas(tipo);
CREATE INDEX idx_alertas_leida ON alertas(leida);

-- ============================================================
-- TABLA: whatsapp_sessions
-- Control del estado de la conversación del chatbot
-- ============================================================
CREATE TABLE whatsapp_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  telefono VARCHAR(30) UNIQUE NOT NULL,
  empleado_id UUID REFERENCES empleados_autorizados(id),
  estado_conversacion VARCHAR(50) DEFAULT 'inicio',
  datos_temporales JSONB DEFAULT '{}',
  ultimo_mensaje_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLA: log_auditoria
-- Registro de todas las acciones
-- ============================================================
CREATE TABLE log_auditoria (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  usuario_id UUID REFERENCES usuarios(id),
  accion VARCHAR(100) NOT NULL,
  tabla_afectada VARCHAR(100),
  registro_id UUID,
  datos_anteriores JSONB,
  datos_nuevos JSONB,
  ip VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_auditoria_fecha ON log_auditoria(created_at);
CREATE INDEX idx_auditoria_usuario ON log_auditoria(usuario_id);

-- ============================================================
-- TRIGGER: updated_at automático
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar trigger a todas las tablas con updated_at
DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN
    SELECT table_name FROM information_schema.columns
    WHERE column_name = 'updated_at'
      AND table_schema = 'public'
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION update_updated_at()',
      t
    );
  END LOOP;
END;
$$;

-- ============================================================
-- DATOS SEMILLA: Tipos de servicio por defecto
-- ============================================================
INSERT INTO tipos_servicio (nombre, descripcion, tarifa_base, tiempo_max_incluido_min, costo_bloque_extra, bloque_extra_min, recargo_nocturno_pct, recargo_festivo_pct) VALUES
  ('Urbano', 'Servicio de transporte dentro del perímetro urbano', 50000, 59, 15000, 20, 20, 30),
  ('Intermunicipal', 'Servicio entre municipios cercanos', 120000, 120, 25000, 30, 15, 25),
  ('Aeropuerto', 'Traslado desde/hacia aeropuerto', 80000, 90, 20000, 20, 10, 20),
  ('Ejecutivo', 'Servicio premium con vehículo de gama alta', 100000, 59, 25000, 20, 25, 35);
