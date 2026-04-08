// ============================================================
// Autorizador Layout — Sidebar + Outlet para Rol 4
// Archivo: src/components/autorizador/AutorizadorLayout.tsx
// ============================================================

import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { LayoutDashboard, FileText, Users, LogOut } from 'lucide-react';

const navItems = [
  { to: '/autorizador', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/autorizador/solicitudes', icon: FileText, label: 'Solicitudes' },
  { to: '/autorizador/empleados', icon: Users, label: 'Empleados' },
];

const AutorizadorLayout = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-[#1B3A5C] text-white flex flex-col">
        <div className="p-4 border-b border-white/10">
          <h2 className="text-lg font-bold">VIAJA COL</h2>
          <p className="text-xs text-white/60 mt-1">Panel Autorizador</p>
        </div>

        <nav className="flex-1 py-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 text-sm transition-colors ${
                  isActive
                    ? 'bg-white/15 text-white font-medium'
                    : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="text-sm text-white/80 mb-2">{user?.nombre}</div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-xs text-white/60 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
};

export default AutorizadorLayout;
