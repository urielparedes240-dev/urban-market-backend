import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

const RMV = 1025.00;

function computePayroll(salary: number, hasFamilyAllowance: boolean, pensionSystem?: string | null) {
  const familyAllowance = hasFamilyAllowance ? Number((RMV * 0.10).toFixed(2)) : 0;
  const grossIncome = Number((salary + familyAllowance).toFixed(2));
  const pensionRate = pensionSystem === 'ONP' ? 0.13 : 0.1285;
  const pensionDiscount = Number((grossIncome * pensionRate).toFixed(2));
  const netPay = Number((grossIncome - pensionDiscount).toFixed(2));
  const essaludContribution = Number((grossIncome * 0.09).toFixed(2));

  return {
    familyAllowance,
    grossIncome,
    pensionRate: Number((pensionRate * 100).toFixed(2)),
    pensionDiscount,
    netPay,
    essaludContribution
  };
}

function formatPayslip(p: any) {
  const pensionSystem = p.worker?.pension_system || 'AFP Integra';
  return {
    id: p.id,
    code: p.code,
    worker_id: p.worker_id,
    worker_name: p.worker?.full_name || `Trabajador #${p.worker_id}`,
    dni: p.worker?.dni || '',
    job_title: p.worker?.job_title || 'Trabajador',
    branch_name: p.worker?.branch?.name || 'Corporativo',
    pension_system: pensionSystem,
    pension_rate: pensionSystem === 'ONP' ? 13.0 : 12.85,
    cuspp: p.worker?.cuspp || 'N/A',
    period: p.period,
    basic_salary: Number(p.basic_salary),
    family_allowance: Number(p.family_allowance),
    gross_income: Number(p.gross_income),
    pension_discount: Number(p.pension_discount),
    net_pay: Number(p.net_pay),
    essalud_contribution: Number(p.essalud_contribution),
    status: p.status || 'EMITIDA',
    issue_date: p.issue_date
  };
}

export const getPayslips = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const period = req.query.period ? String(req.query.period) : undefined;

    const payslips = await prisma.payslip.findMany({
      where: period && period !== 'all' ? { period } : {},
      orderBy: { id: 'desc' },
      include: {
        worker: {
          select: {
            id: true,
            dni: true,
            full_name: true,
            job_title: true,
            pension_system: true,
            cuspp: true,
            branch: { select: { name: true } }
          }
        }
      }
    });

    res.status(200).json({ boletas: payslips.map(formatPayslip) });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener boletas de pago', details: error.message });
  }
};

export const generatePayslip = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { worker_id, period } = req.body;
    const workerId = Number(worker_id);
    const resolvedPeriod =
      typeof period === 'string' && period.trim() !== ''
        ? period.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 7);

    if (!Number.isInteger(workerId) || workerId <= 0) {
      res.status(400).json({ error: 'ID de trabajador inválido.' });
      return;
    }

    const worker = await prisma.worker.findUnique({
      where: { id: workerId },
      include: { branch: { select: { name: true } } }
    });

    if (!worker) {
      res.status(404).json({ error: 'Trabajador no encontrado en el sistema.' });
      return;
    }

    const calc = computePayroll(
      Number(worker.salary),
      worker.has_family_allowance,
      worker.pension_system
    );

    const uniqueSeq = String(Date.now()).slice(-4);
    const code = `BOL-${resolvedPeriod}-${uniqueSeq}`.slice(0, 20);

    const payslip = await prisma.payslip.create({
      data: {
        code,
        worker_id: worker.id,
        period: resolvedPeriod,
        basic_salary: Number(worker.salary),
        family_allowance: calc.familyAllowance,
        gross_income: calc.grossIncome,
        pension_discount: calc.pensionDiscount,
        net_pay: calc.netPay,
        essalud_contribution: calc.essaludContribution,
        status: 'EMITIDA',
        issue_date: new Date()
      },
      include: {
        worker: {
          select: {
            id: true,
            dni: true,
            full_name: true,
            job_title: true,
            pension_system: true,
            cuspp: true,
            branch: { select: { name: true } }
          }
        }
      }
    });

    res.status(201).json({
      message: 'Boleta de pago calculada y generada exitosamente',
      boleta: formatPayslip(payslip)
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al generar la boleta de pago', details: error.message });
  }
};

export const generateBatchPayslips = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const resolvedPeriod =
      typeof req.body?.period === 'string' && req.body.period.trim() !== ''
        ? req.body.period.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 7);

    const activeWorkers = await prisma.worker.findMany({
      where: { status: true },
      include: { branch: { select: { name: true } } }
    });

    const existingForPeriod = await prisma.payslip.findMany({
      where: { period: resolvedPeriod },
      select: { worker_id: true }
    });
    const existingSet = new Set(existingForPeriod.map((p) => p.worker_id));

    const pendingWorkers = activeWorkers.filter((w) => !existingSet.has(w.id));

    if (pendingWorkers.length === 0) {
      res.status(200).json({
        message: `Todos los colaboradores activos ya tienen boleta emitida para el período ${resolvedPeriod}.`,
        total_generadas: 0,
        boletas: []
      });
      return;
    }

    const baseSeq = existingForPeriod.length;
    const created = await prisma.$transaction(
      pendingWorkers.map((worker, idx) => {
        const calc = computePayroll(
          Number(worker.salary),
          worker.has_family_allowance,
          worker.pension_system
        );
        const code = `BOL-${resolvedPeriod}-${String(baseSeq + idx + 1).padStart(3, '0')}`.slice(0, 20);

        return prisma.payslip.create({
          data: {
            code,
            worker_id: worker.id,
            period: resolvedPeriod,
            basic_salary: Number(worker.salary),
            family_allowance: calc.familyAllowance,
            gross_income: calc.grossIncome,
            pension_discount: calc.pensionDiscount,
            net_pay: calc.netPay,
            essalud_contribution: calc.essaludContribution,
            status: 'EMITIDA',
            issue_date: new Date()
          },
          include: {
            worker: {
              select: {
                id: true,
                dni: true,
                full_name: true,
                job_title: true,
                pension_system: true,
                cuspp: true,
                branch: { select: { name: true } }
              }
            }
          }
        });
      })
    );

    res.status(201).json({
      message: `Se emitieron ${created.length} boleta(s) de pago para el período ${resolvedPeriod}.`,
      total_generadas: created.length,
      boletas: created.map(formatPayslip)
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al emitir planilla en lote', details: error.message });
  }
};
