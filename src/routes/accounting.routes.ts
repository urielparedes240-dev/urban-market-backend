import { Router } from 'express';
import { getSunatDocuments, processSunatBatch } from '../controllers/accounting.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// GET /api/contabilidad/sunat -> Filtrar documentos (Ej: ?status=PENDIENTE)
router.get('/sunat', verifyToken, authorizeRoles(['admin']), getSunatDocuments);

// POST /api/contabilidad/sunat/lote -> Procesar pendientes y enviar a SUNAT
router.post('/sunat/lote', verifyToken, authorizeRoles(['admin']), processSunatBatch);

export default router;