import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

function getStartDateForPeriod(period: string): Date | null {
  const now = new Date();
  if (period === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === 'week') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (period === 'month') {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return null; // 'all'
}

export const getGlobalMetrics = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const periodParam = String(req.query.period || 'week').toLowerCase();
    const period = ['today', 'week', 'month', 'all'].includes(periodParam) ? periodParam : 'week';
    const branchParam = req.query.branch_id ? String(req.query.branch_id) : 'all';
    const parsedBranchId = branchParam !== 'all' ? Number(branchParam) : null;
    const validBranchId =
      parsedBranchId !== null && Number.isInteger(parsedBranchId) && parsedBranchId > 0
        ? parsedBranchId
        : null;

    const startDate = getStartDateForPeriod(period);
    const dateFilter = startDate ? { date_time: { gte: startDate } } : {};

    // 1. Sedes activas con conteo de cajas abiertas
    const branches = await prisma.branch.findMany({
      where: { status: true },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        district: true,
        _count: {
          select: {
            shifts: {
              where: { status: 'open' }
            }
          }
        }
      }
    });

    // 2. Ventas en el período (todas las sedes para el comparativo + detalle de ítems)
    const allSalesInPeriod = await prisma.sale.findMany({
      where: dateFilter,
      select: {
        id: true,
        branch_id: true,
        total: true,
        subtotal: true,
        items: {
          select: {
            product_id: true,
            quantity: true,
            subtotal: true,
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                category: true,
                unit: true,
                cost: true
              }
            }
          }
        }
      }
    });

    // 3. Ventas agrupadas por sede (siempre incluye todas las sedes activas)
    const branchAgg = new Map<number, { total: number; tickets: number }>();
    for (const b of branches) {
      branchAgg.set(b.id, { total: 0, tickets: 0 });
    }

    for (const sale of allSalesInPeriod) {
      const entry = branchAgg.get(sale.branch_id) || { total: 0, tickets: 0 };
      entry.total = Number((entry.total + Number(sale.total)).toFixed(2));
      entry.tickets += 1;
      branchAgg.set(sale.branch_id, entry);
    }

    const ventasPorSede = branches.map((b) => {
      const agg = branchAgg.get(b.id) || { total: 0, tickets: 0 };
      return {
        id: String(b.id),
        code: b.code,
        name: b.name,
        district: b.district || b.name,
        total: agg.total,
        tickets: agg.tickets,
        open_shifts: b._count.shifts
      };
    });

    // 4. Ventas filtradas para KPIs y Top Productos (por sede si se seleccionó una)
    const scopedSales = validBranchId
      ? allSalesInPeriod.filter((s) => s.branch_id === validBranchId)
      : allSalesInPeriod;

    const totalVentas = Number(
      scopedSales.reduce((acc, s) => acc + Number(s.total), 0).toFixed(2)
    );
    const totalTickets = scopedSales.length;
    const ticketPromedio = totalTickets > 0 ? Number((totalVentas / totalTickets).toFixed(2)) : 0;

    // 5. Margen bruto real y Top 5 productos en el alcance filtrado
    let totalItemsRevenue = 0;
    let totalItemsCost = 0;

    const productMap = new Map<
      number,
      {
        id: string;
        name: string;
        sku: string;
        category: string;
        unit: string;
        unitsSold: number;
        salesAmount: number;
      }
    >();

    for (const sale of scopedSales) {
      for (const item of sale.items) {
        const rev = Number(item.subtotal);
        const cost = Number(item.product.cost) * item.quantity;
        totalItemsRevenue += rev;
        totalItemsCost += cost;

        const existing = productMap.get(item.product_id);
        if (existing) {
          existing.unitsSold += item.quantity;
          existing.salesAmount = Number((existing.salesAmount + rev).toFixed(2));
        } else {
          productMap.set(item.product_id, {
            id: String(item.product.id),
            name: item.product.name,
            sku: item.product.sku,
            category: item.product.category || 'General',
            unit: item.product.unit || 'Und',
            unitsSold: item.quantity,
            salesAmount: Number(rev.toFixed(2))
          });
        }
      }
    }

    const margenBrutoPct =
      totalItemsRevenue > 0
        ? Number((((totalItemsRevenue - totalItemsCost) / totalItemsRevenue) * 100).toFixed(1))
        : 0;

    const topProductos = Array.from(productMap.values())
      .sort((a, b) => b.salesAmount - a.salesAmount || b.unitsSold - a.unitsSold)
      .slice(0, 5)
      .map((p) => ({
        ...p,
        producto: p.name,
        cantidad_vendida: p.unitsSold
      }));

    const cajasAbiertas = validBranchId
      ? (branches.find((b) => b.id === validBranchId)?._count.shifts ?? 0)
      : branches.reduce((acc, b) => acc + b._count.shifts, 0);

    const totalCadenaVentas = Number(
      ventasPorSede.reduce((acc, s) => acc + s.total, 0).toFixed(2)
    );

    res.status(200).json({
      period,
      branch_id: validBranchId ? String(validBranchId) : 'all',
      metricas_del_dia: {
        ventas_totales: totalVentas,
        tickets_emitidos: totalTickets,
        ticket_promedio: ticketPromedio,
        margen_bruto_pct: margenBrutoPct,
        cajas_abiertas: cajasAbiertas,
        sedes_operativas: branches.length,
        total_cadena_ventas: totalCadenaVentas
      },
      ventas_por_sede: ventasPorSede,
      top_5_productos: topProductos
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al generar las métricas del dashboard', details: error.message });
  }
};
