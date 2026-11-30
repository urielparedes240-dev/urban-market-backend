import { Response } from 'express';
import { ShiftTurn } from '@prisma/client';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { PosRequest } from '../middlewares/shift.middleware.js';
import { prisma } from '../config/prisma.js';

function normalizeShiftTurn(turn: unknown): ShiftTurn | null {
  if (typeof turn !== 'string') return null;
  const cleaned = turn
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (cleaned === 'manana') return 'manana';
  if (cleaned === 'tarde') return 'tarde';
  if (cleaned === 'noche') return 'noche';
  return null;
}

function formatShiftResponse(shift: any) {
  const movements = Array.isArray(shift.movements) ? shift.movements : [];
  const totalIngresos = movements
    .filter((m: any) => m.type === 'ingreso')
    .reduce((sum: number, m: any) => sum + Number(m.amount), 0);
  const totalRetiros = movements
    .filter((m: any) => m.type === 'retiro')
    .reduce((sum: number, m: any) => sum + Number(m.amount), 0);

  const computedExpectedCash =
    shift.status === 'open'
      ? Number(
          (
            Number(shift.initial_cash) +
            Number(shift.cash_sales || 0) +
            totalIngresos -
            totalRetiros
          ).toFixed(2)
        )
      : Number(shift.expected_cash ?? shift.initial_cash);

  return {
    ...shift,
    expected_cash: computedExpectedCash,
    transactions_count: shift._count?.sales ?? 0,
    cashier_name: shift.cashier?.name || undefined,
    branch_name: shift.branch?.name || undefined
  };
}

// 1. APERTURAR CAJA
export const openShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { initial_amount, turn, notes } = req.body;
    const userId = req.user?.id;
    const branchId = req.user?.branch_id;

    if (!userId || !branchId) {
      res.status(401).json({ error: 'Sesión inválida o usuario sin sede asignada.' });
      return;
    }

    const initialCash = Number(initial_amount);
    if (Number.isNaN(initialCash) || initialCash < 0) {
      res.status(400).json({ error: 'El monto inicial debe ser un número válido mayor o igual a cero.' });
      return;
    }

    const normalizedTurn = normalizeShiftTurn(turn);
    if (!normalizedTurn) {
      res.status(400).json({ error: 'Turno no válido. Use mañana, tarde o noche.' });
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
        turn: normalizedTurn,
        initial_cash: initialCash,
        expected_cash: initialCash,
        notes: notes?.trim() || null
      },
      include: {
        movements: true,
        cashier: { select: { name: true } },
        branch: { select: { name: true } },
        _count: { select: { sales: true } }
      }
    });

    res.status(201).json({
      message: 'Caja aperturada exitosamente',
      shift: formatShiftResponse(newShift)
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al abrir la caja', details: error.message });
  }
};

// 2. REGISTRAR MOVIMIENTO (Ingreso / Retiro)
export const registerMovement = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const shiftId = req.shift_id;
    const { type, amount, description, method } = req.body;
    const numericAmount = Number(amount);

    if (!['ingreso', 'retiro'].includes(type)) {
      res.status(400).json({ error: 'El tipo debe ser "ingreso" o "retiro".' });
      return;
    }

    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      res.status(400).json({ error: 'El monto del movimiento debe ser mayor a cero.' });
      return;
    }

    const currentShift = await prisma.shift.findUnique({ where: { id: Number(shiftId) } });
    if (!currentShift || currentShift.status !== 'open') {
      res.status(400).json({ error: 'No se pueden registrar movimientos en un turno cerrado o inválido.' });
      return;
    }

    const movement = await prisma.$transaction(async (tx) => {
      const created = await tx.cashMovement.create({
        data: {
          shift_id: Number(shiftId),
          type: type,
          amount: numericAmount,
          method: method || 'efectivo',
          description: description?.trim() || null
        }
      });

      const delta = type === 'ingreso' ? numericAmount : -numericAmount;
      await tx.shift.update({
        where: { id: Number(shiftId) },
        data: {
          expected_cash: {
            increment: delta
          }
        }
      });

      return created;
    });

    res.status(201).json({ message: `Movimiento de ${type} registrado exitosamente.`, movement });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al registrar movimiento', details: error.message });
  }
};

