import { Router } from 'express';
import { getGlobalMetrics } from '../controllers/dashboard.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// GET /api/dashboard/metricas -> SOLO Administradores (Gerencia)
router.get('/metricas', verifyToken, authorizeRoles(['admin']), getGlobalMetrics);

export default router;