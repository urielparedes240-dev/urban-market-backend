import { Router } from 'express';
import { openShift, closeShift, registerMovement, getActiveShift, getShifts } from '../controllers/shift.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';
import { requireOpenShift } from '../middlewares/shift.middleware.js';

const router = Router();

// GET /api/caja/actual -> Recupera el turno abierto del cajero (evita perder la caja con F5)
router.get('/actual', verifyToken, authorizeRoles(['trabajador', 'admin']), getActiveShift);

// GET /api/caja/turnos -> Historial de cierres y cajas abiertas (Admin ve todas; trabajador ve las suyas)
router.get('/turnos', verifyToken, authorizeRoles(['trabajador', 'admin']), getShifts);

// POST /api/caja/apertura
router.post('/apertura', verifyToken, authorizeRoles(['trabajador', 'admin']), openShift);

// POST /api/caja/movimiento -> Requiere caja abierta
router.post('/movimiento', verifyToken, requireOpenShift, registerMovement);

// POST /api/caja/cierre -> Requiere caja abierta
router.post('/cierre', verifyToken, requireOpenShift, closeShift);

export default router;
