import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { PosRequest } from '../middlewares/shift.middleware.js';
import { prisma } from '../config/prisma.js';

export const openShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { initial_amount, turn } = req.body; 
    
    const userId = req.user?.id;
    const branchId = req.user?.branch_id;

    if (!userId || !branchId) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    const activeShift = await prisma.shift.findFirst({
      where: { cashier_id: userId, status: 'open' }
    });

    if (activeShift) {
      res.status(400).json({ error: 'Ya tienes un turno abierto en curso.' });
      return;
    }

    const newShift = await prisma.shift.create({
      data: {
        branch_id: branchId,
        cashier_id: userId,
        turn: turn,
        initial_cash: Number(initial_amount),
        expected_cash: Number(initial_amount)
      }
    });

    res.status(201).json({ message: 'Caja aperturada exitosamente', shift: newShift });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al abrir la caja', details: error.message });
  }
};

// NUEVA FUNCIÓN: Registrar ingresos o retiros
export const registerMovement = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const shiftId = req.shift_id;
    const { type, amount, description } = req.body; // type debe coincidir con el Enum: 'ingreso' o 'retiro'

    if (!['ingreso', 'retiro'].includes(type)) {
      res.status(400).json({ error: 'El tipo debe ser "ingreso" o "retiro".' });
      return;
    }

    const movement = await prisma.cashMovement.create({
      data: {
        shift_id: Number(shiftId),
        type: type,
        amount: Number(amount),
        description: description || null
      }
    });

    res.status(201).json({ message: `Movimiento de ${type} registrado exitosamente.`, movement });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al registrar movimiento', details: error.message });
  }
};

export const closeShift = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const shiftId = req.shift_id; 
    const { actual_cash_count, notes } = req.body;

    if (actual_cash_count === undefined) {
      res.status(400).json({ error: 'Debes declarar el monto físico real contado en caja (actual_cash_count).' });
      return;
    }

    const currentShift = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: { movements: true } // Incluimos los movimientos para hacer el cálculo
    });

    if (!currentShift) {
      res.status(404).json({ error: 'Turno no encontrado.' });
      return;
    }

    // 1. Sumar ingresos y retiros del turno actual
    const totalIngresos = currentShift.movements
      .filter(m => m.type === 'ingreso')
      .reduce((sum, m) => sum + Number(m.amount), 0);
      
    const totalRetiros = currentShift.movements
      .filter(m => m.type === 'retiro')
      .reduce((sum, m) => sum + Number(m.amount), 0);

    // 2. Nueva fórmula de descuadre: Base + Ventas + Ingresos Extras - Retiros
    const expectedCash = Number(currentShift.initial_cash) + Number(currentShift.cash_sales) + totalIngresos - totalRetiros;
    const difference = Number(actual_cash_count) - expectedCash;

    const closedShift = await prisma.shift.update({
      where: { id: Number(shiftId) },
      data: {
        closing_time: new Date(),
        expected_cash: expectedCash,
        actual_cash_count: Number(actual_cash_count),
        difference: difference,
        status: 'closed', 
        notes: notes || null
      }
    });

    res.status(200).json({
      message: 'Caja cerrada y cuadrada exitosamente.',
      resumen: {
        fondo_inicial: Number(currentShift.initial_cash),
        ventas_efectivo: Number(currentShift.cash_sales),
        movimientos_ingreso: totalIngresos,
        movimientos_retiro: totalRetiros,
        efectivo_esperado: expectedCash,
        efectivo_declarado: Number(actual_cash_count),
        diferencia: difference 
      }
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error interno al cerrar la caja', details: error.message });
  }
};