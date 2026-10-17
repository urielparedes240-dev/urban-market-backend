import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

// 1. Configurar el adaptador de PostgreSQL
const connectionString = process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Iniciando el poblado de la base de datos...');

  // 2. Crear Sede Principal
  const branch = await prisma.branch.create({
    data: {
      code: 'MIR-01',
      name: 'Sede Central Miraflores',
      address: 'Av. Principal 123, Miraflores',
      status: true
    },
  });

  // 3. Encriptar contraseña por defecto ('123456')
  const passwordHash = await bcrypt.hash('123456', 10);

  // 4. Crear Usuario Administrador
  await prisma.user.create({
    data: {
      name: 'Carlos Mendoza',
      email: 'gerencia@urbamarket.pe',
      password_hash: passwordHash,
      role: 'admin',
      dni: '41829034',
      branch_id: branch.id,
      status: true
    },
  });

  // 5. Crear Usuario Trabajador (Cajero)
  await prisma.user.create({
    data: {
      name: 'Jorge Quispe Cárdenas',
      email: 'jorge.quispe@urbamarket.pe',
      password_hash: passwordHash,
      role: 'trabajador',
      dni: '72391045',
      branch_id: branch.id,
      status: true
    },
  });

  // 6. Crear Productos de Prueba
  const product1 = await prisma.product.create({
    data: {
      sku: 'PRD-001',
      name: 'Gaseosa Coca Cola 3L',
      price: 11.50,
      cost: 9.00,
    }
  });

  const product2 = await prisma.product.create({
    data: {
      sku: 'PRD-002',
      name: 'Galletas Oreo',
      price: 2.00,
      cost: 1.20,
    }
  });

  // 7. Asignar Stock Inicial a la Sede Miraflores
  await prisma.inventoryStock.createMany({
    data: [
      { product_id: product1.id, branch_id: branch.id, stock_quantity: 50 },
      { product_id: product2.id, branch_id: branch.id, stock_quantity: 100 }
    ]
  });

  console.log('✅ Base de datos poblada exitosamente con usuarios, productos y stock.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });