import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { prisma } from './config/prisma.js';
import authRoutes from './routes/auth.routes.js';
import { verifyToken, authorizeRoles, AuthRequest } from './middlewares/auth.middleware.js';
import shiftRoutes from './routes/shift.routes.js';
import saleRoutes from './routes/sale.routes.js';
import productRoutes from './routes/product.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import workerRoutes from './routes/worker.routes.js';
import accountingRoutes from './routes/accounting.routes.js';
import branchRoutes from './routes/branch.routes.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors());
app.use(express.json());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  message: { error: 'Demasiadas peticiones.' }
});
app.use(limiter);

// ==========================================
//                 RUTAS API
// ==========================================

// --- RUTAS PÚBLICAS ---
app.use('/api/auth', authRoutes);
app.use('/api/caja', shiftRoutes);
app.use('/api/ventas', saleRoutes);
app.use('/api/productos', productRoutes);
app.use('/api/inventario', inventoryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/rrhh', workerRoutes);
app.use('/api/contabilidad', accountingRoutes);
app.use('/api/sedes', branchRoutes);

app.get('/api/status', async (req: Request, res: Response) => {
  try {
    const sedesCount = await prisma.branch.count();
    res.json({ status: 'ok', sedes: sedesCount });
  } catch (error: any) {
    res.status(500).json({ status: 'error', error: error.message });
  }
});

// --- RUTAS PROTEGIDAS DE PRUEBA ---
// Solo usuarios logueados (con Token válido) pueden entrar
app.get('/api/caja/estado', verifyToken, (req: AuthRequest, res: Response) => {
  res.json({ 
    message: '¡Tienes acceso a la caja!',
    usuarioActual: req.user 
  });
});

// Solo administradores logueados pueden entrar
app.get('/api/gerencia/reportes', verifyToken, authorizeRoles(['admin']), (req: AuthRequest, res: Response) => {
  res.json({ message: 'Bienvenido al panel de gerencia. Acceso autorizado.' });
});

// ==========================================
//              INICIAR SERVIDOR
// ==========================================
app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
});