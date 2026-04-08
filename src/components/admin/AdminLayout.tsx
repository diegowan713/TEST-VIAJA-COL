import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { LogOut, LayoutDashboard, FileText, Truck, Users, DollarSign, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

export default function AdminLayout() {
  const { user, signOut } = useAuth();

  const navItems = [
    { label: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { label: 'Solicitudes', path: '/admin/solicitudes', icon: FileText },
    { label: 'Flota', path: '/admin/flota', icon: Truck },
    { label: 'Conductores', path: '/admin/conductores', icon: Users },
    { label: 'Tarifas', path: '/admin/tarifas', icon: DollarSign },
    { label: 'Alertas', path: '/admin/alertas', icon: AlertCircle },
  ];

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-[#1B3A5C] text-white flex flex-col shadow-lg">
        {/* Header */}
        <div className="p-6 border-b border-blue-900">
          <h1 className="text-2xl font-bold">VIAJA COL</h1>
          <p className="text-sm text-blue-200">Panel Administrativo</p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-6">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-6 py-3 gap-3 transition-colors ${
                    isActive
                      ? 'bg-[#F97316] text-white border-l-4 border-[#F97316]'
                      : 'text-blue-100 hover:bg-blue-900'
                  }`
                }
              >
                <Icon size={20} />
                <span className="font-medium">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Footer - User Info & Logout */}
        <div className="border-t border-blue-900 p-6">
          {user && (
            <div className="mb-4">
              <p className="text-sm text-blue-100">Logged in as</p>
              <p className="font-semibold text-white truncate">{user.email}</p>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full text-[#1B3A5C] border-blue-200 hover:bg-blue-50"
            onClick={signOut}
          >
            <LogOut size={16} className="mr-2" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
