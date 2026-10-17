import { Router } from 'express';
import { getProducts, createProduct, updateProduct } from '../controllers/product.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// GET /api/productos -> Trabajadores y Admins pueden ver el catálogo
router.get('/', verifyToken, getProducts);

// POST /api/productos -> SOLO Administradores
router.post('/', verifyToken, authorizeRoles(['admin']), createProduct);

// PUT /api/productos/:id -> SOLO Administradores pueden editar o dar de baja
router.put('/:id', verifyToken, authorizeRoles(['admin']), updateProduct);

export default router;