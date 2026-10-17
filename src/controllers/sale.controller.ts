import { Response } from 'express';
import { PosRequest } from '../middlewares/shift.middleware.js';
import { prisma } from '../config/prisma.js';

export const createSale = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const branchId = req.user?.branch_id;
    const userId = req.user?.id;
    const shiftId = req.shift_id;

    if (!branchId || !userId || !shiftId) {
      res.status(401).json({ error: 'Faltan credenciales de sesión o caja' });
      return;
    }

    const { ticket_number, invoice_type, payment_method, amount_paid, items } = req.body;

    // 1. Cálculos matemáticos de la venta
    const totalAmount = items.reduce((sum: number, item: any) => sum + (item.quantity * item.unit_price), 0);
    const subtotal = totalAmount / 1.18; // Asumiendo que el precio ya incluye IGV (18%)
    const igv = totalAmount - subtotal;
    const changeGiven = amount_paid - totalAmount;

    if (changeGiven < 0) {
      res.status(400).json({ error: 'El monto pagado es menor al total de la venta.' });
      return;
    }

    // 2. Iniciar la Transacción de Base de Datos
    const result = await prisma.$transaction(async (tx) => {
      
      // A. Crear la Venta (Sale) y sus Detalles (SaleItem)
      const sale = await tx.sale.create({
        data: {
          branch_id: branchId,
          cashier_id: userId,
          shift_id: shiftId,
          ticket_number: ticket_number,
          invoice_type: invoice_type, // 'boleta', 'factura', 'ticket_simple'
          subtotal: subtotal,
          igv: igv,
          total: totalAmount,
          payment_method: payment_method, // 'cash', 'card', 'yape_plin'
          amount_paid: amount_paid,
          change_given: changeGiven,
          items: {
            create: items.map((item: any) => ({
              product_id: item.product_id,
              quantity: item.quantity,
              unit_price: item.unit_price,
              subtotal: item.quantity * item.unit_price
            }))
          }
        },
        include: { items: true }
      });

      // B. Sumar el dinero a la caja (Shift)
      const shiftUpdateData: any = { total_sales: { increment: totalAmount } };
      if (payment_method === 'cash') shiftUpdateData.cash_sales = { increment: totalAmount };
      if (payment_method === 'card') shiftUpdateData.card_sales = { increment: totalAmount };
      if (payment_method === 'yape_plin') shiftUpdateData.yape_plin_sales = { increment: totalAmount };

      await tx.shift.update({
        where: { id: shiftId },
        data: shiftUpdateData
      });

      // C. Descontar el stock del inventario (InventoryStock)
      for (const item of items) {
        await tx.inventoryStock.update({
          where: {
            product_id_branch_id: { // Usamos el índice compuesto único de tu esquema
              product_id: item.product_id,
              branch_id: branchId
            }
          },
          data: {
            stock_quantity: { decrement: item.quantity }
          }
        });
      }

      return sale;
    });

    res.status(201).json({
      message: 'Venta registrada exitosamente',
      sale: result
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al registrar la venta', details: error.message });
  }
};