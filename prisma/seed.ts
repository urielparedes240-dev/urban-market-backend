import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Iniciando poblado completo de datos de demostración...');

  // =====================================================
  // 1. SEDES (4 tiendas en Lima)
  // =====================================================
  const branchesData = [
    {
      code: 'MIR-01',
      name: 'Sede Central Miraflores',
      address: 'Av. José Larco 450, Miraflores',
      district: 'Miraflores',
      city: 'Lima',
      phone: '(01) 445-8920',
      manager_name: 'Carlos Mendoza',
      status: true
    },
    {
      code: 'SIS-02',
      name: 'Sede San Isidro',
      address: 'Av. Conquistadores 890, San Isidro',
      district: 'San Isidro',
      city: 'Lima',
      phone: '(01) 422-3150',
      manager_name: 'Mariana Vega',
      status: true
    },
    {
      code: 'SUR-03',
      name: 'Sede Surco Chacarilla',
      address: 'Av. Caminos del Inca 1220, Santiago de Surco',
      district: 'Surco',
      city: 'Lima',
      phone: '(01) 275-6010',
      manager_name: 'Renzo Palacios',
      status: true
    },
    {
      code: 'OLI-04',
      name: 'Sede Los Olivos',
      address: 'Av. Antúnez de Mayolo 1045, Los Olivos',
      district: 'Los Olivos',
      city: 'Lima',
      phone: '(01) 521-7788',
      manager_name: 'Katia Benavides',
      status: true
    }
  ];

  const branchesByCode: Record<string, any> = {};
  for (const b of branchesData) {
    const branch = await prisma.branch.upsert({
      where: { code: b.code },
      update: b,
      create: b
    });
    branchesByCode[b.code] = branch;
  }

  const bMir = branchesByCode['MIR-01'];
  const bSis = branchesByCode['SIS-02'];
  const bSur = branchesByCode['SUR-03'];
  const bOli = branchesByCode['OLI-04'];

  // =====================================================
  // 2. USUARIOS (Contraseña: 123456)
  // =====================================================
  const passwordHash = await bcrypt.hash('123456', 10);

  const usersData = [
    {
      name: 'Carlos Mendoza',
      email: 'gerencia@urbamarket.pe',
      role: 'admin' as const,
      dni: '41829034',
      phone: '987654321',
      branch_id: bMir.id
    },
    {
      name: 'Jorge Quispe Cárdenas',
      email: 'jorge.quispe@urbamarket.pe',
      role: 'trabajador' as const,
      dni: '72391045',
      phone: '912345678',
      branch_id: bMir.id
    },
    {
      name: 'Lucía Flores Paredes',
      email: 'lucia.flores@urbamarket.pe',
      role: 'trabajador' as const,
      dni: '74128963',
      phone: '945612378',
      branch_id: bSis.id
    },
    {
      name: 'Diego Ramírez Soto',
      email: 'diego.ramirez@urbamarket.pe',
      role: 'trabajador' as const,
      dni: '70984512',
      phone: '933451289',
      branch_id: bSur.id
    },
    {
      name: 'Valeria Chávez León',
      email: 'valeria.chavez@urbamarket.pe',
      role: 'trabajador' as const,
      dni: '75612398',
      phone: '966782341',
      branch_id: bOli.id
    }
  ];

  const usersByEmail: Record<string, any> = {};
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        phone: u.phone,
        branch_id: u.branch_id,
        status: true
      },
      create: {
        ...u,
        password_hash: passwordHash,
        status: true
      }
    });
    usersByEmail[u.email] = user;
  }

  const adminUser = usersByEmail['gerencia@urbamarket.pe'];
  const jorgeUser = usersByEmail['jorge.quispe@urbamarket.pe'];
  const luciaUser = usersByEmail['lucia.flores@urbamarket.pe'];
  const diegoUser = usersByEmail['diego.ramirez@urbamarket.pe'];

  // =====================================================
  // 3. CATÁLOGO DE PRODUCTOS (20 productos retail Perú)
  // =====================================================
  const productsData = [
    {
      sku: 'PRD-001',
      barcode: '7750182001011',
      name: 'Gaseosa Coca-Cola 3L',
      brand: 'Coca-Cola',
      category: 'Bebidas',
      unit: 'Botella',
      price: 11.50,
      cost: 8.80,
      min_stock: 12,
      image_url: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 48, SIS: 32, SUR: 28, OLI: 40 }
    },
    {
      sku: 'PRD-002',
      barcode: '7750182002025',
      name: 'Galletas Oreo Original Pack x6',
      brand: 'Nabisco',
      category: 'Snacks',
      unit: 'Pack',
      price: 5.50,
      cost: 3.70,
      min_stock: 15,
      image_url: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 85, SIS: 60, SUR: 42, OLI: 55 }
    },
    {
      sku: 'BEB-003',
      barcode: '7750182003015',
      name: 'Inca Kola Sabor Original 1.5L',
      brand: 'Inca Kola',
      category: 'Bebidas',
      unit: 'Botella',
      price: 7.20,
      cost: 5.10,
      min_stock: 15,
      image_url: 'https://images.unsplash.com/photo-1581636625402-29b2a704ef13?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 54, SIS: 40, SUR: 36, OLI: 30 }
    },
    {
      sku: 'BEB-004',
      barcode: '7750182004029',
      name: 'Agua Mineral San Mateo Sin Gas 600ml',
      brand: 'San Mateo',
      category: 'Bebidas',
      unit: 'Botella',
      price: 2.50,
      cost: 1.35,
      min_stock: 25,
      image_url: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 120, SIS: 90, SUR: 75, OLI: 110 }
    },
    {
      sku: 'BEB-005',
      barcode: '7750182005033',
      name: 'Cerveza Cusqueña Dorada Six Pack 330ml',
      brand: 'Backus',
      category: 'Bebidas',
      unit: 'Pack',
      price: 26.90,
      cost: 19.50,
      min_stock: 10,
      image_url: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 24, SIS: 18, SUR: 8, OLI: 16 }
    },
    {
      sku: 'ABA-006',
      barcode: '7750243001122',
      name: 'Arroz Extra Costeño Bolsa 5Kg',
      brand: 'Costeño',
      category: 'Abarrotes',
      unit: 'Bolsa',
      price: 23.90,
      cost: 18.20,
      min_stock: 10,
      image_url: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 35, SIS: 22, SUR: 30, OLI: 45 }
    },
    {
      sku: 'ABA-007',
      barcode: '7750243002235',
      name: 'Aceite Vegetal Primor Clásico 1L',
      brand: 'Alicorp',
      category: 'Abarrotes',
      unit: 'Botella',
      price: 11.90,
      cost: 8.90,
      min_stock: 12,
      image_url: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 40, SIS: 28, SUR: 25, OLI: 38 }
    },
    {
      sku: 'ABA-008',
      barcode: '7750243003348',
      name: 'Fideos Spaghetti Don Vittorio 500g',
      brand: 'Don Vittorio',
      category: 'Abarrotes',
      unit: 'Bolsa',
      price: 4.50,
      cost: 3.10,
      min_stock: 18,
      image_url: 'https://images.unsplash.com/photo-1551462147-ff29053bfc14?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 60, SIS: 44, SUR: 50, OLI: 65 }
    },
    {
      sku: 'ABA-009',
      barcode: '7750243004451',
      name: 'Café Instantáneo Nescafé Tradición 170g',
      brand: 'Nestlé',
      category: 'Abarrotes',
      unit: 'Und',
      price: 22.50,
      cost: 16.40,
      min_stock: 8,
      image_url: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 14, SIS: 6, SUR: 10, OLI: 9 }
    },
    {
      sku: 'LAC-010',
      barcode: '7750670001014',
      name: 'Leche Evaporada Gloria Etiqueta Azul 400g',
      brand: 'Gloria',
      category: 'Lácteos',
      unit: 'Lata',
      price: 4.40,
      cost: 3.45,
      min_stock: 24,
      image_url: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 96, SIS: 72, SUR: 64, OLI: 88 }
    },
    {
      sku: 'LAC-011',
      barcode: '7750670002028',
      name: 'Yogurt Gloria Fresa Botella 1Kg',
      brand: 'Gloria',
      category: 'Lácteos',
      unit: 'Botella',
      price: 7.90,
      cost: 5.80,
      min_stock: 10,
      image_url: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 22, SIS: 16, SUR: 12, OLI: 18 }
    },
    {
      sku: 'LAC-012',
      barcode: '7750670003032',
      name: 'Queso Edam Laive Tajado 200g',
      brand: 'Laive',
      category: 'Lácteos',
      unit: 'Pack',
      price: 12.90,
      cost: 9.20,
      min_stock: 8,
      image_url: 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 15, SIS: 12, SUR: 5, OLI: 0 }
    },
    {
      sku: 'SNK-013',
      barcode: '7750100001319',
      name: 'Papas Lays Clásicas 150g',
      brand: 'Frito-Lay',
      category: 'Snacks',
      unit: 'Bolsa',
      price: 6.50,
      cost: 4.30,
      min_stock: 15,
      image_url: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 45, SIS: 30, SUR: 25, OLI: 35 }
    },
    {
      sku: 'SNK-014',
      barcode: '7750100001425',
      name: 'Piqueo Snax Clásico 200g',
      brand: 'Frito-Lay',
      category: 'Snacks',
      unit: 'Bolsa',
      price: 8.90,
      cost: 6.10,
      min_stock: 12,
      image_url: 'https://images.unsplash.com/photo-1621447504864-d8686e12698c?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 32, SIS: 24, SUR: 20, OLI: 28 }
    },
    {
      sku: 'PAN-015',
      barcode: '7750885001501',
      name: 'Pan de Molde Blanco Bimbo Grande',
      brand: 'Bimbo',
      category: 'Panadería',
      unit: 'Bolsa',
      price: 9.20,
      cost: 6.70,
      min_stock: 10,
      image_url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 20, SIS: 14, SUR: 12, OLI: 18 }
    },
    {
      sku: 'FRU-016',
      barcode: '7750990001604',
      name: 'Palta Hass Seleccionada (Kg)',
      brand: 'Campo Fresco',
      category: 'Frutas y Verduras',
      unit: 'Kg',
      price: 10.90,
      cost: 7.20,
      min_stock: 10,
      image_url: 'https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 18, SIS: 15, SUR: 9, OLI: 12 }
    },
    {
      sku: 'LIM-017',
      barcode: '7750442001712',
      name: 'Detergente Bolívar Floral 2.4Kg',
      brand: 'Alicorp',
      category: 'Limpieza',
      unit: 'Bolsa',
      price: 25.50,
      cost: 18.90,
      min_stock: 8,
      image_url: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 26, SIS: 18, SUR: 22, OLI: 30 }
    },
    {
      sku: 'LIM-018',
      barcode: '7750442001828',
      name: 'Papel Higiénico Elite Doble Hoja x12',
      brand: 'Elite',
      category: 'Limpieza',
      unit: 'Pack',
      price: 19.90,
      cost: 14.50,
      min_stock: 10,
      image_url: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 34, SIS: 24, SUR: 28, OLI: 40 }
    },
    {
      sku: 'GOL-019',
      barcode: '7750111001916',
      name: 'Chocolate Sublime Clásico 30g',
      brand: 'Nestlé',
      category: 'Golosinas',
      unit: 'Und',
      price: 2.50,
      cost: 1.55,
      min_stock: 20,
      image_url: 'https://images.unsplash.com/photo-1549007994-cb92caebd54b?auto=format&fit=crop&w=400&q=80',
      status: true,
      stocks: { MIR: 90, SIS: 65, SUR: 55, OLI: 70 }
    },
    {
      sku: 'BEB-020',
      barcode: '7750182009991',
      name: 'Bebida Energética Edición Limitada 2025',
      brand: 'Volt',
      category: 'Bebidas',
      unit: 'Botella',
      price: 3.50,
      cost: 2.10,
      min_stock: 10,
      image_url: '',
      status: false,
      deactivation_reason: 'Edición de temporada descontinuada por proveedor',
      stocks: { MIR: 0, SIS: 0, SUR: 0, OLI: 0 }
    }
  ];

  const productsBySku: Record<string, any> = {};
  for (const p of productsData) {
    const { stocks, ...prodFields } = p;
    const product = await prisma.product.upsert({
      where: { sku: prodFields.sku },
      update: {
        name: prodFields.name,
        brand: prodFields.brand,
        category: prodFields.category,
        unit: prodFields.unit,
        price: prodFields.price,
        cost: prodFields.cost,
        min_stock: prodFields.min_stock,
        image_url: prodFields.image_url || null,
        status: prodFields.status,
        deactivation_reason: prodFields.deactivation_reason || null
      },
      create: {
        ...prodFields,
        image_url: prodFields.image_url || null,
        deactivation_reason: prodFields.deactivation_reason || null
      }
    });
    productsBySku[prodFields.sku] = product;

    const branchStocks = [
      { branch_id: bMir.id, qty: stocks.MIR },
      { branch_id: bSis.id, qty: stocks.SIS },
      { branch_id: bSur.id, qty: stocks.SUR },
      { branch_id: bOli.id, qty: stocks.OLI }
    ];

    for (const bs of branchStocks) {
      await prisma.inventoryStock.upsert({
        where: {
          product_id_branch_id: { product_id: product.id, branch_id: bs.branch_id }
        },
        update: { stock_quantity: bs.qty },
        create: {
          product_id: product.id,
          branch_id: bs.branch_id,
          stock_quantity: bs.qty
        }
      });
    }
  }

  // =====================================================
  // 4. TRASLADOS HISTÓRICOS ENTRE SEDES
  // =====================================================
  const transfersData = [
    {
      code: 'TR-DEMO-001',
      origin_branch_id: bMir.id,
      dest_branch_id: bSis.id,
      product_id: productsBySku['PRD-001'].id,
      quantity: 12,
      guide_number: 'GR-001-000412',
      responsible_id: adminUser.id,
      status: 'COMPLETADO'
    },
    {
      code: 'TR-DEMO-002',
      origin_branch_id: bOli.id,
      dest_branch_id: bSur.id,
      product_id: productsBySku['ABA-006'].id,
      quantity: 10,
      guide_number: 'GR-004-000188',
      responsible_id: adminUser.id,
      status: 'COMPLETADO'
    },
    {
      code: 'TR-DEMO-003',
      origin_branch_id: bMir.id,
      dest_branch_id: bOli.id,
      product_id: productsBySku['LAC-010'].id,
      quantity: 24,
      guide_number: 'GR-001-000419',
      responsible_id: adminUser.id,
      status: 'COMPLETADO'
    },
    {
      code: 'TR-DEMO-004',
      origin_branch_id: bSis.id,
      dest_branch_id: bSur.id,
      product_id: productsBySku['LIM-017'].id,
      quantity: 6,
      guide_number: 'GR-002-000095',
      responsible_id: adminUser.id,
      status: 'COMPLETADO'
    }
  ];

  for (const trf of transfersData) {
    await prisma.stockTransfer.upsert({
      where: { code: trf.code },
      update: {},
      create: trf
    });
  }

  // =====================================================
  // 5. TURNOS CERRADOS Y VENTAS DE DEMO (para Reportes Z y SUNAT)
  // =====================================================
  const existingDemoSale = await prisma.sale.findUnique({
    where: { ticket_number: 'B001-0009001' }
  });

  if (!existingDemoSale) {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const shiftStart1 = new Date(yesterday.setHours(7, 0, 0, 0));
    const shiftEnd1 = new Date(yesterday.setHours(15, 0, 0, 0));

    const demoShiftMir = await prisma.shift.create({
      data: {
        cashier_id: jorgeUser.id,
        branch_id: bMir.id,
        turn: 'manana',
        opening_time: shiftStart1,
        closing_time: shiftEnd1,
        initial_cash: 250.00,
        cash_sales: 54.40,
        card_sales: 68.70,
        yape_plin_sales: 31.30,
        total_sales: 154.40,
        expected_cash: 304.40,
        actual_cash_count: 304.40,
        difference: 0,
        status: 'closed',
        notes: 'Cierre conforme turno mañana Miraflores. Sobre sellado entregado a gerencia.',
        movements: {
          create: [
            {
              time: shiftStart1,
              type: 'apertura',
              amount: 250.00,
              method: 'efectivo',
              description: 'Fondo inicial de apertura en gaveta'
            }
          ]
        }
      }
    });

    const shiftStart2 = new Date(yesterday.setHours(15, 0, 0, 0));
    const shiftEnd2 = new Date(yesterday.setHours(22, 45, 0, 0));

    const demoShiftSis = await prisma.shift.create({
      data: {
        cashier_id: luciaUser.id,
        branch_id: bSis.id,
        turn: 'tarde',
        opening_time: shiftStart2,
        closing_time: shiftEnd2,
        initial_cash: 200.00,
        cash_sales: 45.00,
        card_sales: 89.20,
        yape_plin_sales: 25.50,
        total_sales: 159.70,
        expected_cash: 245.00,
        actual_cash_count: 243.50,
        difference: -1.50,
        status: 'closed',
        notes: 'Faltante menor de S/ 1.50 por redondeo en sencillo.'
      }
    });

    const demoShiftSur = await prisma.shift.create({
      data: {
        cashier_id: diegoUser.id,
        branch_id: bSur.id,
        turn: 'manana',
        opening_time: new Date(now.getTime() - 5 * 60 * 60 * 1000),
        initial_cash: 200.00,
        cash_sales: 35.80,
        card_sales: 26.90,
        yape_plin_sales: 19.90,
        total_sales: 82.60,
        expected_cash: 235.80,
        status: 'open',
        notes: 'Turno operativo en curso — Sede Surco'
      }
    });

    // Ventas demo (mezcla de boletas, facturas, efectivo, tarjeta, yape/plin, ACEPTADO y PENDIENTE)
    const demoSales = [
      {
        ticket_number: 'B001-0009001',
        invoice_type: 'boleta' as const,
        branch_id: bMir.id,
        cashier_id: jorgeUser.id,
        shift_id: demoShiftMir.id,
        payment_method: 'efectivo',
        total: 54.40,
        amount_paid: 60.00,
        change_given: 5.60,
        client_doc_type: 'DNI',
        client_doc_number: '45891234',
        client_name: 'Ana María Torres',
        sunat_status: 'ACEPTADO',
        sunat_hash: 'h8K9mP2qL5xR7vN1wZ4yB0cD==',
        items: [
          { sku: 'PRD-001', qty: 2 },
          { sku: 'ABA-006', qty: 1 },
          { sku: 'GOL-019', qty: 3 }
        ]
      },
      {
        ticket_number: 'F001-0004501',
        invoice_type: 'factura' as const,
        branch_id: bMir.id,
        cashier_id: jorgeUser.id,
        shift_id: demoShiftMir.id,
        payment_method: 'tarjeta',
        total: 68.70,
        amount_paid: 68.70,
        change_given: 0,
        client_doc_type: 'RUC',
        client_doc_number: '20512348901',
        client_name: 'INVERSIONES PACÍFICO SUR S.A.C.',
        sunat_status: 'ACEPTADO',
        sunat_hash: 'k2M7nQ4pS9vT1wX6yZ8aB3cE==',
        items: [
          { sku: 'BEB-005', qty: 1 },
          { sku: 'LIM-018', qty: 1 },
          { sku: 'ABA-007', qty: 1 },
          { sku: 'SNK-013', qty: 1 }
        ]
      },
      {
        ticket_number: 'B001-0009002',
        invoice_type: 'boleta' as const,
        branch_id: bMir.id,
        cashier_id: jorgeUser.id,
        shift_id: demoShiftMir.id,
        payment_method: 'yape_plin',
        total: 31.30,
        amount_paid: 31.30,
        change_given: 0,
        client_doc_type: 'SIN_DOC',
        client_doc_number: null,
        client_name: 'Consumidor Final',
        sunat_status: 'PENDIENTE',
        sunat_hash: null,
        items: [
          { sku: 'LAC-010', qty: 4 },
          { sku: 'PAN-015', qty: 1 },
          { sku: 'ABA-008', qty: 1 }
        ]
      },
      {
        ticket_number: 'F002-0001201',
        invoice_type: 'factura' as const,
        branch_id: bSis.id,
        cashier_id: luciaUser.id,
        shift_id: demoShiftSis.id,
        payment_method: 'tarjeta',
        total: 89.20,
        amount_paid: 89.20,
        change_given: 0,
        client_doc_type: 'RUC',
        client_doc_number: '20604567891',
        client_name: 'ESTUDIO CONTABLE LIMA CENTRO E.I.R.L.',
        sunat_status: 'ACEPTADO',
        sunat_hash: 'p9Q2rS5tU8vW1xY4zA7bC0dF==',
        items: [
          { sku: 'ABA-009', qty: 2 },
          { sku: 'LAC-012', qty: 2 },
          { sku: 'BEB-003', qty: 2 }
        ]
      },
      {
        ticket_number: 'B003-0000801',
        invoice_type: 'boleta' as const,
        branch_id: bSur.id,
        cashier_id: diegoUser.id,
        shift_id: demoShiftSur.id,
        payment_method: 'efectivo',
        total: 35.80,
        amount_paid: 40.00,
        change_given: 4.20,
        client_doc_type: 'DNI',
        client_doc_number: '71234589',
        client_name: 'Luis Alberto Navarro',
        sunat_status: 'PENDIENTE',
        sunat_hash: null,
        items: [
          { sku: 'FRU-016', qty: 2 },
          { sku: 'LAC-011', qty: 1 },
          { sku: 'SNK-013', qty: 1 }
        ]
      }
    ];

    for (const s of demoSales) {
      const subtotal = Number((s.total / 1.18).toFixed(2));
      const igv = Number((s.total - subtotal).toFixed(2));

      await prisma.sale.create({
        data: {
          ticket_number: s.ticket_number,
          invoice_type: s.invoice_type,
          branch_id: s.branch_id,
          cashier_id: s.cashier_id,
          shift_id: s.shift_id,
          subtotal,
          igv,
          discount_total: 0,
          total: s.total,
          payment_method: s.payment_method,
          amount_paid: s.amount_paid,
          change_given: s.change_given,
          client_doc_type: s.client_doc_type,
          client_doc_number: s.client_doc_number,
          client_name: s.client_name,
          sunat_status: s.sunat_status,
          sunat_hash: s.sunat_hash,
          items: {
            create: s.items.map((it) => {
              const p = productsBySku[it.sku];
              const price = Number(p.price);
              return {
                product_id: p.id,
                sku: p.sku,
                quantity: it.qty,
                unit_price: price,
                subtotal: Number((price * it.qty).toFixed(2))
              };
            })
          }
        }
      });
    }
  }

  // =====================================================
  // 6. TRABAJADORES (RRHH) Y BOLETAS DE PAGO
  // =====================================================
  const workersData = [
    {
      user_id: adminUser.id,
      dni: '41829034',
      full_name: 'Carlos Mendoza Ríos',
      email: 'gerencia@urbamarket.pe',
      job_title: 'Gerente General',
      branch_id: bMir.id,
      shift: 'manana',
      salary: 4800.00,
      pension_system: 'AFP Integra',
      cuspp: '581240CMR012',
      has_family_allowance: true
    },
    {
      user_id: jorgeUser.id,
      dni: '72391045',
      full_name: 'Jorge Quispe Cárdenas',
      email: 'jorge.quispe@urbamarket.pe',
      job_title: 'Cajero Operativo',
      branch_id: bMir.id,
      shift: 'manana',
      salary: 1450.00,
      pension_system: 'AFP Prima',
      cuspp: '612390JQC018',
      has_family_allowance: true
    },
    {
      user_id: luciaUser.id,
      dni: '74128963',
      full_name: 'Lucía Flores Paredes',
      email: 'lucia.flores@urbamarket.pe',
      job_title: 'Cajero Operativo',
      branch_id: bSis.id,
      shift: 'tarde',
      salary: 1450.00,
      pension_system: 'ONP',
      cuspp: null,
      has_family_allowance: false
    },
    {
      user_id: diegoUser.id,
      dni: '70984512',
      full_name: 'Diego Ramírez Soto',
      email: 'diego.ramirez@urbamarket.pe',
      job_title: 'Almacenero y Reposición',
      branch_id: bSur.id,
      shift: 'manana',
      salary: 1380.00,
      pension_system: 'AFP Habitat',
      cuspp: '594821DRS024',
      has_family_allowance: false
    },
    {
      user_id: usersByEmail['valeria.chavez@urbamarket.pe'].id,
      dni: '75612398',
      full_name: 'Valeria Chávez León',
      email: 'valeria.chavez@urbamarket.pe',
      job_title: 'Supervisora de Tienda',
      branch_id: bOli.id,
      shift: 'tarde',
      salary: 2100.00,
      pension_system: 'AFP Profuturo',
      cuspp: '634910VCL031',
      has_family_allowance: true
    }
  ];

  for (let i = 0; i < workersData.length; i++) {
    const w = workersData[i];
    const worker = await prisma.worker.upsert({
      where: { dni: w.dni },
      update: {
        full_name: w.full_name,
        email: w.email,
        job_title: w.job_title,
        branch_id: w.branch_id,
        shift: w.shift,
        salary: w.salary,
        pension_system: w.pension_system,
        cuspp: w.cuspp,
        has_family_allowance: w.has_family_allowance,
        status: true
      },
      create: {
        ...w,
        status: true
      }
    });

    const familyAllowance = w.has_family_allowance ? 102.50 : 0;
    const grossIncome = Number((w.salary + familyAllowance).toFixed(2));
    const rate = w.pension_system === 'ONP' ? 0.13 : 0.1285;
    const pensionDiscount = Number((grossIncome * rate).toFixed(2));
    const netPay = Number((grossIncome - pensionDiscount).toFixed(2));
    const essalud = Number((grossIncome * 0.09).toFixed(2));
    const payslipCode = `BOL-2026-11-${String(i + 1).padStart(3, '0')}`;

    await prisma.payslip.upsert({
      where: { code: payslipCode },
      update: {},
      create: {
        code: payslipCode,
        worker_id: worker.id,
        period: '2026-11',
        basic_salary: w.salary,
        family_allowance: familyAllowance,
        gross_income: grossIncome,
        pension_discount: pensionDiscount,
        net_pay: netPay,
        essalud_contribution: essalud,
        status: 'EMITIDA',
        issue_date: new Date('2026-11-28')
      }
    });
  }

  // Asegurar que no haya turnos demo sobrantes abiertos para Jorge Quispe (para poder demostrar apertura limpia)
  await prisma.shift.updateMany({
    where: { cashier_id: jorgeUser.id, status: 'open' },
    data: {
      status: 'closed',
      closing_time: new Date(),
      notes: 'Cerrado automáticamente al preparar datos de demostración'
    }
  });

  console.log('✅ Base de datos poblada completamente para demostración:');
  console.log('   - 4 sedes (Miraflores, San Isidro, Surco, Los Olivos)');
  console.log('   - 5 usuarios (1 Admin + 4 Trabajadores, clave: 123456)');
  console.log('   - 20 productos multi-sede (incluye crítico, agotado y 1 dado de baja)');
  console.log('   - 4 traslados históricos entre sedes');
  console.log('   - 3 turnos (2 cerrados con Reporte Z + 1 abierto en Surco para auditoría Admin)');
  console.log('   - 5 comprobantes SUNAT (Boletas y Facturas, ACEPTADO y PENDIENTE)');
  console.log('   - 5 colaboradores RRHH con boletas de pago emitidas');
}

main()
  .catch((e) => {
    console.error('❌ Error poblando base de datos:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