// 3. CERRAR CAJA
export const closeShift = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const shiftId = req.shift_id;
    const { actual_cash_count, notes } = req.body;
    const actualCash = Number(actual_cash_count);

    if (actual_cash_count === undefined || Number.isNaN(actualCash) || actualCash < 0) {
      res.status(400).json({ error: 'Debes declarar un monto físico real válido en caja (actual_cash_count).' });
      return;
    }

    const currentShift = await prisma.shift.findUnique({
      where: { id: Number(shiftId) },
      include: { movements: true }
    });

    if (!currentShift) {
      res.status(404).json({ error: 'Turno no encontrado.' });
      return;
    }

    if (currentShift.status === 'closed') {
      res.status(400).json({ error: 'Este turno ya fue cerrado previamente.' });
      return;
    }

    const totalIngresos = currentShift.movements
      .filter((m) => m.type === 'ingreso')
      .reduce((sum, m) => sum + Number(m.amount), 0);

    const totalRetiros = currentShift.movements
      .filter((m) => m.type === 'retiro')
      .reduce((sum, m) => sum + Number(m.amount), 0);

    const expectedCash = Number(
      (Number(currentShift.initial_cash) + Number(currentShift.cash_sales) + totalIngresos - totalRetiros).toFixed(2)
    );
    const difference = Number((actualCash - expectedCash).toFixed(2));

    const closedShift = await prisma.shift.update({
      where: { id: Number(shiftId) },
      data: {
        closing_time: new Date(),
        expected_cash: expectedCash,
        actual_cash_count: actualCash,
        difference: difference,
        status: 'closed',
        notes: notes?.trim() || currentShift.notes || null
      },
      include: {
        movements: true,
        cashier: { select: { name: true } },
        branch: { select: { name: true } },
        _count: { select: { sales: true } }
      }
    });

    res.status(200).json({
      message: 'Caja cerrada y cuadrada exitosamente.',
      shift: formatShiftResponse(closedShift),
      resumen: {
        fondo_inicial: Number(currentShift.initial_cash),
        ventas_efectivo: Number(currentShift.cash_sales),
        movimientos_ingreso: totalIngresos,
        movimientos_retiro: totalRetiros,
        efectivo_esperado: expectedCash,
        efectivo_declarado: actualCash,
        diferencia: difference
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error interno al cerrar la caja', details: error.message });
  }
};

// 4. OBTENER TURNO ACTIVO (Evita perder la caja con F5)
export const getActiveShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    const activeShift = await prisma.shift.findFirst({
      where: { cashier_id: userId, status: 'open' },
      include: {
        movements: { orderBy: { time: 'desc' } },
        cashier: { select: { name: true } },
        branch: { select: { name: true } },
        _count: { select: { sales: true } }
      }
    });

    if (!activeShift) {
      res.status(404).json({ message: 'No hay turno abierto.', shift: null });
      return;
    }

    res.status(200).json({ shift: formatShiftResponse(activeShift) });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al consultar el turno activo.', details: error.message });
  }
};

// 5. LISTAR TURNOS (Historial de Reportes Z + Cajas abiertas para auditoría Admin)
export const getShifts = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    const role = req.user?.role;
    const { status, branch_id } = req.query;

    if (!userId) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    const where: any = {};

    if (role !== 'admin') {
      where.cashier_id = userId;
    } else if (branch_id && branch_id !== 'all') {
      const parsedBranch = Number(branch_id);
      if (Number.isInteger(parsedBranch) && parsedBranch > 0) {
        where.branch_id = parsedBranch;
      }
    }

    if (status === 'open' || status === 'closed') {
      where.status = status;
    }

    const shifts = await prisma.shift.findMany({
      where,
      orderBy: { opening_time: 'desc' },
      take: 50,
      include: {
        movements: { orderBy: { time: 'desc' } },
        cashier: { select: { name: true } },
        branch: { select: { name: true } },
        _count: { select: { sales: true } }
      }
    });

    res.status(200).json({
      shifts: shifts.map(formatShiftResponse)
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener historial de turnos.', details: error.message });
  }
};
