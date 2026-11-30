import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const transferStock = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { origin_branch_id, dest_branch_id, product_id, quantity, guide_number } = req.body;
    const responsibleId = req.user?.id;

    const originId = Number(origin_branch_id);
    const destId = Number(dest_branch_id);
    const prodId = Number(product_id);
    const qty = Number(quantity);

    if (
      !Number.isInteger(originId) || originId <= 0 ||
      !Number.isInteger(destId) || destId <= 0 ||
      !Number.isInteger(prodId) || prodId <= 0
    ) {
      res.status(400).json({ error: 'Los IDs de sede origen, sede destino y producto deben ser números enteros válidos.' });
      return;
    }

    if (originId === destId) {
      res.status(400).json({ error: 'La sede de origen y destino no pueden ser la misma.' });
      return;
    }

    if (!Number.isInteger(qty) || qty <= 0) {
      res.status(400).json({ error: 'La cantidad a trasladar debe ser un número entero mayor a 0.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Verificar si la sede origen tiene stock suficiente
      const originStock = await tx.inventoryStock.findUnique({
        where: {
          product_id_branch_id: { product_id: prodId, branch_id: originId }
        }
      });

      if (!originStock || originStock.stock_quantity < qty) {
        throw new Error(
          `Stock insuficiente en la sede de origen para realizar el traslado (disponible: ${originStock?.stock_quantity ?? 0}).`
        );
      }

      // 2. Descontar stock en la sede de origen
      await tx.inventoryStock.update({
        where: {
          product_id_branch_id: { product_id: prodId, branch_id: originId }
        },
        data: { stock_quantity: { decrement: qty } }
      });

      // 3. Aumentar stock en destino (upsert: si no existe el registro allí, lo crea)
      await tx.inventoryStock.upsert({
        where: {
          product_id_branch_id: { product_id: prodId, branch_id: destId }
        },
        update: { stock_quantity: { increment: qty } },
        create: {
          product_id: prodId,
          branch_id: destId,
          stock_quantity: qty
        }
      });

      // 4. Generar código correlativo del traslado (Ej: TR-000001)
      const transferCount = await tx.stockTransfer.count();
      const code = `TR-${String(transferCount + 1).padStart(6, '0')}`;

      // 5. Registrar el movimiento histórico
      const transfer = await tx.stockTransfer.create({
        data: {
          code,
          origin_branch_id: originId,
          dest_branch_id: destId,
          product_id: prodId,
          quantity: qty,
          guide_number: guide_number?.trim() || null,
          responsible_id: responsibleId,
          status: 'COMPLETADO'
        },
        include: {
          product: { select: { name: true, sku: true } },
          responsible: { select: { name: true } }
        }
      });

      return transfer;
    });

    res.status(201).json({
      message: 'Traslado de stock completado exitosamente',
      transfer: result
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Fallo en el traslado', details: error.message });
  }
};

export const getTransfers = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const transfers = await prisma.stockTransfer.findMany({
      orderBy: { id: 'desc' },
      include: {
        product: { select: { name: true, sku: true } },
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
    const prodId = Number(product_id);
    const qty = Number(amount);

    if (!Number.isInteger(prodId) || prodId <= 0) {
      res.status(400).json({ error: 'ID de producto inválido.' });
      return;
    }

    if (!Array.isArray(branch_ids) || branch_ids.length === 0) {
      res.status(400).json({ error: 'Debe seleccionar al menos una sede.' });
      return;
    }

    const validBranchIds = branch_ids.map((id) => Number(id));
    if (validBranchIds.some((id) => !Number.isInteger(id) || id <= 0)) {
      res.status(400).json({ error: 'Todas las sedes seleccionadas deben tener un ID numérico válido.' });
      return;
    }

    if (!['set', 'add', 'subtract'].includes(mode)) {
      res.status(400).json({ error: 'Modo de ajuste inválido. Use "set", "add" o "subtract".' });
      return;
    }

    if (Number.isNaN(qty) || qty < 0 || !Number.isInteger(qty)) {
      res.status(400).json({ error: 'La cantidad debe ser un número entero mayor o igual a 0.' });
      return;
    }

    const updatedStocks = await prisma.$transaction(async (tx) => {
      const results = [];

      for (const branchId of validBranchIds) {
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
