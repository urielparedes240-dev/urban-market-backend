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
    const {
      sku,
      barcode,
      name,
      brand,
      category,
      unit,
      price,
      cost,
      image_url,
      min_stock,
      initial_stock,
      branch_id,
      stock_by_branch
    } = req.body;

    if (!sku?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'El SKU y el nombre del producto son obligatorios.' });
      return;
    }

    const numericPrice = Number(price);
    const numericCost = Number(cost);
    const numericMinStock = min_stock !== undefined ? Number(min_stock) : 0;

    if (Number.isNaN(numericPrice) || numericPrice < 0 || Number.isNaN(numericCost) || numericCost < 0) {
      res.status(400).json({ error: 'Precio y costo deben ser números válidos mayores o iguales a 0.' });
      return;
    }

    const normalizedBarcode = typeof barcode === 'string' && barcode.trim() !== '' ? barcode.trim() : null;

    const result = await prisma.$transaction(async (tx) => {
      const newProduct = await tx.product.create({
        data: {
          sku: sku.trim(),
          barcode: normalizedBarcode,
          name: name.trim(),
          brand: brand?.trim() || null,
          category: category?.trim() || null,
          unit: unit?.trim() || 'Und',
          price: numericPrice,
          cost: numericCost,
          image_url: image_url?.trim() || null,
          min_stock: Number.isNaN(numericMinStock) ? 0 : Math.max(0, Math.trunc(numericMinStock))
        }
      });

      if (stock_by_branch && typeof stock_by_branch === 'object' && !Array.isArray(stock_by_branch)) {
        const entries = Object.entries(stock_by_branch)
          .map(([bId, qty]) => ({
            branch_id: Number(bId),
            stock_quantity: Math.max(0, Math.trunc(Number(qty) || 0))
          }))
          .filter((entry) => Number.isInteger(entry.branch_id) && entry.branch_id > 0);

        if (entries.length > 0) {
          await tx.inventoryStock.createMany({
            data: entries.map((entry) => ({
              product_id: newProduct.id,
              branch_id: entry.branch_id,
              stock_quantity: entry.stock_quantity
            })),
            skipDuplicates: true
          });
        }
      } else if (initial_stock !== undefined && branch_id) {
        const bId = Number(branch_id);
        const qty = Math.max(0, Math.trunc(Number(initial_stock) || 0));
        if (Number.isInteger(bId) && bId > 0) {
          await tx.inventoryStock.create({
            data: {
              product_id: newProduct.id,
              branch_id: bId,
              stock_quantity: qty
            }
          });
        }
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
    const productId = Number(id);

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'ID de producto inválido.' });
      return;
    }

    const {
      sku,
      barcode,
      name,
      brand,
      category,
      unit,
      price,
      cost,
      image_url,
      min_stock,
      status,
      deactivation_reason
    } = req.body;

    const existingProduct = await prisma.product.findUnique({
      where: { id: productId }
    });

    if (!existingProduct) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }

    if (status === false && !deactivation_reason) {
      res.status(400).json({ error: 'Debe especificar un motivo (deactivation_reason) para dar de baja el producto.' });
      return;
    }

    const normalizedBarcode =
      barcode === undefined ? undefined : (typeof barcode === 'string' && barcode.trim() !== '' ? barcode.trim() : null);

    const updatedProduct = await prisma.product.update({
      where: { id: productId },
      data: {
        sku: sku !== undefined ? String(sku).trim() : undefined,
        barcode: normalizedBarcode,
        name: name !== undefined ? String(name).trim() : undefined,
        brand: brand !== undefined ? (String(brand).trim() || null) : undefined,
        category: category !== undefined ? (String(category).trim() || null) : undefined,
        unit: unit !== undefined ? (String(unit).trim() || 'Und') : undefined,
        price: price !== undefined ? Number(price) : undefined,
        cost: cost !== undefined ? Number(cost) : undefined,
        image_url: image_url !== undefined ? (String(image_url).trim() || null) : undefined,
        min_stock: min_stock !== undefined ? Math.max(0, Math.trunc(Number(min_stock))) : undefined,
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
