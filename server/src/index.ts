// ============================================================
// Entry Point — Servidor Express
// Sistema de Gestión de Transporte Preferencial
// ============================================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

// Importar rutas
import adminRoutes from './api/admin.routes';
import conductorRoutes from './api/conductor.routes';
import autorizadorRoutes from './api/autorizador.routes';
import reportesRoutes from './api/reportes.routes';
import whatsappWebhook from './webhooks/whatsapp.webhook';

// Importar middleware
import { authMiddleware } from './middleware/auth.middleware';

// Importar servicios
import { CronService } from './services/cron.service';

// ============================================================
// Configuración del servidor
// ============================================================
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware global
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true,
}));
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Necesario para Twilio

// ============================================================
// Health check
// ============================================================
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ============================================================
// Webhook de WhatsApp (NO requiere autenticación JWT)
// Twilio envía los mensajes aquí
// ============================================================
app.use('/webhook/whatsapp', whatsappWebhook);

// ============================================================
// Rutas protegidas (requieren autenticación)
// ============================================================
app.use('/api/admin', authMiddleware, adminRoutes);
app.use('/api/conductor', authMiddleware, conductorRoutes);
app.use('/api/autorizador', authMiddleware, autorizadorRoutes);
app.use('/api/reportes', authMiddleware, reportesRoutes);

// ============================================================
// Manejo de errores global
// ============================================================
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// Ruta no encontrada
app.use((_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// ============================================================
// Iniciar servidor
// ============================================================
const cron = new CronService();

app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════════════╗
  ║   🚗 Transporte Preferencial - API Server       ║
  ║   Puerto: ${PORT}                                   ║
  ║   Entorno: ${process.env.NODE_ENV || 'development'}                      ║
  ╚══════════════════════════════════════════════════╝
  `);

  // Iniciar tareas programadas
  cron.start();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM recibido. Cerrando...');
  cron.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('[Server] SIGINT recibido. Cerrando...');
  cron.stop();
  process.exit(0);
});

export default app;
