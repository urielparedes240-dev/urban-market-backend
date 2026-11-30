import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

function normalizeShift(shift: unknown): string {
  if (typeof shift !== 'string') return 'manana';
  const cleaned = shift
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (cleaned === 'tarde') return 'tarde';
  if (cleaned === 'noche') return 'noche';
  return 'manana';
}

export const getWorkers = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const includeInactive = req.query.includeInactive === 'true';

    const workers = await prisma.worker.findMany({
      where: includeInactive ? {} : { status: true },
      orderBy: { id: 'desc' },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        user: { select: { id: true, email: true, role: true, phone: true, status: true } }
      }
    });

    res.status(200).json(workers);
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener el personal', details: error.message });
  }
};

export const createWorker = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const {
      dni,
      full_name,
      email,
      job_title,
      branch_id,
      shift,
      salary,
      pension_system,
      cuspp,
      has_family_allowance,
      user_id
    } = req.body;

    const cleanDni = String(dni || '').trim();
    const cleanName = String(full_name || '').trim();
    const numericSalary = Number(salary);

    if (!cleanDni || cleanDni.length !== 8) {
      res.status(400).json({ error: 'El DNI debe tener exactamente 8 dígitos.' });
      return;
    }

    if (!cleanName) {
      res.status(400).json({ error: 'El nombre completo del colaborador es obligatorio.' });
      return;
    }

    if (Number.isNaN(numericSalary) || numericSalary < 0) {
      res.status(400).json({ error: 'El sueldo básico debe ser un número válido mayor o igual a 0.' });
      return;
    }

    const existingWorker = await prisma.worker.findUnique({ where: { dni: cleanDni } });
    if (existingWorker) {
      res.status(400).json({ error: 'Ya existe un trabajador registrado con este DNI.' });
      return;
    }

    const parsedBranchId = branch_id ? Number(branch_id) : null;

    const newWorker = await prisma.worker.create({
      data: {
        dni: cleanDni,
        full_name: cleanName,
        email: email?.trim() || `${cleanName.toLowerCase().replace(/\s+/g, '.')}@urbamarket.pe`,
        job_title: job_title?.trim() || 'Cajero Operativo',
        branch_id: parsedBranchId && Number.isInteger(parsedBranchId) ? parsedBranchId : null,
        shift: normalizeShift(shift),
        salary: numericSalary,
        pension_system: pension_system || 'AFP Integra',
        cuspp: cuspp?.trim() || null,
        has_family_allowance: Boolean(has_family_allowance),
        user_id: user_id ? Number(user_id) : null
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        user: { select: { id: true, email: true, role: true, phone: true, status: true } }
      }
    });

    res.status(201).json({
      message: 'Ficha de trabajador creada exitosamente',
      worker: newWorker
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'El DNI o usuario enlazado ya está registrado.' });
      return;
    }
    res.status(500).json({ error: 'Error al registrar al trabajador', details: error.message });
  }
};

export const updateWorker = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const workerId = Number(req.params.id);
    if (!Number.isInteger(workerId) || workerId <= 0) {
      res.status(400).json({ error: 'ID de trabajador inválido.' });
      return;
    }

    const existing = await prisma.worker.findUnique({ where: { id: workerId } });
    if (!existing) {
      res.status(404).json({ error: 'Trabajador no encontrado.' });
      return;
    }

    const {
      dni,
      full_name,
      email,
      job_title,
      branch_id,
      shift,
      salary,
      pension_system,
      cuspp,
      has_family_allowance,
      status
    } = req.body;

    const parsedBranchId =
      branch_id !== undefined ? (branch_id ? Number(branch_id) : null) : undefined;
    const parsedSalary = salary !== undefined ? Number(salary) : undefined;

    if (parsedSalary !== undefined && (Number.isNaN(parsedSalary) || parsedSalary < 0)) {
      res.status(400).json({ error: 'El sueldo básico debe ser un número válido.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const worker = await tx.worker.update({
        where: { id: workerId },
        data: {
          dni: dni !== undefined ? String(dni).trim() : undefined,
          full_name: full_name !== undefined ? String(full_name).trim() : undefined,
          email: email !== undefined ? (String(email).trim() || null) : undefined,
          job_title: job_title !== undefined ? String(job_title).trim() : undefined,
          branch_id: parsedBranchId,
          shift: shift !== undefined ? normalizeShift(shift) : undefined,
          salary: parsedSalary,
          pension_system: pension_system !== undefined ? String(pension_system) : undefined,
          cuspp: cuspp !== undefined ? (String(cuspp).trim() || null) : undefined,
          has_family_allowance:
            has_family_allowance !== undefined ? Boolean(has_family_allowance) : undefined,
          status: status !== undefined ? Boolean(status) : undefined
        },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          user: { select: { id: true, email: true, role: true, phone: true, status: true } }
        }
      });

      // Si está enlazado a una cuenta de usuario, sincronizamos su sede y estado de acceso
      if (worker.user_id && (parsedBranchId !== undefined || status !== undefined)) {
        await tx.user.update({
          where: { id: worker.user_id },
          data: {
            branch_id: parsedBranchId !== undefined ? parsedBranchId : undefined,
            status: status !== undefined ? Boolean(status) : undefined
          }
        });
      }

      return worker;
    });

    res.status(200).json({
      message: 'Ficha de trabajador actualizada exitosamente',
      worker: updated
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'El DNI ingresado ya pertenece a otro colaborador.' });
      return;
    }
    res.status(500).json({ error: 'Error al actualizar trabajador', details: error.message });
  }
};
