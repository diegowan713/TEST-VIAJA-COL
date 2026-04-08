-- ============================================================
-- MIGRATION 002: Row Level Security (RLS)
-- ============================================================

-- Habilitar RLS en todas las tablas
ALTER TABLE empresas_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_transportista ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE empleados_autorizados ENABLE ROW LEVEL SECURITY;
ALTER TABLE conductores ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehiculos ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_servicio ENABLE ROW LEVEL SECURITY;
ALTER TABLE solicitudes ENABLE ROW LEVEL SECURITY;
ALTER TABLE asignaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE alertas ENABLE ROW LEVEL SECURITY;
ALTER TABLE log_auditoria ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Helper: obtener rol del usuario actual
-- ============================================================
CREATE OR REPLACE FUNCTION get_user_rol()
RETURNS rol_usuario AS $$
  SELECT rol FROM usuarios WHERE auth_id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION get_user_empresa_cliente_id()
RETURNS UUID AS $$
  SELECT empresa_cliente_id FROM usuarios WHERE auth_id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- POLÍTICAS: admin_transportista → acceso total
-- ============================================================

-- Usuarios
CREATE POLICY "admin_full_usuarios" ON usuarios
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "user_read_self" ON usuarios
  FOR SELECT USING (auth_id = auth.uid());

-- Conductores
CREATE POLICY "admin_full_conductores" ON conductores
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "conductor_read_self" ON conductores
  FOR SELECT USING (
    usuario_id = (SELECT id FROM usuarios WHERE auth_id = auth.uid())
  );

-- Vehículos
CREATE POLICY "admin_full_vehiculos" ON vehiculos
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "conductor_read_vehiculos" ON vehiculos
  FOR SELECT USING (get_user_rol() = 'conductor');

-- Tipos de servicio (lectura para todos, escritura solo admin)
CREATE POLICY "all_read_tipos_servicio" ON tipos_servicio
  FOR SELECT USING (true);

CREATE POLICY "admin_write_tipos_servicio" ON tipos_servicio
  FOR ALL USING (get_user_rol() = 'admin_transportista');

-- Empresas clientes
CREATE POLICY "admin_full_empresas" ON empresas_clientes
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "autorizador_read_empresa" ON empresas_clientes
  FOR SELECT USING (id = get_user_empresa_cliente_id());

-- Empleados autorizados
CREATE POLICY "admin_full_empleados" ON empleados_autorizados
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "autorizador_manage_empleados" ON empleados_autorizados
  FOR ALL USING (
    get_user_rol() = 'autorizador'
    AND empresa_cliente_id = get_user_empresa_cliente_id()
  );

-- ============================================================
-- POLÍTICAS: solicitudes
-- ============================================================
CREATE POLICY "admin_full_solicitudes" ON solicitudes
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "autorizador_manage_solicitudes" ON solicitudes
  FOR ALL USING (
    get_user_rol() = 'autorizador'
    AND empresa_cliente_id = get_user_empresa_cliente_id()
  );

CREATE POLICY "conductor_read_solicitudes_asignadas" ON solicitudes
  FOR SELECT USING (
    get_user_rol() = 'conductor'
    AND id IN (
      SELECT solicitud_id FROM asignaciones
      WHERE conductor_id = (
        SELECT c.id FROM conductores c
        JOIN usuarios u ON c.usuario_id = u.id
        WHERE u.auth_id = auth.uid()
      )
    )
  );

-- ============================================================
-- POLÍTICAS: asignaciones
-- ============================================================
CREATE POLICY "admin_full_asignaciones" ON asignaciones
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "conductor_manage_asignaciones" ON asignaciones
  FOR ALL USING (
    get_user_rol() = 'conductor'
    AND conductor_id = (
      SELECT c.id FROM conductores c
      JOIN usuarios u ON c.usuario_id = u.id
      WHERE u.auth_id = auth.uid()
    )
  );

CREATE POLICY "autorizador_read_asignaciones" ON asignaciones
  FOR SELECT USING (
    get_user_rol() = 'autorizador'
    AND solicitud_id IN (
      SELECT id FROM solicitudes
      WHERE empresa_cliente_id = get_user_empresa_cliente_id()
    )
  );

-- ============================================================
-- POLÍTICAS: alertas
-- ============================================================
CREATE POLICY "admin_full_alertas" ON alertas
  FOR ALL USING (get_user_rol() = 'admin_transportista');

CREATE POLICY "autorizador_read_alertas" ON alertas
  FOR SELECT USING (
    get_user_rol() = 'autorizador'
    AND solicitud_id IN (
      SELECT id FROM solicitudes
      WHERE empresa_cliente_id = get_user_empresa_cliente_id()
    )
  );

-- ============================================================
-- POLÍTICAS: auditoría (solo lectura para admin)
-- ============================================================
CREATE POLICY "admin_read_auditoria" ON log_auditoria
  FOR SELECT USING (get_user_rol() = 'admin_transportista');

-- Inserción permitida para el sistema (service role)
CREATE POLICY "system_insert_auditoria" ON log_auditoria
  FOR INSERT WITH CHECK (true);
