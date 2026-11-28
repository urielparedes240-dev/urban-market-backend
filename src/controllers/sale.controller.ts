import { Response } from 'express';
import { PosRequest } from '../middlewares/shift.middleware.js';
import { prisma } from '../config/prisma.js';

export const createSale = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const branchId = req.user?.branch_id;
    const userId = req.user?.id;
    const shiftId = req.shift_id;

    if (!branchId || !userId || !shiftId) {
      res.status(401).json({ error: 'Faltan credenciales de sesión o no hay un turno de caja activo.' });
      return;
    }

    const { ticket_number, invoice_type, payment_method, amount_paid, items } = req.body;

    // 1. VALIDACIONES DE SEGURIDAD (Entradas)
    if (!items || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'La venta debe contener al menos un producto.' });
      return;
    }

    const validPaymentMethods = ['cash', 'card', 'yape_plin'];
    if (!validPaymentMethods.includes(payment_method)) {
      res.status(400).json({ error: 'Método de pago no válido.' });
      return;
    }

    // 2. Cálculos matemáticos seguros
    let totalAmount = 0;
    
    for (const item of items) {
      // Evitar exploits: Cantidades negativas o precios manipulados a negativo
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        res.status(400).json({ error: `La cantidad para el producto ${item.product_id} debe ser un entero mayor a cero.` });
        return;
      }
      if (item.unit_price < 0) {
        res.status(400).json({ error: 'El precio unitario no puede ser negativo.' });
        return;
      }
      totalAmount += (item.quantity * item.unit_price);
    }

    // Manejo de redondeos seguros (2 decimales)
    totalAmount = Math.round(totalAmount * 100) / 100;
    const subtotal = Math.round((totalAmount / 1.18) * 100) / 100;
    const igv = Math.round((totalAmount - subtotal) * 100) / 100;
    
    // Si pagan con tarjeta o yape, a veces el amount_paid viene en 0 desde el front. Lo igualamos al total.
    const finalAmountPaid = payment_method !== 'cash' ? totalAmount : Number(amount_paid);
    const changeGiven = Math.round((finalAmountPaid - totalAmount) * 100) / 100;

    if (changeGiven < 0) {
      res.status(400).json({ error: 'El monto pagado es insuficiente para cubrir el total de la venta.' });
      return;
    }

    // 3. INICIO DE TRANSACCIÓN (Todo o Nada)
    const result = await prisma.$transaction(async (tx) => {
      
      // A. Verificar Stock DISPONIBLE antes de vender (Evita inventario negativo)
      for (const item of items) {
        const stockRecord = await tx.inventoryStock.findUnique({
          where: {
            product_id_branch_id: { product_id: item.product_id, branch_id: branchId }
          }
        });

        if (!stockRecord || stockRecord.stock_quantity < item.quantity) {
          // Lanzamos un error que cancela toda la transacción automáticamente
          throw new Error(`Stock insuficiente para el producto ID: ${item.product_id}. Disponible: ${stockRecord?.stock_quantity || 0}`);
        }

        // B. Descontar el stock de manera segura
        await tx.inventoryStock.update({
          where: {
            product_id_branch_id: { product_id: item.product_id, branch_id: branchId }
          },
          data: {
            stock_quantity: { decrement: item.quantity }
          }
        });
      }

      // C. Crear la Venta y sus Detalles
      const sale = await tx.sale.create({
        data: {
          branch_id: branchId,
          cashier_id: userId,
          shift_id: shiftId,
          ticket_number: ticket_number,
          invoice_type: invoice_type, 
          subtotal: subtotal,
          igv: igv,
          total: totalAmount,
          payment_method: payment_method, 
          amount_paid: finalAmountPaid,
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

      // D. Sumar el dinero a la caja (Shift) de forma estructurada
      const shiftUpdateData: any = { total_sales: { increment: totalAmount } };
      
      switch (payment_method) {
        case 'cash':
          shiftUpdateData.cash_sales = { increment: totalAmount };
          break;
        case 'card':
          shiftUpdateData.card_sales = { increment: totalAmount };
          break;
        case 'yape_plin':
          shiftUpdateData.yape_plin_sales = { increment: totalAmount };
          break;
      }

      await tx.shift.update({
        where: { id: shiftId },
        data: shiftUpdateData
      });

      return sale;
    });

    res.status(201).json({
      message: 'Venta registrada exitosamente',
      sale: result
    });

  } catch (error: any) {
    // Capturamos el error personalizado de falta de stock que lanzamos dentro de la transacción
    if (error.message.includes('Stock insuficiente')) {
      res.status(400).json({ error: error.message });
      return;
    }
    
    res.status(500).json({ error: 'Error interno al registrar la venta', details: error.message });
  }
};