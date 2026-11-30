import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';

export const loginUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    // 1. Buscar al usuario por correo
    const user = await prisma.user.findUnique({
      where: { email },
      include: { branch: true } // Traemos los datos de su sede asignada
    });

    if (!user || !user.status) {
      res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo' });
      return;
    }

    // 2. Verificar la contraseña encriptada
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      res.status(401).json({ error: 'Credenciales inválidas' });
      return;
    }

    // 3. Generar el Token JWT
    const secret = process.env.JWT_SECRET || 'fallback_secret';
    const token = jwt.sign(
      { 
        id: user.id, 
        role: user.role, 
        branch_id: user.branch_id 
      }, 
      secret, 
      { expiresIn: '12h' } // El turno dura máximo 12 horas
    );

    // 4. Retornar éxito sin enviar el hash de la contraseña
    res.json({
      message: 'Login exitoso',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        dni: user.dni,
        phone: user.phone,
        branch_id: user.branch_id,
        branch_name: user.branch?.name || 'Corporativo',
        branch: user.branch
          ? {
              id: user.branch.id,
              code: user.branch.code,
              name: user.branch.name
            }
          : null
      }
    });

  } catch (error: any) {
    res.status(500).json({ error: 'Error en el servidor', details: error.message });
  }
};