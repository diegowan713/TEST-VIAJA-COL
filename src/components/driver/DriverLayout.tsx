import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Car, History, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

export default function DriverLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const navItems = [
    { label: 'Servicios', path: '/conductor', icon: Car },
    { label: 'Historial', path: '/conductor/historial', icon: History },
    { label: 'Perfil', path: '/conductor/perfil', icon: User },
  ];

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-[#1B3A5C] text-white shadow-md">
        <div className="px-4 py-4">
          <div className="flex items-center justify-between mb-2">
            <h1 className="text-2xl font-bold">VIAJA COL</h1>
            {user && (
              <Button
                variant="ghost"
                size="sm"
                className="text-white hover:bg-blue-900"
                onClick={handleLogout}
              >
                <LogOut size={18} className="mr-2" />
                <span className="hidden sm:inline">Salir</span>
              </Button>
            )}
          </div>
          <p className="text-sm text-blue-200">Panel Conductor</p>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-auto pb-24">
        <Outlet />
      </main>

      {/* Bottom Tab Navigation - Mobile App Style */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg">
        <div className="flex justify-around">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex-1 flex flex-col items-center justify-center py-3 transition-colors ${
                    isActive
                      ? 'text-[#1B3A5C] border-t-4 border-[#1B3A5C] bg-blue-50'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                  }`
                }
              >
                <Icon size={24} className="mb-1" />
                <span className="text-xs font-medium">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
