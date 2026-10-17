import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const getProducts = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const branchId = req.user?.branch_id;

    // Obtenemos todos los productos activos y adjuntamos el stock específico de la sede del usuario
    const products = await prisma.product.findMany({
      where: { status: true },
      include: {
        inventory: {
          where: { branch_id: branchId },
          select: { 
            stock_quantity: true, 
            branch: { select: { name: true } } 
          }
        }
      }
    });

    res.status(200).json(products);
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener productos', details: error.message });
  }
};

export const createProduct = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { sku, barcode, name, brand, category, price, cost, initial_stock, branch_id } = req.body;

    // Usamos transacción por si falla la creación del stock, que no se guarde un producto huérfano
    const result = await prisma.$transaction(async (tx) => {
      
      const newProduct = await tx.product.create({
        data: {
          sku,
          barcode,
          name,
          brand,
          category,
          price: Number(price),
          cost: Number(cost),
        }
      });

      // Si el admin envía un stock inicial, lo asignamos a la sede especificada
      if (initial_stock !== undefined && branch_id) {
        await tx.inventoryStock.create({
          data: {
            product_id: newProduct.id,
            branch_id: Number(branch_id),
            stock_quantity: Number(initial_stock)
          }
        });
      }

      return await tx.product.findUnique({
        where: { id: newProduct.id },
        include: { inventory: true }
      });
    });

    res.status(201).json({
      message: 'Producto creado exitosamente',
      product: result
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al crear producto', details: error.message });
  }
};

// Añadir al final de src/controllers/product.controller.ts

export const updateProduct = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, price, cost, status, deactivation_reason } = req.body;

    // Verificar que el producto existe antes de actualizar
    const existingProduct = await prisma.product.findUnique({
      where: { id: Number(id) }
    });

    if (!existingProduct) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }

    // Si se envía status false (baja), exigimos un motivo según las reglas de tu ERP
    if (status === false && !deactivation_reason) {
      res.status(400).json({ error: 'Debe especificar un motivo (deactivation_reason) para dar de baja el producto.' });
      return;
    }

    const updatedProduct = await prisma.product.update({
      where: { id: Number(id) },
      data: {
        name: name || undefined, // Si no se envía, mantiene el actual
        price: price ? Number(price) : undefined,
        cost: cost ? Number(cost) : undefined,
        status: status !== undefined ? Boolean(status) : undefined,
        deactivation_reason: status === false ? deactivation_reason : null,
      }
    });

    res.status(200).json({
      message: status === false ? 'Producto dado de baja exitosamente' : 'Producto actualizado exitosamente',
      product: updatedProduct
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al actualizar el producto', details: error.message });
  }
};