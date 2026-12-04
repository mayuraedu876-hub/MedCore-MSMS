import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AuditEvent,
  Batch,
  DashboardException,
  DashboardOverview,
  GoodsReceipt,
  OutboxEvent,
  PaymentMethod,
  PrescriptionRecord,
  Product,
  PurchaseOrder,
  Sale,
  SaleLine,
  SalesReturn,
  StaffMember,
  StaffRole,
  StockMovement,
  StoreBranch,
  Supplier,
  Tenant,
} from '../src/shared/types.ts';

export const ALLOWED_LAUNCH_CITY_ID = 'city-austin';
export const ALLOWED_LAUNCH_CITY_NAME = 'Austin, TX';

interface StoredCredential {
  userId: string;
  salt: string;
  hash: string;
}

export interface DatabaseState {
  tenants: Tenant[];
  stores: StoreBranch[];
  users: StaffMember[];
  credentials: StoredCredential[];
  products: Product[];
  batches: Batch[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  sales: Sale[];
  prescriptions: PrescriptionRecord[];
  returns: SalesReturn[];
  auditEvents: AuditEvent[];
  outboxEvents: OutboxEvent[];
  counters: {
    invoiceSeq: number;
    poSeq: number;
    grnSeq: number;
    rxSeq: number;
    retSeq: number;
  };
}

export interface TenantContext {
  tenantId: string;
  storeId: string;
  userId: string;
  userName: string;
  role: StaffRole;
  correlationId: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'msms-store.json');

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createInitialState(): DatabaseState {
  const tenantId = 'tenant-central-pharmacy';
  const storeId = 'store-central-01';
  const store2Id = 'store-north-02';

  const users: StaffMember[] = [
    {
      id: 'usr-rohan',
      tenantId,
      storeIds: [storeId, store2Id],
      name: 'Rohan Kulkarni',
      initials: 'RK',
      email: 'rohan.kulkarni@centralpharmacy.local',
      role: 'OWNER',
      roleLabel: 'Owner · Admin',
      status: 'Active',
      lastLoginAt: '2026-12-02T08:00:00Z',
    },
    {
      id: 'usr-meera',
      tenantId,
      storeIds: [storeId],
      name: 'Dr. Meera Deshpande',
      initials: 'MD',
      email: 'meera.deshpande@centralpharmacy.local',
      role: 'PHARMACIST',
      roleLabel: 'Registered Pharmacist',
      status: 'Active',
      lastLoginAt: '2026-12-02T08:05:00Z',
    },
    {
      id: 'usr-priya',
      tenantId,
      storeIds: [storeId],
      name: 'Priya Nair',
      initials: 'PN',
      email: 'priya.nair@centralpharmacy.local',
      role: 'CASHIER',
      roleLabel: 'POS Cashier',
      status: 'Active',
      lastLoginAt: '2026-12-02T08:12:00Z',
    },
    {
      id: 'usr-vikram',
      tenantId,
      storeIds: [storeId, store2Id],
      name: 'Vikram Joshi',
      initials: 'VJ',
      email: 'vikram.joshi@centralpharmacy.local',
      role: 'INVENTORY',
      roleLabel: 'Inventory Executive',
      status: 'Active',
      lastLoginAt: '2026-12-02T08:20:00Z',
    },
    {
      id: 'usr-ananya',
      tenantId,
      storeIds: [storeId, store2Id],
      name: 'Ananya Rao',
      initials: 'AR',
      email: 'ananya.rao@centralpharmacy.local',
      role: 'ACCOUNTANT',
      roleLabel: 'Finance & Accounts',
      status: 'Active',
      lastLoginAt: '2026-12-01T18:00:00Z',
    },
  ];

  const defaultPasscode = process.env.DEMO_STAFF_PASSCODE || 'MedCore@2026';
  const credentials: StoredCredential[] = users.map((u) => {
    const { salt, hash } = hashPassword(defaultPasscode);
    return { userId: u.id, salt, hash };
  });

  const products: Product[] = [
    {
      id: 'prod-ins-014',
      tenantId,
      sku: 'SKU-INS-014',
      barcode: '8901234000141',
      name: 'Insulin Glargine 100 IU',
      genericName: 'Insulin Glargine',
      strength: '100 IU/mL',
      dosageForm: 'Prefilled Pen',
      packUnit: 'Pen (3 mL)',
      category: 'Endocrinology',
      rxRequired: true,
      purchaseCost: 24.5,
      sellingPrice: 34.0,
      taxPct: 5,
      reorderThreshold: 15,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-amx-500',
      tenantId,
      sku: 'SKU-AMX-500',
      barcode: '8901234005009',
      name: 'Amoxicillin 500mg Caps',
      genericName: 'Amoxicillin Trihydrate',
      strength: '500mg',
      dosageForm: 'Capsule',
      packUnit: 'Strip of 10',
      category: 'Antibiotics',
      rxRequired: true,
      purchaseCost: 12.2,
      sellingPrice: 18.0,
      taxPct: 5,
      reorderThreshold: 60,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-met-850',
      tenantId,
      sku: 'SKU-MET-850',
      barcode: '8901234008505',
      name: 'Metformin HCl 850mg',
      genericName: 'Metformin Hydrochloride',
      strength: '850mg',
      dosageForm: 'Tablet',
      packUnit: 'Strip of 15',
      category: 'Diabetes Care',
      rxRequired: true,
      purchaseCost: 7.4,
      sellingPrice: 11.4,
      taxPct: 5,
      reorderThreshold: 50,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-azm-250',
      tenantId,
      sku: 'SKU-AZM-250',
      barcode: '8901234002503',
      name: 'Azithromycin 250mg',
      genericName: 'Azithromycin Dihydrate',
      strength: '250mg',
      dosageForm: 'Tablet',
      packUnit: 'Pack of 6',
      category: 'Antibiotics',
      rxRequired: true,
      purchaseCost: 14.0,
      sellingPrice: 21.5,
      taxPct: 5,
      reorderThreshold: 20,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-atv-020',
      tenantId,
      sku: 'SKU-ATV-020',
      barcode: '8901234000202',
      name: 'Atorvastatin 20mg Tabs',
      genericName: 'Atorvastatin Calcium',
      strength: '20mg',
      dosageForm: 'Tablet',
      packUnit: 'Strip of 10',
      category: 'Cardiovascular',
      rxRequired: true,
      purchaseCost: 16.0,
      sellingPrice: 24.0,
      taxPct: 5,
      reorderThreshold: 40,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-sal-100',
      tenantId,
      sku: 'SKU-SAL-100',
      barcode: '8901234001001',
      name: 'Salbutamol Inhaler',
      genericName: 'Salbutamol Sulfate',
      strength: '100 mcg',
      dosageForm: 'MDI Inhaler',
      packUnit: 'Canister (200 doses)',
      category: 'Respiratory',
      rxRequired: true,
      purchaseCost: 19.0,
      sellingPrice: 28.5,
      taxPct: 5,
      reorderThreshold: 25,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-pcm-500',
      tenantId,
      sku: 'SKU-PCM-500',
      barcode: '8901234005016',
      name: 'Paracetamol 500mg Tabs',
      genericName: 'Acetaminophen',
      strength: '500mg',
      dosageForm: 'Tablet',
      packUnit: 'Strip of 10',
      category: 'Analgesic',
      rxRequired: false,
      purchaseCost: 2.3,
      sellingPrice: 4.5,
      taxPct: 5,
      reorderThreshold: 100,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
    {
      id: 'prod-cet-010',
      tenantId,
      sku: 'SKU-CET-010',
      barcode: '8901234000103',
      name: 'Cetirizine 10mg',
      genericName: 'Cetirizine Hydrochloride',
      strength: '10mg',
      dosageForm: 'Tablet',
      packUnit: 'Strip of 10',
      category: 'Antihistamine',
      rxRequired: false,
      purchaseCost: 3.1,
      sellingPrice: 6.2,
      taxPct: 5,
      reorderThreshold: 40,
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    },
  ];

  const suppliers: Supplier[] = [
    {
      id: 'sup-apex',
      tenantId,
      name: 'Apex Pharma Distributors',
      licenseGstin: 'DL-20B-88412',
      contactEmail: 'orders@apexpharma.local',
      contactPhone: '+1 (512) 555-0148',
      address: '410 Congress Logistics Park, Austin, TX',
      status: 'Active',
    },
    {
      id: 'sup-medline',
      tenantId,
      name: 'MedLine Wholesale',
      licenseGstin: 'DL-21B-44109',
      contactEmail: 'supply@medline.local',
      contactPhone: '+1 (512) 555-0192',
      address: '890 East Burnet Supply Hub, Austin, TX',
      status: 'Active',
    },
    {
      id: 'sup-carewell',
      tenantId,
      name: 'CareWell BioLabs',
      licenseGstin: 'DL-20B-77301',
      contactEmail: 'dispatch@carewellbio.local',
      contactPhone: '+1 (512) 555-0175',
      address: '122 South Lamar Industrial, Austin, TX',
      status: 'Active',
    },
  ];

  const batches: Batch[] = [
    {
      id: 'bat-9042c',
      tenantId,
      storeId,
      productId: 'prod-ins-014',
      batchNumber: 'B-9042C',
      expiryDate: '2026-11-30',
      supplierId: 'sup-carewell',
      supplierName: 'CareWell BioLabs',
      location: 'Cold Chain Fridge #1',
      qtyOnHand: 12,
      status: 'Expired',
      grnRef: 'GRN-2026-0280',
      receivedAt: '2026-06-14T10:00:00Z',
    },
    {
      id: 'bat-9310c',
      tenantId,
      storeId,
      productId: 'prod-ins-014',
      batchNumber: 'B-9310C',
      expiryDate: '2027-09-20',
      supplierId: 'sup-carewell',
      supplierName: 'CareWell BioLabs',
      location: 'Cold Chain Fridge #1',
      qtyOnHand: 28,
      status: 'Available',
      grnRef: 'GRN-2026-0302',
      receivedAt: '2026-10-12T11:30:00Z',
    },
    {
      id: 'bat-4821a',
      tenantId,
      storeId,
      productId: 'prod-amx-500',
      batchNumber: 'B-4821A',
      expiryDate: '2026-12-16',
      supplierId: 'sup-apex',
      supplierName: 'Apex Pharma Distributors',
      location: 'Bay A-04',
      qtyOnHand: 42,
      status: 'Available',
      grnRef: 'GRN-2026-0290',
      receivedAt: '2026-08-19T14:00:00Z',
    },
    {
      id: 'bat-5190c',
      tenantId,
      storeId,
      productId: 'prod-amx-500',
      batchNumber: 'B-5190C',
      expiryDate: '2027-09-12',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      location: 'Bay A-04',
      qtyOnHand: 140,
      status: 'Available',
      grnRef: 'GRN-2026-0309',
      receivedAt: '2026-11-28T14:15:00Z',
    },
    {
      id: 'bat-7712m',
      tenantId,
      storeId,
      productId: 'prod-met-850',
      batchNumber: 'B-7712M',
      expiryDate: '2027-08-22',
      supplierId: 'sup-apex',
      supplierName: 'Apex Pharma Distributors',
      location: 'Bay B-12',
      qtyOnHand: 8,
      status: 'Available',
      grnRef: 'GRN-2026-0271',
      receivedAt: '2026-07-04T09:15:00Z',
    },
    {
      id: 'bat-3109f',
      tenantId,
      storeId,
      productId: 'prod-azm-250',
      batchNumber: 'B-3109F',
      expiryDate: '2026-12-28',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      location: 'Bay A-09',
      qtyOnHand: 19,
      status: 'Available',
      grnRef: 'GRN-2026-0288',
      receivedAt: '2026-08-05T16:10:00Z',
    },
    {
      id: 'bat-6190k',
      tenantId,
      storeId,
      productId: 'prod-atv-020',
      batchNumber: 'B-6190K',
      expiryDate: '2027-11-14',
      supplierId: 'sup-apex',
      supplierName: 'Apex Pharma Distributors',
      location: 'Bay C-02',
      qtyOnHand: 14,
      status: 'Available',
      grnRef: 'GRN-2026-0295',
      receivedAt: '2026-09-10T12:00:00Z',
    },
    {
      id: 'bat-2204r',
      tenantId,
      storeId,
      productId: 'prod-sal-100',
      batchNumber: 'B-2204R',
      expiryDate: '2028-05-05',
      supplierId: 'sup-carewell',
      supplierName: 'CareWell BioLabs',
      location: 'Bay D-07',
      qtyOnHand: 5,
      status: 'Available',
      grnRef: 'GRN-2026-0301',
      receivedAt: '2026-10-08T15:30:00Z',
    },
    {
      id: 'bat-1102p',
      tenantId,
      storeId,
      productId: 'prod-pcm-500',
      batchNumber: 'B-1102P',
      expiryDate: '2027-11-20',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      location: 'OTC Rack #2',
      qtyOnHand: 410,
      status: 'Available',
      grnRef: 'GRN-2026-0311',
      receivedAt: '2026-11-29T10:30:00Z',
    },
    {
      id: 'bat-3309c',
      tenantId,
      storeId,
      productId: 'prod-cet-010',
      batchNumber: 'B-3309C',
      expiryDate: '2028-02-18',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      location: 'OTC Rack #3',
      qtyOnHand: 145,
      status: 'Available',
      grnRef: 'GRN-2026-0311',
      receivedAt: '2026-11-29T10:30:00Z',
    },
    // North Branch sample stock so branch switching is genuinely multi-store
    {
      id: 'bat-north-amx',
      tenantId,
      storeId: store2Id,
      productId: 'prod-amx-500',
      batchNumber: 'B-5190C',
      expiryDate: '2027-09-12',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      location: 'North Bay A-1',
      qtyOnHand: 85,
      status: 'Available',
      grnRef: 'GRN-2026-0312',
      receivedAt: '2026-11-30T09:00:00Z',
    },
    {
      id: 'bat-north-pcm',
      tenantId,
      storeId: store2Id,
      productId: 'prod-pcm-500',
      batchNumber: 'B-1102P',
      expiryDate: '2027-11-20',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      location: 'North OTC-1',
      qtyOnHand: 190,
      status: 'Available',
      grnRef: 'GRN-2026-0312',
      receivedAt: '2026-11-30T09:00:00Z',
    },
  ];

  const stockMovements: StockMovement[] = [
    {
      id: 'mov-101',
      tenantId,
      storeId,
      productId: 'prod-amx-500',
      batchId: 'bat-4821a',
      batchNumber: 'B-4821A',
      type: 'POS Sale',
      sourceRef: 'INV-2026-1084',
      delta: -2,
      beforeQty: 44,
      afterQty: 42,
      actorId: 'usr-priya',
      actorName: 'Priya Nair',
      createdAt: '2026-12-02T10:42:00Z',
    },
    {
      id: 'mov-100',
      tenantId,
      storeId,
      productId: 'prod-amx-500',
      batchId: 'bat-5190c',
      batchNumber: 'B-5190C',
      type: 'Goods Receipt',
      sourceRef: 'GRN-2026-0309',
      delta: 140,
      beforeQty: 0,
      afterQty: 140,
      actorId: 'usr-vikram',
      actorName: 'Vikram Joshi',
      createdAt: '2026-11-28T14:15:00Z',
    },
    {
      id: 'mov-099',
      tenantId,
      storeId,
      productId: 'prod-atv-020',
      batchId: 'bat-6190k',
      batchNumber: 'B-6190K',
      type: 'POS Sale',
      sourceRef: 'INV-2026-1084',
      delta: -3,
      beforeQty: 17,
      afterQty: 14,
      actorId: 'usr-priya',
      actorName: 'Priya Nair',
      createdAt: '2026-12-02T10:42:00Z',
    },
    {
      id: 'mov-098',
      tenantId,
      storeId,
      productId: 'prod-pcm-500',
      batchId: 'bat-1102p',
      batchNumber: 'B-1102P',
      type: 'POS Sale',
      sourceRef: 'INV-2026-1083',
      delta: -8,
      beforeQty: 418,
      afterQty: 410,
      actorId: 'usr-priya',
      actorName: 'Priya Nair',
      createdAt: '2026-12-02T10:31:00Z',
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po-418',
      tenantId,
      storeId,
      poNumber: 'PO-2026-0418',
      supplierId: 'sup-apex',
      supplierName: 'Apex Pharma Distributors',
      status: 'Pending Approval',
      lines: [
        {
          productId: 'prod-met-850',
          sku: 'SKU-MET-850',
          productName: 'Metformin HCl 850mg',
          orderedQty: 100,
          receivedQty: 0,
          unitCost: 7.4,
        },
        {
          productId: 'prod-atv-020',
          sku: 'SKU-ATV-020',
          productName: 'Atorvastatin 20mg Tabs',
          orderedQty: 80,
          receivedQty: 0,
          unitCost: 16.0,
        },
        {
          productId: 'prod-amx-500',
          sku: 'SKU-AMX-500',
          productName: 'Amoxicillin 500mg Caps',
          orderedQty: 95,
          receivedQty: 0,
          unitCost: 12.2,
        },
      ],
      totalAmount: 3180.0,
      createdBy: 'Vikram Joshi',
      createdAt: '2026-12-02T09:10:00Z',
      updatedAt: '2026-12-02T09:10:00Z',
    },
    {
      id: 'po-417',
      tenantId,
      storeId,
      poNumber: 'PO-2026-0417',
      supplierId: 'sup-medline',
      supplierName: 'MedLine Wholesale',
      status: 'Partial Receipt',
      lines: [
        {
          productId: 'prod-pcm-500',
          sku: 'SKU-PCM-500',
          productName: 'Paracetamol 500mg Tabs',
          orderedQty: 250,
          receivedQty: 200,
          unitCost: 2.3,
        },
        {
          productId: 'prod-azm-250',
          sku: 'SKU-AZM-250',
          productName: 'Azithromycin 250mg',
          orderedQty: 60,
          receivedQty: 30,
          unitCost: 14.0,
        },
      ],
      totalAmount: 1420.5,
      createdBy: 'Vikram Joshi',
      approvedBy: 'Rohan Kulkarni',
      createdAt: '2026-11-30T11:00:00Z',
      updatedAt: '2026-12-01T15:30:00Z',
    },
    {
      id: 'po-416',
      tenantId,
      storeId,
      poNumber: 'PO-2026-0416',
      supplierId: 'sup-carewell',
      supplierName: 'CareWell BioLabs',
      status: 'Received',
      lines: [
        {
          productId: 'prod-ins-014',
          sku: 'SKU-INS-014',
          productName: 'Insulin Glargine 100 IU',
          orderedQty: 30,
          receivedQty: 30,
          unitCost: 24.5,
        },
        {
          productId: 'prod-sal-100',
          sku: 'SKU-SAL-100',
          productName: 'Salbutamol Inhaler',
          orderedQty: 10,
          receivedQty: 10,
          unitCost: 15.5,
        },
      ],
      totalAmount: 890.0,
      createdBy: 'Vikram Joshi',
      approvedBy: 'Rohan Kulkarni',
      createdAt: '2026-11-26T10:20:00Z',
      updatedAt: '2026-11-28T16:40:00Z',
    },
    {
      id: 'po-415',
      tenantId,
      storeId,
      poNumber: 'PO-2026-0415',
      supplierId: 'sup-apex',
      supplierName: 'Apex Pharma Distributors',
      status: 'Draft',
      lines: [
        {
          productId: 'prod-sal-100',
          sku: 'SKU-SAL-100',
          productName: 'Salbutamol Inhaler',
          orderedQty: 40,
          receivedQty: 0,
          unitCost: 19.0,
        },
      ],
      totalAmount: 760.0,
      createdBy: 'Vikram Joshi',
      createdAt: '2026-12-02T08:45:00Z',
      updatedAt: '2026-12-02T08:45:00Z',
    },
  ];

  const goodsReceipts: GoodsReceipt[] = [
    {
      id: 'grn-309',
      tenantId,
      storeId,
      grnNumber: 'GRN-2026-0309',
      poId: 'po-416',
      poNumber: 'PO-2026-0416',
      supplierId: 'sup-carewell',
      supplierName: 'CareWell BioLabs',
      idempotencyKey: 'grn-seed-309',
      lines: [
        {
          productId: 'prod-ins-014',
          productName: 'Insulin Glargine 100 IU',
          orderedQty: 30,
          acceptedQty: 30,
          batchNumber: 'B-9310C',
          expiryDate: '2027-09-20',
          unitCost: 24.5,
        },
      ],
      totalUnits: 30,
      totalCost: 735.0,
      confirmedBy: 'Vikram Joshi',
      confirmedAt: '2026-11-28T14:15:00Z',
    },
  ];

  const sales: Sale[] = [
    {
      id: 'sale-1084',
      tenantId,
      storeId,
      invoiceNumber: 'INV-2026-1084',
      idempotencyKey: 'txn-seed-1084',
      status: 'Completed',
      lines: [
        {
          productId: 'prod-amx-500',
          sku: 'SKU-AMX-500',
          productName: 'Amoxicillin 500mg Caps',
          batchId: 'bat-4821a',
          batchNumber: 'B-4821A',
          expiryDate: '2026-12-16',
          qty: 2,
          unitPrice: 18.0,
          taxPct: 5,
          lineTotal: 36.0,
          rxRequired: true,
          returnedQty: 0,
        },
        {
          productId: 'prod-atv-020',
          sku: 'SKU-ATV-020',
          productName: 'Atorvastatin 20mg Tabs',
          batchId: 'bat-6190k',
          batchNumber: 'B-6190K',
          expiryDate: '2027-11-14',
          qty: 3,
          unitPrice: 24.0,
          taxPct: 5,
          lineTotal: 72.0,
          rxRequired: true,
          returnedQty: 0,
        },
        {
          productId: 'prod-ins-014',
          sku: 'SKU-INS-014',
          productName: 'Insulin Glargine 100 IU',
          batchId: 'bat-9310c',
          batchNumber: 'B-9310C',
          expiryDate: '2027-09-20',
          qty: 1,
          unitPrice: 28.0,
          taxPct: 5,
          lineTotal: 28.0,
          rxRequired: true,
          returnedQty: 0,
        },
      ],
      subtotal: 136.0,
      discountPct: 0,
      discountAmount: 0,
      taxAmount: 6.8,
      totalAmount: 142.8,
      paymentMethod: 'Card',
      paymentRef: 'AUTH-994102',
      paymentStatus: 'Settled',
      rxStatus: 'Approved',
      prescriptionId: 'rx-0911',
      rxNumber: 'RX-2026-0911',
      cashierId: 'usr-priya',
      cashierName: 'Priya Nair',
      createdAt: '2026-12-02T10:40:00Z',
      completedAt: '2026-12-02T10:42:00Z',
    },
    {
      id: 'sale-1083',
      tenantId,
      storeId,
      invoiceNumber: 'INV-2026-1083',
      idempotencyKey: 'txn-seed-1083',
      status: 'Completed',
      lines: [
        {
          productId: 'prod-pcm-500',
          sku: 'SKU-PCM-500',
          productName: 'Paracetamol 500mg Tabs',
          batchId: 'bat-1102p',
          batchNumber: 'B-1102P',
          expiryDate: '2027-11-20',
          qty: 8,
          unitPrice: 4.5,
          taxPct: 5,
          lineTotal: 36.0,
          rxRequired: false,
          returnedQty: 0,
        },
      ],
      subtotal: 36.67,
      discountPct: 0,
      discountAmount: 0,
      taxAmount: 1.83,
      totalAmount: 38.5,
      paymentMethod: 'Cash',
      paymentStatus: 'Settled',
      rxStatus: 'Not Required',
      cashierId: 'usr-priya',
      cashierName: 'Priya Nair',
      createdAt: '2026-12-02T10:30:00Z',
      completedAt: '2026-12-02T10:31:00Z',
    },
    {
      id: 'sale-1082',
      tenantId,
      storeId,
      invoiceNumber: 'INV-2026-1082',
      idempotencyKey: 'txn-seed-1082',
      status: 'Pending Rx',
      lines: [
        {
          productId: 'prod-amx-500',
          sku: 'SKU-AMX-500',
          productName: 'Amoxicillin 500mg Caps',
          batchId: 'bat-4821a',
          batchNumber: 'B-4821A',
          expiryDate: '2026-12-16',
          qty: 2,
          unitPrice: 18.0,
          taxPct: 5,
          lineTotal: 36.0,
          rxRequired: true,
          returnedQty: 0,
        },
        {
          productId: 'prod-azm-250',
          sku: 'SKU-AZM-250',
          productName: 'Azithromycin 250mg',
          batchId: 'bat-3109f',
          batchNumber: 'B-3109F',
          expiryDate: '2026-12-28',
          qty: 2,
          unitPrice: 21.5,
          taxPct: 5,
          lineTotal: 43.0,
          rxRequired: true,
          returnedQty: 0,
        },
      ],
      subtotal: 81.9,
      discountPct: 0,
      discountAmount: 0,
      taxAmount: 4.1,
      totalAmount: 86.0,
      paymentMethod: 'UPI',
      paymentRef: 'UPI-772190',
      paymentStatus: 'Pending',
      rxStatus: 'Pending',
      prescriptionId: 'rx-0912',
      rxNumber: 'RX-2026-0912',
      cashierId: 'usr-priya',
      cashierName: 'Priya Nair',
      createdAt: '2026-12-02T10:18:00Z',
    },
    {
      id: 'sale-1081',
      tenantId,
      storeId,
      invoiceNumber: 'INV-2026-1081',
      idempotencyKey: 'txn-seed-1081',
      status: 'Completed',
      lines: [
        {
          productId: 'prod-cet-010',
          sku: 'SKU-CET-010',
          productName: 'Cetirizine 10mg',
          batchId: 'bat-3309c',
          batchNumber: 'B-3309C',
          expiryDate: '2028-02-18',
          qty: 5,
          unitPrice: 6.2,
          taxPct: 5,
          lineTotal: 31.0,
          rxRequired: false,
          returnedQty: 0,
        },
      ],
      subtotal: 4486.76,
      discountPct: 0,
      discountAmount: 0,
      taxAmount: 224.34,
      totalAmount: 4711.1,
      paymentMethod: 'Card',
      paymentRef: 'BATCH-SETTLE-DEC02',
      paymentStatus: 'Settled',
      rxStatus: 'Not Required',
      cashierId: 'usr-priya',
      cashierName: 'Priya Nair',
      createdAt: '2026-12-02T09:05:00Z',
      completedAt: '2026-12-02T09:06:00Z',
    },
    {
      id: 'sale-1079',
      tenantId,
      storeId,
      invoiceNumber: 'INV-2026-1079',
      idempotencyKey: 'txn-seed-1079',
      status: 'Completed',
      lines: [
        {
          productId: 'prod-pcm-500',
          sku: 'SKU-PCM-500',
          productName: 'Paracetamol 500mg Tabs',
          batchId: 'bat-1102p',
          batchNumber: 'B-1102P',
          expiryDate: '2027-11-20',
          qty: 10,
          unitPrice: 4.5,
          taxPct: 5,
          lineTotal: 45.0,
          rxRequired: false,
          returnedQty: 0,
        },
      ],
      subtotal: 5057.62,
      discountPct: 0,
      discountAmount: 0,
      taxAmount: 252.88,
      totalAmount: 5310.5,
      paymentMethod: 'Card',
      paymentRef: 'BATCH-SETTLE-DEC01',
      paymentStatus: 'Settled',
      rxStatus: 'Not Required',
      cashierId: 'usr-priya',
      cashierName: 'Priya Nair',
      createdAt: '2026-12-01T17:45:00Z',
      completedAt: '2026-12-01T17:46:00Z',
    },
  ];

  const prescriptions: PrescriptionRecord[] = [
    {
      id: 'rx-0912',
      tenantId,
      storeId,
      rxNumber: 'RX-2026-0912',
      saleId: 'sale-1082',
      invoiceNumber: 'INV-2026-1082',
      prescriberName: 'Dr. A. Deshmukh',
      prescriberReg: 'Reg #44810',
      patientRef: 'PT-88412 (Walk-in)',
      attachmentName: 'rx_scan_20261202_1018.pdf',
      flaggedItems: ['Amoxicillin 500mg Caps (2 strips)', 'Azithromycin 250mg (2 packs)'],
      status: 'Pending',
      reviewNote: 'Dosage and duration match prescription.',
      createdAt: '2026-12-02T10:18:00Z',
    },
    {
      id: 'rx-0913',
      tenantId,
      storeId,
      rxNumber: 'RX-2026-0913',
      saleId: 'sale-pending-01',
      invoiceNumber: 'INV-2026-1080',
      prescriberName: 'Dr. S. Kapoor',
      prescriberReg: 'Reg #51209',
      patientRef: 'PT-88390',
      attachmentName: 'rx_scan_20261202_0950.pdf',
      flaggedItems: ['Insulin Glargine 100 IU (2 pens)'],
      status: 'Pending',
      createdAt: '2026-12-02T09:50:00Z',
    },
    {
      id: 'rx-0911',
      tenantId,
      storeId,
      rxNumber: 'RX-2026-0911',
      saleId: 'sale-1084',
      invoiceNumber: 'INV-2026-1084',
      prescriberName: 'Dr. R. Subramanian',
      prescriberReg: 'Reg #39104',
      patientRef: 'PT-88211',
      attachmentName: 'rx_scan_20261202_1040.pdf',
      flaggedItems: ['Atorvastatin 20mg Tabs (3 strips)', 'Amoxicillin 500mg Caps (2 strips)'],
      status: 'Approved',
      reviewerId: 'usr-meera',
      reviewerName: 'Dr. Meera Deshpande',
      reviewNote: 'Verified prescriber signature and 30-day lipid refill interval.',
      reviewedAt: '2026-12-02T10:41:00Z',
      createdAt: '2026-12-02T10:40:00Z',
    },
  ];

  const auditEvents: AuditEvent[] = [
    {
      id: 'aud-104',
      tenantId,
      storeId,
      timestamp: '2026-12-02T10:42:00Z',
      actorId: 'usr-priya',
      actorName: 'Priya Nair',
      actorRole: 'CASHIER',
      action: 'sale_completed',
      objectType: 'Sale',
      objectRef: 'INV-2026-1084',
      afterSummary: 'Total $142.80 · Card · Stock deducted',
      outcome: 'Success',
      correlationId: 'corr-1084',
    },
    {
      id: 'aud-103',
      tenantId,
      storeId,
      timestamp: '2026-12-02T10:41:00Z',
      actorId: 'usr-meera',
      actorName: 'Dr. Meera Deshpande',
      actorRole: 'PHARMACIST',
      action: 'prescription_review_completed',
      objectType: 'PrescriptionRecord',
      objectRef: 'RX-2026-0911',
      reason: 'Verified prescriber signature and dosage',
      beforeSummary: 'Pending',
      afterSummary: 'Approved',
      outcome: 'Success',
      correlationId: 'corr-0911',
    },
    {
      id: 'aud-102',
      tenantId,
      storeId,
      timestamp: '2026-12-02T09:15:00Z',
      actorId: 'usr-rohan',
      actorName: 'Rohan Kulkarni',
      actorRole: 'OWNER',
      action: 'batch_expired_flagged',
      objectType: 'Batch',
      objectRef: 'B-9042C',
      reason: 'Expiry date 2026-11-30 passed; sale blocked by FEFO policy',
      beforeSummary: 'Available',
      afterSummary: 'Expired',
      outcome: 'Success',
      correlationId: 'corr-9042',
    },
    {
      id: 'aud-101',
      tenantId,
      storeId,
      timestamp: '2026-11-28T14:15:00Z',
      actorId: 'usr-vikram',
      actorName: 'Vikram Joshi',
      actorRole: 'INVENTORY',
      action: 'goods_receipt_committed',
      objectType: 'GoodsReceipt',
      objectRef: 'GRN-2026-0309',
      afterSummary: '+140 strips B-5190C received',
      outcome: 'Success',
      correlationId: 'corr-0309',
    },
  ];

  return {
    tenants: [
      {
        id: tenantId,
        name: 'Central Pharmacy Group',
        cityId: ALLOWED_LAUNCH_CITY_ID,
        cityName: ALLOWED_LAUNCH_CITY_NAME,
        status: 'Active',
      },
    ],
    stores: [
      {
        id: storeId,
        tenantId,
        name: 'Central Pharmacy',
        code: 'CTR-01',
        address: '214 Congress Ave, Austin, TX 78701',
        phone: '+1 (512) 555-0110',
        gstin: 'TX-PH-294810',
        currency: 'USD',
        taxRatePct: 5,
        maxCashierDiscountPct: 5,
        expiryWarningDays: 30,
        sessionTimeoutMinutes: 15,
        invoicePrefix: 'INV-2026',
        status: 'Active',
      },
      {
        id: store2Id,
        tenantId,
        name: 'North Burnet Branch',
        code: 'NBR-02',
        address: '4810 Burnet Rd, Austin, TX 78756',
        phone: '+1 (512) 555-0199',
        gstin: 'TX-PH-294811',
        currency: 'USD',
        taxRatePct: 5,
        maxCashierDiscountPct: 5,
        expiryWarningDays: 30,
        sessionTimeoutMinutes: 15,
        invoicePrefix: 'INV-2026',
        status: 'Active',
      },
    ],
    users,
    credentials,
    products,
    batches,
    stockMovements,
    suppliers,
    purchaseOrders,
    goodsReceipts,
    sales,
    prescriptions,
    returns: [],
    auditEvents,
    outboxEvents: [],
    counters: {
      invoiceSeq: 1085,
      poSeq: 419,
      grnSeq: 315,
      rxSeq: 914,
      retSeq: 192,
    },
  };
}

class PharmacyStoreRepository {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): DatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && parsed.tenants && parsed.products) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed if corrupted
    }
    const seeded = createInitialState();
    this.persist(seeded);
    return seeded;
  }

  private persist(nextState: DatabaseState = this.state): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_FILE);
  }

  public getTenant(tenantId: string): Tenant | undefined {
    return this.state.tenants.find((t) => t.id === tenantId);
  }

  public getStoresForUser(tenantId: string, storeIds: string[]): StoreBranch[] {
    return this.state.stores.filter(
      (s) => s.tenantId === tenantId && storeIds.includes(s.id) && s.status === 'Active'
    );
  }

  public getStore(tenantId: string, storeId: string): StoreBranch | undefined {
    return this.state.stores.find((s) => s.tenantId === tenantId && s.id === storeId);
  }

  public findUserByEmail(email: string): StaffMember | undefined {
    const clean = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === clean);
  }

  public findUserById(userId: string): StaffMember | undefined {
    return this.state.users.find((u) => u.id === userId);
  }

  public findUserByRole(tenantId: string, role: StaffRole): StaffMember | undefined {
    return this.state.users.find(
      (u) => u.tenantId === tenantId && u.role === role && u.status === 'Active'
    );
  }

  public verifyUserPassword(userId: string, password: string): boolean {
    const cred = this.state.credentials.find((c) => c.userId === userId);
    if (!cred) return false;
    return verifyPassword(password, cred.salt, cred.hash);
  }

  public setUserPassword(userId: string, newPassword: string): void {
    const { salt, hash } = hashPassword(newPassword);
    const existing = this.state.credentials.find((c) => c.userId === userId);
    if (existing) {
      existing.salt = salt;
      existing.hash = hash;
    } else {
      this.state.credentials.push({ userId, salt, hash });
    }
    this.persist();
  }

  public recordLoginTimestamp(userId: string): void {
    const user = this.state.users.find((u) => u.id === userId);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      this.persist();
    }
  }

  public appendAudit(
    ctx: TenantContext,
    entry: Omit<AuditEvent, 'id' | 'tenantId' | 'storeId' | 'timestamp' | 'actorId' | 'actorName' | 'actorRole' | 'correlationId'>
  ): AuditEvent {
    const event: AuditEvent = {
      id: `aud-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      tenantId: ctx.tenantId,
      storeId: ctx.storeId,
      timestamp: new Date().toISOString(),
      actorId: ctx.userId,
      actorName: ctx.userName,
      actorRole: ctx.role,
      correlationId: ctx.correlationId,
      ...entry,
    };
    this.state.auditEvents.unshift(event);
    this.persist();
    return event;
  }

  private enqueueOutbox(tenantId: string, storeId: string, eventType: string, entityId: string): void {
    const evt: OutboxEvent = {
      eventId: `evt-${crypto.randomUUID()}`,
      eventType,
      occurredAt: new Date().toISOString(),
      tenantId,
      storeId,
      entityId,
      schemaVersion: 1,
      status: 'Published',
    };
    this.state.outboxEvents.unshift(evt);
    if (this.state.outboxEvents.length > 200) {
      this.state.outboxEvents.length = 200;
    }
  }

  public getDashboardOverview(ctx: TenantContext): DashboardOverview {
    const store = this.getStore(ctx.tenantId, ctx.storeId);
    const warningDays = store?.expiryWarningDays ?? 30;
    const refNow = new Date('2026-12-02T12:00:00Z').getTime();

    const storeSales = this.state.sales.filter(
      (s) => s.tenantId === ctx.tenantId && s.storeId === ctx.storeId
    );
    const completedSales = storeSales.filter((s) => s.status === 'Completed');
    const dec02Sales = completedSales.filter((s) => (s.completedAt || s.createdAt).startsWith('2026-12-02') || new Date(s.completedAt || s.createdAt).toDateString() === new Date().toDateString());
    const reconciledSalesTotal = dec02Sales.reduce((acc, s) => acc + s.totalAmount, 0);

    const pendingRxCount = this.state.prescriptions.filter(
      (r) => r.tenantId === ctx.tenantId && r.storeId === ctx.storeId && r.status === 'Pending'
    ).length;

    const storeBatches = this.state.batches.filter(
      (b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId
    );
    const products = this.state.products.filter((p) => p.tenantId === ctx.tenantId && p.active);

    const exceptions: DashboardException[] = [];
    let nearExpiryLotsCount = 0;
    let nearExpiryExposureValue = 0;
    let expiredBlockedCount = 0;

    for (const batch of storeBatches) {
      if (batch.qtyOnHand <= 0 && batch.status === 'Depleted') continue;
      const prod = products.find((p) => p.id === batch.productId);
      if (!prod) continue;
      const expMs = new Date(batch.expiryDate + 'T00:00:00Z').getTime();
      const daysLeft = Math.ceil((expMs - refNow) / (1000 * 60 * 60 * 24));

      if (batch.status === 'Expired' || daysLeft <= 0) {
        if (batch.status !== 'Blocked') {
          expiredBlockedCount++;
          nearExpiryLotsCount++;
          nearExpiryExposureValue += batch.qtyOnHand * prod.purchaseCost;
          exceptions.push({
            id: `exp-${batch.id}`,
            category: 'expiry',
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            batchId: batch.id,
            batchNumber: batch.batchNumber,
            expiryDate: batch.expiryDate,
            onHandLabel: `${batch.qtyOnHand} units`,
            statusLabel: 'Expired',
            severity: 'error',
            actionType: 'Quarantine',
          });
        }
      } else if (daysLeft <= warningDays && batch.status === 'Available') {
        nearExpiryLotsCount++;
        nearExpiryExposureValue += batch.qtyOnHand * prod.purchaseCost;
        exceptions.push({
          id: `exp-${batch.id}`,
          category: 'expiry',
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          onHandLabel: `${batch.qtyOnHand} units`,
          statusLabel: `${daysLeft}d Expiry`,
          severity: 'warning',
          actionType: daysLeft <= 15 ? 'Return' : 'Inspect',
        });
      }
    }

    let lowStockSkusCount = 0;
    for (const prod of products) {
      if (prod.reorderThreshold <= 0) continue;
      const availableBatches = storeBatches.filter(
        (b) => b.productId === prod.id && b.status === 'Available' && b.qtyOnHand > 0
      );
      const totalOnHand = availableBatches.reduce((sum, b) => sum + b.qtyOnHand, 0);
      if (totalOnHand <= prod.reorderThreshold) {
        lowStockSkusCount++;
        const firstBatch = availableBatches.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0];
        exceptions.push({
          id: `low-${prod.id}`,
          category: 'low-stock',
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          batchId: firstBatch?.id,
          batchNumber: firstBatch?.batchNumber || 'No active lot',
          expiryDate: firstBatch?.expiryDate,
          onHandLabel: `${totalOnHand} / ${prod.reorderThreshold} min`,
          statusLabel: 'Low Stock',
          severity: 'warning',
          actionType: 'Create PO',
        });
      }
    }

    const pos = this.state.purchaseOrders.filter(
      (po) => po.tenantId === ctx.tenantId && po.storeId === ctx.storeId
    );
    const draftPoCount = pos.filter((p) => p.status === 'Draft' || p.status === 'Pending Approval').length;
    const pendingApprovalPo = pos.find((p) => p.status === 'Pending Approval') || null;

    const recentBills = [...storeSales]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    return {
      reconciledSalesTotal: Number(reconciledSalesTotal.toFixed(2)),
      reconciledSalesCount: completedSales.length,
      pendingRxCount,
      nearExpiryLotsCount,
      nearExpiryExposureValue: Number(nearExpiryExposureValue.toFixed(2)),
      expiredBlockedCount,
      lowStockSkusCount,
      draftPoCount,
      exceptions,
      recentBills,
      pendingApprovalPo,
    };
  }

  public listProductsWithStock(ctx: TenantContext): Array<Product & { totalStock: number; batchCount: number; earliestExpiry?: string; isLowStock: boolean }> {
    const products = this.state.products.filter((p) => p.tenantId === ctx.tenantId);
    const batches = this.state.batches.filter(
      (b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId
    );
    return products.map((p) => {
      const pBatches = batches.filter((b) => b.productId === p.id && b.qtyOnHand > 0);
      const sellable = pBatches
        .filter((b) => b.status === 'Available')
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      const totalStock = sellable.reduce((s, b) => s + b.qtyOnHand, 0);
      return {
        ...p,
        totalStock,
        batchCount: pBatches.length,
        earliestExpiry: sellable[0]?.expiryDate,
        isLowStock: p.active && p.reorderThreshold > 0 && totalStock <= p.reorderThreshold,
      };
    });
  }

  public getProductDetail(ctx: TenantContext, productId: string) {
    const product = this.state.products.find(
      (p) => p.tenantId === ctx.tenantId && p.id === productId
    );
    if (!product) return null;
    const batches = this.state.batches
      .filter((b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId && b.productId === productId)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    const movements = this.state.stockMovements
      .filter((m) => m.tenantId === ctx.tenantId && m.storeId === ctx.storeId && m.productId === productId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { product, batches, movements };
  }

  public createProduct(
    ctx: TenantContext,
    input: Omit<Product, 'id' | 'tenantId' | 'createdAt'>
  ): { product?: Product; error?: string } {
    if (!input.name?.trim() || !input.sku?.trim() || !input.genericName?.trim()) {
      return { error: 'Product name, generic name, and SKU are required.' };
    }
    if (input.sellingPrice < 0 || input.purchaseCost < 0 || input.taxPct < 0) {
      return { error: 'Negative price, cost, or tax values are rejected.' };
    }
    const dupSku = this.state.products.find(
      (p) => p.tenantId === ctx.tenantId && p.sku.toLowerCase() === input.sku.trim().toLowerCase()
    );
    if (dupSku) {
      return { error: `Duplicate SKU "${input.sku}" already exists (${dupSku.name}).` };
    }
    if (input.barcode?.trim()) {
      const dupBarcode = this.state.products.find(
        (p) => p.tenantId === ctx.tenantId && p.barcode === input.barcode.trim()
      );
      if (dupBarcode) {
        return { error: `Duplicate barcode "${input.barcode}" is assigned to ${dupBarcode.name}.` };
      }
    }
    const product: Product = {
      ...input,
      id: `prod-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: ctx.tenantId,
      sku: input.sku.trim().toUpperCase(),
      barcode: input.barcode.trim(),
      name: input.name.trim(),
      genericName: input.genericName.trim(),
      createdAt: new Date().toISOString(),
    };
    this.state.products.unshift(product);
    this.appendAudit(ctx, {
      action: 'catalogue_product_created',
      objectType: 'Product',
      objectRef: product.sku,
      afterSummary: `${product.name} · $${product.sellingPrice.toFixed(2)}`,
      outcome: 'Success',
    });
    this.persist();
    return { product };
  }

  public updateProduct(
    ctx: TenantContext,
    productId: string,
    patch: Partial<Product>
  ): { product?: Product; error?: string } {
    const product = this.state.products.find(
      (p) => p.tenantId === ctx.tenantId && p.id === productId
    );
    if (!product) return { error: 'Product not found.' };
    if ((patch.sellingPrice !== undefined && patch.sellingPrice < 0) || (patch.purchaseCost !== undefined && patch.purchaseCost < 0)) {
      return { error: 'Prices cannot be negative.' };
    }
    const before = `${product.name} | $${product.sellingPrice} | active=${product.active}`;
    Object.assign(product, {
      name: patch.name?.trim() ?? product.name,
      genericName: patch.genericName?.trim() ?? product.genericName,
      strength: patch.strength ?? product.strength,
      dosageForm: patch.dosageForm ?? product.dosageForm,
      packUnit: patch.packUnit ?? product.packUnit,
      category: patch.category ?? product.category,
      rxRequired: patch.rxRequired ?? product.rxRequired,
      purchaseCost: patch.purchaseCost ?? product.purchaseCost,
      sellingPrice: patch.sellingPrice ?? product.sellingPrice,
      taxPct: patch.taxPct ?? product.taxPct,
      reorderThreshold: patch.reorderThreshold ?? product.reorderThreshold,
      active: patch.active ?? product.active,
    });
    this.appendAudit(ctx, {
      action: 'catalogue_product_updated',
      objectType: 'Product',
      objectRef: product.sku,
      beforeSummary: before,
      afterSummary: `${product.name} | $${product.sellingPrice} | active=${product.active}`,
      outcome: 'Success',
    });
    this.persist();
    return { product };
  }

  public adjustBatchStock(
    ctx: TenantContext,
    batchId: string,
    delta: number,
    reason: string
  ): { batch?: Batch; error?: string } {
    if (!reason?.trim()) return { error: 'Adjustment reason is required for audit compliance.' };
    const batch = this.state.batches.find(
      (b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId && b.id === batchId
    );
    if (!batch) return { error: 'Batch not found in active store.' };
    const beforeQty = batch.qtyOnHand;
    const afterQty = beforeQty + delta;
    if (afterQty < 0) return { error: 'Stock cannot go negative under store policy.' };
    batch.qtyOnHand = afterQty;
    if (afterQty === 0 && batch.status === 'Available') {
      batch.status = 'Depleted';
    } else if (afterQty > 0 && batch.status === 'Depleted') {
      batch.status = 'Available';
    }
    this.state.stockMovements.unshift({
      id: `mov-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      tenantId: ctx.tenantId,
      storeId: ctx.storeId,
      productId: batch.productId,
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      type: 'Stock Adjustment',
      sourceRef: `ADJ-${Date.now().toString().slice(-6)}`,
      delta,
      beforeQty,
      afterQty,
      reason: reason.trim(),
      actorId: ctx.userId,
      actorName: ctx.userName,
      createdAt: new Date().toISOString(),
    });
    this.appendAudit(ctx, {
      action: 'stock_adjustment_posted',
      objectType: 'Batch',
      objectRef: batch.batchNumber,
      reason: reason.trim(),
      beforeSummary: `${beforeQty} units`,
      afterSummary: `${afterQty} units`,
      outcome: 'Success',
    });
    this.persist();
    return { batch };
  }

  public setBatchStatus(
    ctx: TenantContext,
    batchId: string,
    status: 'Available' | 'Blocked',
    reason: string
  ): { batch?: Batch; error?: string } {
    if (!reason?.trim()) return { error: 'Reason is required when blocking or unblocking a batch.' };
    const batch = this.state.batches.find(
      (b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId && b.id === batchId
    );
    if (!batch) return { error: 'Batch not found.' };
    const prev = batch.status;
    if (status === 'Available' && new Date(batch.expiryDate + 'T00:00:00Z') < new Date('2026-12-01T00:00:00Z')) {
      return { error: 'Expired batch cannot be restored to Available saleable status.' };
    }
    batch.status = status;
    batch.blockReason = status === 'Blocked' ? reason.trim() : undefined;
    this.appendAudit(ctx, {
      action: status === 'Blocked' ? 'batch_blocked' : 'batch_unblocked',
      objectType: 'Batch',
      objectRef: batch.batchNumber,
      reason: reason.trim(),
      beforeSummary: prev,
      afterSummary: status,
      outcome: 'Success',
    });
    this.persist();
    return { batch };
  }

  public getEligibleBatchesForProduct(ctx: TenantContext, productId: string): Batch[] {
    return this.state.batches
      .filter(
        (b) =>
          b.tenantId === ctx.tenantId &&
          b.storeId === ctx.storeId &&
          b.productId === productId &&
          b.status === 'Available' &&
          b.qtyOnHand > 0
      )
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }

  public listSuppliers(ctx: TenantContext): Supplier[] {
    return this.state.suppliers.filter((s) => s.tenantId === ctx.tenantId);
  }

  public createSupplier(
    ctx: TenantContext,
    input: Omit<Supplier, 'id' | 'tenantId'>
  ): { supplier?: Supplier; error?: string } {
    if (!input.name?.trim() || !input.licenseGstin?.trim()) {
      return { error: 'Supplier name and License / GSTIN are required.' };
    }
    const dup = this.state.suppliers.find(
      (s) => s.tenantId === ctx.tenantId && s.licenseGstin.toLowerCase() === input.licenseGstin.trim().toLowerCase()
    );
    if (dup) {
      return { error: `Duplicate supplier license/GSTIN (${dup.name}).` };
    }
    const supplier: Supplier = {
      ...input,
      id: `sup-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: ctx.tenantId,
      name: input.name.trim(),
      licenseGstin: input.licenseGstin.trim(),
      status: 'Active',
    };
    this.state.suppliers.unshift(supplier);
    this.appendAudit(ctx, {
      action: 'supplier_created',
      objectType: 'Supplier',
      objectRef: supplier.licenseGstin,
      afterSummary: supplier.name,
      outcome: 'Success',
    });
    this.persist();
    return { supplier };
  }

  public toggleSupplierStatus(ctx: TenantContext, supplierId: string): { supplier?: Supplier; error?: string } {
    const sup = this.state.suppliers.find((s) => s.tenantId === ctx.tenantId && s.id === supplierId);
    if (!sup) return { error: 'Supplier not found.' };
    const prev = sup.status;
    sup.status = sup.status === 'Active' ? 'Inactive' : 'Active';
    this.appendAudit(ctx, {
      action: 'supplier_status_updated',
      objectType: 'Supplier',
      objectRef: sup.licenseGstin,
      beforeSummary: prev,
      afterSummary: sup.status,
      outcome: 'Success',
    });
    this.persist();
    return { supplier: sup };
  }

  public listPurchaseOrders(ctx: TenantContext): PurchaseOrder[] {
    return this.state.purchaseOrders
      .filter((p) => p.tenantId === ctx.tenantId && p.storeId === ctx.storeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getPurchaseOrder(ctx: TenantContext, poId: string): PurchaseOrder | undefined {
    return this.state.purchaseOrders.find(
      (p) => p.tenantId === ctx.tenantId && p.storeId === ctx.storeId && p.id === poId
    );
  }

  public createPurchaseOrder(
    ctx: TenantContext,
    input: { supplierId: string; lines: Array<{ productId: string; orderedQty: number }>; submitForApproval?: boolean }
  ): { po?: PurchaseOrder; error?: string } {
    const supplier = this.state.suppliers.find(
      (s) => s.tenantId === ctx.tenantId && s.id === input.supplierId && s.status === 'Active'
    );
    if (!supplier) return { error: 'Select an active supplier.' };
    if (!input.lines?.length) return { error: 'Add at least one line item.' };

    const poLines = [];
    let totalAmount = 0;
    for (const l of input.lines) {
      if (l.orderedQty <= 0) return { error: 'Ordered quantities must be positive.' };
      const prod = this.state.products.find((p) => p.tenantId === ctx.tenantId && p.id === l.productId);
      if (!prod) return { error: 'Product not found.' };
      poLines.push({
        productId: prod.id,
        sku: prod.sku,
        productName: prod.name,
        orderedQty: l.orderedQty,
        receivedQty: 0,
        unitCost: prod.purchaseCost,
      });
      totalAmount += l.orderedQty * prod.purchaseCost;
    }

    const seq = this.state.counters.poSeq++;
    const po: PurchaseOrder = {
      id: `po-${seq}`,
      tenantId: ctx.tenantId,
      storeId: ctx.storeId,
      poNumber: `PO-2026-0${seq}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      status: input.submitForApproval ? 'Pending Approval' : 'Draft',
      lines: poLines,
      totalAmount: Number(totalAmount.toFixed(2)),
      createdBy: ctx.userName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.state.purchaseOrders.unshift(po);
    this.appendAudit(ctx, {
      action: 'purchase_order_created',
      objectType: 'PurchaseOrder',
      objectRef: po.poNumber,
      afterSummary: `${po.supplierName} · ${po.lines.length} lines · $${po.totalAmount.toFixed(2)}`,
      outcome: 'Success',
    });
    this.persist();
    return { po };
  }

  public updatePurchaseOrderStatus(
    ctx: TenantContext,
    poId: string,
    nextStatus: 'Pending Approval' | 'Approved' | 'Cancelled'
  ): { po?: PurchaseOrder; error?: string } {
    const po = this.getPurchaseOrder(ctx, poId);
    if (!po) return { error: 'Purchase Order not found.' };
    if (po.status === 'Received' || po.status === 'Cancelled') {
      return { error: `Cannot transition PO from ${po.status}.` };
    }
    const prev = po.status;
    po.status = nextStatus;
    if (nextStatus === 'Approved') {
      po.approvedBy = ctx.userName;
    }
    po.updatedAt = new Date().toISOString();
    this.appendAudit(ctx, {
      action: nextStatus === 'Approved' ? 'purchase_order_approved' : 'purchase_order_status_changed',
      objectType: 'PurchaseOrder',
      objectRef: po.poNumber,
      beforeSummary: prev,
      afterSummary: nextStatus,
      outcome: 'Success',
    });
    this.persist();
    return { po };
  }

  public commitGoodsReceipt(
    ctx: TenantContext,
    input: {
      poId: string;
      idempotencyKey: string;
      lines: Array<{ productId: string; acceptedQty: number; batchNumber: string; expiryDate: string }>;
    }
  ): { grn?: GoodsReceipt; deduplicated?: boolean; error?: string } {
    if (!input.idempotencyKey?.trim()) return { error: 'Idempotency key is required.' };
    const existing = this.state.goodsReceipts.find(
      (g) =>
        g.tenantId === ctx.tenantId &&
        g.storeId === ctx.storeId &&
        g.idempotencyKey === input.idempotencyKey
    );
    if (existing) {
      return { grn: existing, deduplicated: true };
    }

    const po = this.getPurchaseOrder(ctx, input.poId);
    if (!po) return { error: 'Purchase order not found.' };
    if (po.status === 'Cancelled' || po.status === 'Received') {
      return { error: `PO ${po.poNumber} is already ${po.status}.` };
    }

    const grnLines: GoodsReceipt['lines'] = [];
    let totalUnits = 0;
    let totalCost = 0;

    for (const reqLine of input.lines) {
      if (reqLine.acceptedQty < 0) return { error: 'Negative accepted quantities are rejected.' };
      if (reqLine.acceptedQty === 0) continue;
      if (!reqLine.batchNumber?.trim() || !reqLine.expiryDate?.trim()) {
        return { error: 'Batch number and expiry date are mandatory for all received lines.' };
      }
      const poLine = po.lines.find((l) => l.productId === reqLine.productId);
      if (!poLine) return { error: 'Received item does not match PO line.' };
      const remaining = poLine.orderedQty - poLine.receivedQty;
      if (reqLine.acceptedQty > remaining) {
        return { error: `Accepted qty (${reqLine.acceptedQty}) exceeds remaining PO qty (${remaining}) for ${poLine.productName}.` };
      }
      grnLines.push({
        productId: poLine.productId,
        productName: poLine.productName,
        orderedQty: poLine.orderedQty,
        acceptedQty: reqLine.acceptedQty,
        batchNumber: reqLine.batchNumber.trim().toUpperCase(),
        expiryDate: reqLine.expiryDate.trim(),
        unitCost: poLine.unitCost,
      });
      totalUnits += reqLine.acceptedQty;
      totalCost += reqLine.acceptedQty * poLine.unitCost;
    }

    if (grnLines.length === 0) {
      return { error: 'Enter accepted quantity > 0 for at least one line item.' };
    }

    const seq = this.state.counters.grnSeq++;
    const grnNumber = `GRN-2026-0${seq}`;
    const now = new Date().toISOString();

    for (const line of grnLines) {
      const poLine = po.lines.find((l) => l.productId === line.productId)!;
      poLine.receivedQty += line.acceptedQty;

      let batch = this.state.batches.find(
        (b) =>
          b.tenantId === ctx.tenantId &&
          b.storeId === ctx.storeId &&
          b.productId === line.productId &&
          b.batchNumber === line.batchNumber
      );
      const beforeQty = batch?.qtyOnHand ?? 0;
      if (batch) {
        batch.qtyOnHand += line.acceptedQty;
        if (batch.status === 'Depleted') batch.status = 'Available';
      } else {
        batch = {
          id: `bat-${crypto.randomBytes(4).toString('hex')}`,
          tenantId: ctx.tenantId,
          storeId: ctx.storeId,
          productId: line.productId,
          batchNumber: line.batchNumber,
          expiryDate: line.expiryDate,
          supplierId: po.supplierId,
          supplierName: po.supplierName,
          location: 'Receiving Bay A',
          qtyOnHand: line.acceptedQty,
          status: 'Available',
          grnRef: grnNumber,
          receivedAt: now,
        };
        this.state.batches.push(batch);
      }

      this.state.stockMovements.unshift({
        id: `mov-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        tenantId: ctx.tenantId,
        storeId: ctx.storeId,
        productId: line.productId,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        type: 'Goods Receipt',
        sourceRef: grnNumber,
        delta: line.acceptedQty,
        beforeQty,
        afterQty: batch.qtyOnHand,
        actorId: ctx.userId,
        actorName: ctx.userName,
        createdAt: now,
      });
    }

    const allReceived = po.lines.every((l) => l.receivedQty >= l.orderedQty);
    po.status = allReceived ? 'Received' : 'Partial Receipt';
    po.updatedAt = now;

    const grn: GoodsReceipt = {
      id: `grn-${seq}`,
      tenantId: ctx.tenantId,
      storeId: ctx.storeId,
      grnNumber,
      poId: po.id,
      poNumber: po.poNumber,
      supplierId: po.supplierId,
      supplierName: po.supplierName,
      idempotencyKey: input.idempotencyKey,
      lines: grnLines,
      totalUnits,
      totalCost: Number(totalCost.toFixed(2)),
      confirmedBy: ctx.userName,
      confirmedAt: now,
    };
    this.state.goodsReceipts.unshift(grn);
    this.enqueueOutbox(ctx.tenantId, ctx.storeId, 'GoodsReceiptConfirmed', grn.id);
    this.appendAudit(ctx, {
      action: 'goods_receipt_committed',
      objectType: 'GoodsReceipt',
      objectRef: grnNumber,
      afterSummary: `${po.poNumber} · +${totalUnits} units · PO status: ${po.status}`,
      outcome: 'Success',
    });
    this.persist();
    return { grn };
  }

  public listGoodsReceipts(ctx: TenantContext): GoodsReceipt[] {
    return this.state.goodsReceipts
      .filter((g) => g.tenantId === ctx.tenantId && g.storeId === ctx.storeId)
      .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));
  }

  public listSales(ctx: TenantContext): Sale[] {
    return this.state.sales
      .filter((s) => s.tenantId === ctx.tenantId && s.storeId === ctx.storeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public createSale(
    ctx: TenantContext,
    input: {
      idempotencyKey: string;
      lines: Array<{ productId: string; batchId?: string; qty: number }>;
      discountPct?: number;
      paymentMethod: PaymentMethod;
      paymentRef?: string;
      holdAsDraft?: boolean;
      prescription?: {
        prescriberName: string;
        prescriberReg: string;
        patientRef?: string;
        attachmentName?: string;
        approveInline?: boolean;
        reviewNote?: string;
      };
    },
    canOverrideDiscount: boolean,
    canApproveRx: boolean
  ): { sale?: Sale; deduplicated?: boolean; error?: string } {
    if (!input.idempotencyKey?.trim()) {
      return { error: 'Transaction idempotency key is required.' };
    }
    const existing = this.state.sales.find(
      (s) =>
        s.tenantId === ctx.tenantId &&
        s.storeId === ctx.storeId &&
        s.idempotencyKey === input.idempotencyKey
    );
    if (existing) {
      return { sale: existing, deduplicated: true };
    }

    const store = this.getStore(ctx.tenantId, ctx.storeId);
    const maxCashierDiscount = store?.maxCashierDiscountPct ?? 5;
    const discountPct = Number(input.discountPct ?? 0);
    if (discountPct < 0 || discountPct > 50) {
      return { error: 'Discount percentage must be between 0% and 50%.' };
    }
    if (discountPct > maxCashierDiscount && !canOverrideDiscount) {
      return { error: `Discount ${discountPct}% exceeds cashier policy maximum (${maxCashierDiscount}%).` };
    }

    if (!input.lines?.length) {
      return { error: 'Add at least one medicine to the bill.' };
    }

    const saleLines: SaleLine[] = [];
    let subtotal = 0;
    let anyRxRequired = false;

    for (const lineReq of input.lines) {
      if (!Number.isFinite(lineReq.qty) || lineReq.qty <= 0) {
        return { error: 'Item quantity must be greater than zero.' };
      }
      const prod = this.state.products.find(
        (p) => p.tenantId === ctx.tenantId && p.id === lineReq.productId
      );
      if (!prod || !prod.active) {
        return { error: 'Selected product is inactive or unavailable.' };
      }

      let batch: Batch | undefined;
      if (lineReq.batchId) {
        batch = this.state.batches.find(
          (b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId && b.id === lineReq.batchId
        );
      } else {
        batch = this.getEligibleBatchesForProduct(ctx, prod.id)[0];
      }

      if (!batch) {
        return { error: `No eligible non-expired batch available for ${prod.name}.` };
      }
      if (batch.status === 'Expired' || batch.status === 'Blocked') {
        return { error: `Batch ${batch.batchNumber} (${prod.name}) is ${batch.status} and blocked from sale.` };
      }
      if (batch.qtyOnHand < lineReq.qty) {
        return { error: `Insufficient stock on ${prod.name} (${batch.batchNumber}): ${batch.qtyOnHand} available.` };
      }

      const lineTotal = Number((prod.sellingPrice * lineReq.qty).toFixed(2));
      subtotal += lineTotal;
      if (prod.rxRequired) anyRxRequired = true;

      saleLines.push({
        productId: prod.id,
        sku: prod.sku,
        productName: prod.name,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        expiryDate: batch.expiryDate,
        qty: lineReq.qty,
        unitPrice: prod.sellingPrice,
        taxPct: prod.taxPct,
        lineTotal,
        rxRequired: prod.rxRequired,
        returnedQty: 0,
      });
    }

    const discountAmount = Number(((subtotal * discountPct) / 100).toFixed(2));
    const taxable = subtotal - discountAmount;
    const taxRate = (store?.taxRatePct ?? 5) / 100;
    const taxAmount = Number((taxable * taxRate).toFixed(2));
    const totalAmount = Number((taxable + taxAmount).toFixed(2));

    const now = new Date().toISOString();
    const invSeq = this.state.counters.invoiceSeq++;
    const invoiceNumber = `${store?.invoicePrefix || 'INV-2026'}-${invSeq}`;
    const saleId = `sale-${invSeq}`;

    let rxStatus: Sale['rxStatus'] = 'Not Required';
    let prescriptionId: string | undefined;
    let rxNumber: string | undefined;
    let saleStatus: Sale['status'] = input.holdAsDraft ? 'Draft' : 'Completed';
    let paymentStatus: Sale['paymentStatus'] = input.holdAsDraft ? 'Pending' : 'Settled';

    if (anyRxRequired && !input.holdAsDraft) {
      if (!input.prescription?.prescriberName?.trim()) {
        // Queue for Pharmacist Review if Rx metadata not attached yet
        const rxSeq = this.state.counters.rxSeq++;
        rxNumber = `RX-2026-0${rxSeq}`;
        prescriptionId = `rx-${rxSeq}`;
        rxStatus = 'Pending';
        saleStatus = 'Pending Rx';
        paymentStatus = 'Pending';
        this.state.prescriptions.unshift({
          id: prescriptionId,
          tenantId: ctx.tenantId,
          storeId: ctx.storeId,
          rxNumber,
          saleId,
          invoiceNumber,
          prescriberName: 'Awaiting Prescriber Entry',
          prescriberReg: 'Pending Verification',
          patientRef: 'Counter Walk-in',
          attachmentName: 'pending_counter_upload.pdf',
          flaggedItems: saleLines.filter((l) => l.rxRequired).map((l) => `${l.productName} (${l.qty})`),
          status: 'Pending',
          createdAt: now,
        });
      } else {
        const rxSeq = this.state.counters.rxSeq++;
        rxNumber = `RX-2026-0${rxSeq}`;
        prescriptionId = `rx-${rxSeq}`;
        const approvedInline = Boolean(input.prescription.approveInline && canApproveRx);
        rxStatus = approvedInline ? 'Approved' : 'Pending';
        saleStatus = approvedInline ? 'Completed' : 'Pending Rx';
        paymentStatus = approvedInline ? 'Settled' : 'Pending';
        this.state.prescriptions.unshift({
          id: prescriptionId,
          tenantId: ctx.tenantId,
          storeId: ctx.storeId,
          rxNumber,
          saleId,
          invoiceNumber,
          prescriberName: input.prescription.prescriberName.trim(),
          prescriberReg: input.prescription.prescriberReg.trim() || 'Reg Verified',
          patientRef: input.prescription.patientRef?.trim() || 'Counter Walk-in',
          attachmentName: input.prescription.attachmentName?.trim() || `rx_scan_${invSeq}.pdf`,
          flaggedItems: saleLines.filter((l) => l.rxRequired).map((l) => `${l.productName} (${l.qty})`),
          status: approvedInline ? 'Approved' : 'Pending',
          reviewerId: approvedInline ? ctx.userId : undefined,
          reviewerName: approvedInline ? ctx.userName : undefined,
          reviewNote: approvedInline ? (input.prescription.reviewNote || 'Approved at counter') : undefined,
          reviewedAt: approvedInline ? now : undefined,
          createdAt: now,
        });
      }
    }

    // Only deduct stock when Sale transitions to Completed
    if (saleStatus === 'Completed') {
      for (const l of saleLines) {
        const batch = this.state.batches.find((b) => b.id === l.batchId)!;
        const beforeQty = batch.qtyOnHand;
        batch.qtyOnHand -= l.qty;
        if (batch.qtyOnHand === 0) batch.status = 'Depleted';
        this.state.stockMovements.unshift({
          id: `mov-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          tenantId: ctx.tenantId,
          storeId: ctx.storeId,
          productId: l.productId,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          type: 'POS Sale',
          sourceRef: invoiceNumber,
          delta: -l.qty,
          beforeQty,
          afterQty: batch.qtyOnHand,
          actorId: ctx.userId,
          actorName: ctx.userName,
          createdAt: now,
        });
      }
    }

    const sale: Sale = {
      id: saleId,
      tenantId: ctx.tenantId,
      storeId: ctx.storeId,
      invoiceNumber,
      idempotencyKey: input.idempotencyKey,
      status: saleStatus,
      lines: saleLines,
      subtotal: Number(subtotal.toFixed(2)),
      discountPct,
      discountAmount,
      taxAmount,
      totalAmount,
      paymentMethod: input.paymentMethod,
      paymentRef: input.paymentRef?.trim(),
      paymentStatus,
      rxStatus,
      prescriptionId,
      rxNumber,
      cashierId: ctx.userId,
      cashierName: ctx.userName,
      createdAt: now,
      completedAt: saleStatus === 'Completed' ? now : undefined,
    };

    this.state.sales.unshift(sale);
    if (saleStatus === 'Completed') {
      this.enqueueOutbox(ctx.tenantId, ctx.storeId, 'SaleCompleted', sale.id);
    }
    this.appendAudit(ctx, {
      action: saleStatus === 'Completed' ? 'sale_completed' : saleStatus === 'Pending Rx' ? 'sale_queued_for_rx' : 'sale_held_draft',
      objectType: 'Sale',
      objectRef: invoiceNumber,
      afterSummary: `Total $${totalAmount.toFixed(2)} · ${input.paymentMethod} · ${saleStatus}`,
      outcome: 'Success',
    });
    this.persist();
    return { sale };
  }

  public listPrescriptions(ctx: TenantContext): PrescriptionRecord[] {
    return this.state.prescriptions
      .filter((r) => r.tenantId === ctx.tenantId && r.storeId === ctx.storeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public reviewPrescription(
    ctx: TenantContext,
    rxId: string,
    decision: 'Approved' | 'Rejected',
    reviewNote: string
  ): { rx?: PrescriptionRecord; linkedSale?: Sale; error?: string } {
    if (decision === 'Rejected' && !reviewNote?.trim()) {
      return { error: 'A rejection reason is required.' };
    }
    const rx = this.state.prescriptions.find(
      (r) => r.tenantId === ctx.tenantId && r.storeId === ctx.storeId && r.id === rxId
    );
    if (!rx) return { error: 'Prescription record not found.' };
    if (rx.status !== 'Pending') {
      return { error: `Prescription ${rx.rxNumber} was already ${rx.status}.` };
    }

    const now = new Date().toISOString();
    rx.status = decision;
    rx.reviewerId = ctx.userId;
    rx.reviewerName = ctx.userName;
    rx.reviewNote = reviewNote?.trim() || (decision === 'Approved' ? 'Approved by pharmacist' : 'Rejected');
    rx.reviewedAt = now;

    const linkedSale = this.state.sales.find(
      (s) => s.tenantId === ctx.tenantId && s.storeId === ctx.storeId && s.id === rx.saleId
    );
    if (linkedSale) {
      linkedSale.rxStatus = decision;
      if (decision === 'Approved' && linkedSale.status === 'Pending Rx') {
        // Deduct stock atomically now that Rx gate passed
        for (const l of linkedSale.lines) {
          const batch = this.state.batches.find((b) => b.id === l.batchId);
          if (batch && batch.qtyOnHand >= l.qty && batch.status === 'Available') {
            const beforeQty = batch.qtyOnHand;
            batch.qtyOnHand -= l.qty;
            if (batch.qtyOnHand === 0) batch.status = 'Depleted';
            this.state.stockMovements.unshift({
              id: `mov-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              tenantId: ctx.tenantId,
              storeId: ctx.storeId,
              productId: l.productId,
              batchId: batch.id,
              batchNumber: batch.batchNumber,
              type: 'POS Sale',
              sourceRef: linkedSale.invoiceNumber,
              delta: -l.qty,
              beforeQty,
              afterQty: batch.qtyOnHand,
              actorId: ctx.userId,
              actorName: ctx.userName,
              createdAt: now,
            });
          }
        }
        linkedSale.status = 'Completed';
        linkedSale.paymentStatus = 'Settled';
        linkedSale.completedAt = now;
        this.enqueueOutbox(ctx.tenantId, ctx.storeId, 'SaleCompleted', linkedSale.id);
      } else if (decision === 'Rejected' && linkedSale.status === 'Pending Rx') {
        linkedSale.status = 'Voided';
      }
    }

    this.enqueueOutbox(ctx.tenantId, ctx.storeId, 'PrescriptionReviewed', rx.id);
    this.appendAudit(ctx, {
      action: 'prescription_review_completed',
      objectType: 'PrescriptionRecord',
      objectRef: rx.rxNumber,
      reason: rx.reviewNote,
      beforeSummary: 'Pending',
      afterSummary: `${decision} · Linked ${rx.invoiceNumber}`,
      outcome: 'Success',
    });
    this.persist();
    return { rx, linkedSale };
  }

  public processSalesReturn(
    ctx: TenantContext,
    input: {
      saleId: string;
      reason: string;
      lines: Array<{ productId: string; batchId: string; returnQty: number; decision: 'Restock' | 'Damaged' }>;
    }
  ): { salesReturn?: SalesReturn; error?: string } {
    if (!input.reason?.trim()) return { error: 'Return reason is required for audit compliance.' };
    const sale = this.state.sales.find(
      (s) => s.tenantId === ctx.tenantId && s.storeId === ctx.storeId && s.id === input.saleId
    );
    if (!sale) return { error: 'Original completed invoice not found.' };
    if (sale.status !== 'Completed') return { error: 'Returns can only be processed against completed invoices.' };

    const returnLines: SalesReturn['lines'] = [];
    let totalRefund = 0;

    for (const reqLine of input.lines) {
      if (reqLine.returnQty <= 0) continue;
      const saleLine = sale.lines.find(
        (l) => l.productId === reqLine.productId && l.batchId === reqLine.batchId
      );
      if (!saleLine) return { error: 'Returned item does not belong to original invoice.' };
      const eligible = saleLine.qty - saleLine.returnedQty;
      if (reqLine.returnQty > eligible) {
        return { error: `Return qty (${reqLine.returnQty}) exceeds eligible remaining qty (${eligible}) for ${saleLine.productName}.` };
      }
      const refundAmount = Number((reqLine.returnQty * saleLine.unitPrice).toFixed(2));
      totalRefund += refundAmount;
      returnLines.push({
        productId: saleLine.productId,
        productName: saleLine.productName,
        batchId: saleLine.batchId,
        batchNumber: saleLine.batchNumber,
        soldQty: saleLine.qty,
        returnQty: reqLine.returnQty,
        unitPrice: saleLine.unitPrice,
        decision: reqLine.decision,
        refundAmount,
      });
    }

    if (returnLines.length === 0) {
      return { error: 'Specify return quantity > 0 for at least one line item.' };
    }

    const now = new Date().toISOString();
    const seq = this.state.counters.retSeq++;
    const returnNumber = `RET-2026-0${seq}`;

    for (const rl of returnLines) {
      const saleLine = sale.lines.find(
        (l) => l.productId === rl.productId && l.batchId === rl.batchId
      )!;
      saleLine.returnedQty += rl.returnQty;

      if (rl.decision === 'Restock') {
        const batch = this.state.batches.find((b) => b.id === rl.batchId);
        if (batch) {
          const beforeQty = batch.qtyOnHand;
          batch.qtyOnHand += rl.returnQty;
          if (batch.status === 'Depleted') batch.status = 'Available';
          this.state.stockMovements.unshift({
            id: `mov-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            tenantId: ctx.tenantId,
            storeId: ctx.storeId,
            productId: rl.productId,
            batchId: batch.id,
            batchNumber: batch.batchNumber,
            type: 'Sales Return',
            sourceRef: returnNumber,
            delta: rl.returnQty,
            beforeQty,
            afterQty: batch.qtyOnHand,
            reason: input.reason.trim(),
            actorId: ctx.userId,
            actorName: ctx.userName,
            createdAt: now,
          });
        }
      }
    }

    const allReturned = sale.lines.every((l) => l.returnedQty >= l.qty);
    sale.paymentStatus = allReturned ? 'Refunded' : 'Partially Refunded';

    const salesReturn: SalesReturn = {
      id: `ret-${seq}`,
      tenantId: ctx.tenantId,
      storeId: ctx.storeId,
      returnNumber,
      saleId: sale.id,
      invoiceNumber: sale.invoiceNumber,
      lines: returnLines,
      totalRefund: Number(totalRefund.toFixed(2)),
      refundMethod: `${sale.paymentMethod} Reversal`,
      reason: input.reason.trim(),
      status: 'Completed',
      processedBy: ctx.userName,
      createdAt: now,
    };
    this.state.returns.unshift(salesReturn);
    this.enqueueOutbox(ctx.tenantId, ctx.storeId, 'SaleReturned', salesReturn.id);
    this.appendAudit(ctx, {
      action: 'sale_return_completed',
      objectType: 'SalesReturn',
      objectRef: returnNumber,
      reason: input.reason.trim(),
      afterSummary: `${sale.invoiceNumber} · Refund $${totalRefund.toFixed(2)}`,
      outcome: 'Success',
    });
    this.persist();
    return { salesReturn };
  }

  public listReturns(ctx: TenantContext): SalesReturn[] {
    return this.state.returns
      .filter((r) => r.tenantId === ctx.tenantId && r.storeId === ctx.storeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getReportsData(ctx: TenantContext, startDate?: string, endDate?: string) {
    const sales = this.state.sales.filter(
      (s) => s.tenantId === ctx.tenantId && s.storeId === ctx.storeId && s.status === 'Completed'
    );
    const grns = this.state.goodsReceipts.filter(
      (g) => g.tenantId === ctx.tenantId && g.storeId === ctx.storeId
    );
    const returns = this.state.returns.filter(
      (r) => r.tenantId === ctx.tenantId && r.storeId === ctx.storeId
    );

    const inRange = (iso: string) => {
      const day = iso.slice(0, 10);
      if (startDate && day < startDate) return false;
      if (endDate && day > endDate) return false;
      return true;
    };

    const filteredSales = sales.filter((s) => inRange(s.completedAt || s.createdAt));
    const filteredGrns = grns.filter((g) => inRange(g.confirmedAt));
    const filteredReturns = returns.filter((r) => inRange(r.createdAt));

    const dailyMap = new Map<
      string,
      { date: string; bills: number; cash: number; cardUpi: number; netTotal: number }
    >();

    for (const s of filteredSales) {
      const date = (s.completedAt || s.createdAt).slice(0, 10);
      const row = dailyMap.get(date) || { date, bills: 0, cash: 0, cardUpi: 0, netTotal: 0 };
      row.bills += 1;
      if (s.paymentMethod === 'Cash') row.cash += s.totalAmount;
      else row.cardUpi += s.totalAmount;
      row.netTotal += s.totalAmount;
      dailyMap.set(date, row);
    }

    const dailyRows = Array.from(dailyMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((r) => ({
        ...r,
        cash: Number(r.cash.toFixed(2)),
        cardUpi: Number(r.cardUpi.toFixed(2)),
        netTotal: Number(r.netTotal.toFixed(2)),
      }));

    const grossSales = Number(filteredSales.reduce((acc, s) => acc + s.totalAmount, 0).toFixed(2));
    const totalPurchases = Number(filteredGrns.reduce((acc, g) => acc + g.totalCost, 0).toFixed(2));
    const totalReturns = Number(filteredReturns.reduce((acc, r) => acc + r.totalRefund, 0).toFixed(2));

    const batches = this.state.batches
      .filter((b) => b.tenantId === ctx.tenantId && b.storeId === ctx.storeId)
      .map((b) => {
        const prod = this.state.products.find((p) => p.id === b.productId);
        return {
          ...b,
          productName: prod?.name || b.productId,
          sku: prod?.sku || '',
          stockValue: Number(((prod?.purchaseCost ?? 0) * b.qtyOnHand).toFixed(2)),
        };
      })
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    return {
      summary: {
        grossSales,
        totalPurchases,
        totalReturns,
        billCount: filteredSales.length,
      },
      dailyRows,
      batches,
      returns: filteredReturns,
      grns: filteredGrns,
    };
  }

  public listStaff(ctx: TenantContext): StaffMember[] {
    return this.state.users.filter((u) => u.tenantId === ctx.tenantId);
  }

  public createStaff(
    ctx: TenantContext,
    input: { name: string; email: string; role: StaffRole; password: string }
  ): { staff?: StaffMember; error?: string } {
    if (!input.name?.trim() || !input.email?.trim() || !input.password?.trim()) {
      return { error: 'Name, email, and initial password are required.' };
    }
    if (this.findUserByEmail(input.email)) {
      return { error: 'A staff account with that email already exists.' };
    }
    const parts = input.name.trim().split(/\s+/);
    const initials = parts.map((p) => p[0]?.toUpperCase() || '').join('').slice(0, 2) || 'ST';
    const roleLabels: Record<StaffRole, string> = {
      OWNER: 'Owner · Admin',
      ADMIN: 'Store Administrator',
      PHARMACIST: 'Registered Pharmacist',
      CASHIER: 'POS Cashier',
      INVENTORY: 'Inventory Executive',
      ACCOUNTANT: 'Accountant',
      AUDITOR: 'Read-Only Auditor',
    };
    const staff: StaffMember = {
      id: `usr-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: ctx.tenantId,
      storeIds: [ctx.storeId],
      name: input.name.trim(),
      initials,
      email: input.email.trim().toLowerCase(),
      role: input.role,
      roleLabel: roleLabels[input.role],
      status: 'Active',
    };
    const { salt, hash } = hashPassword(input.password);
    this.state.users.push(staff);
    this.state.credentials.push({ userId: staff.id, salt, hash });
    this.appendAudit(ctx, {
      action: 'staff_created',
      objectType: 'StaffMember',
      objectRef: staff.email,
      afterSummary: `${staff.name} · ${staff.role}`,
      outcome: 'Success',
    });
    this.persist();
    return { staff };
  }

  public updateStaff(
    ctx: TenantContext,
    staffId: string,
    patch: { role?: StaffRole; status?: 'Active' | 'Deactivated' }
  ): { staff?: StaffMember; error?: string } {
    const member = this.state.users.find((u) => u.tenantId === ctx.tenantId && u.id === staffId);
    if (!member) return { error: 'Staff member not found.' };
    if (member.id === ctx.userId && patch.status === 'Deactivated') {
      return { error: 'You cannot deactivate your own active session.' };
    }
    const before = `${member.role} / ${member.status}`;
    if (patch.role) {
      const roleLabels: Record<StaffRole, string> = {
        OWNER: 'Owner · Admin',
        ADMIN: 'Store Administrator',
        PHARMACIST: 'Registered Pharmacist',
        CASHIER: 'POS Cashier',
        INVENTORY: 'Inventory Executive',
        ACCOUNTANT: 'Accountant',
        AUDITOR: 'Read-Only Auditor',
      };
      member.role = patch.role;
      member.roleLabel = roleLabels[patch.role];
    }
    if (patch.status) {
      member.status = patch.status;
    }
    this.appendAudit(ctx, {
      action: 'staff_role_or_status_updated',
      objectType: 'StaffMember',
      objectRef: member.email,
      beforeSummary: before,
      afterSummary: `${member.role} / ${member.status}`,
      outcome: 'Success',
    });
    this.persist();
    return { staff: member };
  }

  public updateStoreSettings(
    ctx: TenantContext,
    patch: Partial<StoreBranch>
  ): { store?: StoreBranch; error?: string } {
    const store = this.getStore(ctx.tenantId, ctx.storeId);
    if (!store) return { error: 'Store not found.' };
    if ((patch.taxRatePct !== undefined && patch.taxRatePct < 0) || (patch.maxCashierDiscountPct !== undefined && patch.maxCashierDiscountPct < 0)) {
      return { error: 'Tax rate and discount policy cannot be negative.' };
    }
    const before = `Tax ${store.taxRatePct}% | MaxDisc ${store.maxCashierDiscountPct}% | ExpiryWin ${store.expiryWarningDays}d`;
    Object.assign(store, {
      name: patch.name?.trim() || store.name,
      address: patch.address?.trim() || store.address,
      phone: patch.phone?.trim() || store.phone,
      gstin: patch.gstin?.trim() || store.gstin,
      taxRatePct: patch.taxRatePct ?? store.taxRatePct,
      maxCashierDiscountPct: patch.maxCashierDiscountPct ?? store.maxCashierDiscountPct,
      expiryWarningDays: patch.expiryWarningDays ?? store.expiryWarningDays,
      sessionTimeoutMinutes: patch.sessionTimeoutMinutes ?? store.sessionTimeoutMinutes,
      invoicePrefix: patch.invoicePrefix?.trim() || store.invoicePrefix,
    });
    this.appendAudit(ctx, {
      action: 'store_settings_updated',
      objectType: 'StoreBranch',
      objectRef: store.code,
      beforeSummary: before,
      afterSummary: `Tax ${store.taxRatePct}% | MaxDisc ${store.maxCashierDiscountPct}% | ExpiryWin ${store.expiryWarningDays}d`,
      outcome: 'Success',
    });
    this.persist();
    return { store };
  }

  public listAuditEvents(ctx: TenantContext): AuditEvent[] {
    return this.state.auditEvents.filter((a) => a.tenantId === ctx.tenantId);
  }
}

export const db = new PharmacyStoreRepository();
