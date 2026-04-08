import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AlertCircle } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1B3A5C] to-blue-900 flex items-center justify-center px-6">
      <div className="text-center space-y-8">
        <div className="flex justify-center">
          <div className="bg-white bg-opacity-20 p-6 rounded-full">
            <AlertCircle className="text-white" size={64} />
          </div>
        </div>

        <div className="space-y-4">
          <h1 className="text-6xl font-bold text-white">404</h1>
          <p className="text-3xl font-semibold text-white">Página no encontrada</p>
          <p className="text-xl text-blue-100">
            La página que buscas no existe o ha sido movida
          </p>
        </div>

        <Link to="/">
          <Button className="bg-[#F97316] hover:bg-orange-600 text-white h-12 px-8 text-lg">
            Volver al Inicio
          </Button>
        </Link>
      </div>
    </div>
  );
}
