import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const transferStock = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { origin_branch_id, dest_branch_id, product_id, quantity, guide_number } = req.body;
    const responsibleId = req.user?.id;

    if (origin_branch_id === dest_branch_id) {
      res.status(400).json({ error: 'La sede de origen y destino no pueden ser la misma.' });
      return;
    }

    if (quantity <= 0) {
      res.status(400).json({ error: 'La cantidad a trasladar debe ser mayor a 0.' });
      return;
    }

    // Iniciamos la transacción segura
    const result = await prisma.$transaction(async (tx) => {
      
      // 1. Verificar si la sede origen tiene stock suficiente
      const originStock = await tx.inventoryStock.findUnique({
        where: { 
          product_id_branch_id: { product_id: Number(product_id), branch_id: Number(origin_branch_id) } 
        }
      });

      if (!originStock || originStock.stock_quantity < quantity) {
        throw new Error('Stock insuficiente en la sede de origen para realizar el traslado.');
      }

      // 2. Descontar stock en la sede de origen
      await tx.inventoryStock.update({
        where: { 
          product_id_branch_id: { product_id: Number(product_id), branch_id: Number(origin_branch_id) } 
        },
        data: { stock_quantity: { decrement: Number(quantity) } }
      });

      // 3. Aumentar stock en destino (upsert: si no existe el registro allí, lo crea)
      await tx.inventoryStock.upsert({
        where: { 
          product_id_branch_id: { product_id: Number(product_id), branch_id: Number(dest_branch_id) } 
        },
        update: { stock_quantity: { increment: Number(quantity) } },
        create: { 
          product_id: Number(product_id), 
          branch_id: Number(dest_branch_id), 
          stock_quantity: Number(quantity) 
        }
      });

      // 4. Generar código correlativo del traslado (Ej: TR-000001)
      const transferCount = await tx.stockTransfer.count();
      const code = `TR-${String(transferCount + 1).padStart(6, '0')}`;

      // 5. Registrar el movimiento histórico
      const transfer = await tx.stockTransfer.create({
        data: {
          code,
          origin_branch_id: Number(origin_branch_id),
          dest_branch_id: Number(dest_branch_id),
          product_id: Number(product_id),
          quantity: Number(quantity),
          guide_number: guide_number || null,
          responsible_id: responsibleId,
          status: 'COMPLETADO' 
        }
      });

      return transfer;
    });

    res.status(201).json({
      message: 'Traslado de stock completado exitosamente',
      transfer: result
    });

  } catch (error: any) {
    // Capturamos el error personalizado de stock insuficiente o errores de Prisma
    res.status(400).json({ error: 'Fallo en el traslado', details: error.message });
  }
};