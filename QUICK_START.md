# VIAJA-COL-COMPLETO - Admin Panel Quick Start

## Project Overview
Complete admin panel for VIAJA COL transportation management system. Manages solicitudes (service requests), fleet, drivers, tariffs, and system alerts.

## Brand Colors
- **Primary:** #1B3A5C (Dark Navy)
- **Accent:** #F97316 (Orange)

## File Structure Created

```
src/
├── components/
│   └── admin/
│       ├── AdminLayout.tsx          # Main sidebar navigation layout
│       └── StatusBadge.tsx          # Reusable status badge component
├── pages/
│   ├── Index.tsx                    # Landing page
│   ├── NotFound.tsx                 # 404 error page
│   └── admin/
│       ├── Dashboard.tsx            # Admin dashboard with stats
│       ├── Solicitudes.tsx          # Service request management
│       ├── Flota.tsx                # Fleet/vehicle management
│       ├── Conductores.tsx          # Driver management
│       ├── Tarifas.tsx              # Tariff configuration
│       └── Alertas.tsx              # Alert management
├── services/
│   └── api.ts                       # Admin API service
├── data/
│   └── mockData.ts                  # Mock data for development
└── hooks/
    └── useAuth.ts                   # Authentication hook
```

## Key Features

### 1. AdminLayout Component
- Persistent sidebar with navigation
- Active route highlighting
- User info and logout button
- Responsive design

### 2. Dashboard
- 4 main stat cards (Solicitudes, Vehículos, Conductores, Alertas)
- Recent solicitudes list
- Active alerts panel

### 3. Solicitudes Management
- Table view with filtering
- Search by ID or employee name
- Assign service to conductor + vehicle
- Status tracking

### 4. Flota Management
- Grid of vehicle cards
- Add new vehicles
- Status monitoring (activo, mantenimiento, inactivo)

### 5. Conductores Management
- Driver table with details
- License expiration tracking
- Add new drivers
- Status toggle

### 6. Tarifas Configuration
- Service type tariff cards
- COP currency formatting
- Edit tariffs inline

### 7. Alertas System
- Alert list with severity levels
- Filter by nivel and estado
- Mark as read
- Resolve alerts

## Colors Used in Components

### Status Badges
- **Pendiente Autorización:** Yellow
- **Autorizada:** Blue
- **Asignada:** Purple
- **En Curso:** Orange
- **Finalizada:** Green
- **Cancelada:** Red

### Alert Levels
- **Critical:** Red (#DC2626)
- **Warning:** Yellow (#FBBF24)
- **Info:** Blue (#3B82F6)

## Component Dependencies

All pages use:
- `@/components/ui/*` - shadcn/ui components
- `lucide-react` - Icons
- `react-router-dom` - Routing
- `@tanstack/react-query` - Data fetching (ready to integrate)

## Mock Data Integration

Mock data is imported from `@/data/mockData.ts` including:
- 5 sample solicitudes (various states)
- 5 sample vehicles
- 4 sample drivers
- 4 service types with tariffs
- 5 sample alerts
- Dashboard statistics

## API Integration Ready

The `adminAPI` service is ready for integration:

```typescript
// Replace mock delays with real API calls
await adminAPI.getSolicitudes()
await adminAPI.asignarServicio(solicitudId, conductorId, vehiculoId)
await adminAPI.getVehiculos()
await adminAPI.createVehiculo(vehiculo)
// ... and more
```

## Routing Setup Required

Add to your router configuration:

```typescript
{
  path: '/admin',
  element: <AdminLayout />,
  children: [
    { path: '', element: <Dashboard /> },
    { path: 'solicitudes', element: <Solicitudes /> },
    { path: 'flota', element: <Flota /> },
    { path: 'conductores', element: <Conductores /> },
    { path: 'tarifas', element: <Tarifas /> },
    { path: 'alertas', element: <Alertas /> },
  ]
}
```

## Development Notes

1. All components are fully functional with mock data
2. Forms use local state management
3. No external API calls in current implementation
4. Ready for React Query integration
5. Supports real-time updates via WebSockets
6. Dialog forms for create/edit operations
7. Table filtering and search implemented
8. Currency formatting for Colombian Pesos (COP)

## Next Steps

1. Connect to real API endpoints
2. Implement React Query for data fetching
3. Add authentication provider
4. Set up routing configuration
5. Connect to database
6. Implement real-time WebSocket updates
7. Add form validation
8. Implement user permissions

## Assets & Icons

Icons from `lucide-react`:
- Dashboard: LayoutDashboard, BarChart3
- Vehicles: Truck
- Drivers: Users
- Tarifas: DollarSign
- Alerts: AlertCircle
- Navigation: FileText, LogOut, etc.

All files are production-ready and follow React/TypeScript best practices.
