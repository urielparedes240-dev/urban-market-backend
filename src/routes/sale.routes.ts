import { Router } from 'express';
import { createSale } from '../controllers/sale.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';
import { requireOpenShift } from '../middlewares/shift.middleware.js';

const router = Router();

// Endpoint: POST /api/ventas
// El orden importa: 1. Login válido -> 2. Es cajero/admin -> 3. Tiene caja abierta -> 4. Vende
router.post('/', verifyToken, authorizeRoles(['trabajador', 'admin']), requireOpenShift, createSale);

export default router;