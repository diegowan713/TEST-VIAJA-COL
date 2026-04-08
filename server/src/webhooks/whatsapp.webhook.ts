// ============================================================
// WhatsApp Webhook — ROL 3: Chatbot para Pasajero/Usuario Final
// Máquina de estados para manejar conversación por WhatsApp
// ============================================================

import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../utils/supabase';
import { WhatsAppService } from '../services/whatsapp.service';
import type { WhatsAppSession } from '../types';

const router = Router();

// Estados del flujo conversacional
const ESTADOS = {
  INICIO: 'inicio',
  MENU: 'menu',
  ESPERANDO_DIRECCION_RECOGIDA: 'esperando_direccion_recogida',
  ESPERANDO_DIRECCION_DESTINO: 'esperando_direccion_destino',
  ESPERANDO_FECHA: 'esperando_fecha',
  ESPERANDO_HORA: 'esperando_hora',
  ESPERANDO_TIPO_SERVICIO: 'esperando_tipo_servicio',
  ESPERANDO_CONFIRMACION: 'esperando_confirmacion',
  ESPERANDO_AUTORIZACION_RESPUESTA: 'esperando_autorizacion_respuesta',
};

// ============================================================
// Helper: obtener o crear sesión
// ============================================================
async function obtenerSesion(telefono: string): Promise<WhatsAppSession | null> {
  const { data } = await supabaseAdmin
    .from('whatsapp_sessions')
    .select('*')
    .eq('telefono', telefono)
    .single();

  return data as WhatsAppSession | null;
}

async function upsertSesion(telefono: string, updates: Partial<WhatsAppSession>): Promise<void> {
  await supabaseAdmin
    .from('whatsapp_sessions')
    .upsert({
      telefono,
      ...updates,
      ultimo_mensaje_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'telefono' });
}

async function resetSesion(telefono: string): Promise<void> {
  await upsertSesion(telefono, {
    estado_conversacion: ESTADOS.MENU,
    datos_temporales: {},
  });
}

// ============================================================
// Helper: validar empleado por teléfono
// ============================================================
async function validarEmpleado(telefono: string) {
  // Normalizar teléfono (quitar whatsapp: prefix y espacios)
  const telNormalizado = telefono
    .replace('whatsapp:', '')
    .replace(/\s/g, '')
    .trim();

  const { data } = await supabaseAdmin
    .from('empleados_autorizados')
    .select('*, empresa_cliente:empresas_clientes(nombre)')
    .or(`telefono_whatsapp.eq.${telNormalizado},telefono_whatsapp.eq.+${telNormalizado}`)
    .eq('estado', 'activo')
    .single();

  return data;
}

// ============================================================
// POST /webhook/whatsapp — Recibe mensajes de Twilio
// ============================================================
router.post('/', async (req: Request, res: Response) => {
  try {
    const { From: from, Body: body } = req.body;
    const telefono = from.replace('whatsapp:', '');
    const mensaje = body?.trim() || '';

    console.log(`[WhatsApp] Mensaje de ${telefono}: "${mensaje}"`);

    // 1. Validar que el usuario esté registrado
    const empleado = await validarEmpleado(telefono);

    if (!empleado) {
      await WhatsAppService.enviarMensaje(
        telefono,
        '❌ No estás registrado en el sistema. Por favor contacta a tu empresa para que te autoricen el acceso al servicio de transporte.'
      );
      res.status(200).send('<Response></Response>');
      return;
    }

    // Verificar límite mensual
    if (
      empleado.limite_servicios_mensual &&
      empleado.servicios_usados_mes >= empleado.limite_servicios_mensual
    ) {
      await WhatsAppService.enviarMensaje(
        telefono,
        `⚠️ Has alcanzado tu límite mensual de ${empleado.limite_servicios_mensual} servicios. Contacta a tu empresa si necesitas servicios adicionales.`
      );
      res.status(200).send('<Response></Response>');
      return;
    }

    // 2. Obtener o crear sesión
    let sesion = await obtenerSesion(telefono);

    if (!sesion) {
      await upsertSesion(telefono, {
        empleado_id: empleado.id,
        estado_conversacion: ESTADOS.INICIO,
        datos_temporales: {},
      });
      sesion = await obtenerSesion(telefono);
    }

    // Comando global: cancelar en cualquier momento
    if (mensaje.toLowerCase() === 'cancelar' || mensaje.toLowerCase() === 'salir') {
      await resetSesion(telefono);
      await WhatsAppService.enviarMensaje(
        telefono,
        '✅ Operación cancelada. Escribe *Hola* para volver al menú principal.'
      );
      res.status(200).send('<Response></Response>');
      return;
    }

    // 3. Procesar según estado de la conversación
    const estado = sesion?.estado_conversacion || ESTADOS.INICIO;
    const datos = (sesion?.datos_temporales || {}) as Record<string, any>;

    await procesarMensaje(telefono, mensaje, estado, datos, empleado);

    res.status(200).send('<Response></Response>');
  } catch (err) {
    console.error('[WhatsApp Webhook] Error:', err);
    res.status(200).send('<Response></Response>');
  }
});

