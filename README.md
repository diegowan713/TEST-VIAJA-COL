# VIAJA COL - Transporte Preferencial Terrestre

Sistema completo de gestión de servicios de transporte preferencial terrestre con 4 roles de usuario, integración WhatsApp y motor de tarifas inteligente.

## Arquitectura

- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui
- **Backend**: Express.js + TypeScript (carpeta `/server`)
- **Base de datos**: Supabase (PostgreSQL + Auth + Realtime + RLS)
- **WhatsApp**: Twilio WhatsApp API con chatbot de máquina de estados
- **Despliegue**: Frontend en Vercel/Netlify, Backend en Railway

## Roles de Usuario

| Rol | Descripción | Acceso |
|-----|------------|--------|
| **Rol 1** - Admin Transportista | Gestiona solicitudes, flota, conductores, tarifas y alertas | Panel web `/admin` |
| **Rol 2** - Conductor | Ve servicios asignados, inicia/finaliza servicios | Panel web `/conductor` |
| **Rol 3** - Pasajero | Solicita servicios vía WhatsApp chatbot | WhatsApp |
| **Rol 4** - Autorizador Empresa | Autoriza/rechaza solicitudes de empleados | Panel web `/autorizador` |

## Estructura del Proyecto

```
VIAJA-COL-COMPLETO/
├── src/                          # Frontend React
│   ├── components/
│   │   ├── admin/                # Layout y componentes admin
│   │   ├── autorizador/          # Layout autorizador
│   │   ├── driver/               # Layout conductor
│   │   └── ui/                   # Componentes shadcn/ui
│   ├── pages/
│   │   ├── admin/                # Dashboard, Solicitudes, Flota, Conductores, Tarifas, Alertas
│   │   ├── autorizador/          # Dashboard, Solicitudes, Empleados
│   │   └── driver/               # ServiceList, ServiceDetail, ServiceHistory, DriverProfile
│   ├── services/api.ts           # Capa de servicios API
│   ├── hooks/                    # useAuth, useRealtimeSolicitudes, use-toast, use-mobile
│   ├── data/mockData.ts          # Datos de prueba
│   └── types/index.ts            # Tipos TypeScript
├── server/                       # Backend Express
│   ├── src/
│   │   ├── api/                  # Rutas: admin, conductor, autorizador, reportes
│   │   ├── services/             # WhatsApp, Tarifas, Alertas, Cron
│   │   ├── webhooks/             # WhatsApp chatbot (pasajero + autorizador)
│   │   ├── middleware/           # Auth JWT + roles
│   │   ├── types/                # Tipos del backend
│   │   └── utils/                # Config Supabase
│   └── supabase/migrations/      # 3 migraciones SQL (schema, RLS, funciones)
└── scripts/integrar.sh           # Script de integración
```

## Inicio Rápido

### 1. Configurar Supabase

1. Crear proyecto en [supabase.com](https://supabase.com)
2. Ejecutar las migraciones en orden:
   ```sql
   -- En el SQL Editor de Supabase:
   -- 1. server/supabase/migrations/001_schema.sql
   -- 2. server/supabase/migrations/002_rls_policies.sql
   -- 3. server/supabase/migrations/003_functions.sql
   ```

### 2. Frontend

```bash
# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con tus credenciales de Supabase

# Iniciar desarrollo
npm run dev
```

### 3. Backend

```bash
cd server

# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con credenciales de Supabase y Twilio

# Iniciar desarrollo
npm run dev
```

## Variables de Entorno

### Frontend (`.env`)
```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
VITE_API_URL=http://localhost:3001
```

### Backend (`server/.env`)
```
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_ANON_KEY=tu-anon-key
SUPABASE_SERVICE_ROLE_KEY=tu-service-role-key
TWILIO_ACCOUNT_SID=tu-twilio-sid
TWILIO_AUTH_TOKEN=tu-twilio-token
TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
PORT=3001
```

## Motor de Tarifas

El sistema calcula tarifas automáticamente:

- **Tarifa base** según tipo de servicio (Urbano, Intermunicipal, Aeropuerto, Ejecutivo)
- **Bloques adicionales** si el tiempo excede el tiempo base (cada 20 min para urbano)
- **Recargo nocturno** (+30%) entre 20:00 y 06:00
- **Recargo festivo** (+20%) en domingos y festivos

## Sistema de Alertas

Verificaciones automáticas por cron:
- Solicitudes sin asignar (cada 5 min)
- Servicios sin iniciar (cada 5 min)
- Inconsistencias de datos (cada 15 min)
- Limpieza de sesiones WhatsApp expiradas (cada 1 hora)

## Licencia

Proyecto privado - Todos los derechos reservados.
