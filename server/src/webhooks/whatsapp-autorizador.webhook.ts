// ============================================================
// WhatsApp Webhook — Respuestas del Autorizador (SI/NO)
// Maneja la autorización rápida por WhatsApp
// ============================================================

import { supabaseAdmin } from '../utils/supabase';
import { WhatsAppService } from '../services/whatsapp.service';

/**
 * Procesar respuesta de autorización por WhatsApp.
 * Se llama desde el webhook principal cuando se detecta
 * que el remitente es un autorizador.
 */
export async function procesarRespuestaAutorizador(
  telefono: string,
  mensaje: string
): Promise<boolean> {
  // Verificar si el remitente es un autorizador
  const telNormalizado = telefono.replace('whatsapp:', '').replace(/\s/g, '').trim();

  const { data: usuario } = await supabaseAdmin
    .from('usuarios')
    .select('id, empresa_cliente_id')
    .eq('rol', 'autorizador')
    .or(`telefono_whatsapp.eq.${telNormalizado},telefono_whatsapp.eq.+${telNormalizado}`)
    .eq('estado', 'activo')
    .single();

  if (!usuario) return false;

  const respuesta = mensaje.toLowerCase().trim();
  if (respuesta !== 'si' && respuesta !== 'sí' && respuesta !== 'no') {
    return false;
  }

  const autorizado = respuesta !== 'no';

  // Buscar la solicitud más reciente pendiente de esta empresa
  const { data: solicitud } = await supabaseAdmin
    .from('solicitudes')
    .select(`
      id, numero_solicitud,
      empleado:empleados_autorizados(nombre, telefono_whatsapp),
      tipo_servicio:tipos_servicio(nombre),
      empresa_cliente:empresas_clientes(nombre)
    `)
    .eq('empresa_cliente_id', usuario.empresa_cliente_id)
    .eq('estado', 'pendiente_autorizacion')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (!solicitud) {
    await WhatsAppService.enviarMensaje(telefono,
      '📋 No hay solicitudes pendientes de autorización en este momento.'
    );
    return true;
  }

  // Actualizar estado
  const nuevoEstado = autorizado ? 'autorizada' : 'rechazada';
  await supabaseAdmin
    .from('solicitudes')
    .update({
      estado: nuevoEstado,
      autorizado_por: usuario.id,
      fecha_autorizacion: new Date().toISOString(),
      motivo_rechazo: autorizado ? null : 'Rechazada por el autorizador vía WhatsApp',
    })
    .eq('id', solicitud.id);

  // Notificar al pasajero
  await WhatsAppService.notificarPasajeroEstado({
    telefonoPasajero: (solicitud as any).empleado.telefono_whatsapp,
    estado: autorizado ? 'autorizado' : 'rechazado',
    detalles: {
      motivoRechazo: autorizado ? undefined : 'Rechazada por el autorizador',
    },
  });

  // Si autorizado, notificar al admin transportista
  if (autorizado) {
    const { data: transportista } = await supabaseAdmin
      .from('empresa_transportista')
      .select('whatsapp_admin')
      .limit(1)
      .single();

    if (transportista?.whatsapp_admin) {
      await WhatsAppService.alertaNuevaSolicitud({
        telefonoAdmin: transportista.whatsapp_admin,
        nombrePasajero: (solicitud as any).empleado.nombre,
        empresa: (solicitud as any).empresa_cliente.nombre,
        tipoServicio: (solicitud as any).tipo_servicio.nombre,
        direccionRecogida: '',
        direccionDestino: '',
        fecha: '',
        hora: '',
        numeroSolicitud: solicitud.numero_solicitud,
      });
    }
  }

  // Confirmar al autorizador
  await WhatsAppService.enviarMensaje(telefono,
    autorizado
      ? `✅ Solicitud #${solicitud.numero_solicitud} de *${(solicitud as any).empleado.nombre}* ha sido *autorizada*.`
      : `❌ Solicitud #${solicitud.numero_solicitud} de *${(solicitud as any).empleado.nombre}* ha sido *rechazada*.`
  );

  return true;
}
