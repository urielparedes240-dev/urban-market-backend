import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// 1. Extendemos la interfaz de Express para que acepte los datos del usuario logueado
export interface AuthRequest extends Request {
  user?: {
    id: number;
    role: string;
    branch_id: number;
  };
}

// 2. Middleware para verificar el JWT
export const verifyToken = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });
    return;
  }

  const token = authHeader.split(' ')[1]; // Extraemos el token después de "Bearer "

  try {
    const secret = process.env.JWT_SECRET || 'fallback_secret';
    const decoded = jwt.verify(token, secret) as any;
    
    // Inyectamos los datos del usuario en la petición para usarlos después
    req.user = {
      id: decoded.id,
      role: decoded.role,
      branch_id: decoded.branch_id
    };
    
    next(); // El token es válido, pasamos a la ruta solicitada
  } catch (error) {
    res.status(403).json({ error: 'Token inválido o ha expirado' });
    return;
  }
};

// 3. Middleware para restringir por Rol (Ej: Solo 'admin')
export const authorizeRoles = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'No tienes los permisos suficientes para esta acción.' });
      return;
    }
    next();
  };
};