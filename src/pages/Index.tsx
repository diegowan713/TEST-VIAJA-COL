import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ClipboardList, Bell, Calculator, ArrowRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default function Index() {
  const features = [
    {
      icon: ClipboardList,
      title: 'Control Total',
      description: 'Gestiona solicitudes, flota y conductores desde un panel centralizado',
    },
    {
      icon: Bell,
      title: 'Alertas Inteligentes',
      description: 'Recibe notificaciones en tiempo real sobre eventos importantes del sistema',
    },
    {
      icon: Calculator,
      title: 'Tarifas Flexibles',
      description: 'Configura y ajusta tarifas según tipo de servicio y demanda',
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1B3A5C] via-blue-900 to-blue-800">
      {/* Navigation Bar */}
      <nav className="bg-[#1B3A5C] shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="text-2xl font-bold text-white">VIAJA COL</div>
          <div className="flex gap-4">
            <Link to="/admin">
              <Button variant="outline" className="text-white border-white hover:bg-blue-900">
                Panel Administrativo
              </Button>
            </Link>
            <Link to="/conductor">
              <Button className="bg-[#F97316] hover:bg-orange-600">
                Panel Conductor
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="text-center space-y-8 mb-16">
          <div className="space-y-4">
            <h1 className="text-6xl font-bold text-white mb-2">
              Bienvenido a VIAJA COL
            </h1>
            <p className="text-2xl text-blue-100">
              Transporte Preferencial Terrestre
            </p>
          </div>

          <p className="text-xl text-blue-100 max-w-2xl mx-auto">
            Plataforma integral de gestión de transporte que permite a administradores y
            conductores trabajar de forma eficiente y coordinada
          </p>

          <div className="flex gap-4 justify-center pt-4">
            <Link to="/admin">
              <Button className="bg-[#F97316] hover:bg-orange-600 text-white h-12 text-lg px-8">
                Panel Administrativo
                <ArrowRight className="ml-2" size={20} />
              </Button>
            </Link>
            <Link to="/conductor">
              <Button
                variant="outline"
                className="border-white text-white hover:bg-blue-900 h-12 text-lg px-8"
              >
                Panel Conductor
                <ArrowRight className="ml-2" size={20} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="bg-white bg-opacity-10 backdrop-blur-sm py-16">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-4xl font-bold text-white text-center mb-12">
            Características Principales
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <Card
                  key={index}
                  className="bg-white bg-opacity-95 hover:shadow-xl transition transform hover:scale-105"
                >
                  <CardContent className="p-8 text-center">
                    <div className="flex justify-center mb-4">
                      <div className="bg-[#F97316] bg-opacity-20 p-4 rounded-full">
                        <Icon className="text-[#F97316]" size={32} />
                      </div>
                    </div>
                    <h3 className="text-xl font-bold text-[#1B3A5C] mb-2">
                      {feature.title}
                    </h3>
                    <p className="text-gray-600">{feature.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="bg-gradient-to-r from-[#F97316] to-orange-500 rounded-2xl p-12 text-center text-white">
          <h2 className="text-4xl font-bold mb-4">
            Comienza a Gestionar tu Transporte Hoy
          </h2>
          <p className="text-lg mb-8 text-orange-100">
            Accede a tu panel según tu rol
          </p>
          <div className="flex gap-4 justify-center">
            <Link to="/admin">
              <Button className="bg-[#1B3A5C] hover:bg-blue-900 text-white h-12 px-8">
                Admin
              </Button>
            </Link>
            <Link to="/conductor">
              <Button variant="outline" className="border-white text-white hover:bg-orange-600 h-12 px-8">
                Conductor
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#1B3A5C] text-blue-100 py-8">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p>&copy; 2024 VIAJA COL. Todos los derechos reservados.</p>
        </div>
      </footer>
    </div>
  );
}
