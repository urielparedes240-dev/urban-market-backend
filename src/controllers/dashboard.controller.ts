import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const getGlobalMetrics = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    // Definir el rango del día actual para los KPIs
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    // 1. Obtener Ventas Totales y Número de Tickets del Día
    const dailySales = await prisma.sale.aggregate({
      where: { date_time: { gte: startOfDay } },
      _sum: { total: true },
      _count: { id: true }
    });

    // 2. Obtener el Top 5 de Productos Más Vendidos
    const topProductsIds = await prisma.saleItem.groupBy({
      by: ['product_id'],
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 5
    });

    // Recuperar los nombres de esos productos Top
    const topProductsDetails = await Promise.all(
      topProductsIds.map(async (item) => {
        const product = await prisma.product.findUnique({
          where: { id: item.product_id },
          select: { name: true, sku: true }
        });
        return {
          producto: product?.name,
          sku: product?.sku,
          cantidad_vendida: item._sum.quantity
        };
      })
    );

    // 3. Contar Sedes Activas
    const activeBranches = await prisma.branch.count({
      where: { status: true }
    });

    res.status(200).json({
      metricas_del_dia: {
        ventas_totales: dailySales._sum.total || 0,
        tickets_emitidos: dailySales._count.id || 0,
        sedes_operativas: activeBranches
      },
      top_5_productos: topProductsDetails
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al generar las métricas del dashboard', details: error.message });
  }
};