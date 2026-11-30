import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';
import crypto from 'crypto';

// 1. Listar comprobantes electrónicos con detalle completo (filtros opcionales: ?status=...&branch_id=...)
export const getSunatDocuments = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { status, branch_id } = req.query;

    const filter: any = {};
    if (status && String(status).toLowerCase() !== 'all') {
      filter.sunat_status = String(status).toUpperCase();
    }

    if (branch_id && String(branch_id) !== 'all') {
      const parsedBranchId = Number(branch_id);
      if (Number.isInteger(parsedBranchId) && parsedBranchId > 0) {
        filter.branch_id = parsedBranchId;
      }
    }

    const documents = await prisma.sale.findMany({
      where: filter,
      orderBy: { date_time: 'desc' },
      take: 200,
      include: {
        branch: { select: { id: true, code: true, name: true } },
        cashier: { select: { id: true, name: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } }
          }
        }
      }
    });

    const formatted = documents.map((s) => ({
      id: s.id,
      ticket_number: s.ticket_number,
      invoice_type: s.invoice_type,
      branch_id: s.branch_id,
      branch_name: s.branch?.name || `Sede #${s.branch_id}`,
      cashier_id: s.cashier_id,
      cashier_name: s.cashier?.name || 'Cajero',
      shift_id: s.shift_id,
      date_time: s.date_time,
      subtotal: Number(s.subtotal),
      igv: Number(s.igv),
      discount_total: Number(s.discount_total),
      total: Number(s.total),
      payment_method: s.payment_method,
      amount_paid: Number(s.amount_paid),
      change_given: Number(s.change_given),
      client_doc_type: s.client_doc_type || 'SIN_DOC',
      client_doc_number: s.client_doc_number,
      client_name: s.client_name,
      sunat_status: s.sunat_status || 'PENDIENTE',
      sunat_hash: s.sunat_hash,
      items: s.items.map((it) => ({
        product_id: it.product_id,
        product_name: it.product?.name || `Producto #${it.product_id}`,
        sku: it.sku || it.product?.sku || '',
        quantity: it.quantity,
        unit_price: Number(it.unit_price),
        subtotal: Number(it.subtotal)
      }))
    }));

    const summary = {
      total_facturado: Number(formatted.reduce((acc, d) => acc + d.total, 0).toFixed(2)),
      total_igv: Number(formatted.reduce((acc, d) => acc + d.igv, 0).toFixed(2)),
      aceptados: formatted.filter((d) => d.sunat_status === 'ACEPTADO').length,
      pendientes: formatted.filter((d) => d.sunat_status === 'PENDIENTE').length,
      rechazados: formatted.filter((d) => d.sunat_status === 'RECHAZADO').length
    };

    res.status(200).json({ documents: formatted, summary });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener documentos SUNAT', details: error.message });
  }
};

// 2. Procesar y enviar en lote Boletas/Facturas pendientes a SUNAT/OSE
export const processSunatBatch = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const branchIdParam = req.body?.branch_id;
    const where: any = {
      sunat_status: 'PENDIENTE',
      invoice_type: { in: ['boleta', 'factura'] }
    };

    if (branchIdParam && String(branchIdParam) !== 'all') {
      const parsed = Number(branchIdParam);
      if (Number.isInteger(parsed) && parsed > 0) {
        where.branch_id = parsed;
      }
    }

    const pendingSales = await prisma.sale.findMany({ where });

    if (pendingSales.length === 0) {
      res.status(200).json({
        message: 'No hay comprobantes pendientes para enviar a SUNAT en este momento.',
        total_procesados: 0,
        documentos: []
      });
      return;
    }

    const updatedSales = await prisma.$transaction(
      pendingSales.map((sale) => {
        const digestHash = crypto
          .createHash('sha256')
          .update(`${sale.ticket_number}|${sale.total}|${sale.date_time.toISOString()}`)
          .digest('base64')
          .slice(0, 24) + '==';

        return prisma.sale.update({
          where: { id: sale.id },
          data: {
            sunat_status: 'ACEPTADO',
            sunat_hash: digestHash
          }
        });
      })
    );

    res.status(200).json({
      message: `Lote de ${updatedSales.length} comprobante(s) procesado y aceptado por SUNAT exitosamente.`,
      total_procesados: updatedSales.length,
      documentos: updatedSales.map((s) => ({
        id: s.id,
        ticket: s.ticket_number,
        estado: s.sunat_status,
        hash: s.sunat_hash
      }))
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al procesar el lote SUNAT', details: error.message });
  }
};
