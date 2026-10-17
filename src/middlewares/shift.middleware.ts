import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware.js';
import { prisma } from '../config/prisma.js';

// Extendemos la petición para incluir el ID del turno activo
export interface PosRequest extends AuthRequest {
  shift_id?: number;
}

export const requireOpenShift = async (req: PosRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ error: 'Usuario no autenticado.' });
      return;
    }

    // Buscamos si el cajero tiene un turno con estado "open"
    const activeShift = await prisma.shift.findFirst({
      where: {
        cashier_id: userId,
        status: 'open',
      }
    });

    if (!activeShift) {
      res.status(403).json({ 
        error: 'Acceso denegado al POS. Debes aperturar tu caja antes de registrar ventas.' 
      });
      return;
    }

    // Inyectamos el ID de la caja en la petición para que el controlador de ventas lo use
    req.shift_id = activeShift.id;
    
    next(); // La caja está abierta, permitimos el paso a la venta
  } catch (error: any) {
    res.status(500).json({ error: 'Error verificando el estado de la caja', details: error.message });
  }
};