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

export const getTransfers = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const transfers = await prisma.stockTransfer.findMany({
      orderBy: { id: 'desc' },
      include: {
        product: { select: { name: true, sku: true } },
        // Si en tu schema.prisma la relación con usuario tiene otro nombre, ajústalo aquí
        responsible: { select: { name: true } }
      }
    });

    res.status(200).json({ transfers });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener traslados', details: error.message });
  }
};

export const adjustStockMulti = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { product_id, branch_ids, mode, amount } = req.body;
    const qty = Number(amount);

    if (!Array.isArray(branch_ids) || branch_ids.length === 0) {
      res.status(400).json({ error: 'Debe seleccionar al menos una sede.' });
      return;
    }

    if (isNaN(qty) || qty < 0) {
      res.status(400).json({ error: 'La cantidad debe ser un número válido mayor o igual a 0.' });
      return;
    }

    const updatedStocks = await prisma.$transaction(async (tx) => {
      const results = [];

      for (const bId of branch_ids) {
        const branchId = Number(bId);
        const prodId = Number(product_id);

        const current = await tx.inventoryStock.findUnique({
          where: { product_id_branch_id: { product_id: prodId, branch_id: branchId } }
        });

        const currentQty = current?.stock_quantity ?? 0;
        let newQty = currentQty;

        if (mode === 'set') newQty = Math.max(0, qty);
        else if (mode === 'add') newQty = currentQty + qty;
        else if (mode === 'subtract') newQty = Math.max(0, currentQty - qty);

        const updated = await tx.inventoryStock.upsert({
          where: { product_id_branch_id: { product_id: prodId, branch_id: branchId } },
          update: { stock_quantity: newQty },
          create: { product_id: prodId, branch_id: branchId, stock_quantity: newQty }
        });

        results.push(updated);
      }

      return results;
    });

    res.status(200).json({
      message: 'Stock ajustado correctamente',
      stocks: updatedStocks
    });
  } catch (error: any) {
    res.status(400).json({ error: 'Error al ajustar stock', details: error.message });
  }
};