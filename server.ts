import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  AuthedRequest,
  buildSessionResponse,
  checkLoginRateLimit,
  clearLoginRateLimit,
  requireAuth,
  requirePermission,
  revokeToken,
} from './server/auth.ts';
import { db } from './server/db.ts';
import { hasPermission } from './server/rbac.ts';
import { StaffRole } from './src/shared/types.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'medcore-msms' });
  });

  // --- Authentication Routes ---
  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `${req.ip}:${email.toLowerCase()}`;

    if (!checkLoginRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute before retrying.' });
      return;
    }

    if (!email || !password) {
      res.status(400).json({ error: 'Enter both staff email and password to sign in.' });
      return;
    }

    const user = db.findUserByEmail(email);
    if (!user || user.status !== 'Active' || !db.verifyUserPassword(user.id, password)) {
      if (user) {
        db.appendAudit(
          {
            tenantId: user.tenantId,
            storeId: user.storeIds[0] || 'store-central-01',
            userId: user.id,
            userName: user.name,
            role: user.role,
            correlationId: `auth-${Date.now()}`,
          },
          {
            action: 'login_failed',
            objectType: 'Session',
            objectRef: user.email,
            reason: 'Invalid credentials',
            outcome: 'Denied',
          }
        );
      }
      res.status(401).json({ error: 'Invalid staff credentials.' });
      return;
    }

    clearLoginRateLimit(rateKey);
    db.recordLoginTimestamp(user.id);
    const session = buildSessionResponse(user, user.storeIds[0]);
    db.appendAudit(
      {
        tenantId: user.tenantId,
        storeId: session.store.id,
        userId: user.id,
        userName: user.name,
        role: user.role,
        correlationId: `auth-${Date.now()}`,
      },
      {
        action: 'user_signed_in',
        objectType: 'Session',
        objectRef: user.email,
        afterSummary: `Password login · ${session.store.code}`,
        outcome: 'Success',
      }
    );
    res.json(session);
  });

  app.post('/api/auth/role-session', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const role = typeof req.body?.role === 'string' ? (req.body.role as StaffRole) : 'OWNER';
    const user = db.findUserByRole('tenant-central-pharmacy', role);
    if (!user) {
      res.status(404).json({ error: 'No active staff member found for that role.' });
      return;
    }
    db.recordLoginTimestamp(user.id);
    const session = buildSessionResponse(user, user.storeIds[0]);
    db.appendAudit(
      {
        tenantId: user.tenantId,
        storeId: session.store.id,
        userId: user.id,
        userName: user.name,
        role: user.role,
        correlationId: `role-${Date.now()}`,
      },
      {
        action: 'user_signed_in',
        objectType: 'Session',
        objectRef: user.email,
        afterSummary: `Direct role entry (${role}) · ${session.store.code}`,
        outcome: 'Success',
      }
    );
    res.json(session);
  });

  app.post('/api/auth/reset-password', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!email || newPassword.length < 6) {
      res.status(400).json({ error: 'Provide a valid staff email and a password of at least 6 characters.' });
      return;
    }
    const user = db.findUserByEmail(email);
    if (!user || user.status !== 'Active') {
      res.status(404).json({ error: 'Active staff account not found.' });
      return;
    }
    db.setUserPassword(user.id, newPassword);
    db.appendAudit(
      {
        tenantId: user.tenantId,
        storeId: user.storeIds[0] || 'store-central-01',
        userId: user.id,
        userName: user.name,
        role: user.role,
        correlationId: `pwreset-${Date.now()}`,
      },
      {
        action: 'staff_password_reset',
        objectType: 'StaffMember',
        objectRef: user.email,
        outcome: 'Success',
      }
    );
    res.json({ ok: true, message: `Password updated for ${user.email}.` });
  });

  app.get('/api/auth/session', requireAuth, (req: AuthedRequest, res) => {
    const ctx = req.tenantContext!;
    const user = db.findUserById(ctx.userId)!;
    const session = buildSessionResponse(user, ctx.storeId);
    res.json({ ...session, token: req.authToken });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authToken) revokeToken(req.authToken);
    db.appendAudit(req.tenantContext!, {
      action: 'user_signed_out',
      objectType: 'Session',
      objectRef: req.tenantContext!.userName,
      outcome: 'Success',
    });
    res.json({ ok: true });
  });

  // --- Dashboard ---
  app.get('/api/dashboard', requireAuth, requirePermission('dashboard:view'), (req: AuthedRequest, res) => {
    res.json(db.getDashboardOverview(req.tenantContext!));
  });

  // --- Product Catalogue & Batches ---
  app.get('/api/products', requireAuth, requirePermission('inventory:view'), (req: AuthedRequest, res) => {
    res.json({ products: db.listProductsWithStock(req.tenantContext!) });
  });

  app.post('/api/products', requireAuth, requirePermission('inventory:manage'), (req: AuthedRequest, res) => {
    const result = db.createProduct(req.tenantContext!, {
      sku: String(req.body?.sku || ''),
      barcode: String(req.body?.barcode || ''),
      name: String(req.body?.name || ''),
      genericName: String(req.body?.genericName || ''),
      strength: String(req.body?.strength || ''),
      dosageForm: String(req.body?.dosageForm || 'Tablet'),
      packUnit: String(req.body?.packUnit || 'Strip of 10'),
      category: String(req.body?.category || 'General'),
      rxRequired: Boolean(req.body?.rxRequired),
      purchaseCost: Number(req.body?.purchaseCost ?? 0),
      sellingPrice: Number(req.body?.sellingPrice ?? 0),
      taxPct: Number(req.body?.taxPct ?? 5),
      reorderThreshold: Number(req.body?.reorderThreshold ?? 20),
      active: req.body?.active !== false,
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.product);
  });

  app.patch('/api/products/:id', requireAuth, requirePermission('inventory:manage'), (req: AuthedRequest, res) => {
    const result = db.updateProduct(req.tenantContext!, String(req.params.id), req.body || {});
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.product);
  });

  app.get('/api/products/:id', requireAuth, requirePermission('inventory:view'), (req: AuthedRequest, res) => {
    const detail = db.getProductDetail(req.tenantContext!, String(req.params.id));
    if (!detail) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json(detail);
  });

  app.get('/api/products/:id/eligible-batches', requireAuth, requirePermission('pos:operate'), (req: AuthedRequest, res) => {
    res.json({ batches: db.getEligibleBatchesForProduct(req.tenantContext!, String(req.params.id)) });
  });

  app.post('/api/batches/:id/adjust', requireAuth, requirePermission('inventory:adjust'), (req: AuthedRequest, res) => {
    const delta = Number(req.body?.delta);
    const reason = String(req.body?.reason || '');
    if (!Number.isFinite(delta) || delta === 0) {
      res.status(400).json({ error: 'Provide a non-zero numeric stock delta.' });
      return;
    }
    const result = db.adjustBatchStock(req.tenantContext!, String(req.params.id), delta, reason);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.batch);
  });

  app.post('/api/batches/:id/status', requireAuth, requirePermission('inventory:adjust'), (req: AuthedRequest, res) => {
    const status = req.body?.status === 'Available' ? 'Available' : 'Blocked';
    const reason = String(req.body?.reason || '');
    const result = db.setBatchStatus(req.tenantContext!, String(req.params.id), status, reason);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.batch);
  });

  // --- Purchasing & Suppliers & GRN ---
  app.get('/api/suppliers', requireAuth, requirePermission('purchasing:view'), (req: AuthedRequest, res) => {
    res.json({ suppliers: db.listSuppliers(req.tenantContext!) });
  });

  app.post('/api/suppliers', requireAuth, requirePermission('purchasing:manage'), (req: AuthedRequest, res) => {
    const result = db.createSupplier(req.tenantContext!, {
      name: String(req.body?.name || ''),
      licenseGstin: String(req.body?.licenseGstin || ''),
      contactEmail: String(req.body?.contactEmail || ''),
      contactPhone: String(req.body?.contactPhone || ''),
      address: String(req.body?.address || ''),
      status: 'Active',
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.supplier);
  });

  app.post('/api/suppliers/:id/toggle', requireAuth, requirePermission('purchasing:manage'), (req: AuthedRequest, res) => {
    const result = db.toggleSupplierStatus(req.tenantContext!, String(req.params.id));
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.supplier);
  });

  app.get('/api/purchase-orders', requireAuth, requirePermission('purchasing:view'), (req: AuthedRequest, res) => {
    res.json({
      purchaseOrders: db.listPurchaseOrders(req.tenantContext!),
      goodsReceipts: db.listGoodsReceipts(req.tenantContext!),
    });
  });

  app.get('/api/purchase-orders/:id', requireAuth, requirePermission('purchasing:view'), (req: AuthedRequest, res) => {
    const po = db.getPurchaseOrder(req.tenantContext!, String(req.params.id));
    if (!po) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }
    res.json(po);
  });

  app.post('/api/purchase-orders', requireAuth, requirePermission('purchasing:manage'), (req: AuthedRequest, res) => {
    const result = db.createPurchaseOrder(req.tenantContext!, {
      supplierId: String(req.body?.supplierId || ''),
      lines: Array.isArray(req.body?.lines) ? req.body.lines : [],
      submitForApproval: Boolean(req.body?.submitForApproval),
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.po);
  });

  app.post('/api/purchase-orders/:id/approve', requireAuth, requirePermission('purchasing:approve'), (req: AuthedRequest, res) => {
    const result = db.updatePurchaseOrderStatus(req.tenantContext!, String(req.params.id), 'Approved');
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.po);
  });

  app.post('/api/purchase-orders/:id/submit', requireAuth, requirePermission('purchasing:manage'), (req: AuthedRequest, res) => {
    const result = db.updatePurchaseOrderStatus(req.tenantContext!, String(req.params.id), 'Pending Approval');
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.po);
  });

  app.post('/api/purchase-orders/:id/cancel', requireAuth, requirePermission('purchasing:manage'), (req: AuthedRequest, res) => {
    const result = db.updatePurchaseOrderStatus(req.tenantContext!, String(req.params.id), 'Cancelled');
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.po);
  });

  app.post('/api/goods-receipts', requireAuth, requirePermission('grn:receive'), (req: AuthedRequest, res) => {
    const result = db.commitGoodsReceipt(req.tenantContext!, {
      poId: String(req.body?.poId || ''),
      idempotencyKey: String(req.body?.idempotencyKey || ''),
      lines: Array.isArray(req.body?.lines) ? req.body.lines : [],
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(result.deduplicated ? 200 : 201).json(result);
  });

  // --- POS Sales & Billing ---
  app.get('/api/sales', requireAuth, (req: AuthedRequest, res) => {
    res.json({ sales: db.listSales(req.tenantContext!) });
  });

  app.post('/api/sales', requireAuth, requirePermission('pos:operate'), (req: AuthedRequest, res) => {
    const ctx = req.tenantContext!;
    const result = db.createSale(
      ctx,
      req.body || {},
      hasPermission(ctx.role, 'pos:discount_override'),
      hasPermission(ctx.role, 'rx:review')
    );
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(result.deduplicated ? 200 : 201).json(result);
  });

  // --- Prescriptions ---
  app.get('/api/prescriptions', requireAuth, (req: AuthedRequest, res) => {
    res.json({ prescriptions: db.listPrescriptions(req.tenantContext!) });
  });

  app.post('/api/prescriptions/:id/review', requireAuth, requirePermission('rx:review'), (req: AuthedRequest, res) => {
    const decision = req.body?.decision === 'Rejected' ? 'Rejected' : 'Approved';
    const reviewNote = String(req.body?.reviewNote || '');
    const result = db.reviewPrescription(req.tenantContext!, String(req.params.id), decision, reviewNote);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // --- Returns ---
  app.get('/api/returns', requireAuth, requirePermission('returns:process'), (req: AuthedRequest, res) => {
    res.json({
      returns: db.listReturns(req.tenantContext!),
      eligibleSales: db.listSales(req.tenantContext!).filter((s) => s.status === 'Completed'),
    });
  });

  app.post('/api/returns', requireAuth, requirePermission('returns:process'), (req: AuthedRequest, res) => {
    const result = db.processSalesReturn(req.tenantContext!, {
      saleId: String(req.body?.saleId || ''),
      reason: String(req.body?.reason || ''),
      lines: Array.isArray(req.body?.lines) ? req.body.lines : [],
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  // --- Reports & Exports ---
  app.get('/api/reports', requireAuth, requirePermission('reports:view'), (req: AuthedRequest, res) => {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    res.json(db.getReportsData(req.tenantContext!, startDate, endDate));
  });

  app.post('/api/reports/export', requireAuth, requirePermission('reports:export'), (req: AuthedRequest, res) => {
    const reportType = String(req.body?.reportType || 'Sales Summary');
    const dateRange = String(req.body?.dateRange || 'All Dates');
    db.appendAudit(req.tenantContext!, {
      action: 'report_exported',
      objectType: 'Report',
      objectRef: reportType,
      afterSummary: `CSV export (${dateRange})`,
      outcome: 'Success',
    });
    res.json({ ok: true });
  });

  // --- Administration: Staff, Settings, Audit Log ---
  app.get('/api/admin/overview', requireAuth, (req: AuthedRequest, res) => {
    const ctx = req.tenantContext!;
    const canStaff = hasPermission(ctx.role, 'admin:staff');
    const canAudit = hasPermission(ctx.role, 'admin:audit');
    if (!canStaff && !canAudit) {
      res.status(403).json({ error: 'Administrator or Auditor permission required.' });
      return;
    }
    res.json({
      staff: canStaff ? db.listStaff(ctx) : [],
      store: db.getStore(ctx.tenantId, ctx.storeId),
      tenant: db.getTenant(ctx.tenantId),
      auditEvents: canAudit ? db.listAuditEvents(ctx) : [],
    });
  });

  app.post('/api/admin/staff', requireAuth, requirePermission('admin:staff'), (req: AuthedRequest, res) => {
    const result = db.createStaff(req.tenantContext!, {
      name: String(req.body?.name || ''),
      email: String(req.body?.email || ''),
      role: (req.body?.role as StaffRole) || 'CASHIER',
      password: String(req.body?.password || ''),
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.staff);
  });

  app.patch('/api/admin/staff/:id', requireAuth, requirePermission('admin:staff'), (req: AuthedRequest, res) => {
    const result = db.updateStaff(req.tenantContext!, String(req.params.id), {
      role: req.body?.role as StaffRole | undefined,
      status: req.body?.status as 'Active' | 'Deactivated' | undefined,
    });
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.staff);
  });

  app.patch('/api/admin/settings', requireAuth, requirePermission('admin:settings'), (req: AuthedRequest, res) => {
    const result = db.updateStoreSettings(req.tenantContext!, req.body || {});
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.store);
  });

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MedCore MSMS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MedCore MSMS server:', err);
  process.exit(1);
});
