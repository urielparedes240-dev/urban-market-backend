import { Router } from 'express';
import { getWorkers, createWorker, updateWorker } from '../controllers/worker.controller.js';
import { getPayslips, generatePayslip, generateBatchPayslips } from '../controllers/payslip.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// Personal (RRHH) -> SOLO Administradores
router.get('/personal', verifyToken, authorizeRoles(['admin']), getWorkers);
router.post('/personal', verifyToken, authorizeRoles(['admin']), createWorker);
router.put('/personal/:id', verifyToken, authorizeRoles(['admin']), updateWorker);

// Boletas de Pago -> SOLO Administradores
router.get('/boletas', verifyToken, authorizeRoles(['admin']), getPayslips);
router.post('/boletas', verifyToken, authorizeRoles(['admin']), generatePayslip);
router.post('/boletas/lote', verifyToken, authorizeRoles(['admin']), generateBatchPayslips);

export default router;
