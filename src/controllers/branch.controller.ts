import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { prisma } from '../config/prisma.js';

export const getBranches = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const branches = await prisma.branch.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        district: true,
        city: true,
        phone: true,
        manager_name: true,
        status: true,
        _count: {
          select: {
            shifts: {
              where: { status: 'open' }
            }
          }
        }
      }
    });

    const formatted = branches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      address: b.address,
      district: b.district,
      city: b.city,
      phone: b.phone,
      manager_name: b.manager_name,
      status: b.status,
      active_cashiers_count: b._count.shifts
    }));

    res.status(200).json({ branches: formatted });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener sedes', details: error.message });
  }
};

export const createBranch = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { code, name, address, district, city, phone, manager_name, status } = req.body;

    if (!code?.trim() || !name?.trim() || !address?.trim()) {
      res.status(400).json({ error: 'Código, nombre y dirección son obligatorios.' });
      return;
    }

    const newBranch = await prisma.branch.create({
      data: {
        code: code.trim(),
        name: name.trim(),
        address: address.trim(),
        district: district?.trim() || null,
        city: city?.trim() || null,
        phone: phone?.trim() || null,
        manager_name: manager_name?.trim() || null,
        status: status !== undefined ? Boolean(status) : true
      }
    });

    res.status(201).json({
      message: 'Sede creada exitosamente',
      branch: newBranch
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'El código de sede ya está registrado.' });
      return;
    }
    res.status(500).json({ error: 'Error al crear la sede', details: error.message });
  }
};
