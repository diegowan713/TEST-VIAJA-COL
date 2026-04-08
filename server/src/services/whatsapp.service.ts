// ============================================================
// WhatsApp Service — Integración con Twilio WhatsApp API
// ============================================================

import twilio from 'twilio';

const accountSid = process.env.TWILIO_ACCOUNT_SID!;
const authToken = process.env.TWILIO_AUTH_TOKEN!;
const whatsappFrom = process.env.TWILIO_WHATSAPP_FROM!; // whatsapp:+14155238886

const client = twilio(accountSid, authToken);

export class WhatsAppService {
  /**
   * Enviar mensaje de WhatsApp genérico
   */
  static async enviarMensaje(telefono: string, mensaje: string): Promise<string> {
    const to = telefono.startsWith('whatsapp:') ? telefono : `whatsapp:${telefono}`;
    const result = await client.messages.create({
      from: whatsappFrom,
      to,
      body: mensaje,
    });
    console.log(`[WhatsApp] Mensaje enviado a ${telefono}: ${result.sid}`);
    return result.sid;
  }

  /**
   * Notificar al conductor que se le asignó un servicio
   */
  static async notificarAsignacionConductor(params: {
    telefonoConductor: string;
    nombrePasajero: string;
    direccionRecogida: string;
    direccionDestino: string;
    horaProgamada: string;
    fecha: string;
    tipoServicio: string;
    placa: string;
  }): Promise<string> {
    const mensaje = [
      `🚗 *NUEVO SERVICIO ASIGNADO*`,
      ``,
      `📋 *Tipo:* ${params.tipoServicio}`,
      `👤 *Pasajero:* ${params.nombrePasajero}`,
      `📍 *Recoger en:* ${params.direccionRecogida}`,
      `🏁 *Destino:* ${params.direccionDestino}`,
      `📅 *Fecha:* ${params.fecha}`,
      `⏰ *Hora:* ${params.horaProgamada}`,
      `🚘 *Vehículo:* ${params.placa}`,
      ``,
      `Por favor confirma tu disponibilidad ingresando a la plataforma.`,
    ].join('\n');

    return this.enviarMensaje(params.telefonoConductor, mensaje);
  }

  /**
   * Alertar al admin que hay una nueva solicitud
   */
  static async alertaNuevaSolicitud(params: {
    telefonoAdmin: string;
    nombrePasajero: string;
    empresa: string;
    tipoServicio: string;
    direccionRecogida: string;
    direccionDestino: string;
    fecha: string;
    hora: string;
    numeroSolicitud: number;
  }): Promise<string> {
    const mensaje = [
      `🔔 *NUEVA SOLICITUD DE SERVICIO #${params.numeroSolicitud}*`,
      ``,
      `🏢 *Empresa:* ${params.empresa}`,
      `👤 *Pasajero:* ${params.nombrePasajero}`,
      `📋 *Tipo:* ${params.tipoServicio}`,
      `📍 *Desde:* ${params.direccionRecogida}`,
      `🏁 *Hasta:* ${params.direccionDestino}`,
      `📅 *Fecha:* ${params.fecha}`,
      `⏰ *Hora:* ${params.hora}`,
      ``,
      `Ingresa a la plataforma para asignar vehículo y conductor.`,
    ].join('\n');

    return this.enviarMensaje(params.telefonoAdmin, mensaje);
  }

  /**
   * Enviar solicitud al autorizador para aprobación por WhatsApp
   */
  static async solicitarAutorizacion(params: {
    telefonoAutorizador: string;
    nombrePasajero: string;
    tipoServicio: string;
    direccionRecogida: string;
    direccionDestino: string;
    fecha: string;
    hora: string;
    numeroSolicitud: number;
  }): Promise<string> {
    const mensaje = [
      `📋 *SOLICITUD DE AUTORIZACIÓN #${params.numeroSolicitud}*`,
      ``,
      `👤 *Empleado:* ${params.nombrePasajero}`,
      `🚗 *Tipo:* ${params.tipoServicio}`,
      `📍 *Desde:* ${params.direccionRecogida}`,
      `🏁 *Hasta:* ${params.direccionDestino}`,
      `📅 *Fecha:* ${params.fecha}`,
      `⏰ *Hora:* ${params.hora}`,
      ``,
      `Responde *SI* para autorizar o *NO* para rechazar.`,
    ].join('\n');

    return this.enviarMensaje(params.telefonoAutorizador, mensaje);
  }

  /**
   * Notificar al pasajero sobre el estado de su servicio
   */
  static async notificarPasajeroEstado(params: {
    telefonoPasajero: string;
    estado: 'autorizado' | 'rechazado' | 'asignado' | 'en_curso' | 'finalizado';
    detalles?: {
      conductorNombre?: string;
      conductorTelefono?: string;
      placa?: string;
      vehiculoTipo?: string;
      motivoRechazo?: string;
    };
  }): Promise<string> {
    let mensaje = '';

    switch (params.estado) {
      case 'autorizado':
        mensaje = `✅ Tu solicitud de servicio ha sido *autorizada*. Estamos asignando un vehículo. Te notificaremos cuando esté listo.`;
        break;
      case 'rechazado':
        mensaje = `❌ Tu solicitud de servicio ha sido *rechazada*.\n${params.detalles?.motivoRechazo ? `📝 Motivo: ${params.detalles.motivoRechazo}` : ''}`;
        break;
      case 'asignado':
        mensaje = [
          `🚗 *Tu servicio ha sido asignado*`,
          ``,
          `👨‍✈️ *Conductor:* ${params.detalles?.conductorNombre}`,
          `📱 *Teléfono:* ${params.detalles?.conductorTelefono}`,
          `🚘 *Vehículo:* ${params.detalles?.vehiculoTipo} - ${params.detalles?.placa}`,
          ``,
          `El conductor se comunicará contigo antes del servicio.`,
        ].join('\n');
        break;
      case 'en_curso':
        mensaje = `🟢 Tu servicio ha *iniciado*. ¡Buen viaje!`;
        break;
      case 'finalizado':
        mensaje = `🏁 Tu servicio ha *finalizado*. Gracias por usar nuestro servicio. ¡Hasta pronto!`;
        break;
    }

    return this.enviarMensaje(params.telefonoPasajero, mensaje);
  }

  /**
   * Alerta de tiempo excedido
   */
  static async alertaTiempoExcedido(params: {
    telefonoAdmin: string;
    numeroSolicitud: number;
    duracionMin: number;
    tiempoExcedidoMin: number;
    bloquesExtra: number;
    costoExtra: number;
  }): Promise<string> {
    const mensaje = [
      `⚠️ *ALERTA: TIEMPO EXCEDIDO*`,
      ``,
      `📋 *Servicio #${params.numeroSolicitud}*`,
      `⏱️ *Duración:* ${params.duracionMin} minutos`,
      `🔴 *Excedido:* ${params.tiempoExcedidoMin} minutos`,
      `📦 *Bloques extra:* ${params.bloquesExtra}`,
      `💰 *Costo adicional:* $${params.costoExtra.toLocaleString()}`,
      ``,
      `Revisa la plataforma para más detalles.`,
    ].join('\n');

    return this.enviarMensaje(params.telefonoAdmin, mensaje);
  }
}
