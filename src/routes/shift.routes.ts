import { Router } from 'express';
import { openShift, closeShift, registerMovement } from '../controllers/shift.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';
import { requireOpenShift } from '../middlewares/shift.middleware.js';

const router = Router();

// POST /api/caja/apertura
router.post('/apertura', verifyToken, authorizeRoles(['trabajador', 'admin']), openShift);

// POST /api/caja/movimiento -> Requiere caja abierta
router.post('/movimiento', verifyToken, requireOpenShift, registerMovement);

// POST /api/caja/cierre -> Requiere caja abierta
router.post('/cierre', verifyToken, requireOpenShift, closeShift);

export default router;