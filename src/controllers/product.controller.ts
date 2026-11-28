import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const getProducts = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const includeInactive = req.query.includeInactive === 'true';

    const products = await prisma.product.findMany({
      where: includeInactive ? {} : { status: true },
      orderBy: { id: 'desc' },
      include: {
        inventory: {
          select: {
            branch_id: true,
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
        include: {
          inventory: {
            select: {
              branch_id: true,
              stock_quantity: true,
              branch: { select: { name: true } }
            }
          }
        }
      });
    });

    res.status(201).json({
      message: 'Producto creado exitosamente',
      product: result
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'El SKU o código de barras ya está registrado.' });
      return;
    }
    res.status(500).json({ error: 'Error al crear producto', details: error.message });
  }
};

export const updateProduct = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { sku, barcode, name, brand, category, price, cost, status, deactivation_reason } = req.body;

    const existingProduct = await prisma.product.findUnique({
      where: { id: Number(id) }
    });

    if (!existingProduct) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }

    if (status === false && !deactivation_reason) {
      res.status(400).json({ error: 'Debe especificar un motivo (deactivation_reason) para dar de baja el producto.' });
      return;
    }

    const updatedProduct = await prisma.product.update({
      where: { id: Number(id) },
      data: {
        sku: sku ?? undefined,
        barcode: barcode ?? undefined,
        name: name ?? undefined,
        brand: brand ?? undefined,
        category: category ?? undefined,
        price: price !== undefined ? Number(price) : undefined,
        cost: cost !== undefined ? Number(cost) : undefined,
        status: status !== undefined ? Boolean(status) : undefined,
        deactivation_reason:
          status === false ? deactivation_reason : status === true ? null : undefined,
      },
      include: {
        inventory: {
          select: {
            branch_id: true,
            stock_quantity: true,
            branch: { select: { name: true } }
          }
        }
      }
    });

    res.status(200).json({
      message: status === false ? 'Producto dado de baja exitosamente' : 'Producto actualizado exitosamente',
      product: updatedProduct
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'El SKU o código de barras ya pertenece a otro producto.' });
      return;
    }
    res.status(500).json({ error: 'Error al actualizar el producto', details: error.message });
  }
};