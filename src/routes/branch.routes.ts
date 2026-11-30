import { Router } from 'express';
import { getBranches, createBranch } from '../controllers/branch.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// GET /api/sedes -> Listar sedes registradas en PostgreSQL
router.get('/', verifyToken, getBranches);

// POST /api/sedes -> Crear nueva sede (SOLO Administradores)
router.post('/', verifyToken, authorizeRoles(['admin']), createBranch);

export default router;
