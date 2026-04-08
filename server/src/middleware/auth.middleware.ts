// ============================================================
// Middleware de Autenticación y Autorización
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin, getAuthenticatedClient } from '../utils/supabase';
import type { RolUsuario, Usuario } from '../types';

// Extender Request para incluir usuario
declare global {
  namespace Express {
    interface Request {
      usuario?: Usuario;
      supabaseClient?: ReturnType<typeof getAuthenticatedClient>;
    }
  }
}

/**
 * Middleware: verificar token JWT de Supabase
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticación requerido' });
    return;
  }

  const token = authHeader.split(' ')[1];

  supabaseAdmin.auth.getUser(token).then(({ data, error }) => {
    if (error || !data.user) {
      res.status(401).json({ error: 'Token inválido o expirado' });
      return;
    }

    // Obtener datos del usuario de nuestra tabla
    supabaseAdmin
      .from('usuarios')
      .select('*')
      .eq('auth_id', data.user.id)
      .single()
      .then(({ data: usuario, error: errUsuario }) => {
        if (errUsuario || !usuario) {
          res.status(403).json({ error: 'Usuario no registrado en el sistema' });
          return;
        }

        if (usuario.estado !== 'activo') {
          res.status(403).json({ error: 'Usuario inactivo' });
          return;
        }

        req.usuario = usuario as Usuario;
        req.supabaseClient = getAuthenticatedClient(token);
        next();
      });
  });
}

/**
 * Middleware: verificar que el usuario tiene uno de los roles permitidos
 */
export function requireRole(...roles: RolUsuario[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.usuario) {
      res.status(401).json({ error: 'No autenticado' });
      return;
    }

    if (!roles.includes(req.usuario.rol)) {
      res.status(403).json({
        error: `Acceso denegado. Se requiere rol: ${roles.join(' o ')}`,
      });
      return;
    }

    next();
  };
}

/**
 * Middleware: log de auditoría
 */
export function auditLog(accion: string, tabla: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.usuario) {
      supabaseAdmin.from('log_auditoria').insert({
        usuario_id: req.usuario.id,
        accion,
        tabla_afectada: tabla,
        registro_id: req.params.id || null,
        datos_nuevos: req.body || null,
        ip: req.ip,
      }).then(() => { /* fire and forget */ });
    }
    next();
  };
}
