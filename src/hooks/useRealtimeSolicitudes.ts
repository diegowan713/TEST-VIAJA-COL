// ============================================================
// Hook de Realtime — Escucha cambios en solicitudes en vivo
// Archivo: src/hooks/useRealtimeSolicitudes.ts
// ============================================================

import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';

/**
 * Escucha cambios en la tabla solicitudes y refresca queries automáticamente
 * Usar en dashboards de Admin, Conductor y Autorizador
 */
export function useRealtimeSolicitudes(queryKeysToInvalidate: string[] = ['solicitudes']) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    const channel = supabase
      .channel('solicitudes-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'solicitudes' },
        (payload) => {
          console.log('[Realtime] Cambio en solicitudes:', payload.eventType);

          // Invalidar queries para forzar refetch
          queryKeysToInvalidate.forEach((key) => {
            queryClient.invalidateQueries({ queryKey: [key] });
          });

          // Mostrar notificación según el evento
          if (payload.eventType === 'INSERT') {
            toast({
              title: 'Nueva solicitud',
              description: 'Se ha recibido una nueva solicitud de servicio.',
            });
          } else if (payload.eventType === 'UPDATE') {
            const newState = (payload.new as any)?.estado;
            if (newState) {
              const stateLabels: Record<string, string> = {
                autorizada: 'Solicitud autorizada',
                rechazada: 'Solicitud rechazada',
                asignada: 'Servicio asignado',
                en_curso: 'Servicio en curso',
                finalizada: 'Servicio finalizado',
                cancelada: 'Solicitud cancelada',
              };
              toast({
                title: stateLabels[newState] || 'Solicitud actualizada',
                description: `La solicitud ha cambiado a estado: ${newState}`,
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, toast, queryKeysToInvalidate]);
}

/**
 * Escucha alertas nuevas (para el admin)
 */
export function useRealtimeAlertas() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    const channel = supabase
      .channel('alertas-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'alertas' },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ['alertas'] });

          toast({
            title: '⚠️ Nueva alerta',
            description: (payload.new as any)?.mensaje || 'Se ha generado una nueva alerta.',
            variant: 'destructive',
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, toast]);
}
