import { Response } from 'express';
import { InvoiceType } from '@prisma/client';
import { PosRequest } from '../middlewares/shift.middleware.js';
import { prisma } from '../config/prisma.js';

type NormalizedPaymentMethod = 'efectivo' | 'tarjeta' | 'yape_plin';

function normalizePaymentMethod(method: unknown): NormalizedPaymentMethod | null {
  if (typeof method !== 'string') return null;
  const cleaned = method.trim().toLowerCase();
  if (cleaned === 'efectivo' || cleaned === 'cash') return 'efectivo';
  if (cleaned === 'tarjeta' || cleaned === 'card') return 'tarjeta';
  if (cleaned === 'yape_plin' || cleaned === 'yape' || cleaned === 'plin') return 'yape_plin';
  return null;
}

export const createSale = async (req: PosRequest, res: Response): Promise<void> => {
  try {
    const branchId = req.user?.branch_id;
    const userId = req.user?.id;
    const shiftId = req.shift_id;

    if (!branchId || !userId || !shiftId) {
      res.status(401).json({ error: 'Faltan credenciales de sesión o no hay un turno de caja activo.' });
      return;
    }

    const {
      ticket_number,
      invoice_type,
      payment_method,
      amount_paid,
      discount_total,
      client_doc_type,
      client_doc_number,
      client_name,
      items
    } = req.body;

    // 1. VALIDACIONES DE SEGURIDAD (Entradas)
    if (!items || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'La venta debe contener al menos un producto.' });
      return;
    }

    const normalizedMethod = normalizePaymentMethod(payment_method);
    if (!normalizedMethod) {
      res.status(400).json({ error: 'Método de pago no válido. Use efectivo, tarjeta o yape_plin.' });
      return;
    }

    const validInvoiceTypes: InvoiceType[] = ['boleta', 'factura', 'ticket_simple'];
    const resolvedInvoiceType: InvoiceType = validInvoiceTypes.includes(invoice_type)
      ? invoice_type
      : 'boleta';

    // 2. Cálculos matemáticos seguros
    let rawTotal = 0;

    for (const item of items) {
      const prodId = Number(item.product_id);
      const qty = Number(item.quantity);
      const unitPrice = Number(item.unit_price);

      if (!Number.isInteger(prodId) || prodId <= 0) {
        res.status(400).json({ error: 'ID de producto inválido en el carrito.' });
        return;
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        res.status(400).json({ error: `La cantidad para el producto ${prodId} debe ser un entero mayor a cero.` });
        return;
      }
      if (Number.isNaN(unitPrice) || unitPrice < 0) {
        res.status(400).json({ error: 'El precio unitario no puede ser negativo.' });
        return;
      }
      rawTotal += qty * unitPrice;
    }

    rawTotal = Math.round(rawTotal * 100) / 100;

    const parsedDiscount = discount_total !== undefined ? Number(discount_total) : 0;
    if (Number.isNaN(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > rawTotal) {
      res.status(400).json({ error: 'El descuento aplicado no es válido.' });
      return;
    }

    const discountAmount = Math.round(parsedDiscount * 100) / 100;
    const totalAmount = Math.max(0, Math.round((rawTotal - discountAmount) * 100) / 100);
    const subtotal = Math.round((totalAmount / 1.18) * 100) / 100;
    const igv = Math.round((totalAmount - subtotal) * 100) / 100;

    const finalAmountPaid = normalizedMethod !== 'efectivo' ? totalAmount : Number(amount_paid);
    if (Number.isNaN(finalAmountPaid)) {
      res.status(400).json({ error: 'El monto pagado debe ser numérico.' });
      return;
    }

    const changeGiven = Math.round((finalAmountPaid - totalAmount) * 100) / 100;
    if (changeGiven < 0) {
      res.status(400).json({ error: 'El monto pagado es insuficiente para cubrir el total de la venta.' });
      return;
    }

    const resolvedTicketNumber =
      typeof ticket_number === 'string' && ticket_number.trim() !== ''
        ? ticket_number.trim().slice(0, 20)
        : `TKT-${Date.now()}`;

    // 3. INICIO DE TRANSACCIÓN (Todo o Nada)
    const result = await prisma.$transaction(async (tx) => {
      const preparedItems: Array<{
        product_id: number;
        sku: string | null;
        quantity: number;
        unit_price: number;
        subtotal: number;
      }> = [];

      // A. Verificar Stock DISPONIBLE antes de vender (Evita inventario negativo)
      for (const item of items) {
        const prodId = Number(item.product_id);
        const qty = Number(item.quantity);
        const unitPrice = Number(item.unit_price);

        const stockRecord = await tx.inventoryStock.findUnique({
          where: {
            product_id_branch_id: { product_id: prodId, branch_id: branchId }
          },
          include: {
            product: { select: { name: true, sku: true, status: true } }
          }
        });

        if (!stockRecord || !stockRecord.product.status) {
          throw new Error(`El producto ID ${prodId} no está disponible o fue dado de baja.`);
        }

        if (stockRecord.stock_quantity < qty) {
          throw new Error(
            `Stock insuficiente para ${stockRecord.product.name}. Disponible: ${stockRecord.stock_quantity}`
          );
        }

        // B. Descontar el stock de manera segura
        await tx.inventoryStock.update({
          where: {
            product_id_branch_id: { product_id: prodId, branch_id: branchId }
          },
          data: {
            stock_quantity: { decrement: qty }
          }
        });

        preparedItems.push({
          product_id: prodId,
          sku: stockRecord.product.sku,
          quantity: qty,
          unit_price: unitPrice,
          subtotal: Math.round(qty * unitPrice * 100) / 100
        });
      }

      // C. Crear la Venta y sus Detalles
      const sale = await tx.sale.create({
        data: {
          branch_id: branchId,
          cashier_id: userId,
          shift_id: shiftId,
          ticket_number: resolvedTicketNumber,
          invoice_type: resolvedInvoiceType,
          subtotal: subtotal,
          igv: igv,
          discount_total: discountAmount,
          total: totalAmount,
          payment_method: normalizedMethod,
          amount_paid: finalAmountPaid,
          change_given: changeGiven,
          client_doc_type: client_doc_type || 'SIN_DOC',
          client_doc_number: client_doc_number?.trim() || null,
          client_name: client_name?.trim() || null,
          items: {
            create: preparedItems
          }
        },
        include: { items: true }
      });

      // D. Sumar el dinero a la caja (Shift) de forma estructurada
      const shiftUpdateData: any = { total_sales: { increment: totalAmount } };

      switch (normalizedMethod) {
        case 'efectivo':
          shiftUpdateData.cash_sales = { increment: totalAmount };
          shiftUpdateData.expected_cash = { increment: totalAmount };
          break;
        case 'tarjeta':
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
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'Número de comprobante duplicado. Intenta nuevamente.' });
      return;
    }

    if (error.message?.includes('Stock insuficiente') || error.message?.includes('dado de baja')) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.status(500).json({ error: 'Error interno al registrar la venta', details: error.message });
  }
};
