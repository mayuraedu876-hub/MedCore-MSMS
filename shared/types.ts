export type StaffRole =
  | 'OWNER'
  | 'ADMIN'
  | 'PHARMACIST'
  | 'CASHIER'
  | 'INVENTORY'
  | 'ACCOUNTANT'
  | 'AUDITOR';

export type Permission =
  | 'dashboard:view'
  | 'pos:operate'
  | 'pos:discount_override'
  | 'rx:review'
  | 'inventory:view'
  | 'inventory:manage'
  | 'inventory:adjust'
  | 'purchasing:view'
  | 'purchasing:manage'
  | 'purchasing:approve'
  | 'grn:receive'
  | 'returns:process'
  | 'reports:view'
  | 'reports:export'
  | 'admin:staff'
  | 'admin:settings'
  | 'admin:audit';

export interface Tenant {
  id: string;
  name: string;
  cityId: string;
  cityName: string;
  status: 'Active' | 'Suspended';
}

export interface StoreBranch {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  gstin: string;
  currency: string;
  taxRatePct: number;
  maxCashierDiscountPct: number;
  expiryWarningDays: number;
  sessionTimeoutMinutes: number;
  invoicePrefix: string;
  status: 'Active' | 'Archived';
}

export interface StaffMember {
  id: string;
  tenantId: string;
  storeIds: string[];
  name: string;
  initials: string;
  email: string;
  role: StaffRole;
  roleLabel: string;
  status: 'Active' | 'Deactivated';
  lastLoginAt?: string;
}

export interface Product {
  id: string;
  tenantId: string;
  sku: string;
  barcode: string;
  name: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  packUnit: string;
  category: string;
  rxRequired: boolean;
  purchaseCost: number;
  sellingPrice: number;
  taxPct: number;
  reorderThreshold: number;
  active: boolean;
  createdAt: string;
}

export type BatchStatus = 'Available' | 'Blocked' | 'Expired' | 'Depleted';

export interface Batch {
  id: string;
  tenantId: string;
  storeId: string;
  productId: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  supplierId: string;
  supplierName: string;
  location: string;
  qtyOnHand: number;
  status: BatchStatus;
  blockReason?: string;
  grnRef?: string;
  receivedAt: string;
}

export type StockMovementType =
  | 'POS Sale'
  | 'Goods Receipt'
  | 'Stock Adjustment'
  | 'Sales Return'
  | 'Purchase Return'
  | 'Batch Status';

export interface StockMovement {
  id: string;
  tenantId: string;
  storeId: string;
  productId: string;
  batchId: string;
  batchNumber: string;
  type: StockMovementType;
  sourceRef: string;
  delta: number;
  beforeQty: number;
  afterQty: number;
  reason?: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  tenantId: string;
  name: string;
  licenseGstin: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  status: 'Active' | 'Inactive';
}

export type PurchaseOrderStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Partial Receipt'
  | 'Received'
  | 'Cancelled';

export interface PurchaseOrderLine {
  productId: string;
  sku: string;
  productName: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
}

export interface PurchaseOrder {
  id: string;
  tenantId: string;
  storeId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  lines: PurchaseOrderLine[];
  totalAmount: number;
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GoodsReceiptLine {
  productId: string;
  productName: string;
  orderedQty: number;
  acceptedQty: number;
  batchNumber: string;
  expiryDate: string;
  unitCost: number;
}

export interface GoodsReceipt {
  id: string;
  tenantId: string;
  storeId: string;
  grnNumber: string;
  poId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  idempotencyKey: string;
  lines: GoodsReceiptLine[];
  totalUnits: number;
  totalCost: number;
  confirmedBy: string;
  confirmedAt: string;
}

export type PaymentMethod = 'Cash' | 'Card' | 'UPI';

export interface SaleLine {
  productId: string;
  sku: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  qty: number;
  unitPrice: number;
  taxPct: number;
  lineTotal: number;
  rxRequired: boolean;
  returnedQty: number;
}

export interface Sale {
  id: string;
  tenantId: string;
  storeId: string;
  invoiceNumber: string;
  idempotencyKey: string;
  status: 'Draft' | 'Pending Rx' | 'Completed' | 'Voided';
  lines: SaleLine[];
  subtotal: number;
  discountPct: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  paymentStatus: 'Pending' | 'Settled' | 'Refunded' | 'Partially Refunded';
  rxStatus: 'Not Required' | 'Pending' | 'Approved' | 'Rejected';
  prescriptionId?: string;
  rxNumber?: string;
  cashierId: string;
  cashierName: string;
  createdAt: string;
  completedAt?: string;
}

export interface PrescriptionRecord {
  id: string;
  tenantId: string;
  storeId: string;
  rxNumber: string;
  saleId: string;
  invoiceNumber: string;
  prescriberName: string;
  prescriberReg: string;
  patientRef: string;
  attachmentName: string;
  flaggedItems: string[];
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewerId?: string;
  reviewerName?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ReturnLine {
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  soldQty: number;
  returnQty: number;
  unitPrice: number;
  decision: 'Restock' | 'Damaged';
  refundAmount: number;
}

export interface SalesReturn {
  id: string;
  tenantId: string;
  storeId: string;
  returnNumber: string;
  saleId: string;
  invoiceNumber: string;
  lines: ReturnLine[];
  totalRefund: number;
  refundMethod: string;
  reason: string;
  status: 'Completed';
  processedBy: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  storeId: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  objectType: string;
  objectRef: string;
  reason?: string;
  beforeSummary?: string;
  afterSummary?: string;
  outcome: 'Success' | 'Denied' | 'Failed';
  correlationId: string;
}

export interface OutboxEvent {
  eventId: string;
  eventType: string;
  occurredAt: string;
  tenantId: string;
  storeId?: string;
  entityId: string;
  schemaVersion: number;
  status: 'Published' | 'Pending';
}

export interface SessionPayload {
  token: string;
  user: StaffMember;
  tenant: Tenant;
  store: StoreBranch;
  availableStores: StoreBranch[];
  permissions: Permission[];
  expiresAt: string;
}

export interface DashboardException {
  id: string;
  category: 'expiry' | 'low-stock';
  productId: string;
  productName: string;
  sku: string;
  batchId?: string;
  batchNumber?: string;
  expiryDate?: string;
  onHandLabel: string;
  statusLabel: string;
  severity: 'error' | 'warning';
  actionType: 'Quarantine' | 'Return' | 'Inspect' | 'Create PO';
}

export interface DashboardOverview {
  reconciledSalesTotal: number;
  reconciledSalesCount: number;
  pendingRxCount: number;
  nearExpiryLotsCount: number;
  nearExpiryExposureValue: number;
  expiredBlockedCount: number;
  lowStockSkusCount: number;
  draftPoCount: number;
  exceptions: DashboardException[];
  recentBills: Sale[];
  pendingApprovalPo: PurchaseOrder | null;
}
