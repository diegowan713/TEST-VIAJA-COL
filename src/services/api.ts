import {
  mockSolicitudes,
  mockVehiculos,
  mockConductores,
  mockTiposServicio,
  mockAlertas,
  mockStats,
} from '@/data/mockData';

export const adminAPI = {
  // Solicitudes
  getSolicitudes: async () => {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockSolicitudes), 300);
    });
  },

  asignarServicio: async (solicitudId: string, conductorId: string, vehiculoId: string) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true, message: 'Servicio asignado correctamente' });
      }, 300);
    });
  },

  // Vehículos
  getVehiculos: async () => {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockVehiculos), 300);
    });
  },

  createVehiculo: async (vehiculo: any) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true, data: vehiculo });
      }, 300);
    });
  },

  // Conductores
  getConductores: async () => {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockConductores), 300);
    });
  },

  createConductor: async (conductor: any) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true, data: conductor });
      }, 300);
    });
  },

  toggleConductorStatus: async (conductorId: string) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true });
      }, 300);
    });
  },

  // Tarifas
  getTiposServicio: async () => {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockTiposServicio), 300);
    });
  },

  updateTarifa: async (tipoServicioId: string, tariff: any) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true, data: tariff });
      }, 300);
    });
  },

  // Alertas
  getAlertas: async () => {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockAlertas), 300);
    });
  },

  marcarAlertaLeida: async (alertaId: string) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true });
      }, 300);
    });
  },

  resolverAlerta: async (alertaId: string) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true });
      }, 300);
    });
  },

  // Dashboard Stats
  getStats: async () => {
    return new Promise((resolve) => {
      setTimeout(() => resolve(mockStats), 300);
    });
  },
};
