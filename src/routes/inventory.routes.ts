import { Router, Response } from 'express';
import { transferStock, getTransfers, adjustStockMulti } from '../controllers/inventory.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

const router = Router();

// GET /api/inventario/traslados -> Historial de traslados
router.get('/traslados', verifyToken, getTransfers);

// POST /api/inventario/traslado -> SOLO Administradores
router.post('/traslado', verifyToken, authorizeRoles(['admin']), transferStock);

// POST /api/inventario/ajuste -> Ajuste físico multi-sede (SOLO Administradores)
router.post('/ajuste', verifyToken, authorizeRoles(['admin']), adjustStockMulti);

// RUTA AUXILIAR: POST /api/inventario/sedes
router.post('/sedes', verifyToken, authorizeRoles(['admin']), async (req, res: Response) => {
  const newBranch = await prisma.branch.create({ data: req.body });
  res.status(201).json(newBranch);
});

export default router;