import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const getWorkers = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    // Obtenemos todos los trabajadores activos y la sede a la que pertenecen
    const workers = await prisma.worker.findMany({
      where: { status: true },
      include: {
        branch: { select: { name: true } },
        user: { select: { email: true, role: true } }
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
      dni, full_name, email, job_title, branch_id, shift, 
      salary, pension_system, cuspp, has_family_allowance, user_id 
    } = req.body;

    // Verificar si el DNI ya está registrado
    const existingWorker = await prisma.worker.findUnique({ where: { dni } });
    if (existingWorker) {
      res.status(400).json({ error: 'Ya existe un trabajador registrado con este DNI.' });
      return;
    }

    const newWorker = await prisma.worker.create({
      data: {
        dni,
        full_name,
        email,
        job_title,
        branch_id: branch_id ? Number(branch_id) : null,
        shift,
        salary: Number(salary),
        pension_system, // Ej: 'AFP Integra', 'ONP'
        cuspp,
        has_family_allowance: Boolean(has_family_allowance),
        user_id: user_id ? Number(user_id) : null // Opcional: enlazar a su cuenta de sistema (User)
      }
    });

    res.status(201).json({
      message: 'Ficha de trabajador creada exitosamente',
      worker: newWorker
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error al registrar al trabajador', details: error.message });
  }
};