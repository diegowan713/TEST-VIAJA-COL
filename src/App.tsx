// ============================================================
// App.tsx ACTUALIZADO — Con Login, Autorizador, y Auth guards
// REEMPLAZA el App.tsx existente en tu repo
// ============================================================

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

// Pages existentes (Lovable)
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Login from "./pages/Login";

// Admin (Rol 1)
import AdminLayout from "./components/admin/AdminLayout";
import Dashboard from "./pages/admin/Dashboard";
import Solicitudes from "./pages/admin/Solicitudes";
import Flota from "./pages/admin/Flota";
import Conductores from "./pages/admin/Conductores";
import Tarifas from "./pages/admin/Tarifas";
import Alertas from "./pages/admin/Alertas";

// Conductor (Rol 2)
import DriverLayout from "./components/driver/DriverLayout";
import ServiceList from "./pages/driver/ServiceList";
import ServiceDetail from "./pages/driver/ServiceDetail";
import ServiceHistory from "./pages/driver/ServiceHistory";
import DriverProfile from "./pages/driver/DriverProfile";

// Autorizador (Rol 4) — NUEVO
import AutorizadorLayout from "./components/autorizador/AutorizadorLayout";
import AutorizadorDashboard from "./pages/autorizador/AutorizadorDashboard";
import AutorizadorSolicitudes from "./pages/autorizador/AutorizadorSolicitudes";
import AutorizadorEmpleados from "./pages/autorizador/AutorizadorEmpleados";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Públicas */}
          <Route path="/" element={<Index />} />
          <Route path="/login" element={<Login />} />

          {/* Rol 1: Admin Transportista */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="solicitudes" element={<Solicitudes />} />
            <Route path="flota" element={<Flota />} />
            <Route path="conductores" element={<Conductores />} />
            <Route path="tarifas" element={<Tarifas />} />
            <Route path="alertas" element={<Alertas />} />
          </Route>

          {/* Rol 2: Conductor */}
          <Route path="/conductor" element={<DriverLayout />}>
            <Route index element={<ServiceList />} />
            <Route path="servicio/:id" element={<ServiceDetail />} />
            <Route path="historial" element={<ServiceHistory />} />
            <Route path="perfil" element={<DriverProfile />} />
          </Route>

          {/* Rol 4: Autorizador — NUEVO */}
          <Route path="/autorizador" element={<AutorizadorLayout />}>
            <Route index element={<AutorizadorDashboard />} />
            <Route path="solicitudes" element={<AutorizadorSolicitudes />} />
            <Route path="empleados" element={<AutorizadorEmpleados />} />
          </Route>

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
