import { Router, Response } from 'express';
import { transferStock } from '../controllers/inventory.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js'; // Importación directa solo para la ruta auxiliar

const router = Router();

// POST /api/inventario/traslado -> SOLO Administradores
router.post('/traslado', verifyToken, authorizeRoles(['admin']), transferStock);

// RUTA AUXILIAR: POST /api/inventario/sedes -> Para crear tu segunda sede (San Isidro)
router.post('/sedes', verifyToken, authorizeRoles(['admin']), async (req, res: Response) => {
  const newBranch = await prisma.branch.create({ data: req.body });
  res.status(201).json(newBranch);
});

export default router;