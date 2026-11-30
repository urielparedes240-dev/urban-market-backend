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
  console.log('Iniciando el poblado idempotente de la base de datos...');

  // 2. Crear Sedes (idempotente con upsert para poder probar traslados multi-sede)
  const branchMiraflores = await prisma.branch.upsert({
    where: { code: 'MIR-01' },
    update: {
      name: 'Sede Central Miraflores',
      address: 'Av. Principal 123, Miraflores',
      district: 'Miraflores',
      city: 'Lima',
      phone: '(01) 445-8920',
      manager_name: 'Carlos Mendoza',
      status: true
    },
    create: {
      code: 'MIR-01',
      name: 'Sede Central Miraflores',
      address: 'Av. Principal 123, Miraflores',
      district: 'Miraflores',
      city: 'Lima',
      phone: '(01) 445-8920',
      manager_name: 'Carlos Mendoza',
      status: true
    }
  });

  const branchSanIsidro = await prisma.branch.upsert({
    where: { code: 'SIS-02' },
    update: {
      name: 'Sede San Isidro',
      address: 'Av. Conquistadores 890, San Isidro',
      district: 'San Isidro',
      city: 'Lima',
      phone: '(01) 422-3150',
      manager_name: 'Mariana Vega',
      status: true
    },
    create: {
      code: 'SIS-02',
      name: 'Sede San Isidro',
      address: 'Av. Conquistadores 890, San Isidro',
      district: 'San Isidro',
      city: 'Lima',
      phone: '(01) 422-3150',
      manager_name: 'Mariana Vega',
      status: true
    }
  });

  // 3. Encriptar contraseña por defecto ('123456')
  const passwordHash = await bcrypt.hash('123456', 10);

  // 4. Crear Usuario Administrador
  await prisma.user.upsert({
    where: { email: 'gerencia@urbamarket.pe' },
    update: {
      branch_id: branchMiraflores.id,
      status: true
    },
    create: {
      name: 'Carlos Mendoza',
      email: 'gerencia@urbamarket.pe',
      password_hash: passwordHash,
      role: 'admin',
      dni: '41829034',
      phone: '987654321',
      branch_id: branchMiraflores.id,
      status: true
    }
  });

  // 5. Crear Usuario Trabajador (Cajero)
  await prisma.user.upsert({
    where: { email: 'jorge.quispe@urbamarket.pe' },
    update: {
      branch_id: branchMiraflores.id,
      status: true
    },
    create: {
      name: 'Jorge Quispe Cárdenas',
      email: 'jorge.quispe@urbamarket.pe',
      password_hash: passwordHash,
      role: 'trabajador',
      dni: '72391045',
      phone: '912345678',
      branch_id: branchMiraflores.id,
      status: true
    }
  });

  // 6. Crear Productos de Prueba
  const product1 = await prisma.product.upsert({
    where: { sku: 'PRD-001' },
    update: {},
    create: {
      sku: 'PRD-001',
      barcode: '7750182001011',
      name: 'Gaseosa Coca Cola 3L',
      brand: 'Coca-Cola',
      category: 'Bebidas',
      unit: 'Botella',
      price: 11.50,
      cost: 9.00,
      min_stock: 10
    }
  });

  const product2 = await prisma.product.upsert({
    where: { sku: 'PRD-002' },
    update: {},
    create: {
      sku: 'PRD-002',
      barcode: '7750182002025',
      name: 'Galletas Oreo',
      brand: 'Nabisco',
      category: 'Snacks',
      unit: 'Und',
      price: 2.00,
      cost: 1.20,
      min_stock: 15
    }
  });

  // 7. Asignar Stock Inicial en ambas sedes
  const stockSeeds = [
    { product_id: product1.id, branch_id: branchMiraflores.id, stock_quantity: 50 },
    { product_id: product2.id, branch_id: branchMiraflores.id, stock_quantity: 100 },
    { product_id: product1.id, branch_id: branchSanIsidro.id, stock_quantity: 20 },
    { product_id: product2.id, branch_id: branchSanIsidro.id, stock_quantity: 40 }
  ];

  for (const s of stockSeeds) {
    await prisma.inventoryStock.upsert({
      where: {
        product_id_branch_id: { product_id: s.product_id, branch_id: s.branch_id }
      },
      update: {},
      create: s
    });
  }

  console.log('✅ Base de datos poblada exitosamente con 2 sedes, usuarios, productos y stock.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
