import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';
import crypto from 'crypto';

// 1. Filtrar comprobantes por estado SUNAT
export const getSunatDocuments = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { status } = req.query; // Ej: ?status=PENDIENTE

    const filter: any = {};
    if (status) {
      filter.sunat_status = String(status).toUpperCase();
    }

    const documents = await prisma.sale.findMany({
      where: filter,
      orderBy: { date_time: 'desc' },
      select: {
        id: true,
        ticket_number: true,
        invoice_type: true,
        date_time: true,
        total: true,
        client_doc_number: true,
        sunat_status: true,
        sunat_hash: true
      }
    });

    res.status(200).json(documents);
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener documentos', details: error.message });
  }
};

// 2. Simular envío en lote de Boletas/Facturas a la SUNAT
export const processSunatBatch = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    // Buscamos todos los comprobantes válidos (boleta/factura) que estén PENDIENTES
    const pendingSales = await prisma.sale.findMany({
      where: { 
        sunat_status: 'PENDIENTE',
        invoice_type: { in: ['boleta', 'factura'] }
      }
    });

    if (pendingSales.length === 0) {
      res.status(400).json({ message: 'No hay comprobantes pendientes para enviar a SUNAT en este momento.' });
      return;
    }

    // Actualizamos todos los documentos pendientes (simulación de envío a OSE/SUNAT)
    const updatedSales = await Promise.all(
      pendingSales.map(async (sale) => {
        const fakeHash = crypto.randomBytes(16).toString('base64'); // Simula la firma digital
        
        return prisma.sale.update({
          where: { id: sale.id },
          data: {
            sunat_status: 'ACEPTADO',
            sunat_hash: fakeHash
          }
        });
      })
    );

    res.status(200).json({
      message: 'Lote procesado y enviado a SUNAT exitosamente.',
      total_procesados: updatedSales.length,
      documentos: updatedSales.map(s => ({
        ticket: s.ticket_number,
        estado: s.sunat_status,
        hash: s.sunat_hash
      }))
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al procesar el lote SUNAT', details: error.message });
  }
};