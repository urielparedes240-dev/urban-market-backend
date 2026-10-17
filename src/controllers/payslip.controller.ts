import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const generatePayslip = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { worker_id, period } = req.body; // Ej: '2026-10'

    // 1. Obtener la ficha del trabajador
    const worker = await prisma.worker.findUnique({
      where: { id: Number(worker_id) }
    });

    if (!worker) {
      res.status(404).json({ error: 'Trabajador no encontrado en el sistema.' });
      return;
    }

    // 2. Variables de Ley (Perú)
    const RMV = 1025.00; // Remuneración Mínima Vital actual
    const basicSalary = Number(worker.salary);
    
    // 3. Cálculos de Ingresos
    const familyAllowance = worker.has_family_allowance ? (RMV * 0.10) : 0;
    const grossIncome = basicSalary + familyAllowance;

    // 4. Cálculos de Retenciones (Descuento AFP/ONP ~ 13%)
    const pensionRate = 0.13; 
    const pensionDiscount = grossIncome * pensionRate;

    // 5. Cálculo Neto (Lo que va al bolsillo del trabajador)
    const netPay = grossIncome - pensionDiscount;

    // 6. Aporte del Empleador (EsSalud 9% sobre el bruto)
    const essaludContribution = grossIncome * 0.09;

    // 7. Generar código correlativo (Ej: BOL-2026-10-0001)
    const payslipCount = await prisma.payslip.count({ where: { period } });
    const code = `BOL-${period}-${String(payslipCount + 1).padStart(4, '0')}`;

    // 8. Guardar en Base de Datos
    const payslip = await prisma.payslip.create({
      data: {
        code,
        worker_id: worker.id,
        period,
        basic_salary: basicSalary,
        family_allowance: familyAllowance,
        gross_income: grossIncome,
        pension_discount: pensionDiscount,
        net_pay: netPay,
        essalud_contribution: essaludContribution,
        status: 'EMITIDA',
        issue_date: new Date()
      }
    });

    res.status(201).json({
      message: 'Boleta de pago calculada y generada exitosamente',
      boleta: payslip
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al generar la boleta de pago', details: error.message });
  }
};