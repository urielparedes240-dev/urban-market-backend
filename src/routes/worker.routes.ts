import { Router } from 'express';
import { getWorkers, createWorker } from '../controllers/worker.controller.js';
import { generatePayslip } from '../controllers/payslip.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// Endpoint: GET /api/rrhh/personal -> SOLO Administradores
router.get('/personal', verifyToken, authorizeRoles(['admin']), getWorkers);

// Endpoint: POST /api/rrhh/personal -> SOLO Administradores
router.post('/personal', verifyToken, authorizeRoles(['admin']), createWorker);

// Endpoint: POST /api/rrhh/boletas -> SOLO Administradores
router.post('/boletas', verifyToken, authorizeRoles(['admin']), generatePayslip);

export default router;