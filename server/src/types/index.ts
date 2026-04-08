// ============================================================
// TYPES: Definiciones de tipos para toda la aplicación
// ============================================================

export type RolUsuario = 'admin_transportista' | 'conductor' | 'autorizador' | 'pasajero';
export type EstadoSolicitud = 'pendiente_autorizacion' | 'autorizada' | 'rechazada' | 'asignada' | 'en_curso' | 'finalizada' | 'cancelada';
export type EstadoGeneral = 'activo' | 'inactivo';
export type TipoAlerta = 'tiempo_excedido' | 'inconsistencia_datos' | 'sin_asignar' | 'sin_confirmar_inicio' | 'retraso_inicio' | 'duracion_inusual' | 'nueva_solicitud';

export interface EmpresaCliente {
  id: string;
  nombre: string;
  nit: string;
  direccion?: string;
  telefono?: string;
  email?: string;
  estado: EstadoGeneral;
}

export interface EmpresaTransportista {
  id: string;
  nombre: string;
  nit: string;
  direccion?: string;
  telefono?: string;
  email?: string;
  whatsapp_admin?: string;
}

export interface Usuario {
  id: string;
  auth_id?: string;
  email: string;
  nombre: string;
  telefono_whatsapp?: string;
  rol: RolUsuario;
  empresa_cliente_id?: string;
  empresa_transportista_id?: string;
  estado: EstadoGeneral;
}

export interface EmpleadoAutorizado {
  id: string;
  empresa_cliente_id: string;
  nombre: string;
  cedula: string;
  cargo?: string;
  telefono_whatsapp: string;
  email?: string;
  limite_servicios_mensual?: number;
  servicios_usados_mes: number;
  estado: EstadoGeneral;
}

export interface Conductor {
  id: string;
  usuario_id?: string;
  nombre: string;
  cedula: string;
  telefono_whatsapp: string;
  licencia?: string;
  categoria_licencia?: string;
  estado: EstadoGeneral;
}

export interface Vehiculo {
  id: string;
  placa: string;
  marca?: string;
  modelo?: string;
  anio?: number;
  capacidad: number;
  tipo: string;
  color?: string;
  estado: EstadoGeneral;
}

export interface TipoServicio {
  id: string;
  nombre: string;
  descripcion?: string;
  tarifa_base: number;
  tiempo_max_incluido_min: number;
  costo_bloque_extra: number;
  bloque_extra_min: number;
  distancia_max_km?: number;
  recargo_nocturno_pct: number;
  recargo_festivo_pct: number;
  hora_inicio_nocturno: string;
  hora_fin_nocturno: string;
  estado: EstadoGeneral;
}

export interface Solicitud {
  id: string;
  numero_solicitud: number;
  empleado_id: string;
  empresa_cliente_id: string;
  tipo_servicio_id: string;
  direccion_recogida: string;
  direccion_destino: string;
  fecha: string;
  hora_programada: string;
  estado: EstadoSolicitud;
  observaciones?: string;
  autorizado_por?: string;
  fecha_autorizacion?: string;
  motivo_rechazo?: string;
  canal_solicitud: string;
  // Relaciones
  empleado?: EmpleadoAutorizado;
  tipo_servicio?: TipoServicio;
  empresa_cliente?: EmpresaCliente;
  asignacion?: Asignacion;
}

export interface Asignacion {
  id: string;
  solicitud_id: string;
  conductor_id: string;
  vehiculo_id: string;
  fecha_asignacion: string;
  hora_inicio_real?: string;
  hora_fin_real?: string;
  cedula_confirmada?: string;
  cedula_valida: boolean;
  duracion_min?: number;
  tiempo_excedido_min: number;
  bloques_extra: number;
  tarifa_base_aplicada?: number;
  costo_extra: number;
  recargo_aplicado: number;
  tarifa_total?: number;
  alerta_generada: boolean;
  notas?: string;
  // Relaciones
  solicitud?: Solicitud;
  conductor?: Conductor;
  vehiculo?: Vehiculo;
}

export interface Alerta {
  id: string;
  asignacion_id?: string;
  solicitud_id?: string;
  tipo: TipoAlerta;
  mensaje: string;
  datos_adicionales: Record<string, any>;
  leida: boolean;
  resuelta: boolean;
  resuelta_por?: string;
  fecha_resolucion?: string;
  notas_resolucion?: string;
  created_at: string;
}

export interface WhatsAppSession {
  id: string;
  telefono: string;
  empleado_id?: string;
  estado_conversacion: string;
  datos_temporales: Record<string, any>;
  ultimo_mensaje_at: string;
}

// DTOs para solicitudes de la API
export interface CrearSolicitudDTO {
  empleado_id: string;
  tipo_servicio_id: string;
  direccion_recogida: string;
  direccion_destino: string;
  fecha: string;
  hora_programada: string;
  observaciones?: string;
}

export interface AsignarServicioDTO {
  solicitud_id: string;
  conductor_id: string;
  vehiculo_id: string;
}

export interface IniciarServicioDTO {
  asignacion_id: string;
  cedula_pasajero: string;
}

export interface AutorizarServicioDTO {
  solicitud_id: string;
  autorizado: boolean;
  observaciones?: string;
}

// Estadísticas
export interface StatsAdminTransportista {
  total_servicios: number;
  servicios_hoy: number;
  pendientes_asignar: number;
  en_curso: number;
  finalizados: number;
  ingreso_total: number;
  ingreso_promedio: number;
  duracion_promedio_min: number;
  alertas_abiertas: number;
  conductores_activos: number;
}

export interface StatsEmpresaCliente {
  total_servicios: number;
  servicios_finalizados: number;
  servicios_cancelados: number;
  costo_total: number;
  costo_promedio: number;
  duracion_promedio_min: number;
  servicios_con_excedente: number;
  costo_excedentes: number;
}