// ============================================================
// Motor de estados de la conversación
// ============================================================
async function procesarMensaje(
  telefono: string,
  mensaje: string,
  estado: string,
  datos: Record<string, any>,
  empleado: any
): Promise<void> {
  switch (estado) {
    // ----------------------------------------------------------
    // INICIO / SALUDO
    // ----------------------------------------------------------
    case ESTADOS.INICIO:
    case ESTADOS.MENU: {
      const opcion = mensaje.toLowerCase();

      // Si es un saludo o primera vez, mostrar menú
      if (['hola', 'hi', 'inicio', 'menu', 'menú', '0'].includes(opcion) || estado === ESTADOS.INICIO) {
        await WhatsAppService.enviarMensaje(telefono, [
          `👋 ¡Hola *${empleado.nombre}*! Bienvenido al servicio de transporte de *${empleado.empresa_cliente.nombre}*.`,
          ``,
          `¿Qué deseas hacer?`,
          ``,
          `*1.* 🚗 Solicitar nuevo servicio`,
          `*2.* 📋 Consultar estado de mi servicio`,
          `*3.* ❌ Cancelar servicio pendiente`,
          ``,
          `Escribe el número de la opción deseada.`,
        ].join('\n'));
        await upsertSesion(telefono, {
          empleado_id: empleado.id,
          estado_conversacion: ESTADOS.MENU,
          datos_temporales: {},
        });
        return;
      }

      if (opcion === '1') {
        // Solicitar nuevo servicio
        await WhatsAppService.enviarMensaje(telefono,
          '📍 Por favor escribe la *dirección de recogida*:'
        );
        await upsertSesion(telefono, {
          estado_conversacion: ESTADOS.ESPERANDO_DIRECCION_RECOGIDA,
          datos_temporales: {},
        });
        return;
      }

      if (opcion === '2') {
        // Consultar estado
        const { data: solicitudes } = await supabaseAdmin
          .from('solicitudes')
          .select(`
            numero_solicitud, estado, fecha, hora_programada, direccion_recogida, direccion_destino,
            asignacion:asignaciones(conductor:conductores(nombre, telefono_whatsapp), vehiculo:vehiculos(placa))
          `)
          .eq('empleado_id', empleado.id)
          .in('estado', ['pendiente_autorizacion', 'autorizada', 'asignada', 'en_curso'])
          .order('created_at', { ascending: false })
          .limit(3);

        if (!solicitudes?.length) {
          await WhatsAppService.enviarMensaje(telefono,
            '📋 No tienes servicios activos en este momento.\n\nEscribe *Hola* para volver al menú.'
          );
        } else {
          const lista = solicitudes.map((s: any) => {
            const estadoEmoji: Record<string, string> = {
              pendiente_autorizacion: '⏳ Pendiente de autorización',
              autorizada: '✅ Autorizada (asignando vehículo)',
              asignada: '🚗 Vehículo asignado',
              en_curso: '🟢 En curso',
            };
            let texto = `*#${s.numero_solicitud}* — ${estadoEmoji[s.estado] || s.estado}\n📅 ${s.fecha} ⏰ ${s.hora_programada}\n📍 ${s.direccion_recogida} → ${s.direccion_destino}`;
            if (s.asignacion?.conductor) {
              texto += `\n👨‍✈️ ${s.asignacion.conductor.nombre} | 🚘 ${s.asignacion.vehiculo?.placa}`;
            }
            return texto;
          }).join('\n\n');

          await WhatsAppService.enviarMensaje(telefono,
            `📋 *Tus servicios activos:*\n\n${lista}\n\nEscribe *Hola* para volver al menú.`
          );
        }
        await resetSesion(telefono);
        return;
      }

      if (opcion === '3') {
        // Cancelar servicio pendiente
        const { data: pendientes } = await supabaseAdmin
          .from('solicitudes')
          .select('id, numero_solicitud, fecha, hora_programada, direccion_recogida')
          .eq('empleado_id', empleado.id)
          .in('estado', ['pendiente_autorizacion', 'autorizada'])
          .order('created_at', { ascending: false })
          .limit(5);

        if (!pendientes?.length) {
          await WhatsAppService.enviarMensaje(telefono,
            '📋 No tienes servicios pendientes que puedas cancelar.\n\nEscribe *Hola* para volver al menú.'
          );
          await resetSesion(telefono);
        } else {
          const lista = pendientes.map((s: any, i: number) =>
            `*${i + 1}.* #${s.numero_solicitud} — ${s.fecha} ${s.hora_programada}\n   📍 ${s.direccion_recogida}`
          ).join('\n');

          await WhatsAppService.enviarMensaje(telefono,
            `¿Cuál servicio deseas cancelar?\n\n${lista}\n\nEscribe el número de la opción.`
          );

          await upsertSesion(telefono, {
            estado_conversacion: 'esperando_cancelacion',
            datos_temporales: { pendientes: pendientes.map((p: any) => p.id) },
          });
        }
        return;
      }

      // Opción no válida
      await WhatsAppService.enviarMensaje(telefono,
        '❓ No entendí tu mensaje. Escribe *1*, *2* o *3* para seleccionar una opción, o *Hola* para ver el menú.'
      );
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE SOLICITUD: Dirección de recogida
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_DIRECCION_RECOGIDA: {
      if (mensaje.length < 5) {
        await WhatsAppService.enviarMensaje(telefono,
          '⚠️ La dirección parece muy corta. Por favor escribe la dirección completa de recogida:'
        );
        return;
      }

      datos.direccion_recogida = mensaje;
      await upsertSesion(telefono, {
        estado_conversacion: ESTADOS.ESPERANDO_DIRECCION_DESTINO,
        datos_temporales: datos,
      });
      await WhatsAppService.enviarMensaje(telefono,
        '🏁 Ahora escribe la *dirección de destino*:'
      );
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE SOLICITUD: Dirección de destino
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_DIRECCION_DESTINO: {
      if (mensaje.length < 5) {
        await WhatsAppService.enviarMensaje(telefono,
          '⚠️ La dirección parece muy corta. Por favor escribe la dirección completa de destino:'
        );
        return;
      }

      datos.direccion_destino = mensaje;
      await upsertSesion(telefono, {
        estado_conversacion: ESTADOS.ESPERANDO_FECHA,
        datos_temporales: datos,
      });
      await WhatsAppService.enviarMensaje(telefono,
        '📅 ¿Para qué *fecha* necesitas el servicio?\n\nEscribe la fecha (ej: 2026-04-10) o escribe *Hoy* para el día de hoy.'
      );
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE SOLICITUD: Fecha
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_FECHA: {
      let fecha: string;

      if (mensaje.toLowerCase() === 'hoy') {
        fecha = new Date().toISOString().split('T')[0];
      } else {
        // Validar formato de fecha
        const fechaRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!fechaRegex.test(mensaje)) {
          await WhatsAppService.enviarMensaje(telefono,
            '⚠️ Formato de fecha no válido. Usa el formato *AAAA-MM-DD* (ej: 2026-04-10) o escribe *Hoy*.'
          );
          return;
        }

        const fechaDate = new Date(mensaje + 'T12:00:00');
        if (isNaN(fechaDate.getTime())) {
          await WhatsAppService.enviarMensaje(telefono,
            '⚠️ Fecha no válida. Verifica e intenta de nuevo.'
          );
          return;
        }

        // No permitir fechas pasadas
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        if (fechaDate < hoy) {
          await WhatsAppService.enviarMensaje(telefono,
            '⚠️ No puedes solicitar servicio para una fecha pasada. Escribe una fecha futura o *Hoy*.'
          );
          return;
        }

        fecha = mensaje;
      }

      datos.fecha = fecha;
      await upsertSesion(telefono, {
        estado_conversacion: ESTADOS.ESPERANDO_HORA,
        datos_temporales: datos,
      });
      await WhatsAppService.enviarMensaje(telefono,
        '⏰ ¿A qué *hora* necesitas que te recojan?\n\nEscribe en formato 24h (ej: 08:30, 14:00).'
      );
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE SOLICITUD: Hora
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_HORA: {
      const horaRegex = /^([01]?\d|2[0-3]):([0-5]\d)$/;
      if (!horaRegex.test(mensaje)) {
        await WhatsAppService.enviarMensaje(telefono,
          '⚠️ Formato de hora no válido. Usa formato 24h (ej: *08:30*, *14:00*).'
        );
        return;
      }

      // Normalizar hora (agregar 0 inicial si falta)
      const [h, m] = mensaje.split(':');
      datos.hora_programada = `${h.padStart(2, '0')}:${m}`;

      // Obtener tipos de servicio disponibles
      const { data: tipos } = await supabaseAdmin
        .from('tipos_servicio')
        .select('id, nombre, tarifa_base')
        .eq('estado', 'activo')
        .order('nombre');

      if (!tipos?.length) {
        await WhatsAppService.enviarMensaje(telefono,
          '⚠️ No hay tipos de servicio disponibles. Contacta al administrador.'
        );
        await resetSesion(telefono);
        return;
      }

      const listaTipos = tipos.map((t: any, i: number) =>
        `*${i + 1}.* ${t.nombre} — $${Number(t.tarifa_base).toLocaleString()}`
      ).join('\n');

      datos.tipos_disponibles = tipos;
      await upsertSesion(telefono, {
        estado_conversacion: ESTADOS.ESPERANDO_TIPO_SERVICIO,
        datos_temporales: datos,
      });
      await WhatsAppService.enviarMensaje(telefono,
        `🚗 Selecciona el *tipo de servicio*:\n\n${listaTipos}\n\nEscribe el número de tu elección.`
      );
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE SOLICITUD: Tipo de servicio
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_TIPO_SERVICIO: {
      const opcion = parseInt(mensaje) - 1;
      const tipos = datos.tipos_disponibles || [];

      if (isNaN(opcion) || opcion < 0 || opcion >= tipos.length) {
        await WhatsAppService.enviarMensaje(telefono,
          `⚠️ Opción no válida. Escribe un número del *1* al *${tipos.length}*.`
        );
        return;
      }

      const tipoSeleccionado = tipos[opcion];
      datos.tipo_servicio_id = tipoSeleccionado.id;
      datos.tipo_servicio_nombre = tipoSeleccionado.nombre;
      datos.tarifa_base = tipoSeleccionado.tarifa_base;

      // Mostrar resumen para confirmación
      const resumen = [
        `📋 *RESUMEN DE TU SOLICITUD*`,
        ``,
        `👤 *Pasajero:* ${empleado.nombre}`,
        `📍 *Recoger en:* ${datos.direccion_recogida}`,
        `🏁 *Destino:* ${datos.direccion_destino}`,
        `📅 *Fecha:* ${datos.fecha}`,
        `⏰ *Hora:* ${datos.hora_programada}`,
        `🚗 *Tipo:* ${datos.tipo_servicio_nombre}`,
        `💰 *Tarifa base:* $${Number(datos.tarifa_base).toLocaleString()}`,
        ``,
        `¿Confirmas la solicitud? Escribe *SI* o *NO*.`,
      ].join('\n');

      await upsertSesion(telefono, {
        estado_conversacion: ESTADOS.ESPERANDO_CONFIRMACION,
        datos_temporales: datos,
      });
      await WhatsAppService.enviarMensaje(telefono, resumen);
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE SOLICITUD: Confirmación
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_CONFIRMACION: {
      const respuesta = mensaje.toLowerCase().trim();

      if (respuesta === 'no') {
        await WhatsAppService.enviarMensaje(telefono,
          '❌ Solicitud cancelada. Escribe *Hola* para volver al menú principal.'
        );
        await resetSesion(telefono);
        return;
      }

      if (respuesta !== 'si' && respuesta !== 'sí') {
        await WhatsAppService.enviarMensaje(telefono,
          '❓ Por favor escribe *SI* para confirmar o *NO* para cancelar.'
        );
        return;
      }

      // Crear la solicitud en la base de datos
      const { data: solicitud, error } = await supabaseAdmin
        .from('solicitudes')
        .insert({
          empleado_id: empleado.id,
          empresa_cliente_id: empleado.empresa_cliente_id,
          tipo_servicio_id: datos.tipo_servicio_id,
          direccion_recogida: datos.direccion_recogida,
          direccion_destino: datos.direccion_destino,
          fecha: datos.fecha,
          hora_programada: datos.hora_programada,
          estado: 'pendiente_autorizacion',
          canal_solicitud: 'whatsapp',
        })
        .select('id, numero_solicitud')
        .single();

      if (error) {
        console.error('[WhatsApp] Error creando solicitud:', error);
        await WhatsAppService.enviarMensaje(telefono,
          '❌ Hubo un error creando tu solicitud. Por favor intenta de nuevo más tarde.'
        );
        await resetSesion(telefono);
        return;
      }

      // Incrementar contador de servicios usados
      await supabaseAdmin
        .from('empleados_autorizados')
        .update({ servicios_usados_mes: empleado.servicios_usados_mes + 1 })
        .eq('id', empleado.id);

      // Notificar al autorizador de la empresa
      const { data: autorizadores } = await supabaseAdmin
        .from('usuarios')
        .select('telefono_whatsapp')
        .eq('rol', 'autorizador')
        .eq('empresa_cliente_id', empleado.empresa_cliente_id)
        .eq('estado', 'activo');

      if (autorizadores?.length) {
        for (const auth of autorizadores) {
          if (auth.telefono_whatsapp) {
            await WhatsAppService.solicitarAutorizacion({
              telefonoAutorizador: auth.telefono_whatsapp,
              nombrePasajero: empleado.nombre,
              tipoServicio: datos.tipo_servicio_nombre,
              direccionRecogida: datos.direccion_recogida,
              direccionDestino: datos.direccion_destino,
              fecha: datos.fecha,
              hora: datos.hora_programada,
              numeroSolicitud: solicitud.numero_solicitud,
            });
          }
        }
      }

      await WhatsAppService.enviarMensaje(telefono, [
        `✅ *¡Solicitud #${solicitud.numero_solicitud} creada exitosamente!*`,
        ``,
        `Tu solicitud ha sido enviada para autorización. Te notificaremos por este medio cuando sea aprobada y se asigne un vehículo.`,
        ``,
        `Escribe *Hola* para volver al menú principal.`,
      ].join('\n'));

      await resetSesion(telefono);
      return;
    }

    // ----------------------------------------------------------
    // FLUJO DE CANCELACIÓN
    // ----------------------------------------------------------
    case 'esperando_cancelacion': {
      const opcion = parseInt(mensaje) - 1;
      const pendientes = datos.pendientes || [];

      if (isNaN(opcion) || opcion < 0 || opcion >= pendientes.length) {
        await WhatsAppService.enviarMensaje(telefono,
          `⚠️ Opción no válida. Escribe un número del *1* al *${pendientes.length}*, o *cancelar* para salir.`
        );
        return;
      }

      const solicitudId = pendientes[opcion];

      await supabaseAdmin
        .from('solicitudes')
        .update({ estado: 'cancelada', observaciones: 'Cancelado por el usuario vía WhatsApp' })
        .eq('id', solicitudId)
        .eq('empleado_id', empleado.id);

      await WhatsAppService.enviarMensaje(telefono,
        '✅ Servicio cancelado exitosamente.\n\nEscribe *Hola* para volver al menú principal.'
      );
      await resetSesion(telefono);
      return;
    }

    // ----------------------------------------------------------
    // AUTORIZADOR: Respuesta rápida por WhatsApp (SI/NO)
    // ----------------------------------------------------------
    case ESTADOS.ESPERANDO_AUTORIZACION_RESPUESTA: {
      // Este estado se maneja cuando un autorizador responde al mensaje
      // La lógica principal está en autorizador.routes.ts
      // Aquí es un fallback por si el autorizador responde por WhatsApp
      await WhatsAppService.enviarMensaje(telefono,
        '📋 Para autorizar servicios, ingresa a la plataforma web o responde *SI* o *NO* al mensaje de solicitud específico.'
      );
      return;
    }

    // ----------------------------------------------------------
    // ESTADO DESCONOCIDO
    // ----------------------------------------------------------
    default: {
      await WhatsAppService.enviarMensaje(telefono,
        '❓ Algo salió mal. Escribe *Hola* para volver al menú principal.'
      );
      await resetSesion(telefono);
      return;
    }
  }
}

// ============================================================
// GET /webhook/whatsapp — Verificación de Twilio
// ============================================================
router.get('/', (req: Request, res: Response) => {
  res.status(200).send('WhatsApp webhook activo');
});

export default router;
