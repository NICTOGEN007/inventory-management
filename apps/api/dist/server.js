import {
  AppError,
  changePassword,
  containsPattern,
  createUser,
  findSessionFamily,
  getUser,
  idParam,
  iso,
  listUsers,
  login,
  logout,
  refresh,
  resetPassword,
  toObjectId,
  toUserDto,
  updateUser,
  verifyAccessToken
} from "./chunk-6W4JNHHZ.js";
import {
  AuditLogModel,
  BUSINESS_TIME_ZONE,
  CategoryModel,
  CustomerModel,
  OPEN_PURCHASE_ORDER_STATUSES,
  PAYMENT_METHOD_LABELS,
  ProductModel,
  PurchaseOrderModel,
  REDUCING_REASONS,
  REPORT_KINDS,
  RESTOCK_PLAN_TTL_HOURS,
  ROLES,
  RestockPlanModel,
  SaleModel,
  SaleReturnModel,
  SettingsModel,
  StockMovementModel,
  SupplierModel,
  UserModel,
  addDays,
  adviseRestock,
  allowsFractions,
  amountInWords,
  assistantChatSchema,
  backtest,
  bucketLabel,
  bucketOf,
  calculateGst,
  calculateInvoiceTotals,
  calculateLine,
  calculateReturnTotals,
  can,
  cancelPurchaseOrderSchema,
  categoryInputSchema,
  categoryUpdateSchema,
  changePasswordSchema,
  connectDatabase,
  createUserSchema,
  customerInputSchema,
  customerListQuerySchema,
  dashboardQuerySchema,
  databaseStatus,
  daysOf,
  disconnectDatabase,
  env,
  financialYear,
  fitDemandModel,
  forecastDemand,
  formatDocumentNumber,
  formatINR,
  getStateName,
  gstSetOff,
  hsnSummary,
  isProduction,
  istDateKey,
  istDayRange,
  logger,
  loginSchema,
  marginPercent,
  movementListQuerySchema,
  nextSequence,
  presetPeriod,
  previousPeriod,
  productCreateSchema,
  productListQuerySchema,
  productUpdateSchema,
  purchaseOrderInputSchema,
  purchaseOrderListQuerySchema,
  receiveGoodsSchema,
  reportQuerySchema,
  resetPasswordSchema,
  restockPlanCreateSchema,
  restockPlanListQuerySchema,
  restockPlanUpdateSchema,
  restockReasons,
  returnLineAmounts,
  returnableQuantity,
  rupeesToPaise,
  saleInputSchema,
  saleListQuerySchema,
  saleReturnInputSchema,
  saleReturnListQuerySchema,
  stockAdjustmentSchema,
  stockStatus,
  supplierInputSchema,
  updateUserSchema
} from "./chunk-ZBLRYGIF.js";

// src/app.ts
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

// src/middleware/error-handler.ts
import mongoose from "mongoose";
import { ZodError } from "zod";
var notFoundHandler = (req, _res, next) => {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
};
var FIELD_LABELS = {
  sku: "SKU",
  barcode: "Barcode",
  email: "Email",
  name: "Name",
  phone: "Phone number",
  invoiceNumber: "Invoice number"
};
var isDuplicateKeyError = (err) => typeof err === "object" && err !== null && err.code === 11e3;
var errorHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message, details: err.details }
    });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "Invalid request", details: err.issues }
    });
    return;
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.entries(err.errors).map(([path, e]) => ({
      path: path.split("."),
      message: e.message
    }));
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: details[0]?.message ?? "Invalid data", details }
    });
    return;
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: { code: "BAD_REQUEST", message: `Invalid value for ${err.path}` } });
    return;
  }
  if (isDuplicateKeyError(err)) {
    const field = Object.keys(err.keyValue ?? err.keyPattern ?? {})[0] ?? "value";
    const message = `${FIELD_LABELS[field] ?? field} is already in use`;
    res.status(409).json({ error: { code: "CONFLICT", message, details: [{ path: [field], message }] } });
    return;
  }
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: { code: "BAD_REQUEST", message: "Malformed JSON body" } });
    return;
  }
  logger.error({ err }, "Unhandled error");
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: isProduction ? "Something went wrong" : String(err?.message ?? err)
    }
  });
};

// src/routes/index.ts
import { Router as Router17 } from "express";

// src/modules/assistant/routes.ts
import { Router } from "express";

// src/middleware/auth.ts
import { isValidObjectId } from "mongoose";
var authenticate = async (req, _res, next) => {
  const header = req.get("authorization");
  if (!header?.startsWith("Bearer ")) throw AppError.unauthorized();
  const { userId } = await verifyAccessToken(header.slice("Bearer ".length).trim());
  const user = isValidObjectId(userId) ? await UserModel.findById(userId).lean() : null;
  if (!user || !user.isActive) {
    throw new AppError(401, "Your account is no longer active", "ACCOUNT_INACTIVE");
  }
  req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role };
  next();
};
function requirePermission(...permissions) {
  return (req, _res, next) => {
    if (!req.user) throw AppError.unauthorized();
    if (!permissions.every((p) => can(req.user.role, p))) throw AppError.forbidden();
    next();
  };
}

// src/utils/audit.ts
async function audit(req, action, entity, entityId, details) {
  try {
    await AuditLogModel.create({
      user: req.user?.id,
      action,
      entity,
      entityId,
      details,
      ip: req.ip
    });
  } catch (err) {
    logger.error({ err, action }, "Failed to write audit log");
  }
}

// src/modules/settings/service.ts
async function getShopSettings(session) {
  const s = await SettingsModel.findOne({}, null, { session }).lean();
  if (!s) {
    throw new AppError(
      409,
      "Shop settings are not set up yet (run the seed or add them first)",
      "SETTINGS_MISSING"
    );
  }
  const address = s.address && Object.values(s.address).some(Boolean) ? s.address : void 0;
  return {
    shopName: s.shopName,
    ...s.legalName && { legalName: s.legalName },
    gstin: s.gstin,
    stateCode: s.stateCode,
    ...address && {
      address: {
        ...address.line1 && { line1: address.line1 },
        ...address.line2 && { line2: address.line2 },
        ...address.city && { city: address.city },
        ...address.pincode && { pincode: address.pincode }
      }
    },
    ...s.phone && { phone: s.phone },
    ...s.email && { email: s.email },
    invoicePrefix: s.invoicePrefix ?? "INV",
    purchaseOrderPrefix: s.purchaseOrderPrefix ?? "PO",
    returnPrefix: s.returnPrefix ?? "RET",
    ...s.invoiceFooter && { invoiceFooter: s.invoiceFooter }
  };
}

// src/modules/assistant/provider.ts
var toGemini = (part) => "text" in part ? { text: part.text } : "call" in part ? { functionCall: { name: part.call.name, args: part.call.args } } : { functionResponse: { name: part.result.name, response: part.result.response } };
var GeminiProvider = class {
  constructor(apiKey, model, timeoutMs = 6e4) {
    this.apiKey = apiKey;
    this.model = model;
    this.timeoutMs = timeoutMs;
  }
  apiKey;
  model;
  timeoutMs;
  async generate({ system, turns, tools, signal }) {
    const request = {
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role, parts: t.raw ?? t.parts.map(toGemini) })),
      tools: [{ functionDeclarations: tools }]
    };
    const thinkingConfig = /^gemini-2\./.test(this.model) ? { thinkingBudget: 512 } : { thinkingLevel: "low" };
    let res = await this.post({ ...request, generationConfig: { thinkingConfig } }, signal);
    if (res.status === 400) {
      const detail = await res.clone().text().catch(() => "");
      if (/thinking/i.test(detail)) res = await this.post(request, signal);
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      if (/API_KEY_INVALID|API key not valid/.test(detail)) {
        throw new AppError(
          503,
          "The GEMINI_API_KEY is not valid. Check it in the API settings.",
          "ASSISTANT_UNAVAILABLE"
        );
      }
      if (res.status === 404) {
        throw new AppError(
          503,
          `The Gemini model "${this.model}" is not available to this API key. Set GEMINI_MODEL to a current model, for example gemini-flash-latest.`,
          "ASSISTANT_UNAVAILABLE"
        );
      }
      const busy = res.status === 429 || res.status === 503;
      throw new AppError(
        503,
        busy ? "The AI assistant is busy (free-tier limit). Try again in a minute." : `The AI assistant returned an error (${res.status}). Check GEMINI_API_KEY and GEMINI_MODEL.`,
        "ASSISTANT_UNAVAILABLE"
      );
    }
    const body = await res.json();
    const raw = body.candidates?.[0]?.content?.parts ?? [];
    const parts = raw.flatMap(
      (p) => p.functionCall ? [{ call: { name: p.functionCall.name, args: p.functionCall.args ?? {} } }] : p.text && !p.thought ? [{ text: p.text }] : []
    );
    return { role: "model", parts, raw };
  }
  async post(body, signal) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    try {
      return await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        signal: AbortSignal.any([AbortSignal.timeout(this.timeoutMs), ...signal ? [signal] : []]),
        body: JSON.stringify(body)
      });
    } catch (err) {
      const timedOut = err instanceof DOMException && err.name === "TimeoutError";
      throw new AppError(
        503,
        timedOut ? "The AI assistant took too long to answer. Try again, or ask a simpler question." : "The AI assistant could not be reached. Check the internet connection and try again.",
        "ASSISTANT_UNAVAILABLE"
      );
    }
  }
};

// src/modules/products/service.ts
import mongoose2 from "mongoose";
var OPEN_PO_STATUSES = ["ordered", "partially_received"];
async function onOrderFor(ids) {
  if (ids.length === 0) return /* @__PURE__ */ new Map();
  const rows = await PurchaseOrderModel.aggregate([
    { $match: { status: { $in: OPEN_PO_STATUSES }, "items.product": { $in: ids } } },
    { $unwind: "$items" },
    { $match: { "items.product": { $in: ids } } },
    {
      $group: {
        _id: "$items.product",
        quantity: { $sum: { $subtract: ["$items.quantity", "$items.receivedQuantity"] } }
      }
    }
  ]);
  return new Map(rows.map((r) => [String(r._id), r.quantity]));
}
async function toDtos(products) {
  const categoryIds = [...new Set(products.map((p) => String(p.category)))];
  const supplierIds = [
    ...new Set(products.flatMap((p) => p.preferredSupplier ? [String(p.preferredSupplier)] : []))
  ];
  const [categories, suppliers, onOrder] = await Promise.all([
    CategoryModel.find({ _id: { $in: categoryIds } }, { name: 1 }).lean(),
    SupplierModel.find({ _id: { $in: supplierIds } }, { name: 1 }).lean(),
    onOrderFor(products.map((p) => p._id))
  ]);
  const categoryName = new Map(categories.map((c) => [String(c._id), c.name]));
  const supplierName = new Map(suppliers.map((s) => [String(s._id), s.name]));
  return products.map((p) => ({
    id: String(p._id),
    sku: p.sku,
    ...p.barcode && { barcode: p.barcode },
    name: p.name,
    ...p.description && { description: p.description },
    category: { id: String(p.category), name: categoryName.get(String(p.category)) ?? "Unknown" },
    ...p.brand && { brand: p.brand },
    unit: p.unit,
    hsnCode: p.hsnCode,
    gstRate: p.gstRate,
    costPrice: p.costPrice,
    sellingPrice: p.sellingPrice,
    ...p.mrp != null && { mrp: p.mrp },
    taxInclusive: p.taxInclusive ?? true,
    stock: p.stock,
    reorderLevel: p.reorderLevel,
    reorderQuantity: p.reorderQuantity,
    packSize: p.packSize ?? 1,
    stockStatus: stockStatus(p.stock, p.reorderLevel),
    onOrder: onOrder.get(String(p._id)) ?? 0,
    ...p.preferredSupplier && {
      preferredSupplier: {
        id: String(p.preferredSupplier),
        name: supplierName.get(String(p.preferredSupplier)) ?? "Unknown"
      }
    },
    ...p.imageUrl && { imageUrl: p.imageUrl },
    isActive: p.isActive ?? true,
    createdAt: iso(p.createdAt),
    updatedAt: iso(p.updatedAt)
  }));
}
var SORTS = {
  name: { name: 1 },
  "-name": { name: -1 },
  sku: { sku: 1 },
  stock: { stock: 1 },
  "-stock": { stock: -1 },
  sellingPrice: { sellingPrice: 1 },
  "-sellingPrice": { sellingPrice: -1 },
  "-updatedAt": { updatedAt: -1 }
};
async function listProducts(query) {
  const filter = {};
  if (query.status !== "all") filter.isActive = query.status === "active";
  if (query.category) filter.category = toObjectId(query.category);
  if (query.supplier) filter.preferredSupplier = toObjectId(query.supplier);
  if (query.search) {
    const pattern = containsPattern(query.search);
    filter.$or = [{ name: pattern }, { sku: pattern }, { barcode: pattern }, { brand: pattern }];
  }
  if (query.stock === "out") filter.stock = { $lte: 0 };
  if (query.stock === "low")
    filter.$expr = { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", "$reorderLevel"] }] };
  if (query.stock === "ok") filter.$expr = { $gt: ["$stock", "$reorderLevel"] };
  const [products, total] = await Promise.all([
    ProductModel.find(filter).collation({ locale: "en" }).sort({ ...SORTS[query.sort], _id: 1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    ProductModel.countDocuments(filter)
  ]);
  return { data: await toDtos(products), page: query.page, pageSize: query.pageSize, total };
}
async function findOr404(id) {
  const product = await ProductModel.findById(toObjectId(id, "Product not found"));
  if (!product) throw AppError.notFound("Product not found");
  return product;
}
async function getProduct(id) {
  const [dto] = await toDtos([(await findOr404(id)).toObject()]);
  return dto;
}
async function lookupProduct(code) {
  const value = code.trim();
  const product = await ProductModel.findOne({
    isActive: true,
    $or: [{ barcode: value }, { sku: value.toUpperCase() }]
  }).lean();
  if (!product) throw AppError.notFound(`No product with barcode or SKU "${value}"`);
  const [dto] = await toDtos([product]);
  return dto;
}
async function checkReferences(input) {
  const [category, supplier] = await Promise.all([
    input.category ? CategoryModel.exists({ _id: input.category }) : true,
    input.preferredSupplier ? SupplierModel.exists({ _id: input.preferredSupplier }) : true
  ]);
  const details = [
    ...!category ? [{ path: ["category"], message: "Category not found" }] : [],
    ...!supplier ? [{ path: ["preferredSupplier"], message: "Supplier not found" }] : []
  ];
  if (details.length > 0) throw AppError.badRequest(details[0].message, details);
}
async function createProduct(input, userId) {
  await checkReferences(input);
  const { openingStock, ...fields } = input;
  const id = await mongoose2.connection.transaction(async (session) => {
    const [product] = await ProductModel.create([{ ...fields, stock: openingStock }], { session });
    if (openingStock > 0) {
      await StockMovementModel.create(
        [
          {
            product: product._id,
            type: "opening",
            quantity: openingStock,
            balanceAfter: openingStock,
            unitCost: product.costPrice,
            note: "Opening stock",
            createdBy: userId,
            occurredAt: /* @__PURE__ */ new Date()
          }
        ],
        { session }
      );
    }
    return product._id;
  });
  return getProduct(String(id));
}
var PRICE_FIELDS = ["costPrice", "sellingPrice", "mrp", "gstRate", "taxInclusive"];
async function updateProduct(id, input) {
  const product = await findOr404(id);
  await checkReferences(input);
  const merged = { ...product.toObject(), ...input };
  if (merged.mrp != null && merged.taxInclusive && merged.sellingPrice > merged.mrp) {
    throw AppError.badRequest("Selling price cannot be more than the MRP", [
      { path: ["sellingPrice"], message: "Selling price cannot be more than the MRP" }
    ]);
  }
  const priceChanges = Object.fromEntries(
    PRICE_FIELDS.filter((f) => f in input && input[f] !== product[f]).map((f) => [
      f,
      { from: product[f], to: input[f] }
    ])
  );
  const unset = ["barcode", "brand", "description", "preferredSupplier", "imageUrl", "mrp"].filter((f) => f in input && input[f] === void 0);
  product.set(input);
  for (const field of unset) product.set(field, void 0);
  await product.save();
  return { product: await getProduct(id), priceChanges };
}

// src/modules/forecasting/history.ts
var HISTORY_DAYS = 371;
var dayOf = (field) => ({
  $dateToString: { format: "%Y-%m-%d", date: field, timezone: BUSINESS_TIME_ZONE }
});
async function loadDemandHistories(productIds, today) {
  const start = addDays(today, -HISTORY_DAYS);
  const days = daysOf(start, addDays(today, -1));
  const index = new Map(days.map((d, i) => [d, i]));
  const from = istDayRange(start).start;
  const until = istDayRange(today).start;
  const sold = await SaleModel.aggregate([
    { $match: { soldAt: { $gte: from, $lt: until }, status: { $ne: "cancelled" } } },
    { $unwind: "$items" },
    { $match: { "items.product": { $in: productIds } } },
    {
      $group: {
        _id: { product: "$items.product", day: dayOf("$soldAt") },
        quantity: { $sum: "$items.quantity" }
      }
    }
  ]);
  const closing = await StockMovementModel.aggregate([
    { $match: { product: { $in: productIds }, occurredAt: { $lt: until } } },
    { $sort: { occurredAt: 1, _id: 1 } },
    {
      $group: {
        _id: {
          product: "$product",
          day: { $cond: [{ $lt: ["$occurredAt", from] }, null, dayOf("$occurredAt")] }
        },
        balance: { $last: "$balanceAfter" }
      }
    }
  ]);
  const histories = /* @__PURE__ */ new Map();
  const balances = /* @__PURE__ */ new Map();
  for (const id of productIds) {
    histories.set(String(id), {
      start,
      quantities: days.map(() => 0),
      stockedOut: days.map(() => false)
    });
    balances.set(String(id), { byDay: days.map(() => void 0) });
  }
  for (const row of sold) {
    const i = index.get(row._id.day);
    const history = histories.get(String(row._id.product));
    if (i !== void 0 && history) history.quantities[i] = Math.round(row.quantity * 1e3) / 1e3;
  }
  for (const row of closing) {
    const b = balances.get(String(row._id.product));
    if (!b) continue;
    if (row._id.day === null) b.opening = row.balance;
    else {
      const i = index.get(row._id.day);
      if (i !== void 0) b.byDay[i] = row.balance;
    }
  }
  for (const [id, b] of balances) {
    const history = histories.get(id);
    let balance = b.opening;
    for (let i = 0; i < days.length; i++) {
      balance = b.byDay[i] ?? balance;
      history.stockedOut[i] = balance !== void 0 && balance <= 0;
    }
  }
  return histories;
}

// src/modules/forecasting/service.ts
var cache;
var accuracyCache;
async function cacheKey(today, productIds) {
  const until = istDayRange(today).start;
  const [sales, movements] = await Promise.all([
    SaleModel.countDocuments({ soldAt: { $lt: until } }),
    StockMovementModel.countDocuments({ occurredAt: { $lt: until } })
  ]);
  return `${today}|${sales}|${movements}|${productIds.map(String).join(",")}`;
}
async function getAnalysis(productIds) {
  const today = istDateKey(/* @__PURE__ */ new Date());
  const key = await cacheKey(today, productIds);
  if (cache?.key !== key) {
    const analysis = loadDemandHistories(productIds, today).then((histories) => ({
      asOf: addDays(today, -1),
      histories,
      models: new Map([...histories].map(([id, h]) => [id, fitDemandModel(h)]))
    }));
    cache = { key, analysis };
    analysis.catch(() => {
      if (cache?.analysis === analysis) cache = void 0;
    });
  }
  return { key, analysis: await cache.analysis };
}
var PRODUCT_FIELDS = {
  name: 1,
  sku: 1,
  unit: 1,
  stock: 1,
  reorderLevel: 1,
  packSize: 1,
  costPrice: 1,
  gstRate: 1,
  preferredSupplier: 1
};
var DEFAULT_LEAD_TIME = 7;
async function buildItems(filter = {}) {
  const products = await ProductModel.find({ isActive: true, ...filter }, PRODUCT_FIELDS).sort({ name: 1 }).lean();
  const all = await ProductModel.find({ isActive: true }, { _id: 1 }).sort({ _id: 1 }).lean();
  const { analysis } = await getAnalysis(all.map((p) => p._id));
  const [suppliers, onOrder] = await Promise.all([
    SupplierModel.find(
      { _id: { $in: products.flatMap((p) => p.preferredSupplier ? [p.preferredSupplier] : []) } },
      { name: 1, leadTimeDays: 1, isActive: 1 }
    ).lean(),
    onOrderFor(products.map((p) => p._id))
  ]);
  const supplierById = new Map(suppliers.map((s) => [String(s._id), s]));
  const items = products.map((p) => {
    const id = String(p._id);
    const model = analysis.models.get(id) ?? fitDemandModel({ start: analysis.asOf, quantities: [0], stockedOut: [false] });
    const supplier = p.preferredSupplier ? supplierById.get(String(p.preferredSupplier)) : void 0;
    const inputs = {
      stock: p.stock,
      onOrder: onOrder.get(id) ?? 0,
      leadTimeDays: supplier?.leadTimeDays ?? DEFAULT_LEAD_TIME,
      packSize: p.packSize ?? 1,
      reorderLevel: p.reorderLevel
    };
    const advice = adviseRestock(model, inputs);
    const item = {
      product: { id, name: p.name, sku: p.sku, unit: p.unit },
      ...supplier && {
        supplier: {
          id: String(supplier._id),
          name: supplier.name,
          leadTimeDays: supplier.leadTimeDays
        }
      },
      stock: inputs.stock,
      onOrder: inputs.onOrder,
      packSize: inputs.packSize,
      reorderLevel: inputs.reorderLevel,
      status: advice.status,
      method: model.method,
      dailyDemand: advice.dailyDemand,
      leadTimeDemand: advice.leadTimeDemand,
      safetyStock: advice.safetyStock,
      reorderPoint: advice.reorderPoint,
      suggestedQuantity: advice.suggestedQuantity,
      daysUntilStockout: advice.daysUntilStockout,
      ...advice.festival && { festival: advice.festival },
      reasons: restockReasons(model, advice, { ...inputs, unit: p.unit }),
      unitCost: p.costPrice,
      gstRate: p.gstRate
    };
    return { item, model, supplierActive: supplier?.isActive !== false };
  });
  return { analysis, items };
}
var STATUS_ORDER = ["reorder", "watch", "ordered", "ok", "new", "dead"];
var byUrgency = (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (a.daysUntilStockout ?? Infinity) - (b.daysUntilStockout ?? Infinity) || a.product.name.localeCompare(b.product.name);
async function getForecastOverview() {
  const { analysis, items } = await buildItems();
  const list = items.map((i) => i.item).sort(byUrgency);
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
  for (const item of list) counts[item.status]++;
  return { asOf: analysis.asOf, items: list, counts };
}
async function itemsToReorder(supplier) {
  const { items } = await buildItems(supplier ? { preferredSupplier: supplier } : {});
  return items.filter((i) => i.item.status === "reorder").map((i) => ({ ...i.item, supplierActive: i.supplierActive })).sort(byUrgency);
}
async function forecastItemsFor(ids) {
  const { items } = await buildItems({ _id: { $in: ids } });
  return new Map(items.map((i) => [i.item.product.id, i.item]));
}
async function getProductForecast(id) {
  const productId = toObjectId(id, "Product not found");
  const { analysis, items } = await buildItems({ _id: productId });
  const found = items[0];
  if (!found) {
    const exists = await ProductModel.exists({ _id: productId });
    throw exists ? AppError.conflict("This product is inactive, so it is not forecast") : AppError.notFound("Product not found");
  }
  const history = analysis.histories.get(id);
  const { model } = found;
  const recent2 = history ? history.quantities.slice(-56).map((quantity, i, arr) => ({
    date: addDays(analysis.asOf, i - arr.length + 1),
    quantity,
    stockedOut: history.stockedOut[history.stockedOut.length - arr.length + i]
  })) : [];
  const result = history && model.method === "holt-winters" ? backtest(history) : void 0;
  return {
    item: found.item,
    history: recent2,
    forecast: forecastDemand(model, 28),
    model: {
      method: model.method,
      alpha: model.alpha,
      beta: model.beta,
      gamma: model.gamma,
      historyDays: model.historyDays,
      season: model.season.map((v) => Math.round(v * 100) / 100),
      festivalUplift: model.festivalUplift,
      generalUplift: model.generalUplift
    },
    ...result && { backtest: result }
  };
}
var pct = (value) => Math.round(value * 1e3) / 10;
async function getForecastAccuracy() {
  const all = await ProductModel.find({ isActive: true }, { _id: 1 }).sort({ _id: 1 }).lean();
  const { key, analysis } = await getAnalysis(all.map((p) => p._id));
  if (accuracyCache?.key === key) return accuracyCache.accuracy;
  let mapeSum = 0;
  let baselineMapeSum = 0;
  let weeks = 0;
  let products = 0;
  const t = { actual: 0, forecast: 0, error: 0, baselineForecast: 0, baselineError: 0 };
  for (const [id, history] of analysis.histories) {
    if (analysis.models.get(id)?.method !== "holt-winters") continue;
    if ((analysis.models.get(id)?.daysSinceSale ?? 0) > 28) continue;
    const result = backtest(history);
    if (!result) continue;
    products++;
    weeks += result.weeks;
    mapeSum += result.mape * result.weeks;
    baselineMapeSum += result.baselineMape * result.weeks;
    for (const k of Object.keys(t)) t[k] += result.totals[k];
  }
  const accuracy = weeks === 0 || t.actual <= 0 ? null : {
    mape: Math.round(mapeSum / weeks * 10) / 10,
    wape: pct(t.error / t.actual),
    bias: pct(t.forecast / t.actual - 1),
    baseline: {
      mape: Math.round(baselineMapeSum / weeks * 10) / 10,
      wape: pct(t.baselineError / t.actual),
      bias: pct(t.baselineForecast / t.actual - 1)
    },
    products,
    weeks
  };
  accuracyCache = { key, accuracy };
  return accuracy;
}

// src/modules/reports/aggregates.ts
function periodRange({ from, to }) {
  return { start: istDayRange(from).start, end: istDayRange(to).end };
}
var dayOf2 = (field) => ({
  $dateToString: { format: "%Y-%m-%d", date: field, timezone: BUSINESS_TIME_ZONE }
});
var lineCost = { $multiply: ["$$i.unitCost", "$$i.quantity"] };
var NO_PARTS = {
  bills: 0,
  grossSales: 0,
  taxable: 0,
  tax: 0,
  cost: 0,
  returns: 0,
  refunds: 0,
  returnedTaxable: 0,
  returnedTax: 0,
  costBack: 0
};
function toTotals(p) {
  const netSales = p.grossSales - p.refunds;
  const netTaxable = p.taxable - p.returnedTaxable;
  const costOfGoods = Math.round(p.cost - p.costBack);
  const grossProfit = netTaxable - costOfGoods;
  return {
    bills: p.bills,
    grossSales: p.grossSales,
    refunds: p.refunds,
    returns: p.returns,
    netSales,
    netTaxable,
    netTax: p.tax - p.returnedTax,
    costOfGoods,
    grossProfit,
    margin: marginPercent(grossProfit, netTaxable),
    averageBill: p.bills ? Math.round(netSales / p.bills) : 0
  };
}
var add = (a, b) => {
  const out = { ...a };
  for (const key of Object.keys(NO_PARTS)) out[key] += b[key] ?? 0;
  return out;
};
async function dailyTotals(period) {
  const { start, end } = periodRange(period);
  const [sales, returns] = await Promise.all([
    SaleModel.aggregate([
      { $match: { soldAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: dayOf2("$soldAt"),
          bills: { $sum: 1 },
          grossSales: { $sum: "$grandTotal" },
          taxable: { $sum: "$taxable" },
          tax: { $sum: "$totalTax" },
          cost: { $sum: { $sum: { $map: { input: "$items", as: "i", in: lineCost } } } }
        }
      }
    ]),
    SaleReturnModel.aggregate([
      { $match: { returnedAt: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: dayOf2("$returnedAt"),
          returns: { $sum: 1 },
          refunds: { $sum: "$totalRefund" },
          returnedTaxable: { $sum: "$taxable" },
          returnedTax: { $sum: { $add: ["$cgst", "$sgst", "$igst"] } },
          costBack: {
            $sum: {
              $sum: {
                $map: {
                  input: {
                    $filter: { input: "$items", as: "i", cond: { $ne: ["$$i.restock", false] } }
                  },
                  as: "i",
                  in: lineCost
                }
              }
            }
          }
        }
      }
    ])
  ]);
  const byDay = /* @__PURE__ */ new Map();
  for (const row of [...sales, ...returns]) {
    byDay.set(row._id, add(byDay.get(row._id) ?? NO_PARTS, row));
  }
  let all = NO_PARTS;
  const daily = daysOf(period.from, period.to).map((date) => {
    const parts = byDay.get(date) ?? NO_PARTS;
    all = add(all, parts);
    return { date, ...toTotals(parts) };
  });
  return { daily, totals: toTotals(all) };
}
function sumPoints(points) {
  const bills = points.reduce((s, p) => s + p.bills, 0);
  const sum = (key) => points.reduce((s, p) => s + p[key], 0);
  const netSales = sum("grossSales") - sum("refunds");
  const grossProfit = sum("netTaxable") - sum("costOfGoods");
  return {
    bills,
    grossSales: sum("grossSales"),
    refunds: sum("refunds"),
    returns: sum("returns"),
    netSales,
    netTaxable: sum("netTaxable"),
    netTax: sum("netTax"),
    costOfGoods: sum("costOfGoods"),
    grossProfit,
    margin: marginPercent(grossProfit, sum("netTaxable")),
    averageBill: bills ? Math.round(netSales / bills) : 0
  };
}
async function productTotals(period) {
  const { start, end } = periodRange(period);
  const [sold, returned] = await Promise.all([
    SaleModel.aggregate([
      { $match: { soldAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          name: { $last: "$items.name" },
          sku: { $last: "$items.sku" },
          unit: { $last: "$items.unit" },
          quantity: { $sum: "$items.quantity" },
          sales: { $sum: "$items.total" },
          taxable: { $sum: "$items.taxable" },
          cost: { $sum: { $multiply: ["$items.unitCost", "$items.quantity"] } }
        }
      }
    ]),
    SaleReturnModel.aggregate([
      { $match: { returnedAt: { $gte: start, $lt: end } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          name: { $last: "$items.name" },
          sku: { $last: "$items.sku" },
          unit: { $last: "$items.unit" },
          quantity: { $sum: "$items.quantity" },
          refunds: { $sum: "$items.total" },
          taxable: { $sum: "$items.taxable" },
          costBack: {
            $sum: {
              $cond: [
                { $ne: ["$items.restock", false] },
                { $multiply: ["$items.unitCost", "$items.quantity"] },
                0
              ]
            }
          }
        }
      }
    ])
  ]);
  const rows = /* @__PURE__ */ new Map();
  for (const s of sold) {
    rows.set(String(s._id), {
      product: s._id,
      name: s.name,
      sku: s.sku,
      unit: s.unit,
      quantitySold: s.quantity,
      quantityReturned: 0,
      sales: s.sales,
      taxable: s.taxable,
      cost: s.cost,
      profit: 0
    });
  }
  for (const r of returned) {
    const row = rows.get(String(r._id)) ?? {
      product: r._id,
      name: r.name,
      sku: r.sku,
      unit: r.unit,
      quantitySold: 0,
      quantityReturned: 0,
      sales: 0,
      taxable: 0,
      cost: 0,
      profit: 0
    };
    row.quantityReturned += r.quantity;
    row.sales -= r.refunds;
    row.taxable -= r.taxable;
    row.cost -= r.costBack;
    rows.set(String(r._id), row);
  }
  return [...rows.values()].map((r) => {
    const cost = Math.round(r.cost);
    return {
      ...r,
      quantitySold: Math.round(r.quantitySold * 1e3) / 1e3,
      quantityReturned: Math.round(r.quantityReturned * 1e3) / 1e3,
      cost,
      profit: r.taxable - cost
    };
  });
}
async function paymentTotals(period) {
  const { start, end } = periodRange(period);
  const rows = await SaleModel.aggregate([
    { $match: { soldAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } },
    { $unwind: "$payments" },
    {
      $group: { _id: "$payments.method", bills: { $sum: 1 }, amount: { $sum: "$payments.amount" } }
    },
    { $sort: { amount: -1 } }
  ]);
  return rows.map((r) => ({ method: r._id, bills: r.bills, amount: r.amount }));
}

// src/modules/inventory/service.ts
import mongoose3 from "mongoose";

// src/modules/inventory/ledger.ts
var round3 = (value) => Math.round(value * 1e3) / 1e3;
async function recordMovement(input, session) {
  const quantity = round3(input.quantity);
  if (quantity === 0) throw new Error("A stock movement cannot be zero");
  const product = await ProductModel.findOneAndUpdate(
    { _id: input.product, ...quantity < 0 && { stock: { $gte: -quantity } } },
    [{ $set: { stock: { $round: [{ $add: ["$stock", quantity] }, 3] } } }],
    {
      session,
      returnDocument: "after",
      updatePipeline: true,
      timestamps: false,
      projection: { name: 1, stock: 1, costPrice: 1 }
    }
  ).lean();
  if (!product) {
    const existing = await ProductModel.findById(
      input.product,
      { name: 1, stock: 1 },
      { session }
    ).lean();
    if (!existing) throw AppError.notFound("Product not found");
    throw new AppError(
      409,
      `Not enough stock of ${existing.name}: ${existing.stock} available`,
      "INSUFFICIENT_STOCK",
      [
        {
          product: String(existing._id),
          name: existing.name,
          available: existing.stock,
          requested: -quantity
        }
      ]
    );
  }
  const [movement] = await StockMovementModel.create(
    [
      {
        product: product._id,
        type: input.type,
        quantity,
        balanceAfter: product.stock,
        unitCost: input.unitCost ?? product.costPrice,
        ...input.ref && { refModel: input.ref.model, refId: input.ref.id },
        ...input.reason && { reason: input.reason },
        ...input.note && { note: input.note },
        createdBy: input.userId,
        occurredAt: input.occurredAt ?? /* @__PURE__ */ new Date()
      }
    ],
    { session }
  );
  return {
    product: { id: String(product._id), name: product.name },
    before: round3(product.stock - quantity),
    after: product.stock,
    movementId: movement._id
  };
}

// src/modules/inventory/service.ts
async function adjustStock(input, userId) {
  return mongoose3.connection.transaction(async (session) => {
    const ids = input.items.map((i) => toObjectId(i.product, "Product not found"));
    const products = await ProductModel.find(
      { _id: { $in: ids } },
      { name: 1, unit: 1, stock: 1 },
      { session }
    ).lean();
    const byId = new Map(products.map((p) => [String(p._id), p]));
    const result = { adjusted: [], unchanged: [] };
    for (const [index, item] of input.items.entries()) {
      const product = byId.get(item.product);
      const field = (message) => AppError.badRequest(message, [{ path: ["items", index, "quantity"], message }]);
      if (!product)
        throw AppError.badRequest("Product not found", [
          { path: ["items", index, "product"], message: "Product not found" }
        ]);
      if (!allowsFractions(product.unit) && !Number.isInteger(item.quantity)) {
        throw field(`${product.name} is counted in whole ${product.unit}`);
      }
      const change = item.mode === "set" ? round3(item.quantity - product.stock) : item.quantity;
      const ref = { id: String(product._id), name: product.name };
      if (change === 0) {
        result.unchanged.push(ref);
        continue;
      }
      if (REDUCING_REASONS.includes(input.reason) && change > 0) {
        throw field(
          `The count for ${product.name} is higher than current stock; use "Stock count correction"`
        );
      }
      if (product.stock + change < 0) {
        throw field(`Only ${product.stock} ${product.unit} of ${product.name} in stock`);
      }
      const moved = await recordMovement(
        {
          product: product._id,
          type: "adjustment",
          quantity: change,
          reason: input.reason,
          note: input.note,
          userId
        },
        session
      );
      result.adjusted.push({ product: ref, before: moved.before, after: moved.after, change });
    }
    return result;
  });
}
async function documentNumbers(movements) {
  const ids = (model) => movements.filter((m) => m.refModel === model && m.refId).map((m) => m.refId);
  const [sales, orders, returns] = await Promise.all([
    SaleModel.find({ _id: { $in: ids("Sale") } }, { invoiceNumber: 1 }).lean(),
    PurchaseOrderModel.find({ _id: { $in: ids("PurchaseOrder") } }, { poNumber: 1 }).lean(),
    SaleReturnModel.find({ _id: { $in: ids("SaleReturn") } }, { returnNumber: 1 }).lean()
  ]);
  return new Map([
    ...sales.map((s) => [String(s._id), s.invoiceNumber]),
    ...orders.map((o) => [String(o._id), o.poNumber]),
    ...returns.map((r) => [String(r._id), r.returnNumber])
  ]);
}
async function listMovements(query, { includeCost }) {
  const filter = {};
  if (query.product) filter.product = toObjectId(query.product, "Product not found");
  if (query.type) filter.type = query.type;
  if (query.from || query.to) {
    filter.occurredAt = {
      ...query.from && { $gte: istDayRange(query.from).start },
      ...query.to && { $lt: istDayRange(query.to).end }
    };
  }
  const [movements, total] = await Promise.all([
    StockMovementModel.find(filter).sort({ occurredAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    StockMovementModel.countDocuments(filter)
  ]);
  const [products, users, numbers] = await Promise.all([
    ProductModel.find(
      { _id: { $in: movements.map((m) => m.product) } },
      { name: 1, sku: 1, unit: 1 }
    ).lean(),
    UserModel.find(
      { _id: { $in: movements.flatMap((m) => m.createdBy ? [m.createdBy] : []) } },
      { name: 1 }
    ).lean(),
    documentNumbers(movements)
  ]);
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const userName = new Map(users.map((u) => [String(u._id), u.name]));
  const data = movements.map((m) => {
    const product = productById.get(String(m.product));
    const number = m.refId ? numbers.get(String(m.refId)) : void 0;
    return {
      id: String(m._id),
      product: {
        id: String(m.product),
        name: product?.name ?? "Deleted product",
        sku: product?.sku ?? "",
        unit: product?.unit ?? "pcs"
      },
      type: m.type,
      quantity: m.quantity,
      balanceAfter: m.balanceAfter,
      ...includeCost && m.unitCost != null && { unitCost: m.unitCost, value: Math.round(m.quantity * m.unitCost) },
      ...m.reason && { reason: m.reason },
      ...m.note && { note: m.note },
      ...m.refModel && m.refId && number && { reference: { kind: m.refModel, id: String(m.refId), number } },
      ...m.createdBy && {
        createdBy: {
          id: String(m.createdBy),
          name: userName.get(String(m.createdBy)) ?? "Unknown"
        }
      },
      occurredAt: iso(m.occurredAt)
    };
  });
  return { data, page: query.page, pageSize: query.pageSize, total };
}
async function inventorySummary() {
  const rows = await ProductModel.aggregate([
    { $match: { isActive: true } },
    {
      $group: {
        _id: "$category",
        costValue: { $sum: { $multiply: ["$stock", "$costPrice"] } },
        retailValue: { $sum: { $multiply: ["$stock", "$sellingPrice"] } },
        products: { $sum: 1 },
        lowStock: {
          $sum: {
            $cond: [
              { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", "$reorderLevel"] }] },
              1,
              0
            ]
          }
        },
        outOfStock: { $sum: { $cond: [{ $lte: ["$stock", 0] }, 1, 0] } }
      }
    }
  ]);
  const categories = await CategoryModel.find(
    { _id: { $in: rows.map((r) => r._id) } },
    { name: 1 }
  ).lean();
  const categoryName = new Map(categories.map((c) => [String(c._id), c.name]));
  const since = new Date(Date.now() - 30 * 864e5);
  const writeOffs = await StockMovementModel.aggregate([
    {
      $match: {
        type: "adjustment",
        reason: { $in: [...REDUCING_REASONS] },
        occurredAt: { $gte: since }
      }
    },
    {
      $group: {
        _id: "$reason",
        value: { $sum: { $multiply: [{ $abs: "$quantity" }, "$unitCost"] } }
      }
    }
  ]);
  const totals = rows.reduce(
    (acc, r) => ({
      costValue: acc.costValue + r.costValue,
      retailValue: acc.retailValue + r.retailValue,
      products: acc.products + r.products,
      lowStock: acc.lowStock + r.lowStock,
      outOfStock: acc.outOfStock + r.outOfStock
    }),
    { costValue: 0, retailValue: 0, products: 0, lowStock: 0, outOfStock: 0 }
  );
  return {
    ...totals,
    costValue: Math.round(totals.costValue),
    retailValue: Math.round(totals.retailValue),
    byCategory: rows.map((r) => ({
      category: { id: String(r._id), name: categoryName.get(String(r._id)) ?? "Unknown" },
      costValue: Math.round(r.costValue),
      retailValue: Math.round(r.retailValue),
      products: r.products,
      lowStock: r.lowStock,
      outOfStock: r.outOfStock
    })).sort((a, b) => b.costValue - a.costValue),
    writeOffs30d: {
      value: Math.round(writeOffs.reduce((sum, w) => sum + w.value, 0)),
      byReason: writeOffs.map((w) => ({ reason: w._id, value: Math.round(w.value) })).sort((a, b) => b.value - a.value)
    }
  };
}

// src/modules/reports/service.ts
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var longDate = (dateKey) => {
  const [y, m, d] = dateKey.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
var periodLabel = (p) => p.from === p.to ? longDate(p.from) : `${longDate(p.from)} \u2013 ${longDate(p.to)}`;
function resolvePeriod(query, fallback) {
  if (query.from && query.to) return { from: query.from, to: query.to };
  const preset = presetPeriod(fallback);
  if (query.from) return { from: query.from, to: query.from > preset.to ? query.from : preset.to };
  if (query.to) return { from: query.to < preset.from ? query.to : preset.from, to: query.to };
  return preset;
}
async function needsRestock(limit) {
  const rows = await ProductModel.aggregate([
    { $match: { isActive: true, $expr: { $lte: ["$stock", "$reorderLevel"] } } },
    {
      $addFields: {
        cover: {
          $cond: [{ $gt: ["$reorderLevel", 0] }, { $divide: ["$stock", "$reorderLevel"] }, 0]
        }
      }
    },
    { $sort: { cover: 1, name: 1 } },
    { $limit: limit },
    { $project: { name: 1, unit: 1, stock: 1, reorderLevel: 1 } }
  ]);
  const onOrder = await onOrderFor(rows.map((r) => r._id));
  return rows.map((r) => ({
    id: String(r._id),
    name: r.name,
    unit: r.unit,
    stock: r.stock,
    reorderLevel: r.reorderLevel,
    onOrder: onOrder.get(String(r._id)) ?? 0
  }));
}
async function getDashboard(query) {
  const period = resolvePeriod(query, "last30");
  const previous = previousPeriod(period.from, period.to);
  const [current, before, products, payments, stock, restock] = await Promise.all([
    dailyTotals(period),
    dailyTotals(previous),
    productTotals(period),
    paymentTotals(period),
    inventorySummary(),
    needsRestock(6)
  ]);
  return {
    period,
    previous,
    totals: current.totals,
    previousTotals: before.totals,
    daily: current.daily,
    topProducts: products.filter((p) => p.sales > 0).sort((a, b) => b.sales - a.sales).slice(0, 5).map((p) => ({
      product: { id: String(p.product), name: p.name, unit: p.unit },
      quantity: Math.round((p.quantitySold - p.quantityReturned) * 1e3) / 1e3,
      sales: p.sales,
      profit: p.profit
    })),
    payments,
    stock: {
      costValue: stock.costValue,
      retailValue: stock.retailValue,
      products: stock.products,
      lowStock: stock.lowStock,
      outOfStock: stock.outOfStock,
      needsRestock: restock
    }
  };
}
var money = (key, label) => ({ key, label, type: "money" });
var num = (key, label) => ({ key, label, type: "number" });
var pct2 = (key, label) => ({ key, label, type: "percent" });
var text = (key, label) => ({ key, label, type: "text" });
var round32 = (n) => Math.round(n * 1e3) / 1e3;
var tradingColumns = [
  num("bills", "Bills"),
  money("grossSales", "Sales"),
  money("refunds", "Refunds"),
  money("netSales", "Net sales"),
  money("netTax", "GST"),
  money("netTaxable", "Taxable value"),
  money("costOfGoods", "Cost of goods"),
  money("grossProfit", "Gross profit"),
  pct2("margin", "Margin")
];
var tradingRow = (t) => ({
  bills: t.bills,
  grossSales: t.grossSales,
  refunds: t.refunds,
  netSales: t.netSales,
  netTax: t.netTax,
  netTaxable: t.netTaxable,
  costOfGoods: t.costOfGoods,
  grossProfit: t.grossProfit,
  margin: t.margin
});
function report(kind, title, period, highlights2, sections) {
  return {
    kind,
    title,
    subtitle: period ? periodLabel(period) : `As of ${longDate(istDateKey(/* @__PURE__ */ new Date()))}`,
    ...period && { period },
    highlights: highlights2,
    sections,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function salesReport(query) {
  const period = resolvePeriod(query, "thisMonth");
  const { start, end } = periodRange(period);
  const [{ daily, totals }, payments, cashiers] = await Promise.all([
    dailyTotals(period),
    paymentTotals(period),
    SaleModel.aggregate([
      { $match: { soldAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } },
      { $group: { _id: "$cashier", bills: { $sum: 1 }, sales: { $sum: "$grandTotal" } } },
      { $sort: { sales: -1 } }
    ])
  ]);
  const buckets = /* @__PURE__ */ new Map();
  for (const day of daily) {
    const key = bucketOf(day.date, query.groupBy);
    buckets.set(key, [...buckets.get(key) ?? [], day]);
  }
  const names = new Map(
    (await UserModel.find({ _id: { $in: cashiers.map((c) => c._id) } }, { name: 1 }).lean()).map(
      (u) => [String(u._id), u.name]
    )
  );
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  return report(
    "sales",
    "Sales report",
    period,
    [
      { label: "Net sales", value: totals.netSales, type: "money" },
      { label: "Gross profit", value: totals.grossProfit, type: "money" },
      { label: "Margin", value: totals.margin, type: "percent" },
      { label: "Bills", value: totals.bills, type: "number" },
      { label: "Average bill", value: totals.averageBill, type: "money" }
    ],
    [
      {
        id: "periods",
        title: { day: "By day", week: "By week", month: "By month" }[query.groupBy],
        description: "Sales on the day they were billed; refunds on the day the credit note was issued. Gross profit is the taxable value less the cost of the goods when they were sold.",
        columns: [text("period", "Period"), ...tradingColumns],
        rows: [...buckets.entries()].map(([key, points]) => ({
          bucket: key,
          period: bucketLabel(key, query.groupBy),
          ...tradingRow(sumPoints(points))
        })),
        totals: { period: "Total", ...tradingRow(totals) }
      },
      {
        id: "payments",
        title: "By payment method",
        description: "A split bill counts once for each method it used.",
        columns: [
          text("method", "Method"),
          num("bills", "Bills"),
          money("amount", "Amount"),
          pct2("share", "Share")
        ],
        rows: payments.map((p) => ({
          method: PAYMENT_METHOD_LABELS[p.method],
          bills: p.bills,
          amount: p.amount,
          share: paid ? Math.round(p.amount / paid * 1e3) / 10 : null
        })),
        totals: { method: "Total", bills: null, amount: paid, share: paid ? 100 : null },
        empty: "No sales in this period."
      },
      {
        id: "cashiers",
        title: "By cashier",
        columns: [
          text("cashier", "Cashier"),
          num("bills", "Bills"),
          money("sales", "Sales"),
          money("average", "Average bill")
        ],
        rows: cashiers.map((c) => ({
          cashier: names.get(String(c._id)) ?? "Unknown",
          bills: c.bills,
          sales: c.sales,
          average: Math.round(c.sales / c.bills)
        })),
        empty: "No sales in this period."
      }
    ]
  );
}
async function productCategories(ids) {
  const products = await ProductModel.find({ _id: { $in: ids } }, { category: 1 }).lean();
  const categories = await CategoryModel.find(
    { _id: { $in: [...new Set(products.map((p) => String(p.category)))] } },
    { name: 1 }
  ).lean();
  const categoryName = new Map(categories.map((c) => [String(c._id), c.name]));
  return new Map(
    products.map((p) => [
      String(p._id),
      { id: String(p.category), name: categoryName.get(String(p.category)) ?? "Uncategorised" }
    ])
  );
}
async function productsReport(query) {
  const period = resolvePeriod(query, "thisMonth");
  const all = await productTotals(period);
  const categoryOf = await productCategories(all.map((p) => p.product));
  const uncategorised = { id: "", name: "Removed product" };
  const rows = all.map((p) => ({ ...p, category: categoryOf.get(String(p.product)) ?? uncategorised })).filter((p) => !query.category || p.category.id === query.category).sort(
    (a, b) => query.sort === "profit" ? b.profit - a.profit : query.sort === "quantity" ? b.quantitySold - b.quantityReturned - (a.quantitySold - a.quantityReturned) : b.sales - a.sales
  );
  const sum = (key) => rows.reduce((s, r) => s + r[key], 0);
  const totalSales = sum("sales");
  const byCategory = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const c = byCategory.get(r.category.name) ?? {
      name: r.category.name,
      sales: 0,
      taxable: 0,
      profit: 0,
      products: 0
    };
    c.sales += r.sales;
    c.taxable += r.taxable;
    c.profit += r.profit;
    c.products += 1;
    byCategory.set(r.category.name, c);
  }
  const top = rows[0];
  return report(
    "products",
    "Product sales",
    period,
    [
      { label: "Net sales", value: totalSales, type: "money" },
      { label: "Gross profit", value: sum("profit"), type: "money" },
      { label: "Margin", value: marginPercent(sum("profit"), sum("taxable")), type: "percent" },
      {
        label: "Products sold",
        value: rows.filter((r) => r.quantitySold > 0).length,
        type: "number"
      },
      ...top ? [{ label: "Top product", value: top.name, type: "text" }] : []
    ],
    [
      {
        id: "products",
        title: "By product",
        description: "Quantities and amounts after returns in the same period. Line amounts, so the total can differ from the sales report by the bills\u2019 round-off.",
        columns: [
          text("product", "Product"),
          text("sku", "SKU"),
          text("category", "Category"),
          num("sold", "Sold"),
          num("returned", "Returned"),
          text("unit", "Unit"),
          money("sales", "Net sales"),
          money("taxable", "Taxable value"),
          money("cost", "Cost"),
          money("profit", "Gross profit"),
          pct2("margin", "Margin")
        ],
        rows: rows.map((r) => ({
          productId: String(r.product),
          product: r.name,
          sku: r.sku,
          category: r.category.name,
          sold: r.quantitySold,
          returned: r.quantityReturned,
          unit: r.unit,
          sales: r.sales,
          taxable: r.taxable,
          cost: r.cost,
          profit: r.profit,
          margin: marginPercent(r.profit, r.taxable)
        })),
        totals: {
          product: "Total",
          sales: totalSales,
          taxable: sum("taxable"),
          cost: sum("cost"),
          profit: sum("profit"),
          margin: marginPercent(sum("profit"), sum("taxable"))
        },
        empty: "Nothing sold in this period."
      },
      {
        id: "categories",
        title: "By category",
        columns: [
          text("category", "Category"),
          num("products", "Products"),
          money("sales", "Net sales"),
          pct2("share", "Share of sales"),
          money("profit", "Gross profit"),
          pct2("margin", "Margin")
        ],
        rows: [...byCategory.values()].sort((a, b) => b.sales - a.sales).map((c) => ({
          category: c.name,
          products: c.products,
          sales: c.sales,
          share: totalSales ? Math.round(c.sales / totalSales * 1e3) / 10 : null,
          profit: c.profit,
          margin: marginPercent(c.profit, c.taxable)
        })),
        empty: "Nothing sold in this period."
      }
    ]
  );
}
var NO_TAX = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
var addTax = (a, b, sign = 1) => ({
  taxable: a.taxable + sign * (b.taxable ?? 0),
  cgst: a.cgst + sign * (b.cgst ?? 0),
  sgst: a.sgst + sign * (b.sgst ?? 0),
  igst: a.igst + sign * (b.igst ?? 0)
});
var taxRow = (t) => ({
  taxable: t.taxable,
  cgst: t.cgst,
  sgst: t.sgst,
  igst: t.igst,
  tax: t.cgst + t.sgst + t.igst
});
var taxColumns = [
  money("taxable", "Taxable value"),
  money("cgst", "CGST"),
  money("sgst", "SGST"),
  money("igst", "IGST"),
  money("tax", "Total tax")
];
async function inputTax(period) {
  const { start, end } = periodRange(period);
  const orders = await PurchaseOrderModel.find(
    { "receipts.receivedAt": { $gte: start, $lt: end } },
    { poNumber: 1, supplier: 1, interState: 1, items: 1, receipts: 1 }
  ).lean();
  const suppliers = new Map(
    (await SupplierModel.find(
      { _id: { $in: orders.map((o) => o.supplier) } },
      { name: 1, gstin: 1 }
    ).lean()).map((s) => [String(s._id), s])
  );
  const rows = [];
  for (const po of orders) {
    for (const receipt of po.receipts) {
      if (receipt.receivedAt < start || receipt.receivedAt >= end) continue;
      let tax = NO_TAX;
      for (const item of receipt.items) {
        const line = po.items.find((i) => String(i.product) === String(item.product));
        if (!line) continue;
        const taxable = Math.round(line.unitCost * item.quantity);
        tax = addTax(tax, calculateGst(taxable, line.gstRate, po.interState));
      }
      const supplier = suppliers.get(String(po.supplier));
      rows.push({
        ...tax,
        receivedAt: receipt.receivedAt,
        poNumber: po.poNumber,
        supplier: supplier?.name ?? "Unknown supplier",
        ...supplier?.gstin && { gstin: supplier.gstin },
        ...receipt.supplierInvoiceNumber && { invoice: receipt.supplierInvoiceNumber }
      });
    }
  }
  return rows.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
}
async function gstReport(query) {
  const period = resolvePeriod(query, "lastMonth");
  const { start, end } = periodRange(period);
  const inPeriod = (field) => ({ [field]: { $gte: start, $lt: end } });
  const sold = { ...inPeriod("soldAt"), status: { $ne: "cancelled" } };
  const itemTax = {
    taxable: { $sum: "$items.taxable" },
    cgst: { $sum: "$items.cgst" },
    sgst: { $sum: "$items.sgst" },
    igst: { $sum: "$items.igst" }
  };
  const [salesByRate, returnsByRate, salesHsn, returnsHsn, b2b, creditNotes, itc] = await Promise.all([
    SaleModel.aggregate([
      { $match: sold },
      { $unwind: "$items" },
      {
        $group: {
          _id: {
            rate: "$items.gstRate",
            b2b: { $gt: [{ $strLenCP: { $ifNull: ["$customerSnapshot.gstin", ""] } }, 0] }
          },
          ...itemTax
        }
      }
    ]),
    SaleReturnModel.aggregate([
      { $match: inPeriod("returnedAt") },
      {
        $lookup: {
          from: "sales",
          localField: "sale",
          foreignField: "_id",
          pipeline: [{ $project: { gstin: "$customerSnapshot.gstin" } }],
          as: "invoice"
        }
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: {
            rate: "$items.gstRate",
            b2b: {
              $gt: [
                {
                  $strLenCP: {
                    $ifNull: [{ $arrayElemAt: ["$invoice.gstin", 0] }, ""]
                  }
                },
                0
              ]
            }
          },
          ...itemTax
        }
      }
    ]),
    SaleModel.aggregate([
      { $match: sold },
      { $unwind: "$items" },
      {
        $group: {
          _id: { hsn: "$items.hsnCode", rate: "$items.gstRate", unit: "$items.unit" },
          quantity: { $sum: "$items.quantity" },
          ...itemTax
        }
      }
    ]),
    SaleReturnModel.aggregate([
      { $match: inPeriod("returnedAt") },
      { $unwind: "$items" },
      {
        $group: {
          _id: { hsn: "$items.hsnCode", rate: "$items.gstRate", unit: "$items.unit" },
          quantity: { $sum: "$items.quantity" },
          ...itemTax
        }
      }
    ]),
    SaleModel.find(
      { ...sold, "customerSnapshot.gstin": { $type: "string", $ne: "" } },
      {
        invoiceNumber: 1,
        soldAt: 1,
        customerSnapshot: 1,
        placeOfSupply: 1,
        taxable: 1,
        totalTax: 1,
        grandTotal: 1
      }
    ).sort({ soldAt: 1 }).lean(),
    SaleReturnModel.find(inPeriod("returnedAt"), {
      returnNumber: 1,
      returnedAt: 1,
      invoiceNumber: 1,
      customerName: 1,
      taxable: 1,
      cgst: 1,
      sgst: 1,
      igst: 1,
      totalRefund: 1
    }).sort({ returnedAt: 1 }).lean(),
    inputTax(period)
  ]);
  const rates = /* @__PURE__ */ new Map();
  for (const [rows, sign] of [
    [salesByRate, 1],
    [returnsByRate, -1]
  ]) {
    for (const r of rows) {
      const key = `${r._id.rate}|${r._id.b2b}`;
      const current = rates.get(key) ?? { ...NO_TAX, rate: r._id.rate, b2b: r._id.b2b };
      rates.set(key, { ...addTax(current, r, sign), rate: r._id.rate, b2b: r._id.b2b });
    }
  }
  const outward = salesByRate.reduce((t, r) => addTax(t, r), NO_TAX);
  const credited = returnsByRate.reduce((t, r) => addTax(t, r), NO_TAX);
  const netOutward = addTax(outward, credited, -1);
  const credit = itc.reduce((t, r) => addTax(t, r), NO_TAX);
  const { payable, carriedForward } = gstSetOff(netOutward, credit);
  const heads = (h) => ({ ...h, tax: h.cgst + h.sgst + h.igst });
  const hsn = /* @__PURE__ */ new Map();
  for (const [rows, sign] of [
    [salesHsn, 1],
    [returnsHsn, -1]
  ]) {
    for (const r of rows) {
      const key = `${r._id.hsn}|${r._id.rate}|${r._id.unit}`;
      const current = hsn.get(key) ?? { ...NO_TAX, ...r._id, quantity: 0 };
      hsn.set(key, {
        ...current,
        ...addTax(current, r, sign),
        quantity: current.quantity + sign * r.quantity
      });
    }
  }
  const dateOf = (d) => longDate(istDateKey(d));
  const tax = (t) => t.cgst + t.sgst + t.igst;
  return report(
    "gst",
    "GST summary",
    period,
    [
      { label: "Output tax", value: tax(netOutward), type: "money" },
      { label: "Input tax credit", value: tax(credit), type: "money" },
      { label: "GST payable in cash", value: tax({ ...payable, taxable: 0 }), type: "money" },
      {
        label: "Credit carried forward",
        value: tax({ ...carriedForward, taxable: 0 }),
        type: "money"
      },
      { label: "Taxable sales", value: netOutward.taxable, type: "money" }
    ],
    [
      {
        id: "summary",
        title: "Tax liability",
        description: "To help prepare GSTR-1 and GSTR-3B. Input tax credit is from goods received in the period, set off in the order the GST rules require (IGST credit first). Check with your accountant before filing.",
        columns: [text("head", "Head"), ...taxColumns],
        rows: [
          { head: "Outward supplies (invoices)", ...taxRow(outward) },
          { head: "Less: credit notes", ...taxRow(credited) },
          { head: "Net outward supplies", ...taxRow(netOutward) },
          { head: "Input tax credit (purchases)", ...taxRow(credit) },
          { head: "Credit carried forward", taxable: null, ...heads(carriedForward) }
        ],
        totals: { head: "GST payable in cash", taxable: null, ...heads(payable) }
      },
      {
        id: "rates",
        title: "Outward supplies by rate",
        description: "B2B: invoices to customers with a GSTIN. After credit notes.",
        columns: [pct2("rate", "GST rate"), text("type", "Type"), ...taxColumns],
        rows: [...rates.values()].sort((a, b) => a.rate - b.rate || Number(b.b2b) - Number(a.b2b)).map((r) => ({ rate: r.rate, type: r.b2b ? "B2B" : "B2C", ...taxRow(r) })),
        totals: { rate: null, type: "Total", ...taxRow(netOutward) },
        empty: "No sales in this period."
      },
      {
        id: "hsn",
        title: "HSN summary",
        description: "As in GSTR-1 table 12, after credit notes.",
        columns: [
          text("hsn", "HSN"),
          pct2("rate", "GST rate"),
          text("unit", "Unit"),
          num("quantity", "Quantity"),
          ...taxColumns
        ],
        rows: [...hsn.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate).map((h) => ({
          hsn: h.hsn,
          rate: h.rate,
          unit: h.unit,
          quantity: round32(h.quantity),
          ...taxRow(h)
        })),
        empty: "No sales in this period."
      },
      {
        id: "b2b",
        title: "B2B invoices",
        description: "Invoices to registered customers, for GSTR-1 table 4.",
        columns: [
          text("invoice", "Invoice"),
          text("date", "Date"),
          text("customer", "Customer"),
          text("gstin", "GSTIN"),
          text("placeOfSupply", "Place of supply"),
          money("taxable", "Taxable value"),
          money("tax", "Tax"),
          money("total", "Invoice value")
        ],
        rows: b2b.map((s) => ({
          invoice: s.invoiceNumber,
          date: dateOf(s.soldAt),
          customer: s.customerSnapshot?.name ?? "",
          gstin: s.customerSnapshot?.gstin ?? "",
          placeOfSupply: `${s.placeOfSupply}-${getStateName(s.placeOfSupply) ?? ""}`,
          taxable: s.taxable,
          tax: s.totalTax,
          total: s.grandTotal
        })),
        totals: {
          invoice: `${b2b.length} invoices`,
          taxable: b2b.reduce((t, s) => t + s.taxable, 0),
          tax: b2b.reduce((t, s) => t + s.totalTax, 0),
          total: b2b.reduce((t, s) => t + s.grandTotal, 0)
        },
        empty: "No invoices to registered customers in this period."
      },
      {
        id: "credit-notes",
        title: "Credit notes",
        columns: [
          text("number", "Credit note"),
          text("date", "Date"),
          text("invoice", "Against invoice"),
          text("customer", "Customer"),
          money("taxable", "Taxable value"),
          money("tax", "Tax"),
          money("refund", "Refund")
        ],
        rows: creditNotes.map((r) => ({
          number: r.returnNumber,
          date: dateOf(r.returnedAt),
          invoice: r.invoiceNumber,
          customer: r.customerName ?? "Walk-in customer",
          taxable: r.taxable,
          tax: r.cgst + r.sgst + r.igst,
          refund: r.totalRefund
        })),
        totals: {
          number: `${creditNotes.length} credit notes`,
          taxable: credited.taxable,
          tax: tax(credited),
          refund: creditNotes.reduce((t, r) => t + r.totalRefund, 0)
        },
        empty: "No credit notes in this period."
      },
      {
        id: "itc",
        title: "Input tax credit",
        description: "Tax paid on goods received from suppliers in the period.",
        columns: [
          text("date", "Received"),
          text("po", "Purchase order"),
          text("supplier", "Supplier"),
          text("gstin", "GSTIN"),
          text("invoice", "Supplier invoice"),
          ...taxColumns
        ],
        rows: itc.map((r) => ({
          date: dateOf(r.receivedAt),
          po: r.poNumber,
          supplier: r.supplier,
          gstin: r.gstin ?? "",
          invoice: r.invoice ?? "",
          ...taxRow(r)
        })),
        totals: { date: "Total", ...taxRow(credit) },
        empty: "No goods received in this period."
      }
    ]
  );
}
var DEAD_AFTER_DAYS = 60;
var STATUS_LABELS = {
  out: "Out of stock",
  low: "Low",
  dead: `No sales in ${DEAD_AFTER_DAYS} days`,
  ok: "OK"
};
async function stockReport(query) {
  const now = Date.now();
  const since30 = new Date(now - 30 * 864e5);
  const [products, movements, summary] = await Promise.all([
    ProductModel.find(
      { isActive: true, ...query.category && { category: toObjectId(query.category) } },
      {
        name: 1,
        sku: 1,
        category: 1,
        unit: 1,
        stock: 1,
        costPrice: 1,
        sellingPrice: 1,
        reorderLevel: 1
      }
    ).collation({ locale: "en" }).sort({ name: 1 }).lean(),
    StockMovementModel.aggregate([
      { $match: { type: "sale" } },
      {
        $group: {
          _id: "$product",
          lastSold: { $max: "$occurredAt" },
          sold30: {
            $sum: { $cond: [{ $gte: ["$occurredAt", since30] }, { $abs: "$quantity" }, 0] }
          }
        }
      }
    ]),
    inventorySummary()
  ]);
  const sales = new Map(movements.map((m) => [String(m._id), m]));
  const categories = new Map(
    (await CategoryModel.find({}, { name: 1 }).lean()).map((c) => [String(c._id), c.name])
  );
  const rows = products.map((p) => {
    const s = sales.get(String(p._id));
    const sold30 = round32(s?.sold30 ?? 0);
    const idleDays = s ? (now - s.lastSold.getTime()) / 864e5 : Infinity;
    const status = p.stock <= 0 ? "out" : p.stock <= p.reorderLevel ? "low" : idleDays > DEAD_AFTER_DAYS ? "dead" : "ok";
    return {
      productId: String(p._id),
      product: p.name,
      sku: p.sku,
      category: categories.get(String(p.category)) ?? "Uncategorised",
      status,
      statusLabel: STATUS_LABELS[status],
      stock: p.stock,
      unit: p.unit,
      costPrice: p.costPrice,
      costValue: Math.round(p.stock * p.costPrice),
      retailValue: Math.round(p.stock * p.sellingPrice),
      sold30,
      // How long the stock lasts at the last 30 days' pace.
      cover: sold30 > 0 ? Math.round(p.stock / (sold30 / 30)) : null,
      lastSold: s ? longDate(istDateKey(s.lastSold)) : "Never"
    };
  });
  const shown = rows.filter((r) => query.stock === "all" || r.status === query.stock).sort((a, b) => b.costValue - a.costValue);
  const deadValue = rows.filter((r) => r.status === "dead").reduce((t, r) => t + r.costValue, 0);
  return report(
    "stock",
    "Stock report",
    void 0,
    [
      { label: "Stock value (cost)", value: summary.costValue, type: "money" },
      { label: "Stock value (selling price)", value: summary.retailValue, type: "money" },
      { label: "Low stock", value: summary.lowStock, type: "number" },
      { label: "Out of stock", value: summary.outOfStock, type: "number" },
      { label: `Not sold in ${DEAD_AFTER_DAYS} days (cost)`, value: deadValue, type: "money" }
    ],
    [
      {
        id: "stock",
        title: "By product",
        description: "Valued at cost price (weighted average) and at selling price. Cover is how many days the stock lasts at the last 30 days\u2019 sales.",
        columns: [
          text("product", "Product"),
          text("sku", "SKU"),
          text("category", "Category"),
          text("statusLabel", "Status"),
          num("stock", "In stock"),
          text("unit", "Unit"),
          money("costPrice", "Cost price"),
          money("costValue", "Stock value"),
          money("retailValue", "At selling price"),
          num("sold30", "Sold (30 days)"),
          num("cover", "Cover (days)"),
          text("lastSold", "Last sold")
        ],
        rows: shown,
        totals: {
          product: `${shown.length} products`,
          costValue: shown.reduce((t, r) => t + r.costValue, 0),
          retailValue: shown.reduce((t, r) => t + r.retailValue, 0)
        },
        empty: "No products match."
      },
      {
        id: "categories",
        title: "By category",
        columns: [
          text("category", "Category"),
          num("products", "Products"),
          money("costValue", "Stock value"),
          money("retailValue", "At selling price"),
          num("lowStock", "Low"),
          num("outOfStock", "Out")
        ],
        rows: summary.byCategory.map((c) => ({
          category: c.category.name,
          products: c.products,
          costValue: c.costValue,
          retailValue: c.retailValue,
          lowStock: c.lowStock,
          outOfStock: c.outOfStock
        })),
        totals: {
          category: "Total",
          products: summary.products,
          costValue: summary.costValue,
          retailValue: summary.retailValue,
          lowStock: summary.lowStock,
          outOfStock: summary.outOfStock
        }
      }
    ]
  );
}
function getReport(kind, query) {
  switch (kind) {
    case "sales":
      return salesReport(query);
    case "products":
      return productsReport(query);
    case "gst":
      return gstReport(query);
    case "stock":
      return stockReport(query);
  }
}

// src/modules/restock/service.ts
import mongoose5 from "mongoose";

// src/modules/purchase-orders/service.ts
import mongoose4 from "mongoose";
var DAY_MS = 864e5;
var fieldError = (path, message) => AppError.badRequest(message, [{ path, message }]);
function istDayFromNow(days) {
  return istDayRange(istDateKey(new Date(Date.now() + days * DAY_MS))).start;
}
var isOverdue = (status, expectedAt) => OPEN_PURCHASE_ORDER_STATUSES.includes(status) && !!expectedAt && Date.now() >= expectedAt.getTime() + DAY_MS;
async function activeSupplier(id, session) {
  const supplier = await SupplierModel.findById(toObjectId(id, "Supplier not found"), null, {
    session
  }).lean();
  if (!supplier) throw fieldError(["supplier"], "Supplier not found");
  if (supplier.isActive === false) throw fieldError(["supplier"], `${supplier.name} is inactive`);
  return supplier;
}
async function buildItems2(items, interState, session) {
  const products = await ProductModel.find(
    { _id: { $in: items.map((i) => toObjectId(i.product)) } },
    { name: 1, unit: 1, gstRate: 1, isActive: 1 },
    { session }
  ).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  return items.map((item, index) => {
    const product = byId.get(item.product);
    if (!product) throw fieldError(["items", index, "product"], "Product not found");
    if (product.isActive === false)
      throw fieldError(["items", index, "product"], `${product.name} is inactive`);
    if (!allowsFractions(product.unit) && !Number.isInteger(item.quantity)) {
      throw fieldError(
        ["items", index, "quantity"],
        `${product.name} is ordered in whole ${product.unit}`
      );
    }
    const gst = calculateGst(
      Math.round(item.unitCost * item.quantity),
      product.gstRate,
      interState
    );
    return {
      product: product._id,
      name: product.name,
      quantity: item.quantity,
      receivedQuantity: 0,
      unitCost: item.unitCost,
      gstRate: product.gstRate,
      taxable: gst.taxable,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      total: gst.total
    };
  });
}
function sumTotals(items) {
  const sum = (key) => items.reduce((acc, i) => acc + i[key], 0);
  return {
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    total: sum("total")
  };
}
async function orderContents(input, session) {
  const settings = await getShopSettings(session);
  const supplier = await activeSupplier(input.supplier, session);
  const interState = supplier.stateCode !== settings.stateCode;
  const items = await buildItems2(input.items, interState, session);
  return { settings, supplier, interState, items, totals: sumTotals(items) };
}
function placement(input, leadTimeDays) {
  const expectedAt = input.expectedAt ? istDayRange(input.expectedAt).start : void 0;
  if (!input.place) return { status: "draft", expectedAt };
  return {
    status: "ordered",
    orderedAt: /* @__PURE__ */ new Date(),
    expectedAt: expectedAt ?? istDayFromNow(leadTimeDays)
  };
}
async function insertPurchaseOrder(input, userId, session) {
  const { settings, supplier, interState, items, totals } = await orderContents(input, session);
  const now = /* @__PURE__ */ new Date();
  const seq = await nextSequence(`purchaseOrder:${financialYear(now)}`, session);
  const poNumber = formatDocumentNumber(settings.purchaseOrderPrefix, now, seq);
  const [po] = await PurchaseOrderModel.create(
    [
      {
        poNumber,
        supplier: supplier._id,
        interState,
        items,
        ...totals,
        ...placement(input, supplier.leadTimeDays),
        notes: input.notes,
        createdBy: userId
      }
    ],
    { session }
  );
  return { id: po._id, poNumber };
}
async function createPurchaseOrder(input, userId) {
  const { id } = await mongoose4.connection.transaction(
    (session) => insertPurchaseOrder(input, userId, session)
  );
  return getPurchaseOrder(String(id));
}
async function findForUpdate(id, session) {
  const po = await PurchaseOrderModel.findById(toObjectId(id, "Purchase order not found"), null, {
    session
  });
  if (!po) throw AppError.notFound("Purchase order not found");
  return po;
}
async function updateDraft(id, input) {
  await mongoose4.connection.transaction(async (session) => {
    const po = await findForUpdate(id, session);
    if (po.status !== "draft") throw AppError.conflict("Only draft orders can be edited");
    const { supplier, interState, items, totals } = await orderContents(input, session);
    po.set({
      supplier: supplier._id,
      interState,
      items,
      ...totals,
      ...placement(input, supplier.leadTimeDays),
      notes: input.notes
    });
    await po.save({ session });
  });
  return getPurchaseOrder(id);
}
async function placeOrder(id) {
  await mongoose4.connection.transaction(async (session) => {
    const po = await findForUpdate(id, session);
    if (po.status !== "draft") throw AppError.conflict("This order has already been placed");
    const supplier = await activeSupplier(String(po.supplier), session);
    po.status = "ordered";
    po.orderedAt = /* @__PURE__ */ new Date();
    po.expectedAt ??= istDayFromNow(supplier.leadTimeDays);
    await po.save({ session });
  });
  return getPurchaseOrder(id);
}
async function receiveGoods(id, input, userId) {
  await mongoose4.connection.transaction(async (session) => {
    const po = await findForUpdate(id, session);
    if (!OPEN_PURCHASE_ORDER_STATUSES.includes(po.status)) {
      throw AppError.conflict(
        po.status === "draft" ? "Place the order before receiving goods" : "This order is no longer open"
      );
    }
    const units = new Map(
      (await ProductModel.find(
        { _id: { $in: po.items.map((i) => i.product) } },
        { unit: 1 },
        { session }
      ).lean()).map((p) => [String(p._id), p.unit])
    );
    const now = /* @__PURE__ */ new Date();
    for (const [index, received] of input.items.entries()) {
      const line = po.items.find((i) => String(i.product) === received.product);
      if (!line) throw fieldError(["items", index, "product"], "This product is not on the order");
      const remaining = round3(line.quantity - line.receivedQuantity);
      if (received.quantity > remaining + 1e-9) {
        throw fieldError(
          ["items", index, "quantity"],
          `Only ${remaining} of ${line.name} still to arrive`
        );
      }
      const unit = units.get(received.product);
      if (unit && !allowsFractions(unit) && !Number.isInteger(received.quantity)) {
        throw fieldError(["items", index, "quantity"], `${line.name} is received in whole ${unit}`);
      }
      const before = await ProductModel.findById(
        line.product,
        { stock: 1, costPrice: 1 },
        { session }
      ).lean();
      if (!before) throw fieldError(["items", index, "product"], `${line.name} no longer exists`);
      await recordMovement(
        {
          product: line.product,
          type: "purchase",
          quantity: received.quantity,
          unitCost: line.unitCost,
          ref: { model: "PurchaseOrder", id: po._id },
          userId,
          occurredAt: now
        },
        session
      );
      const stockBefore = Math.max(0, before.stock);
      const costPrice = stockBefore > 0 ? Math.round(
        (stockBefore * before.costPrice + received.quantity * line.unitCost) / (stockBefore + received.quantity)
      ) : line.unitCost;
      await ProductModel.updateOne({ _id: line.product }, { $set: { costPrice } }, { session });
      line.receivedQuantity = round3(line.receivedQuantity + received.quantity);
    }
    const complete = po.items.every((i) => i.receivedQuantity >= i.quantity - 1e-9);
    po.status = complete ? "received" : "partially_received";
    if (complete) po.receivedAt = now;
    if (input.supplierInvoiceNumber) po.supplierInvoiceNumber = input.supplierInvoiceNumber;
    po.receipts.push({
      receivedAt: now,
      receivedBy: userId,
      supplierInvoiceNumber: input.supplierInvoiceNumber,
      note: input.note,
      items: input.items.map((i) => ({ product: i.product, quantity: i.quantity }))
    });
    await po.save({ session });
  });
  return getPurchaseOrder(id);
}
async function cancelPurchaseOrder(id, reason) {
  await mongoose4.connection.transaction(async (session) => {
    const po = await findForUpdate(id, session);
    if (po.status === "draft" || po.status === "ordered") po.status = "cancelled";
    else if (po.status === "partially_received") po.status = "closed";
    else throw AppError.conflict("This order is already finished");
    po.cancelledAt = /* @__PURE__ */ new Date();
    po.cancelReason = reason;
    await po.save({ session });
  });
  return getPurchaseOrder(id);
}
function toSummary(po, supplierName) {
  return {
    id: String(po._id),
    poNumber: po.poNumber,
    supplier: { id: String(po.supplier), name: supplierName },
    status: po.status,
    interState: po.interState,
    itemCount: po.items.length,
    taxable: po.taxable,
    cgst: po.cgst,
    sgst: po.sgst,
    igst: po.igst,
    total: po.total,
    ...po.orderedAt && { orderedAt: iso(po.orderedAt) },
    ...po.expectedAt && { expectedAt: iso(po.expectedAt) },
    overdue: isOverdue(po.status, po.expectedAt),
    createdAt: iso(po.createdAt)
  };
}
async function listPurchaseOrders(query) {
  const filter = {};
  if (query.status === "open") filter.status = { $in: [...OPEN_PURCHASE_ORDER_STATUSES] };
  else if (query.status) filter.status = query.status;
  if (query.supplier) filter.supplier = toObjectId(query.supplier, "Supplier not found");
  if (query.search) filter.poNumber = containsPattern(query.search);
  const [orders, total] = await Promise.all([
    PurchaseOrderModel.find(filter, { receipts: 0 }).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    PurchaseOrderModel.countDocuments(filter)
  ]);
  const suppliers = await SupplierModel.find(
    { _id: { $in: orders.map((o) => o.supplier) } },
    { name: 1 }
  ).lean();
  const names = new Map(suppliers.map((s) => [String(s._id), s.name]));
  return {
    data: orders.map((o) => toSummary(o, names.get(String(o.supplier)) ?? "Unknown")),
    page: query.page,
    pageSize: query.pageSize,
    total
  };
}
async function getPurchaseOrder(id) {
  const po = await PurchaseOrderModel.findById(
    toObjectId(id, "Purchase order not found")
  ).lean();
  if (!po) throw AppError.notFound("Purchase order not found");
  const userIds = [po.createdBy, ...po.receipts.map((r) => r.receivedBy)].filter(Boolean);
  const [supplier, products, users] = await Promise.all([
    SupplierModel.findById(po.supplier).lean(),
    ProductModel.find({ _id: { $in: po.items.map((i) => i.product) } }, { sku: 1, unit: 1 }).lean(),
    UserModel.find({ _id: { $in: userIds } }, { name: 1 }).lean()
  ]);
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const lineName = new Map(po.items.map((i) => [String(i.product), i.name]));
  const userName = new Map(users.map((u) => [String(u._id), u.name]));
  const userRef = (uid) => uid ? { id: String(uid), name: userName.get(String(uid)) ?? "Unknown" } : void 0;
  const createdBy = userRef(po.createdBy);
  return {
    ...toSummary(po, supplier?.name ?? "Unknown"),
    supplierDetails: {
      name: supplier?.name ?? "Unknown",
      ...supplier?.gstin && { gstin: supplier.gstin },
      stateCode: supplier?.stateCode ?? "29",
      ...supplier?.phone && { phone: supplier.phone },
      ...supplier?.email && { email: supplier.email },
      leadTimeDays: supplier?.leadTimeDays ?? 0
    },
    items: po.items.map((i) => {
      const product = productById.get(String(i.product));
      return {
        product: {
          id: String(i.product),
          name: i.name,
          sku: product?.sku ?? "",
          unit: product?.unit ?? "pcs"
        },
        quantity: i.quantity,
        receivedQuantity: i.receivedQuantity,
        remainingQuantity: round3(Math.max(0, i.quantity - i.receivedQuantity)),
        unitCost: i.unitCost,
        gstRate: i.gstRate,
        taxable: i.taxable,
        cgst: i.cgst,
        sgst: i.sgst,
        igst: i.igst,
        total: i.total
      };
    }),
    receipts: po.receipts.map((r) => {
      const receivedBy = userRef(r.receivedBy);
      return {
        receivedAt: iso(r.receivedAt),
        ...receivedBy && { receivedBy },
        ...r.supplierInvoiceNumber && { supplierInvoiceNumber: r.supplierInvoiceNumber },
        ...r.note && { note: r.note },
        items: r.items.map((i) => ({
          product: { id: String(i.product), name: lineName.get(String(i.product)) ?? "Unknown" },
          quantity: i.quantity
        }))
      };
    }),
    ...po.notes && { notes: po.notes },
    ...po.receivedAt && { receivedAt: iso(po.receivedAt) },
    ...po.cancelledAt && { cancelledAt: iso(po.cancelledAt) },
    ...po.cancelReason && { cancelReason: po.cancelReason },
    ...createdBy && { createdBy }
  };
}

// src/modules/restock/service.ts
var PLAN_PREFIX = "RST";
var TTL_MS = RESTOCK_PLAN_TTL_HOURS * 36e5;
var fieldError2 = (path, message) => AppError.badRequest(message, [{ path, message }]);
async function expireStale() {
  await RestockPlanModel.updateMany(
    { status: "draft", expiresAt: { $lte: /* @__PURE__ */ new Date() } },
    {
      $set: {
        status: "expired",
        expiredReason: `Not confirmed within ${RESTOCK_PLAN_TTL_HOURS} hours`
      }
    }
  );
}
async function supplierStates(ids) {
  const [settings, suppliers] = await Promise.all([
    getShopSettings(),
    SupplierModel.find({ _id: { $in: ids } }, { name: 1, leadTimeDays: 1, stateCode: 1 }).lean()
  ]);
  return {
    settings,
    suppliers: new Map(
      suppliers.map((s) => [
        String(s._id),
        { ...s, interState: s.stateCode !== settings.stateCode }
      ])
    )
  };
}
var lineGst = (unitCost, quantity, gstRate, interState) => calculateGst(Math.round(unitCost * quantity), gstRate, interState);
function snapshot(item, quantity) {
  return {
    product: toObjectId(item.product.id),
    name: item.product.name,
    sku: item.product.sku,
    unit: item.product.unit,
    supplier: toObjectId(item.supplier.id),
    stock: item.stock,
    onOrder: item.onOrder,
    dailyDemand: item.dailyDemand,
    daysUntilStockout: item.daysUntilStockout,
    packSize: item.packSize,
    suggestedQuantity: item.suggestedQuantity,
    quantity,
    unitCost: item.unitCost,
    gstRate: item.gstRate,
    reasons: item.reasons
  };
}
function fitBudget(candidates, budget, cost) {
  const chosen = /* @__PURE__ */ new Map();
  let left = budget;
  const essential = (c) => {
    const needed = c.leadTimeDemand + c.safetyStock - c.stock - c.onOrder;
    return Math.ceil(needed / c.packSize - 1e-9) * c.packSize;
  };
  const targets = [(c) => c.packSize, essential, (c) => c.suggestedQuantity];
  for (const target of targets) {
    for (const c of candidates) {
      const have = chosen.get(c) ?? 0;
      const wanted = Math.min(c.suggestedQuantity, Math.max(c.packSize, target(c)));
      let packs = Math.round((wanted - have) / c.packSize);
      while (packs > 0 && cost(c, have + packs * c.packSize) - cost(c, have) > left) packs--;
      if (packs <= 0) continue;
      left -= cost(c, have + packs * c.packSize) - cost(c, have);
      chosen.set(c, have + packs * c.packSize);
    }
  }
  return chosen;
}
async function createRestockPlan(input, userId, source = input.source) {
  const supplierId = input.supplier ? toObjectId(input.supplier, "Supplier not found") : void 0;
  if (supplierId && !await SupplierModel.exists({ _id: supplierId })) {
    throw fieldError2(["supplier"], "Supplier not found");
  }
  const candidates = await itemsToReorder(supplierId);
  const { suppliers } = await supplierStates(
    candidates.flatMap((c) => c.supplier ? [toObjectId(c.supplier.id)] : [])
  );
  const skipped = [];
  const skip = (c, reason) => skipped.push({ product: toObjectId(c.product.id), name: c.product.name, reason });
  const orderable = candidates.filter((c) => {
    if (!c.supplier) skip(c, "No preferred supplier is set");
    else if (!c.supplierActive) skip(c, `${c.supplier.name} is inactive`);
    else return true;
    return false;
  });
  const cost = (c, quantity) => lineGst(c.unitCost, quantity, c.gstRate, suppliers.get(c.supplier.id)?.interState ?? false).total;
  const quantities = input.budget === void 0 ? new Map(orderable.map((c) => [c, c.suggestedQuantity])) : fitBudget(orderable, input.budget, cost);
  const items = [];
  for (const c of orderable) {
    const quantity = quantities.get(c);
    if (quantity) items.push(snapshot(c, quantity));
    else skip(c, "Over the budget");
  }
  if (items.length === 0) {
    throw AppError.conflict(
      candidates.length === 0 ? "Nothing needs reordering right now" : input.budget !== void 0 && orderable.length > 0 ? "The budget is too small for even one pack of the most urgent item" : "None of the items to reorder can go into a plan: " + skipped.map((s) => `${s.name} (${s.reason.toLowerCase()})`).join(", ")
    );
  }
  const id = await mongoose5.connection.transaction(async (session) => {
    const now = /* @__PURE__ */ new Date();
    const seq = await nextSequence(`restockPlan:${financialYear(now)}`, session);
    const planNumber = formatDocumentNumber(PLAN_PREFIX, now, seq);
    await RestockPlanModel.updateMany(
      { status: "draft" },
      { $set: { status: "expired", expiredReason: `Replaced by ${planNumber}` } },
      { session }
    );
    const [plan] = await RestockPlanModel.create(
      [
        {
          planNumber,
          status: "draft",
          source,
          ...input.budget !== void 0 && { budget: input.budget },
          ...supplierId && { supplier: supplierId },
          items,
          skipped,
          expiresAt: new Date(now.getTime() + TTL_MS),
          createdBy: userId
        }
      ],
      { session }
    );
    return plan._id;
  });
  return getRestockPlan(String(id));
}
async function findDraft(id) {
  await expireStale();
  const plan = await RestockPlanModel.findById(toObjectId(id, "Restock plan not found"));
  if (!plan) throw AppError.notFound("Restock plan not found");
  if (plan.status === "expired") {
    throw AppError.conflict(
      `This plan has expired (${plan.expiredReason?.toLowerCase() ?? "out of date"}). Prepare a new one.`
    );
  }
  if (plan.status !== "draft") throw AppError.conflict(`This plan is already ${plan.status}`);
  return plan;
}
async function updateRestockPlan(id, input) {
  const plan = await findDraft(id);
  const existing = new Map(plan.items.map((i) => [String(i.product), i]));
  const added = input.items.filter((i) => !existing.has(i.product));
  const forecasts = added.length ? await forecastItemsFor(added.map((i) => toObjectId(i.product, "Product not found"))) : /* @__PURE__ */ new Map();
  const items = input.items.map((line, index) => {
    const path = ["items", index, "product"];
    const current = existing.get(line.product);
    const unit = current?.unit ?? forecasts.get(line.product)?.product.unit;
    if (!current) {
      const forecast = forecasts.get(line.product);
      if (!forecast) throw fieldError2(path, "Product not found or inactive");
      if (!forecast.supplier) {
        throw fieldError2(path, `${forecast.product.name} has no preferred supplier`);
      }
    }
    if (unit && !allowsFractions(unit) && !Number.isInteger(line.quantity)) {
      throw fieldError2(["items", index, "quantity"], `Order whole ${unit}`);
    }
    if (current) {
      current.quantity = line.quantity;
      return current;
    }
    return snapshot(forecasts.get(line.product), line.quantity);
  });
  plan.set("items", items);
  await plan.save();
  return getRestockPlan(id);
}
async function confirmRestockPlan(id, userId) {
  const draft = await findDraft(id);
  if (draft.items.length === 0) throw AppError.conflict("The plan has no items");
  const onOrderNow = await onOrderFor(draft.items.map((i) => i.product));
  const changed = draft.items.filter(
    (i) => (onOrderNow.get(String(i.product)) ?? 0) > i.onOrder + 1e-9
  );
  if (changed.length > 0) {
    const names = changed.map((i) => i.name).join(", ");
    draft.status = "expired";
    draft.expiredReason = `New orders were placed for ${names} after the plan was made`;
    await draft.save();
    throw AppError.conflict(
      `Orders were placed for ${names} after this plan was made. Prepare a new plan.`
    );
  }
  await mongoose5.connection.transaction(async (session) => {
    const now = /* @__PURE__ */ new Date();
    const plan = await RestockPlanModel.findOneAndUpdate(
      { _id: draft._id, status: "draft", expiresAt: { $gt: now } },
      { $set: { status: "confirmed", confirmedAt: now, confirmedBy: userId } },
      { session, returnDocument: "after" }
    );
    if (!plan) throw AppError.conflict("This plan is no longer a draft");
    const bySupplier = /* @__PURE__ */ new Map();
    for (const item of plan.items) {
      const key = String(item.supplier);
      bySupplier.set(key, [...bySupplier.get(key) ?? [], item]);
    }
    const orders = [];
    for (const [supplier, lines] of bySupplier) {
      const po = await insertPurchaseOrder(
        {
          supplier,
          items: lines.map((l) => ({
            product: String(l.product),
            quantity: l.quantity,
            unitCost: l.unitCost
          })),
          place: true,
          notes: `From restock plan ${plan.planNumber}`
        },
        userId,
        session
      );
      orders.push(po.id);
    }
    plan.purchaseOrders = orders;
    await plan.save({ session });
  });
  return getRestockPlan(id);
}
async function cancelRestockPlan(id) {
  const plan = await findDraft(id);
  plan.status = "cancelled";
  plan.cancelledAt = /* @__PURE__ */ new Date();
  await plan.save();
  return getRestockPlan(id);
}
function groupsOf(plan, suppliers, orders) {
  const groups = /* @__PURE__ */ new Map();
  for (const item of plan.items) {
    const key = String(item.supplier);
    const supplier = suppliers.get(key);
    const interState = supplier?.interState ?? false;
    let group = groups.get(key);
    if (!group) {
      group = {
        supplier: {
          id: key,
          name: supplier?.name ?? "Unknown",
          leadTimeDays: supplier?.leadTimeDays ?? 0
        },
        interState,
        items: [],
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: 0,
        ...orders.has(key) && { purchaseOrder: orders.get(key) }
      };
      groups.set(key, group);
    }
    const gst = lineGst(item.unitCost, item.quantity, item.gstRate, interState);
    group.items.push({
      product: { id: String(item.product), name: item.name, sku: item.sku, unit: item.unit },
      stock: item.stock,
      onOrder: item.onOrder,
      dailyDemand: item.dailyDemand,
      daysUntilStockout: item.daysUntilStockout ?? null,
      packSize: item.packSize,
      suggestedQuantity: item.suggestedQuantity,
      quantity: item.quantity,
      unitCost: item.unitCost,
      gstRate: item.gstRate,
      reasons: item.reasons,
      taxable: gst.taxable,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      total: gst.total
    });
    for (const k of ["taxable", "cgst", "sgst", "igst", "total"]) group[k] += gst[k];
  }
  return [...groups.values()];
}
function summaryOf(plan, groups, userName) {
  const sum = (k) => groups.reduce((a, g) => a + g[k], 0);
  return {
    id: String(plan._id),
    planNumber: plan.planNumber,
    status: plan.status,
    source: plan.source,
    itemCount: plan.items.length,
    supplierCount: groups.length,
    ...plan.budget != null && { budget: plan.budget },
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    total: sum("total"),
    createdAt: iso(plan.createdAt),
    expiresAt: iso(plan.expiresAt),
    ...plan.createdBy && {
      createdBy: {
        id: String(plan.createdBy),
        name: userName.get(String(plan.createdBy)) ?? "Unknown"
      }
    }
  };
}
async function namesOf(ids) {
  const users = await UserModel.find({ _id: { $in: ids.filter(Boolean) } }, { name: 1 }).lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}
async function getRestockPlan(id) {
  await expireStale();
  const plan = await RestockPlanModel.findById(
    toObjectId(id, "Restock plan not found")
  ).lean();
  if (!plan) throw AppError.notFound("Restock plan not found");
  const [{ suppliers }, orders, userName] = await Promise.all([
    supplierStates(
      [...new Set(plan.items.map((i) => String(i.supplier)))].map((s) => toObjectId(s))
    ),
    PurchaseOrderModel.find(
      { _id: { $in: plan.purchaseOrders } },
      { poNumber: 1, supplier: 1 }
    ).lean(),
    namesOf([plan.createdBy, plan.confirmedBy])
  ]);
  const ordersBySupplier = new Map(
    orders.map((o) => [String(o.supplier), { id: String(o._id), poNumber: o.poNumber }])
  );
  const groups = groupsOf(plan, suppliers, ordersBySupplier);
  return {
    ...summaryOf(plan, groups, userName),
    groups,
    skipped: plan.skipped.map((s) => ({
      product: { id: String(s.product), name: s.name },
      reason: s.reason
    })),
    ...plan.confirmedAt && { confirmedAt: iso(plan.confirmedAt) },
    ...plan.confirmedBy && {
      confirmedBy: {
        id: String(plan.confirmedBy),
        name: userName.get(String(plan.confirmedBy)) ?? "Unknown"
      }
    },
    ...plan.cancelledAt && { cancelledAt: iso(plan.cancelledAt) },
    ...plan.expiredReason && { expiredReason: plan.expiredReason }
  };
}
async function listRestockPlans(query) {
  await expireStale();
  const filter = query.status ? { status: query.status } : {};
  const [plans, total] = await Promise.all([
    RestockPlanModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    RestockPlanModel.countDocuments(filter)
  ]);
  const supplierIds = [...new Set(plans.flatMap((p) => p.items.map((i) => String(i.supplier))))];
  const [{ suppliers }, userName] = await Promise.all([
    supplierStates(supplierIds.map((s) => toObjectId(s))),
    namesOf(plans.map((p) => p.createdBy))
  ]);
  return {
    data: plans.map((p) => summaryOf(p, groupsOf(p, suppliers, /* @__PURE__ */ new Map()), userName)),
    page: query.page,
    pageSize: query.pageSize,
    total
  };
}
async function getRestockAlerts() {
  await expireStale();
  const [items, openPlan] = await Promise.all([
    itemsToReorder(),
    RestockPlanModel.findOne({ status: "draft" }, { planNumber: 1, items: 1 }).sort({ createdAt: -1 }).lean()
  ]);
  const runningOut = items.filter(
    (i) => i.daysUntilStockout !== null && i.daysUntilStockout < (i.supplier?.leadTimeDays ?? 7)
  );
  return {
    reorder: items.length,
    runningOut: runningOut.length,
    outOfStock: items.filter((i) => i.stock <= 0).length,
    items: items.slice(0, 5).map((i) => ({
      id: i.product.id,
      name: i.product.name,
      daysUntilStockout: i.daysUntilStockout
    })),
    ...openPlan && {
      openPlan: {
        id: String(openPlan._id),
        planNumber: openPlan.planNumber,
        itemCount: openPlan.items.length
      }
    }
  };
}

// src/modules/assistant/tools.ts
var inr = (paise) => Math.round(paise) / 100;
var PERIODS = ["today", "last7", "last30", "thisMonth", "lastMonth", "thisFy"];
var DATE = /^\d{4}-\d{2}-\d{2}$/;
var periodParams = {
  period: {
    type: "string",
    enum: [...PERIODS],
    description: "A preset period. Use from/to instead for other dates."
  },
  from: { type: "string", description: "First day, YYYY-MM-DD (IST)." },
  to: { type: "string", description: "Last day, YYYY-MM-DD (IST), inclusive." }
};
function periodOf(args, fallback) {
  if (typeof args.from === "string" && DATE.test(args.from)) {
    const to = typeof args.to === "string" && DATE.test(args.to) ? args.to : istDateKey(/* @__PURE__ */ new Date());
    return { from: args.from, to };
  }
  const preset = PERIODS.find((p) => p === args.period) ?? fallback;
  return presetPeriod(preset);
}
var highlights = (r) => Object.fromEntries(
  r.highlights.map((h) => [
    h.label,
    h.type === "money" && typeof h.value === "number" ? `\u20B9${inr(h.value)}` : h.value
  ])
);
async function findProduct(name) {
  const pattern = containsPattern(name);
  const matches = await ProductModel.find(
    { isActive: true, $or: [{ name: pattern }, { sku: pattern }] },
    { name: 1, sku: 1 }
  ).limit(5).lean();
  const exact = matches.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
  if (exact || matches.length === 1) return exact ?? matches[0];
  if (matches.length === 0) throw AppError.notFound(`No product matches "${name}"`);
  throw AppError.badRequest(
    `"${name}" matches several products: ${matches.map((m) => m.name).join(", ")}. Ask which one.`
  );
}
function planSummary(plan) {
  return {
    planNumber: plan.planNumber,
    status: plan.status,
    total_inr: inr(plan.total),
    ...plan.budget !== void 0 && { budget_inr: inr(plan.budget) },
    suppliers: plan.groups.map((g) => ({
      supplier: g.supplier.name,
      deliversInDays: g.supplier.leadTimeDays,
      total_inr: inr(g.total),
      items: g.items.map((i) => ({
        product: i.product.name,
        quantity: i.quantity,
        unit: i.product.unit,
        suggested: i.suggestedQuantity,
        cost_inr: inr(i.total),
        why: i.reasons.join("; ")
      }))
    })),
    notIncluded: plan.skipped.map((s) => `${s.product.name}: ${s.reason}`),
    note: 'This is a draft. Nothing is ordered until the owner presses "Confirm & place orders" on the plan.'
  };
}
function requireManage(ctx) {
  if (!can(ctx.user.role, "purchases:manage")) {
    throw AppError.forbidden("Only someone who can manage purchases can prepare restock plans");
  }
}
var TOOLS = [
  {
    name: "get_sales_summary",
    description: "Net sales, gross profit, bills, average bill, refunds and GST for a period, compared with the period of the same length before it; also the top 5 products and how customers paid.",
    parameters: { type: "object", properties: { ...periodParams } },
    async run(args) {
      const d = await getDashboard(periodOf(args, "last30"));
      const totals = (t) => ({
        netSales_inr: inr(t.netSales),
        grossProfit_inr: inr(t.grossProfit),
        marginPercent: t.margin,
        bills: t.bills,
        averageBill_inr: inr(t.averageBill),
        refunds_inr: inr(t.refunds),
        returns: t.returns,
        gstCollected_inr: inr(t.netTax)
      });
      return {
        period: d.period,
        totals: totals(d.totals),
        previousPeriod: { ...d.previous, totals: totals(d.previousTotals) },
        topProducts: d.topProducts.map((p) => ({
          product: p.product.name,
          quantity: p.quantity,
          sales_inr: inr(p.sales),
          profit_inr: inr(p.profit)
        })),
        payments: d.payments.map((p) => ({
          method: p.method,
          bills: p.bills,
          amount_inr: inr(p.amount)
        }))
      };
    }
  },
  {
    name: "get_product_sales",
    description: 'Sales by product for a period: quantity sold and returned, sales and gross profit. Use for "what sold most", "least profitable" and similar questions.',
    parameters: {
      type: "object",
      properties: {
        ...periodParams,
        sort: {
          type: "string",
          enum: ["sales", "profit", "quantity"],
          description: "Default sales."
        },
        order: { type: "string", enum: ["top", "bottom"], description: "Default top." },
        limit: { type: "integer", description: "How many products, 1 to 20 (default 10)." }
      }
    },
    async run(args) {
      const period = periodOf(args, "last30");
      const rows = await productTotals(period);
      const key = args.sort === "profit" ? "profit" : args.sort === "quantity" ? "quantity" : "sales";
      const value = (r) => key === "quantity" ? r.quantitySold - r.quantityReturned : r[key];
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 10));
      const sorted = rows.sort((a, b) => value(b) - value(a));
      const picked = args.order === "bottom" ? sorted.slice(-limit).reverse() : sorted.slice(0, limit);
      return {
        period,
        products: picked.map((r) => ({
          product: r.name,
          unit: r.unit,
          quantitySold: Math.round((r.quantitySold - r.quantityReturned) * 1e3) / 1e3,
          sales_inr: inr(r.sales),
          grossProfit_inr: inr(r.profit)
        }))
      };
    }
  },
  {
    name: "get_restock_status",
    description: "Demand forecasts for every product: what to reorder now, what to order soon, what is already on order and what is not selling (dead stock), with expected daily sales, days the stock lasts, the suggested order and the reasons.",
    parameters: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["reorder", "watch", "ordered", "ok", "dead", "all"],
          description: "reorder = order now, watch = order within 3 days, ordered = covered by goods on order, dead = not selling. Default: reorder and watch."
        }
      }
    },
    async run(args) {
      const overview = await getForecastOverview();
      const wanted = args.status === "all" ? null : typeof args.status === "string" ? [args.status] : ["reorder", "watch"];
      return {
        basedOnSalesUpTo: overview.asOf,
        counts: overview.counts,
        products: overview.items.filter((i) => !wanted || wanted.includes(i.status)).slice(0, 40).map((i) => ({
          product: i.product.name,
          status: i.status,
          stock: i.stock,
          onOrder: i.onOrder,
          unit: i.product.unit,
          expectedDailySales: i.dailyDemand,
          daysUntilStockout: i.daysUntilStockout ?? "more than 120",
          suggestedOrder: i.suggestedQuantity,
          supplier: i.supplier?.name ?? "none set",
          why: i.reasons.join("; ")
        }))
      };
    }
  },
  {
    name: "get_product_forecast",
    description: "One product in detail: stock, forecast for the next 14 days, reorder point, safety stock, weekly pattern, festival lifts and forecast accuracy.",
    parameters: {
      type: "object",
      properties: {
        product: { type: "string", description: 'Product name or SKU, e.g. "sunflower oil".' }
      },
      required: ["product"]
    },
    async run(args) {
      const product = await findProduct(String(args.product ?? ""));
      const f = await getProductForecast(String(product._id));
      return {
        product: f.item.product.name,
        status: f.item.status,
        stock: f.item.stock,
        onOrder: f.item.onOrder,
        unit: f.item.product.unit,
        expectedDailySales: f.item.dailyDemand,
        daysUntilStockout: f.item.daysUntilStockout ?? "more than 120",
        reorderPoint: f.item.reorderPoint,
        safetyStock: f.item.safetyStock,
        suggestedOrder: f.item.suggestedQuantity,
        supplier: f.item.supplier ?? "none set",
        why: f.item.reasons,
        next14Days: f.forecast.slice(0, 14).map((d) => ({
          date: d.date,
          expected: d.expected,
          likelyRange: [d.low, d.high],
          ...d.festival && { festival: d.festival }
        })),
        method: f.model.method,
        weeklyPatternSundayFirst: f.model.season,
        festivalLift: f.model.festivalUplift,
        ...f.backtest && {
          accuracyLastWeeks: {
            weeklyErrorPercent: f.backtest.mape,
            movingAverageErrorPercent: f.backtest.baselineMape
          }
        }
      };
    }
  },
  {
    name: "get_gst_summary",
    description: "GST for a period: output tax, credit notes, input tax credit and the tax payable after set-off (CGST, SGST, IGST). Default: last month.",
    parameters: { type: "object", properties: { ...periodParams } },
    async run(args) {
      const report2 = await getReport("gst", reportQuerySchema.parse(periodOf(args, "lastMonth")));
      return { period: report2.period, figures: highlights(report2) };
    }
  },
  {
    name: "get_stock_value",
    description: "What the stock on the shelf is worth now at cost and at selling price, and how many products are low, out or not selling.",
    parameters: { type: "object", properties: {} },
    async run() {
      const report2 = await getReport("stock", reportQuerySchema.parse({}));
      return { asOf: istDateKey(/* @__PURE__ */ new Date()), figures: highlights(report2) };
    }
  },
  {
    name: "create_restock_plan",
    description: "Prepare a draft restock plan from the demand forecasts: what to reorder, grouped by supplier, with quantities, costs and reasons. Optionally within a budget or for one supplier. It replaces any older draft. It does NOT order anything.",
    parameters: {
      type: "object",
      properties: {
        budget_inr: {
          type: "number",
          description: "Spend at most this many rupees including GST."
        },
        supplier: { type: "string", description: "Only this supplier's products (name)." }
      }
    },
    async run(args, ctx) {
      requireManage(ctx);
      let supplier;
      if (typeof args.supplier === "string" && args.supplier.trim()) {
        const found = await SupplierModel.findOne(
          { name: containsPattern(args.supplier) },
          { _id: 1 }
        ).lean();
        if (!found) throw AppError.notFound(`No supplier matches "${args.supplier}"`);
        supplier = String(found._id);
      }
      const budget = Number(args.budget_inr);
      const plan = await createRestockPlan(
        {
          ...supplier && { supplier },
          ...Number.isFinite(budget) && budget > 0 && { budget: rupeesToPaise(budget) },
          source: "manual"
        },
        ctx.user.id,
        "assistant"
      );
      ctx.plan = plan;
      return planSummary(plan);
    }
  },
  {
    name: "update_restock_plan",
    description: "Change the draft restock plan that is waiting for review: set quantities, remove items (quantity 0) or add products. Lines not mentioned stay as they are. It does NOT order anything.",
    parameters: {
      type: "object",
      properties: {
        changes: {
          type: "array",
          description: "One entry per product to change.",
          items: {
            type: "object",
            properties: {
              product: { type: "string", description: "Product name or SKU." },
              quantity: { type: "number", description: "New quantity; 0 removes the product." }
            },
            required: ["product", "quantity"]
          }
        }
      },
      required: ["changes"]
    },
    async run(args, ctx) {
      requireManage(ctx);
      const draft = await RestockPlanModel.findOne({
        status: "draft",
        expiresAt: { $gt: /* @__PURE__ */ new Date() }
      }).sort({ createdAt: -1 }).lean();
      if (!draft) throw AppError.conflict("There is no draft restock plan. Prepare one first.");
      const lines = new Map(draft.items.map((i) => [String(i.product), i.quantity]));
      const changes = Array.isArray(args.changes) ? args.changes : [];
      if (changes.length === 0) throw AppError.badRequest("Say which products to change");
      for (const change of changes) {
        const product = await findProduct(String(change.product ?? ""));
        const quantity = Number(change.quantity);
        if (!Number.isFinite(quantity) || quantity < 0) {
          throw AppError.badRequest(`Give a quantity of 0 or more for ${product.name}`);
        }
        if (quantity === 0) lines.delete(String(product._id));
        else lines.set(String(product._id), quantity);
      }
      if (lines.size === 0)
        throw AppError.badRequest("That would leave the plan empty; cancel it instead");
      const plan = await updateRestockPlan(String(draft._id), {
        items: [...lines].map(([product, quantity]) => ({ product, quantity }))
      });
      ctx.plan = plan;
      return planSummary(plan);
    }
  }
];
async function currentDraft() {
  const draft = await RestockPlanModel.findOne(
    { status: "draft", expiresAt: { $gt: /* @__PURE__ */ new Date() } },
    { _id: 1 }
  ).sort({ createdAt: -1 }).lean();
  return draft ? getRestockPlan(String(draft._id)) : void 0;
}

// src/modules/assistant/service.ts
var MAX_STEPS = 6;
var ANSWER_TIMEOUT_MS = 9e4;
var provider = env.GEMINI_API_KEY ? new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL) : void 0;
function assistantStatus() {
  return provider ? { enabled: true, model: provider.model } : { enabled: false };
}
async function systemPrompt() {
  const [settings, draft] = await Promise.all([getShopSettings(), currentDraft()]);
  const today = istDateKey(/* @__PURE__ */ new Date());
  return [
    `You are the assistant inside StockSmart, the inventory and billing system of ${settings.shopName}, a retail shop in India.`,
    `Today is ${today} (Indian Standard Time). The financial year runs from 1 April to 31 March.`,
    "Answer questions about sales, profit, stock, GST and what to reorder, using the tools. Never invent or estimate a figure that a tool did not give you; if no tool covers a question, say so.",
    "Amounts are in Indian rupees: write them like \u20B91,23,456.50 (Indian digit grouping). Keep answers short and plain, for a shopkeeper: a sentence or two, or a short list. Use **bold** sparingly.",
    'You can prepare a draft restock plan (create_restock_plan) and change it (update_restock_plan). You cannot confirm a plan or place an order: tell the owner to check the plan and press "Confirm & place orders". Never say that anything has been ordered.',
    draft ? `A draft restock plan ${draft.planNumber} is waiting for review: ${draft.itemCount} items, ${formatINR(draft.total)}. "The plan" means this one.` : "No restock plan is waiting for review."
  ].join("\n");
}
async function chat(input, user) {
  if (!provider) {
    throw new AppError(
      503,
      "The AI assistant is not set up. Add GEMINI_API_KEY to the API settings.",
      "ASSISTANT_DISABLED"
    );
  }
  const turns = input.messages.map((m) => ({
    role: m.role === "user" ? "user" : "model",
    parts: [{ text: m.content }]
  }));
  const ctx = { user };
  const used = [];
  const system = await systemPrompt();
  const tools = TOOLS.map(({ name, description, parameters }) => ({
    name,
    description,
    parameters
  }));
  const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
  for (let step = 0; step < MAX_STEPS; step++) {
    const started = Date.now();
    const answer = await provider.generate({ system, turns, tools, signal });
    turns.push(answer);
    const calls = answer.parts.flatMap((p) => "call" in p ? [p.call] : []);
    logger.info(
      { step, ms: Date.now() - started, calls: calls.map((c) => c.name) },
      "Assistant model call"
    );
    if (calls.length === 0) {
      const reply = answer.parts.flatMap((p) => "text" in p ? [p.text] : []).join("").trim();
      return {
        reply: reply || "Sorry, I could not find an answer to that. Try asking another way.",
        toolsUsed: used,
        ...ctx.plan && { plan: ctx.plan }
      };
    }
    const results = [];
    for (const call of calls) {
      used.push(call.name);
      const tool = TOOLS.find((t) => t.name === call.name);
      let response;
      try {
        if (!tool) throw AppError.badRequest(`There is no tool called ${call.name}`);
        response = await tool.run(call.args, ctx);
      } catch (err) {
        response = { error: err instanceof AppError ? err.message : "That lookup failed" };
        if (!(err instanceof AppError))
          logger.error({ err, tool: call.name }, "Assistant tool failed");
      }
      results.push({ result: { name: call.name, response } });
    }
    turns.push({ role: "user", parts: results });
  }
  return {
    reply: "That needed more steps than I can take at once. Could you ask a narrower question?",
    toolsUsed: used,
    ...ctx.plan && { plan: ctx.plan }
  };
}

// src/modules/assistant/routes.ts
var assistantRouter = Router();
assistantRouter.use(authenticate, requirePermission("assistant:use"));
assistantRouter.get("/status", (_req, res) => {
  res.json(assistantStatus());
});
var WINDOW_MS = 6e4;
var PER_WINDOW = 15;
var recent = /* @__PURE__ */ new Map();
assistantRouter.post("/chat", async (req, res) => {
  const input = assistantChatSchema.parse(req.body);
  const now = Date.now();
  const times = (recent.get(req.user.id) ?? []).filter((t) => now - t < WINDOW_MS);
  if (times.length >= PER_WINDOW) {
    res.status(429).json({
      error: {
        code: "TOO_MANY_REQUESTS",
        message: "That is a lot of questions at once. Wait a minute and try again."
      }
    });
    return;
  }
  recent.set(req.user.id, [...times, now]);
  const answer = await chat(input, { id: req.user.id, role: req.user.role });
  await audit(req, "assistant.chat", "Assistant", void 0, {
    tools: answer.toolsUsed,
    ...answer.plan && { plan: answer.plan.planNumber }
  });
  res.json(answer);
});

// src/modules/auth/routes.ts
import { Router as Router2 } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

// src/modules/auth/cookies.ts
var REFRESH_COOKIE = "ims_refresh";
var COOKIE_PATH = "/api/auth";
function setRefreshCookie(res, token, expires) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: COOKIE_PATH,
    expires
  });
}
function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: COOKIE_PATH
  });
}
function readRefreshCookie(req) {
  const value = req.cookies?.[REFRESH_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : void 0;
}

// src/modules/auth/routes.ts
var clientInfo = (req) => ({
  ip: req.ip,
  userAgent: req.get("user-agent")
});
function sendSession(res, session, status = 200) {
  setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
  const body = {
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
    user: session.user
  };
  res.status(status).json(body);
}
var tooManyAttempts = () => new AppError(
  429,
  "Too many failed sign-in attempts. Please try again in 15 minutes.",
  "RATE_LIMITED"
);
function createAuthRouter() {
  const router = Router2();
  const common = {
    windowMs: 15 * 6e4,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, _res, next) => next(tooManyAttempts())
  };
  const perAccount = rateLimit({
    ...common,
    limit: 10,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}:${String(req.body?.email ?? "").trim().toLowerCase()}`
  });
  const perIp = rateLimit({ ...common, limit: 50 });
  router.post("/login", perIp, perAccount, async (req, res) => {
    const input = loginSchema.parse(req.body);
    const session = await login(input, clientInfo(req));
    req.user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role
    };
    await audit(req, "auth.login", "User", session.user.id);
    sendSession(res, session);
  });
  router.post("/refresh", async (req, res) => {
    try {
      sendSession(res, await refresh(readRefreshCookie(req), clientInfo(req)));
    } catch (err) {
      if (!(err instanceof AppError && err.code === "REFRESH_RACE")) clearRefreshCookie(res);
      throw err;
    }
  });
  router.post("/logout", async (req, res) => {
    await logout(readRefreshCookie(req));
    clearRefreshCookie(res);
    res.status(204).end();
  });
  router.get("/me", authenticate, async (req, res) => {
    const user = await UserModel.findById(req.user.id).lean();
    if (!user) throw AppError.unauthorized();
    res.json({ user: toUserDto(user) });
  });
  router.post("/change-password", authenticate, async (req, res) => {
    const input = changePasswordSchema.parse(req.body);
    const family = await findSessionFamily(readRefreshCookie(req));
    await changePassword(req.user.id, input, family);
    await audit(req, "auth.change_password", "User", req.user.id);
    res.status(204).end();
  });
  return router;
}

// src/modules/categories/routes.ts
import { Router as Router3 } from "express";

// src/modules/categories/service.ts
function toDto(category, productCount) {
  return {
    id: String(category._id),
    name: category.name,
    ...category.description && { description: category.description },
    isActive: category.isActive ?? true,
    productCount,
    createdAt: iso(category.createdAt),
    updatedAt: iso(category.updatedAt)
  };
}
async function countProducts(ids) {
  const rows = await ProductModel.aggregate([
    { $match: { category: { $in: ids } } },
    { $group: { _id: "$category", count: { $sum: 1 } } }
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}
async function listCategories() {
  const categories = await CategoryModel.find().collation({ locale: "en" }).sort({ name: 1 }).lean();
  const counts = await countProducts(categories.map((c) => c._id));
  return categories.map((c) => toDto(c, counts.get(String(c._id)) ?? 0));
}
async function findOr4042(id) {
  const category = await CategoryModel.findById(toObjectId(id, "Category not found"));
  if (!category) throw AppError.notFound("Category not found");
  return category;
}
async function dtoFor(category) {
  return toDto(category, (await countProducts([category._id])).get(String(category._id)) ?? 0);
}
async function createCategory(input) {
  const category = await CategoryModel.create(input);
  return dtoFor(category.toObject());
}
async function updateCategory(id, input) {
  const category = await findOr4042(id);
  category.set(input);
  await category.save();
  return dtoFor(category.toObject());
}
async function deleteCategory(id) {
  const category = await findOr4042(id);
  if (await ProductModel.exists({ category: category._id })) {
    throw AppError.conflict(
      "This category has products. Move them or deactivate the category instead."
    );
  }
  await category.deleteOne();
}

// src/modules/categories/routes.ts
var categoriesRouter = Router3();
categoriesRouter.use(authenticate);
categoriesRouter.get("/", requirePermission("products:read"), async (_req, res) => {
  res.json({ data: await listCategories() });
});
categoriesRouter.post("/", requirePermission("products:write"), async (req, res) => {
  const category = await createCategory(categoryInputSchema.parse(req.body));
  await audit(req, "category.create", "Category", category.id, { name: category.name });
  res.status(201).json({ category });
});
categoriesRouter.patch("/:id", requirePermission("products:write"), async (req, res) => {
  const input = categoryUpdateSchema.parse(req.body);
  const category = await updateCategory(idParam(req), input);
  await audit(req, "category.update", "Category", category.id, { changes: input });
  res.json({ category });
});
categoriesRouter.delete("/:id", requirePermission("products:write"), async (req, res) => {
  await deleteCategory(idParam(req));
  await audit(req, "category.delete", "Category", idParam(req));
  res.status(204).end();
});

// src/modules/customers/routes.ts
import { Router as Router4 } from "express";

// src/modules/customers/service.ts
function toCustomerSummary(c) {
  return {
    id: String(c._id),
    name: c.name,
    ...c.phone && { phone: c.phone },
    ...c.gstin && { gstin: c.gstin },
    ...c.stateCode && { stateCode: c.stateCode }
  };
}
async function salesStats(ids) {
  const rows = await SaleModel.aggregate([
    { $match: { customer: { $in: ids }, status: { $ne: "cancelled" } } },
    {
      $group: {
        _id: "$customer",
        visits: { $sum: 1 },
        spent: { $sum: { $subtract: ["$grandTotal", { $ifNull: ["$refundedTotal", 0] }] } },
        first: { $min: "$soldAt" },
        last: { $max: "$soldAt" }
      }
    }
  ]);
  return new Map(
    rows.map((r) => [
      String(r._id),
      {
        visits: r.visits,
        totalSpent: r.spent,
        firstPurchaseAt: iso(r.first),
        lastPurchaseAt: iso(r.last)
      }
    ])
  );
}
var NO_SALES = { visits: 0, totalSpent: 0 };
function toListItem(c, stats) {
  return {
    ...toCustomerSummary(c),
    ...c.email && { email: c.email },
    isActive: c.isActive ?? true,
    createdAt: iso(c.createdAt),
    stats: {
      visits: stats.visits,
      totalSpent: stats.totalSpent,
      ...stats.lastPurchaseAt && { lastPurchaseAt: stats.lastPurchaseAt }
    }
  };
}
async function listCustomers(query) {
  const filter = {};
  if (query.status === "active") filter.isActive = { $ne: false };
  if (query.status === "inactive") filter.isActive = false;
  if (query.search) {
    const pattern = containsPattern(query.search);
    filter.$or = [{ name: pattern }, { phone: pattern }, { gstin: pattern }];
  }
  const [customers, total] = await Promise.all([
    CustomerModel.find(filter).sort({ name: 1, _id: 1 }).collation({ locale: "en" }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    CustomerModel.countDocuments(filter)
  ]);
  const stats = await salesStats(customers.map((c) => c._id));
  return {
    data: customers.map((c) => toListItem(c, stats.get(String(c._id)) ?? NO_SALES)),
    page: query.page,
    pageSize: query.pageSize,
    total
  };
}
async function findOr4043(id) {
  const customer = await CustomerModel.findById(toObjectId(id, "Customer not found"));
  if (!customer) throw AppError.notFound("Customer not found");
  return customer;
}
async function getCustomer(id) {
  const c = (await findOr4043(id)).toObject();
  const [stats, returns, top] = await Promise.all([
    salesStats([c._id]).then((m) => m.get(String(c._id)) ?? NO_SALES),
    SaleReturnModel.aggregate([
      { $match: { customer: c._id } },
      { $group: { _id: null, count: { $sum: 1 }, refunded: { $sum: "$totalRefund" } } }
    ]),
    // What they buy most, after anything they brought back.
    SaleModel.aggregate([
      { $match: { customer: c._id, status: { $ne: "cancelled" } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          name: { $last: "$items.name" },
          unit: { $last: "$items.unit" },
          quantity: {
            $sum: {
              $subtract: ["$items.quantity", { $ifNull: ["$items.returnedQuantity", 0] }]
            }
          },
          total: {
            $sum: {
              $subtract: [
                "$items.total",
                {
                  $add: [
                    { $ifNull: ["$items.refunded.taxable", 0] },
                    { $ifNull: ["$items.refunded.cgst", 0] },
                    { $ifNull: ["$items.refunded.sgst", 0] },
                    { $ifNull: ["$items.refunded.igst", 0] }
                  ]
                }
              ]
            }
          }
        }
      },
      { $match: { quantity: { $gt: 0 } } },
      { $sort: { total: -1, _id: 1 } },
      { $limit: 5 }
    ])
  ]);
  const address = c.address && Object.values(c.address).some(Boolean) ? c.address : void 0;
  const base = toListItem(c, stats);
  return {
    ...base,
    ...address && {
      address: {
        ...address.line1 && { line1: address.line1 },
        ...address.line2 && { line2: address.line2 },
        ...address.city && { city: address.city },
        ...address.pincode && { pincode: address.pincode }
      }
    },
    updatedAt: iso(c.updatedAt),
    stats: {
      ...base.stats,
      averageBill: stats.visits ? Math.round(stats.totalSpent / stats.visits) : 0,
      ...stats.firstPurchaseAt && { firstPurchaseAt: stats.firstPurchaseAt },
      returns: returns[0]?.count ?? 0,
      refunded: returns[0]?.refunded ?? 0
    },
    topProducts: top.map((t) => ({
      product: { id: String(t._id), name: t.name, unit: t.unit },
      quantity: Math.round(t.quantity * 1e3) / 1e3,
      total: t.total
    }))
  };
}
async function createCustomer(input) {
  const customer = await CustomerModel.create(input);
  return getCustomer(String(customer._id));
}
async function updateCustomer(id, input) {
  const customer = await findOr4043(id);
  customer.set({
    phone: void 0,
    email: void 0,
    gstin: void 0,
    stateCode: void 0,
    address: void 0,
    ...input
  });
  await customer.save();
  return getCustomer(id);
}
async function deleteCustomer(id) {
  const customer = await findOr4043(id);
  if (await SaleModel.exists({ customer: customer._id })) {
    throw AppError.conflict("This customer has bills on record. Deactivate them instead.");
  }
  await customer.deleteOne();
}

// src/modules/customers/routes.ts
var customersRouter = Router4();
customersRouter.use(authenticate);
customersRouter.get("/", requirePermission("customers:read"), async (req, res) => {
  res.json(await listCustomers(customerListQuerySchema.parse(req.query)));
});
customersRouter.get("/:id", requirePermission("customers:read"), async (req, res) => {
  res.json({ customer: await getCustomer(idParam(req)) });
});
customersRouter.post("/", requirePermission("customers:write"), async (req, res) => {
  const customer = await createCustomer(customerInputSchema.parse(req.body));
  await audit(req, "customer.create", "Customer", customer.id, { name: customer.name });
  res.status(201).json({ customer });
});
customersRouter.put("/:id", requirePermission("customers:write"), async (req, res) => {
  const input = customerInputSchema.parse(req.body);
  const customer = await updateCustomer(idParam(req), input);
  await audit(req, "customer.update", "Customer", customer.id, { changes: input });
  res.json({ customer });
});
customersRouter.delete("/:id", requirePermission("customers:write"), async (req, res) => {
  await deleteCustomer(idParam(req));
  await audit(req, "customer.delete", "Customer", idParam(req));
  res.status(204).end();
});

// src/modules/forecasting/routes.ts
import { Router as Router5 } from "express";
var forecastRouter = Router5();
forecastRouter.use(authenticate, requirePermission("forecast:read"));
forecastRouter.get("/", async (_req, res) => {
  res.json({ overview: await getForecastOverview() });
});
forecastRouter.get("/accuracy", async (_req, res) => {
  res.json({ accuracy: await getForecastAccuracy() });
});
forecastRouter.get("/products/:id", async (req, res) => {
  res.json({ forecast: await getProductForecast(idParam(req)) });
});

// src/modules/inventory/routes.ts
import { Router as Router6 } from "express";
var inventoryRouter = Router6();
inventoryRouter.use(authenticate);
inventoryRouter.get("/movements", requirePermission("inventory:read"), async (req, res) => {
  const query = movementListQuerySchema.parse(req.query);
  res.json(
    await listMovements(query, { includeCost: can(req.user.role, "reports:read") })
  );
});
inventoryRouter.get("/summary", requirePermission("reports:read"), async (_req, res) => {
  res.json(await inventorySummary());
});
inventoryRouter.post("/adjustments", requirePermission("inventory:adjust"), async (req, res) => {
  const input = stockAdjustmentSchema.parse(req.body);
  const result = await adjustStock(input, req.user.id);
  await audit(req, "inventory.adjust", "StockMovement", void 0, {
    reason: input.reason,
    note: input.note,
    adjusted: result.adjusted.map((a) => ({ product: a.product.id, change: a.change }))
  });
  res.status(201).json(result);
});

// src/modules/products/routes.ts
import { Router as Router7 } from "express";
import { z } from "zod";
var productsRouter = Router7();
function forViewer(req, product) {
  if (can(req.user.role, "reports:read")) return product;
  const { costPrice: _hidden, ...rest } = product;
  return rest;
}
productsRouter.use(authenticate);
productsRouter.get("/", requirePermission("products:read"), async (req, res) => {
  const page = await listProducts(productListQuerySchema.parse(req.query));
  res.json({ ...page, data: page.data.map((p) => forViewer(req, p)) });
});
productsRouter.get("/lookup", requirePermission("products:read"), async (req, res) => {
  const { code } = z.object({ code: z.string().trim().min(1).max(32) }).parse(req.query);
  res.json({ product: forViewer(req, await lookupProduct(code)) });
});
productsRouter.get("/:id", requirePermission("products:read"), async (req, res) => {
  res.json({ product: forViewer(req, await getProduct(idParam(req))) });
});
productsRouter.post("/", requirePermission("products:write"), async (req, res) => {
  const input = productCreateSchema.parse(req.body);
  const product = await createProduct(input, req.user.id);
  await audit(req, "product.create", "Product", product.id, {
    sku: product.sku,
    openingStock: input.openingStock
  });
  res.status(201).json({ product });
});
productsRouter.patch("/:id", requirePermission("products:write"), async (req, res) => {
  const body = Object.fromEntries(
    Object.entries(req.body ?? {}).map(([k, v]) => [k, v === null ? "" : v])
  );
  const input = productUpdateSchema.parse(body);
  const keys = Object.keys(body);
  const withRemovals = Object.fromEntries(keys.map((k) => [k, input[k]]));
  const { product, priceChanges } = await updateProduct(idParam(req), withRemovals);
  await audit(req, "product.update", "Product", product.id, {
    fields: keys,
    ...Object.keys(priceChanges).length > 0 && { priceChanges }
  });
  res.json({ product });
});

// src/modules/purchase-orders/routes.ts
import { Router as Router8 } from "express";
var purchaseOrdersRouter = Router8();
purchaseOrdersRouter.use(authenticate);
purchaseOrdersRouter.get("/", requirePermission("purchases:read"), async (req, res) => {
  res.json(await listPurchaseOrders(purchaseOrderListQuerySchema.parse(req.query)));
});
purchaseOrdersRouter.get("/:id", requirePermission("purchases:read"), async (req, res) => {
  res.json({ purchaseOrder: await getPurchaseOrder(idParam(req)) });
});
purchaseOrdersRouter.post("/", requirePermission("purchases:manage"), async (req, res) => {
  const input = purchaseOrderInputSchema.parse(req.body);
  const po = await createPurchaseOrder(input, req.user.id);
  await audit(req, "purchase_order.create", "PurchaseOrder", po.id, {
    poNumber: po.poNumber,
    status: po.status,
    total: po.total
  });
  res.status(201).json({ purchaseOrder: po });
});
purchaseOrdersRouter.put("/:id", requirePermission("purchases:manage"), async (req, res) => {
  const po = await updateDraft(idParam(req), purchaseOrderInputSchema.parse(req.body));
  await audit(req, "purchase_order.update", "PurchaseOrder", po.id, {
    status: po.status,
    total: po.total
  });
  res.json({ purchaseOrder: po });
});
purchaseOrdersRouter.post("/:id/place", requirePermission("purchases:manage"), async (req, res) => {
  const po = await placeOrder(idParam(req));
  await audit(req, "purchase_order.place", "PurchaseOrder", po.id, { poNumber: po.poNumber });
  res.json({ purchaseOrder: po });
});
purchaseOrdersRouter.post(
  "/:id/receive",
  requirePermission("purchases:manage"),
  async (req, res) => {
    const input = receiveGoodsSchema.parse(req.body);
    const po = await receiveGoods(idParam(req), input, req.user.id);
    await audit(req, "purchase_order.receive", "PurchaseOrder", po.id, {
      supplierInvoiceNumber: input.supplierInvoiceNumber,
      items: input.items,
      status: po.status
    });
    res.json({ purchaseOrder: po });
  }
);
purchaseOrdersRouter.post(
  "/:id/cancel",
  requirePermission("purchases:manage"),
  async (req, res) => {
    const { reason } = cancelPurchaseOrderSchema.parse(req.body);
    const po = await cancelPurchaseOrder(idParam(req), reason);
    await audit(req, "purchase_order.cancel", "PurchaseOrder", po.id, {
      reason,
      status: po.status
    });
    res.json({ purchaseOrder: po });
  }
);

// src/modules/reports/routes.ts
import { Router as Router9 } from "express";

// src/utils/pdf.ts
import { existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
function fontDir() {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, "assets", "fonts");
    if (existsSync(candidate)) return candidate;
    dir = dirname(dir);
  }
  throw new Error("PDF fonts not found (expected apps/api/assets/fonts)");
}
var FONTS = fontDir();
var PAGE = { width: 595.28, height: 841.89, margin: 36 };
var INK = "#0f172a";
var MUTED = "#475569";
var RULE = "#cbd5e1";
var HEAD_FILL = "#f1f5f9";
var dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata"
});
var formatPdfDate = (iso2) => dateTime.format(new Date(iso2));
var qty = (n) => Number(n.toFixed(3)).toLocaleString("en-IN");
var money2 = (paise) => formatINR(paise).replace("\u20B9", "");
var stateLabel = (code) => `${getStateName(code) ?? "State"} (${code})`;
function createPdf(info, options = {}) {
  const doc = new PDFDocument({
    size: "A4",
    layout: options.landscape ? "landscape" : "portrait",
    margin: PAGE.margin,
    bufferPages: options.bufferPages ?? false,
    info
  });
  doc.registerFont("regular", join(FONTS, "Inter-Regular.otf"));
  doc.registerFont("bold", join(FONTS, "Inter-SemiBold.otf"));
  const chunks = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const pageWidth = options.landscape ? PAGE.height : PAGE.width;
  const pageHeight = options.landscape ? PAGE.width : PAGE.height;
  const left = PAGE.margin;
  const right = pageWidth - PAGE.margin;
  const layout = {
    left,
    right,
    width: right - left,
    bottom: pageHeight - PAGE.margin - 24,
    pageHeight
  };
  const text2 = (value, x, y, opts = {}) => {
    const { font = "regular", size = 9, color = INK, ...rest } = opts;
    doc.font(font).fontSize(size).fillColor(color).text(value, x, y, { lineGap: 1.5, ...rest });
    return doc.y;
  };
  const hr = (y, color = RULE) => {
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.6).strokeColor(color).stroke();
  };
  return { doc, done, text: text2, hr, layout };
}

// src/modules/reports/export.ts
var FORMULA = /^[=+\-@\t\r]/;
function csvCell(value, type) {
  if (value === null || value === void 0) return "";
  if (typeof value === "number") {
    return type === "money" ? (value / 100).toFixed(2) : String(value);
  }
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
function toCsv(section) {
  const header = section.columns.map(
    (c) => csvCell(
      c.type === "money" ? `${c.label} (\u20B9)` : c.type === "percent" ? `${c.label} (%)` : c.label,
      "text"
    )
  );
  const line = (row) => section.columns.map((c) => csvCell(row[c.key] ?? null, c.type)).join(",");
  const rows = [header.join(","), ...section.rows.map(line)];
  if (section.totals) rows.push(line(section.totals));
  return `\uFEFF${rows.join("\r\n")}\r
`;
}
var cellText = (value, type) => {
  if (value === null || value === void 0 || value === "") return "\u2013";
  if (typeof value === "string") return value;
  if (type === "money") {
    return value < 0 ? `\u2212${formatINR(-value).replace("\u20B9", "")}` : formatINR(value).replace("\u20B9", "");
  }
  if (type === "percent") return `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
  return value.toLocaleString("en-IN", { maximumFractionDigits: 3 });
};
var highlightText = (value, type) => type === "money" && typeof value === "number" ? value < 0 ? `\u2212${formatINR(-value)}` : formatINR(value) : cellText(value, type);
var dateTime2 = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata"
});
function renderReportPdf(report2, shop) {
  const { doc, done, text: text2, hr, layout } = createPdf(
    {
      Title: `${report2.title}, ${report2.subtitle}`,
      Author: shop.legalName ?? shop.shopName,
      Subject: report2.title
    },
    { landscape: true, bufferPages: true }
  );
  const { left, width, bottom } = layout;
  const pad = 3;
  let y = PAGE.margin;
  text2(shop.shopName, left, y, { font: "bold", size: 10, color: MUTED, width: width / 2 });
  text2(`GSTIN ${shop.gstin}`, left, y, { size: 8, color: MUTED, width, align: "right" });
  y = text2(report2.title, left, y + 16, { font: "bold", size: 16, width });
  y = text2(report2.subtitle, left, y + 1, { size: 9, color: MUTED, width });
  y += 10;
  const boxWidth = width / Math.max(report2.highlights.length, 1);
  report2.highlights.forEach((h, i) => {
    const x = left + i * boxWidth;
    text2(h.label, x, y, { size: 7.5, color: MUTED, width: boxWidth - 8 });
    text2(highlightText(h.value, h.type), x, y + 11, {
      font: "bold",
      size: 11,
      width: boxWidth - 8,
      ellipsis: true,
      height: 14
    });
  });
  y += 34;
  hr(y, INK);
  y += 12;
  const widthsFor = (columns) => {
    const weight = (c, i) => c.type !== "text" ? 1 : i === 0 ? 2.6 : c.key === "unit" || c.key === "type" ? 0.7 : 1.5;
    const weights = columns.map(weight);
    const total = weights.reduce((s, w) => s + w, 0);
    return weights.map((w) => w / total * width);
  };
  for (const section of report2.sections) {
    const widths = widthsFor(section.columns);
    const align = (c) => c.type === "text" ? "left" : "right";
    const rowHeight = (cells, font) => {
      doc.font(font).fontSize(7.5);
      return Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: widths[i] - pad * 2 }))) + pad * 2;
    };
    const drawRow = (cells, kind) => {
      const font = kind === "row" ? "regular" : "bold";
      const height = rowHeight(cells, font);
      if (y + height > bottom) {
        doc.addPage();
        y = PAGE.margin;
        if (kind !== "header") drawHeader();
      }
      if (kind === "header") doc.rect(left, y, width, height).fill(HEAD_FILL);
      if (kind === "total") hr(y, INK);
      let x = left;
      cells.forEach((c, i) => {
        text2(c, x + pad, y + pad, {
          font,
          size: 7.5,
          width: widths[i] - pad * 2,
          align: align(section.columns[i]),
          color: kind === "header" ? MUTED : INK
        });
        x += widths[i];
      });
      y += height;
      if (kind === "row") hr(y);
    };
    const drawHeader = () => drawRow(
      section.columns.map((c) => c.label),
      "header"
    );
    if (y + 70 > bottom) {
      doc.addPage();
      y = PAGE.margin;
    }
    y = text2(section.title, left, y, { font: "bold", size: 11, width });
    if (section.description) {
      y = text2(section.description, left, y + 1, { size: 7.5, color: MUTED, width });
    }
    y += 5;
    drawHeader();
    if (section.rows.length === 0) {
      y = text2(section.empty ?? "Nothing to show.", left + pad, y + 5, { size: 8, color: MUTED }) + 5;
    }
    for (const row of section.rows) {
      drawRow(
        section.columns.map((c) => cellText(row[c.key] ?? null, c.type)),
        "row"
      );
    }
    if (section.totals) {
      const totals = section.totals;
      drawRow(
        section.columns.map(
          (c, i) => totals[c.key] === void 0 && i > 0 ? "" : cellText(totals[c.key] ?? null, c.type)
        ),
        "total"
      );
    }
    y += 18;
  }
  const range = doc.bufferedPageRange();
  const generated = `Generated ${dateTime2.format(new Date(report2.generatedAt))}`;
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    const footerY = layout.pageHeight - PAGE.margin - 8;
    text2(generated, left, footerY, { size: 7, color: MUTED, width, lineBreak: false });
    text2(`Page ${i + 1} of ${range.count}`, left, footerY, {
      size: 7,
      color: MUTED,
      width,
      align: "right",
      lineBreak: false
    });
  }
  doc.end();
  return done;
}

// src/modules/reports/routes.ts
var reportsRouter = Router9();
reportsRouter.use(authenticate, requirePermission("reports:read"));
reportsRouter.get("/dashboard", async (req, res) => {
  res.json({ dashboard: await getDashboard(dashboardQuerySchema.parse(req.query)) });
});
reportsRouter.get("/:kind", async (req, res) => {
  const kind = req.params.kind;
  if (!REPORT_KINDS.includes(kind)) throw AppError.notFound("No such report");
  const query = reportQuerySchema.parse(req.query);
  const report2 = await getReport(kind, query);
  if (query.format === "json") return void res.json({ report: report2 });
  const stem = `${kind}-report-${report2.period ? `${report2.period.from}-to-${report2.period.to}` : report2.generatedAt.slice(0, 10)}`;
  res.set("Cache-Control", "private, no-store");
  if (query.format === "pdf") {
    const pdf = await renderReportPdf(report2, await getShopSettings());
    return void res.type("application/pdf").set("Content-Disposition", `attachment; filename="${stem}.pdf"`).send(pdf);
  }
  const section = query.section ? report2.sections.find((s) => s.id === query.section) : report2.sections[0];
  if (!section) throw AppError.notFound("No such table in this report");
  res.type("text/csv; charset=utf-8").set(
    "Content-Disposition",
    `attachment; filename="${query.section ? `${stem}-${section.id}` : stem}.csv"`
  ).send(toCsv(section));
});

// src/modules/restock/routes.ts
import { Router as Router10 } from "express";
var restockRouter = Router10();
restockRouter.use(authenticate);
restockRouter.get("/alerts", requirePermission("forecast:read"), async (_req, res) => {
  res.json({ alerts: await getRestockAlerts() });
});
restockRouter.get("/plans", requirePermission("forecast:read"), async (req, res) => {
  res.json(await listRestockPlans(restockPlanListQuerySchema.parse(req.query)));
});
restockRouter.get("/plans/:id", requirePermission("forecast:read"), async (req, res) => {
  res.json({ plan: await getRestockPlan(idParam(req)) });
});
restockRouter.post("/plans", requirePermission("purchases:manage"), async (req, res) => {
  const plan = await createRestockPlan(
    restockPlanCreateSchema.parse(req.body),
    req.user.id
  );
  await audit(req, "restock_plan.create", "RestockPlan", plan.id, {
    planNumber: plan.planNumber,
    source: plan.source,
    items: plan.itemCount,
    total: plan.total
  });
  res.status(201).json({ plan });
});
restockRouter.patch("/plans/:id", requirePermission("purchases:manage"), async (req, res) => {
  const plan = await updateRestockPlan(
    idParam(req),
    restockPlanUpdateSchema.parse(req.body)
  );
  await audit(req, "restock_plan.update", "RestockPlan", plan.id, {
    items: plan.itemCount,
    total: plan.total
  });
  res.json({ plan });
});
restockRouter.post(
  "/plans/:id/confirm",
  requirePermission("purchases:manage"),
  async (req, res) => {
    const plan = await confirmRestockPlan(idParam(req), req.user.id);
    await audit(req, "restock_plan.confirm", "RestockPlan", plan.id, {
      planNumber: plan.planNumber,
      purchaseOrders: plan.groups.flatMap(
        (g) => g.purchaseOrder ? [g.purchaseOrder.poNumber] : []
      ),
      total: plan.total
    });
    res.json({ plan });
  }
);
restockRouter.post("/plans/:id/cancel", requirePermission("purchases:manage"), async (req, res) => {
  const plan = await cancelRestockPlan(idParam(req));
  await audit(req, "restock_plan.cancel", "RestockPlan", plan.id, { planNumber: plan.planNumber });
  res.json({ plan });
});

// src/modules/returns/routes.ts
import { Router as Router11 } from "express";

// src/modules/returns/credit-note-pdf.ts
function renderCreditNotePdf(r, shop) {
  const { doc, done, text: text2, hr, layout } = createPdf({
    Title: `Credit note ${r.returnNumber}`,
    Author: shop.legalName ?? shop.shopName,
    Subject: `Credit note ${r.returnNumber} against invoice ${r.sale.invoiceNumber}`
  });
  const { left, right, width, bottom } = layout;
  const pad = 3;
  let y = PAGE.margin;
  text2("CREDIT NOTE", left, y, { font: "bold", size: 15, width, align: "right" });
  text2("Goods returned", left, y + 20, { size: 8, color: MUTED, width, align: "right" });
  text2(shop.shopName, left, y, { font: "bold", size: 15, width: width * 0.6 });
  const sellerLines = [
    shop.legalName && shop.legalName !== shop.shopName ? shop.legalName : void 0,
    [shop.address?.line1, shop.address?.line2].filter(Boolean).join(", ") || void 0,
    [shop.address?.city, shop.address?.pincode].filter(Boolean).join(" \u2013 ") || void 0
  ].filter((l) => Boolean(l));
  y = doc.y + 2;
  for (const line of sellerLines) y = text2(line, left, y, { color: MUTED, width: width * 0.6 });
  y = text2(`GSTIN ${shop.gstin} \xB7 State ${stateLabel(shop.stateCode)}`, left, y + 2, {
    font: "bold",
    width: width * 0.7
  });
  y += 8;
  hr(y, INK);
  y += 10;
  const half = width / 2;
  const top = y;
  text2("Customer", left, y, { size: 8, color: MUTED });
  y = text2(r.customer?.name ?? "Walk-in customer", left, doc.y + 1, {
    font: "bold",
    size: 10,
    width: half - 12
  });
  const buyer = [
    r.customer?.phone && `Phone ${r.customer.phone}`,
    r.customer?.gstin && `GSTIN ${r.customer.gstin}`,
    r.customer?.stateCode && `State ${stateLabel(r.customer.stateCode)}`
  ].filter((l) => Boolean(l));
  for (const line of buyer) y = text2(line, left, y, { color: MUTED, width: half - 12 });
  const leftBottom = y;
  const details = [
    ["Credit note no.", r.returnNumber],
    ["Date", formatPdfDate(r.returnedAt)],
    ["Against invoice", r.sale.invoiceNumber],
    ["Invoice date", formatPdfDate(r.soldAt)],
    ["Place of supply", stateLabel(r.placeOfSupply)]
  ];
  let dy = top;
  for (const [label, value] of details) {
    text2(label, left + half, dy, { color: MUTED, width: 90 });
    dy = text2(value, left + half + 90, dy, { font: "bold", width: half - 90, align: "right" });
  }
  y = Math.max(leftBottom, dy) + 10;
  const taxCols = r.interState ? [{ label: "IGST", width: 66, align: "right" }] : [
    { label: "CGST", width: 56, align: "right" },
    { label: "SGST", width: 56, align: "right" }
  ];
  const cols = [
    { label: "#", width: 16, align: "center" },
    { label: "Item", width: 0 },
    { label: "HSN", width: 44 },
    { label: "Qty", width: 50, align: "right" },
    { label: "Taxable", width: 64, align: "right" },
    ...taxCols,
    { label: "Amount", width: 64, align: "right" }
  ];
  cols[1].width = width - cols.reduce((sum, c) => sum + c.width, 0);
  const drawRow = (cells, header = false) => {
    const font = header ? "bold" : "regular";
    doc.font(font).fontSize(8);
    const height = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: cols[i].width - pad * 2 }))) + pad * 2;
    if (y + height > bottom) {
      doc.addPage();
      y = PAGE.margin;
      if (!header) drawHeader();
    }
    if (header) doc.rect(left, y, width, height).fill(HEAD_FILL);
    let x = left;
    cells.forEach((c, i) => {
      text2(c, x + pad, y + pad, {
        font,
        size: 8,
        width: cols[i].width - pad * 2,
        align: cols[i].align ?? "left",
        color: header ? MUTED : INK
      });
      x += cols[i].width;
    });
    y += height;
    hr(y);
  };
  const drawHeader = () => drawRow(
    cols.map((c) => c.label),
    true
  );
  drawHeader();
  r.items.forEach((item, index) => {
    const tax = r.interState ? [`${money2(item.igst)}
${item.gstRate}%`] : [`${money2(item.cgst)}
${item.gstRate / 2}%`, `${money2(item.sgst)}
${item.gstRate / 2}%`];
    drawRow([
      String(index + 1),
      `${item.product.name}
${item.product.sku}${item.restock ? "" : " \xB7 not restocked"}`,
      item.hsnCode,
      `${qty(item.quantity)} ${item.product.unit}`,
      money2(item.taxable),
      ...tax,
      money2(item.total)
    ]);
  });
  const totals = [
    ["Taxable value", r.taxable],
    ...r.interState ? [["IGST", r.igst]] : [
      ["CGST", r.cgst],
      ["SGST", r.sgst]
    ],
    ["Round off", r.roundOff]
  ];
  const boxWidth = 210;
  const boxLeft = right - boxWidth;
  if (y + 14 * totals.length + 90 > bottom) {
    doc.addPage();
    y = PAGE.margin;
  }
  y += 8;
  const totalsTop = y;
  for (const [label, value] of totals) {
    text2(label, boxLeft, y, { color: MUTED, width: 120 });
    y = text2(value < 0 ? `\u2212${money2(-value)}` : money2(value), boxLeft + 120, y, {
      width: boxWidth - 120,
      align: "right"
    });
  }
  y += 3;
  doc.moveTo(boxLeft, y).lineTo(right, y).lineWidth(0.8).strokeColor(INK).stroke();
  y += 5;
  text2("Refund", boxLeft, y, { font: "bold", size: 12, width: 100 });
  y = text2(formatINR(r.totalRefund), boxLeft + 90, y, {
    font: "bold",
    size: 12,
    width: boxWidth - 90,
    align: "right"
  });
  const words = boxLeft - left - 16;
  let wy = totalsTop;
  text2("Amount in words", left, wy, { size: 8, color: MUTED });
  wy = text2(amountInWords(r.totalRefund), left, doc.y + 1, { font: "bold", width: words });
  wy = text2("Refunded by", left, wy + 8, { size: 8, color: MUTED });
  wy = text2(
    `${PAYMENT_METHOD_LABELS[r.refundMethod]}${r.refundReference ? ` (ref. ${r.refundReference})` : ""}`,
    left,
    wy + 1,
    { width: words }
  );
  wy = text2("Reason", left, wy + 8, { size: 8, color: MUTED });
  wy = text2(r.reason, left, wy + 1, { width: words });
  y = Math.max(y, wy) + 16;
  const summary = hsnSummary(r.items);
  const rowH = 15;
  if (y + rowH * (summary.length + 3) + 70 > bottom) {
    doc.addPage();
    y = PAGE.margin;
  }
  const sumCols = [
    { label: "HSN", width: 70 },
    { label: "GST rate", width: 60, align: "right" },
    { label: "Taxable value", width: 100, align: "right" },
    { label: "Tax reversed", width: 0, align: "right" }
  ];
  sumCols[3].width = width - sumCols.reduce((s, c) => s + c.width, 0);
  y = text2("Tax reversed by HSN", left, y, { font: "bold", size: 9 }) + 3;
  const sumRow = (cells, header = false) => {
    if (header) doc.rect(left, y, width, rowH).fill(HEAD_FILL);
    let x = left;
    cells.forEach((c, i) => {
      text2(c, x + pad, y + 3.5, {
        font: header ? "bold" : "regular",
        size: 8,
        width: sumCols[i].width - pad * 2,
        align: sumCols[i].align ?? "left",
        color: header ? MUTED : INK
      });
      x += sumCols[i].width;
    });
    y += rowH;
    hr(y);
  };
  sumRow(
    sumCols.map((c) => c.label),
    true
  );
  for (const g of summary) {
    sumRow([g.hsnCode, `${g.gstRate}%`, money2(g.taxable), money2(g.cgst + g.sgst + g.igst)]);
  }
  y += 18;
  text2(`For ${shop.legalName ?? shop.shopName}`, left, y, { font: "bold", width, align: "right" });
  text2("Authorised signatory", left, y + 34, { size: 8, color: MUTED, width, align: "right" });
  text2("This is a computer-generated credit note.", left, y + 34, { size: 8, color: MUTED });
  doc.end();
  return done;
}

// src/modules/returns/service.ts
import mongoose7 from "mongoose";

// src/modules/sales/service.ts
import mongoose6 from "mongoose";
var fieldError3 = (path, message, status = 400) => status === 409 ? new AppError(409, message, "INSUFFICIENT_STOCK", [{ path, message }]) : AppError.badRequest(message, [{ path, message }]);
async function activeCustomer(id, session) {
  const customer = await CustomerModel.findById(toObjectId(id, "Customer not found"), null, {
    session
  }).lean();
  if (!customer) throw fieldError3(["customer"], "Customer not found");
  if (customer.isActive === false) throw fieldError3(["customer"], `${customer.name} is inactive`);
  return customer;
}
async function priceItems(items, interState, session) {
  const products = await ProductModel.find(
    { _id: { $in: items.map((i) => toObjectId(i.product)) } },
    null,
    { session }
  ).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  return items.map((item, index) => {
    const product = byId.get(item.product);
    if (!product) throw fieldError3(["items", index, "product"], "Product not found");
    if (product.isActive === false) {
      throw fieldError3(["items", index, "product"], `${product.name} is no longer sold`);
    }
    if (!allowsFractions(product.unit) && !Number.isInteger(item.quantity)) {
      throw fieldError3(
        ["items", index, "quantity"],
        `${product.name} is sold in whole ${product.unit}`
      );
    }
    if (item.quantity > product.stock + 1e-9) {
      throw fieldError3(
        ["items", index, "quantity"],
        `Only ${Number(product.stock.toFixed(3))} ${product.unit} of ${product.name} in stock`,
        409
      );
    }
    const gross = Math.round(product.sellingPrice * item.quantity);
    if (item.discount > gross) {
      throw fieldError3(
        ["items", index, "discount"],
        `Discount cannot be more than ${formatINR(gross)}`
      );
    }
    const amounts = calculateLine(
      {
        unitPrice: product.sellingPrice,
        quantity: item.quantity,
        discount: item.discount,
        gstRate: product.gstRate,
        taxInclusive: product.taxInclusive
      },
      interState
    );
    return {
      amounts,
      line: {
        product: product._id,
        name: product.name,
        sku: product.sku,
        hsnCode: product.hsnCode,
        unit: product.unit,
        quantity: item.quantity,
        unitPrice: product.sellingPrice,
        taxInclusive: product.taxInclusive,
        gstRate: product.gstRate,
        discount: amounts.discount,
        taxable: amounts.taxable,
        cgst: amounts.cgst,
        sgst: amounts.sgst,
        igst: amounts.igst,
        total: amounts.total,
        unitCost: product.costPrice
      }
    };
  });
}
var isDuplicateClientRef = (err) => typeof err === "object" && err !== null && err.code === 11e3 && "clientRef" in (err.keyPattern ?? {});
async function createSale(input, userId) {
  const replay = async () => {
    if (!input.clientRef) return void 0;
    const existing = await SaleModel.findOne({ clientRef: input.clientRef }, { _id: 1 }).lean();
    return existing ? { sale: await getSale(String(existing._id)), created: false } : void 0;
  };
  const earlier = await replay();
  if (earlier) return earlier;
  let id;
  try {
    id = await mongoose6.connection.transaction(async (session) => {
      const settings = await getShopSettings(session);
      const customer = input.customer ? await activeCustomer(input.customer, session) : null;
      const placeOfSupply = customer?.stateCode ?? settings.stateCode;
      const interState = placeOfSupply !== settings.stateCode;
      const priced = await priceItems(input.items, interState, session);
      const totals = calculateInvoiceTotals(priced.map((p) => p.amounts));
      const paid = input.payments.reduce((sum, p) => sum + p.amount, 0);
      if (paid !== totals.grandTotal) {
        throw fieldError3(
          ["payments"],
          `Payments add up to ${formatINR(paid)} but the bill is ${formatINR(totals.grandTotal)}`
        );
      }
      const now = /* @__PURE__ */ new Date();
      const seq = await nextSequence(`invoice:${financialYear(now)}`, session);
      const [sale] = await SaleModel.create(
        [
          {
            invoiceNumber: formatDocumentNumber(settings.invoicePrefix, now, seq),
            ...customer && {
              customer: customer._id,
              customerSnapshot: {
                name: customer.name,
                ...customer.phone && { phone: customer.phone },
                ...customer.gstin && { gstin: customer.gstin },
                ...customer.stateCode && { stateCode: customer.stateCode }
              }
            },
            placeOfSupply,
            interState,
            items: priced.map((p) => p.line),
            ...totals,
            payments: input.payments,
            cashier: userId,
            soldAt: now,
            notes: input.notes,
            clientRef: input.clientRef
          }
        ],
        { session }
      );
      for (const [index, { line }] of priced.entries()) {
        try {
          await recordMovement(
            {
              product: line.product,
              type: "sale",
              quantity: -line.quantity,
              unitCost: line.unitCost,
              ref: { model: "Sale", id: sale._id },
              userId,
              occurredAt: now
            },
            session
          );
        } catch (err) {
          if (err instanceof AppError && err.code === "INSUFFICIENT_STOCK") {
            throw fieldError3(["items", index, "quantity"], err.message, 409);
          }
          throw err;
        }
      }
      return sale._id;
    });
  } catch (err) {
    if (isDuplicateClientRef(err)) {
      const first = await replay();
      if (first) return first;
    }
    throw err;
  }
  return { sale: await getSale(String(id)), created: true };
}
function customerOf(s) {
  const snap = s.customerSnapshot;
  if (!snap?.name) return void 0;
  return {
    ...s.customer && { id: String(s.customer) },
    name: snap.name,
    ...snap.phone && { phone: snap.phone },
    ...snap.gstin && { gstin: snap.gstin },
    ...snap.stateCode && { stateCode: snap.stateCode }
  };
}
function toSummary2(s, cashierName) {
  const customer = customerOf(s);
  return {
    id: String(s._id),
    invoiceNumber: s.invoiceNumber,
    soldAt: iso(s.soldAt),
    ...customer && { customer },
    itemCount: s.items.length,
    totalTax: s.totalTax,
    grandTotal: s.grandTotal,
    paymentMethods: s.payments.map((p) => p.method),
    status: s.status,
    cashier: { id: String(s.cashier), name: cashierName }
  };
}
async function cashierNames(ids) {
  const users = await UserModel.find({ _id: { $in: ids } }, { name: 1 }).lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}
function listFilter(query) {
  const filter = {};
  if (query.from || query.to) {
    filter.soldAt = {
      ...query.from && { $gte: istDayRange(query.from).start },
      ...query.to && { $lt: istDayRange(query.to).end }
    };
  }
  if (query.search) {
    const pattern = containsPattern(query.search);
    filter.$or = [
      { invoiceNumber: pattern },
      { "customerSnapshot.name": pattern },
      { "customerSnapshot.phone": pattern }
    ];
  }
  if (query.method) filter["payments.method"] = query.method;
  if (query.cashier) filter.cashier = toObjectId(query.cashier);
  if (query.customer) filter.customer = toObjectId(query.customer);
  return filter;
}
async function listSales(query) {
  const filter = listFilter(query);
  const [sales, totals] = await Promise.all([
    SaleModel.find(filter).sort({ soldAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    SaleModel.aggregate([
      { $match: filter },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$grandTotal" } } }
    ])
  ]);
  const names = await cashierNames(sales.map((s) => s.cashier));
  const summary = { count: totals[0]?.count ?? 0, total: totals[0]?.total ?? 0 };
  return {
    data: sales.map((s) => toSummary2(s, names.get(String(s.cashier)) ?? "Unknown")),
    page: query.page,
    pageSize: query.pageSize,
    total: summary.count,
    summary
  };
}
async function getSale(id) {
  const s = await SaleModel.findById(toObjectId(id, "Sale not found")).lean();
  if (!s) throw AppError.notFound("Sale not found");
  const [names, returns] = await Promise.all([
    cashierNames([s.cashier]),
    SaleReturnModel.find({ sale: s._id }, { returnNumber: 1, returnedAt: 1, totalRefund: 1 }).sort({ returnedAt: 1, _id: 1 }).lean()
  ]);
  const { paymentMethods: _methods, ...summary } = toSummary2(
    s,
    names.get(String(s.cashier)) ?? "Unknown"
  );
  return {
    ...summary,
    placeOfSupply: s.placeOfSupply,
    interState: s.interState,
    items: s.items.map((i) => ({
      product: { id: String(i.product), name: i.name, sku: i.sku, unit: i.unit },
      hsnCode: i.hsnCode,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      taxInclusive: i.taxInclusive,
      gstRate: i.gstRate,
      gross: Math.round(i.unitPrice * i.quantity),
      discount: i.discount,
      taxable: i.taxable,
      cgst: i.cgst,
      sgst: i.sgst,
      igst: i.igst,
      total: i.total,
      returnedQuantity: i.returnedQuantity,
      refunded: {
        taxable: i.refunded?.taxable ?? 0,
        cgst: i.refunded?.cgst ?? 0,
        sgst: i.refunded?.sgst ?? 0,
        igst: i.refunded?.igst ?? 0
      }
    })),
    gross: s.gross,
    discount: s.discount,
    taxable: s.taxable,
    cgst: s.cgst,
    sgst: s.sgst,
    igst: s.igst,
    roundOff: s.roundOff,
    payments: s.payments.map((p) => ({
      method: p.method,
      amount: p.amount,
      ...p.reference && { reference: p.reference }
    })),
    ...s.notes && { notes: s.notes },
    refundedTotal: s.refundedTotal ?? 0,
    returns: returns.map((r) => ({
      id: String(r._id),
      returnNumber: r.returnNumber,
      returnedAt: iso(r.returnedAt),
      totalRefund: r.totalRefund
    }))
  };
}

// src/modules/returns/service.ts
var fieldError4 = (path, message) => AppError.badRequest(message, [{ path, message }]);
var isDuplicateClientRef2 = (err) => typeof err === "object" && err !== null && err.code === 11e3 && "clientRef" in (err.keyPattern ?? {});
async function createReturn(input, userId) {
  const replay = async () => {
    if (!input.clientRef) return void 0;
    const existing = await SaleReturnModel.findOne({ clientRef: input.clientRef }, { _id: 1 });
    return existing ? { saleReturn: await getReturn(String(existing._id)), created: false } : void 0;
  };
  const earlier = await replay();
  if (earlier) return earlier;
  let id;
  try {
    id = await mongoose7.connection.transaction(async (session) => {
      const sale = await SaleModel.findById(toObjectId(input.sale, "Sale not found"), null, {
        session
      });
      if (!sale) throw AppError.notFound("Sale not found");
      if (sale.status === "cancelled") throw AppError.conflict("This sale was cancelled");
      const lines = input.items.map((item, index) => {
        const line = sale.items.find((l) => String(l.product) === item.product);
        if (!line) {
          throw fieldError4(["items", index, "product"], "This product is not on the invoice");
        }
        const remaining = returnableQuantity(line);
        if (remaining <= 0) {
          throw fieldError4(["items", index, "quantity"], `${line.name} was already returned`);
        }
        if (item.quantity > remaining + 1e-9) {
          throw fieldError4(
            ["items", index, "quantity"],
            `Only ${remaining} ${line.unit} of ${line.name} can still be returned`
          );
        }
        if (!allowsFractions(line.unit) && !Number.isInteger(item.quantity)) {
          throw fieldError4(
            ["items", index, "quantity"],
            `${line.name} is returned in whole ${line.unit}`
          );
        }
        const refunded = {
          taxable: line.refunded?.taxable ?? 0,
          cgst: line.refunded?.cgst ?? 0,
          sgst: line.refunded?.sgst ?? 0,
          igst: line.refunded?.igst ?? 0
        };
        const amounts = returnLineAmounts({ ...line.toObject(), refunded }, item.quantity);
        return { item, line, refunded, amounts };
      });
      const returnedAfter = new Map(lines.map((l) => [l.line, l.item.quantity]));
      const completesSale = sale.items.every(
        (l) => returnableQuantity(l) - (returnedAfter.get(l) ?? 0) <= 1e-9
      );
      const totals = calculateReturnTotals(
        lines.map((l) => l.amounts),
        { grandTotal: sale.grandTotal, refundedTotal: sale.refundedTotal ?? 0 },
        completesSale
      );
      const settings = await getShopSettings(session);
      const now = /* @__PURE__ */ new Date();
      const seq = await nextSequence(`return:${financialYear(now)}`, session);
      const customer = customerOf(sale);
      const [saleReturn] = await SaleReturnModel.create(
        [
          {
            returnNumber: formatDocumentNumber(settings.returnPrefix, now, seq),
            sale: sale._id,
            invoiceNumber: sale.invoiceNumber,
            ...sale.customer && { customer: sale.customer },
            ...customer && { customerName: customer.name },
            placeOfSupply: sale.placeOfSupply,
            interState: sale.interState,
            items: lines.map(({ item, line, amounts }) => ({
              product: line.product,
              name: line.name,
              sku: line.sku,
              hsnCode: line.hsnCode,
              unit: line.unit,
              gstRate: line.gstRate,
              quantity: item.quantity,
              unitCost: line.unitCost,
              ...amounts,
              restock: item.restock
            })),
            ...totals,
            refundMethod: input.refundMethod,
            refundReference: input.refundReference,
            reason: input.reason,
            processedBy: userId,
            returnedAt: now,
            clientRef: input.clientRef
          }
        ],
        { session }
      );
      for (const { line, refunded, amounts, item } of lines) {
        line.returnedQuantity = round3(line.returnedQuantity + item.quantity);
        line.refunded = {
          taxable: refunded.taxable + amounts.taxable,
          cgst: refunded.cgst + amounts.cgst,
          sgst: refunded.sgst + amounts.sgst,
          igst: refunded.igst + amounts.igst
        };
      }
      sale.refundedTotal = (sale.refundedTotal ?? 0) + totals.totalRefund;
      sale.status = completesSale ? "returned" : "partially_returned";
      await sale.save({ session });
      for (const [index, { item, line }] of lines.entries()) {
        if (!item.restock) continue;
        const before = await ProductModel.findById(
          line.product,
          { stock: 1, costPrice: 1 },
          { session }
        ).lean();
        if (!before) {
          throw fieldError4(
            ["items", index, "restock"],
            `${line.name} is no longer in the catalogue, so it cannot go back into stock`
          );
        }
        await recordMovement(
          {
            product: line.product,
            type: "sale_return",
            quantity: item.quantity,
            unitCost: line.unitCost,
            ref: { model: "SaleReturn", id: saleReturn._id },
            userId,
            occurredAt: now,
            note: input.reason
          },
          session
        );
        const stockBefore = Math.max(0, before.stock);
        const costPrice = stockBefore > 0 ? Math.round(
          (stockBefore * before.costPrice + item.quantity * line.unitCost) / (stockBefore + item.quantity)
        ) : line.unitCost;
        if (costPrice !== before.costPrice) {
          await ProductModel.updateOne({ _id: line.product }, { $set: { costPrice } }, { session });
        }
      }
      return saleReturn._id;
    });
  } catch (err) {
    if (isDuplicateClientRef2(err)) {
      const first = await replay();
      if (first) return first;
    }
    throw err;
  }
  return { saleReturn: await getReturn(String(id)), created: true };
}
function toSummary3(r, processedBy, sale) {
  const fromSale = sale && customerOf(sale);
  const customer = fromSale ?? (r.customerName ? { ...r.customer && { id: String(r.customer) }, name: r.customerName } : void 0);
  return {
    id: String(r._id),
    returnNumber: r.returnNumber,
    returnedAt: iso(r.returnedAt),
    sale: { id: String(r.sale), invoiceNumber: r.invoiceNumber },
    ...customer && { customer },
    itemCount: r.items.length,
    totalRefund: r.totalRefund,
    refundMethod: r.refundMethod,
    reason: r.reason,
    processedBy: { id: String(r.processedBy), name: processedBy }
  };
}
function listFilter2(query) {
  const filter = {};
  if (query.from || query.to) {
    filter.returnedAt = {
      ...query.from && { $gte: istDayRange(query.from).start },
      ...query.to && { $lt: istDayRange(query.to).end }
    };
  }
  if (query.search) {
    const pattern = containsPattern(query.search);
    filter.$or = [{ returnNumber: pattern }, { invoiceNumber: pattern }, { customerName: pattern }];
  }
  if (query.customer) filter.customer = toObjectId(query.customer);
  if (query.sale) filter.sale = toObjectId(query.sale);
  return filter;
}
async function listReturns(query) {
  const filter = listFilter2(query);
  const [returns, totals] = await Promise.all([
    SaleReturnModel.find(filter).sort({ returnedAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    SaleReturnModel.aggregate([
      { $match: filter },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$totalRefund" } } }
    ])
  ]);
  const names = await cashierNames(returns.map((r) => r.processedBy));
  const summary = { count: totals[0]?.count ?? 0, total: totals[0]?.total ?? 0 };
  return {
    data: returns.map((r) => toSummary3(r, names.get(String(r.processedBy)) ?? "Unknown")),
    page: query.page,
    pageSize: query.pageSize,
    total: summary.count,
    summary
  };
}
async function getReturn(id) {
  const r = await SaleReturnModel.findById(toObjectId(id, "Return not found")).lean();
  if (!r) throw AppError.notFound("Return not found");
  const [names, sale] = await Promise.all([
    cashierNames([r.processedBy]),
    SaleModel.findById(r.sale, { soldAt: 1, customer: 1, customerSnapshot: 1 }).lean()
  ]);
  return {
    ...toSummary3(r, names.get(String(r.processedBy)) ?? "Unknown", sale ?? void 0),
    soldAt: iso(sale?.soldAt ?? r.returnedAt),
    placeOfSupply: r.placeOfSupply,
    interState: r.interState,
    items: r.items.map((i) => ({
      product: { id: String(i.product), name: i.name, sku: i.sku, unit: i.unit },
      hsnCode: i.hsnCode,
      gstRate: i.gstRate,
      quantity: i.quantity,
      taxable: i.taxable,
      cgst: i.cgst,
      sgst: i.sgst,
      igst: i.igst,
      total: i.total,
      restock: i.restock ?? true
    })),
    taxable: r.taxable,
    cgst: r.cgst,
    sgst: r.sgst,
    igst: r.igst,
    totalTax: r.totalTax ?? r.cgst + r.sgst + r.igst,
    roundOff: r.roundOff ?? 0,
    ...r.refundReference && { refundReference: r.refundReference }
  };
}

// src/modules/returns/routes.ts
var returnsRouter = Router11();
returnsRouter.use(authenticate);
returnsRouter.get("/", requirePermission("sales:read"), async (req, res) => {
  res.json(await listReturns(saleReturnListQuerySchema.parse(req.query)));
});
returnsRouter.get("/:id", requirePermission("sales:read"), async (req, res) => {
  res.json({ saleReturn: await getReturn(idParam(req)) });
});
returnsRouter.get("/:id/credit-note.pdf", requirePermission("sales:read"), async (req, res) => {
  const saleReturn = await getReturn(idParam(req));
  const pdf = await renderCreditNotePdf(saleReturn, await getShopSettings());
  res.type("application/pdf").set(
    "Content-Disposition",
    `inline; filename="${saleReturn.returnNumber.replaceAll("/", "-")}.pdf"`
  ).set("Cache-Control", "private, no-store").send(pdf);
});
returnsRouter.post("/", requirePermission("returns:create"), async (req, res) => {
  const input = saleReturnInputSchema.parse(req.body);
  const { saleReturn, created } = await createReturn(input, req.user.id);
  if (!created) return void res.json({ saleReturn });
  await audit(req, "return.create", "SaleReturn", saleReturn.id, {
    returnNumber: saleReturn.returnNumber,
    invoiceNumber: saleReturn.sale.invoiceNumber,
    totalRefund: saleReturn.totalRefund,
    items: saleReturn.items.map((i) => ({
      product: i.product.id,
      quantity: i.quantity,
      restock: i.restock
    }))
  });
  res.status(201).json({ saleReturn });
});

// src/modules/sales/routes.ts
import { Router as Router12 } from "express";

// src/modules/sales/invoice-pdf.ts
function renderInvoicePdf(sale, shop) {
  const { doc, done, text: text2, hr, layout } = createPdf({
    Title: `Tax invoice ${sale.invoiceNumber}`,
    Author: shop.legalName ?? shop.shopName,
    Subject: `Invoice ${sale.invoiceNumber} for ${formatINR(sale.grandTotal)}`
  });
  const { left, right, width, bottom } = layout;
  let y = PAGE.margin;
  text2("TAX INVOICE", left, y, { font: "bold", size: 15, width, align: "right" });
  text2("Original for recipient", left, y + 20, { size: 8, color: MUTED, width, align: "right" });
  text2(shop.shopName, left, y, { font: "bold", size: 15, width: width * 0.6 });
  const sellerLines = [
    shop.legalName && shop.legalName !== shop.shopName ? shop.legalName : void 0,
    [shop.address?.line1, shop.address?.line2].filter(Boolean).join(", ") || void 0,
    [shop.address?.city, shop.address?.pincode].filter(Boolean).join(" \u2013 ") || void 0,
    [shop.phone && `Phone ${shop.phone}`, shop.email].filter(Boolean).join(" \xB7 ") || void 0
  ].filter((l) => Boolean(l));
  y = doc.y + 2;
  for (const line of sellerLines) y = text2(line, left, y, { color: MUTED, width: width * 0.6 });
  y = text2(`GSTIN ${shop.gstin} \xB7 State ${stateLabel(shop.stateCode)}`, left, y + 2, {
    font: "bold",
    width: width * 0.7
  });
  y += 8;
  hr(y, INK);
  y += 10;
  const half = width / 2;
  const top = y;
  text2("Bill to", left, y, { size: 8, color: MUTED });
  y = text2(sale.customer?.name ?? "Walk-in customer", left, doc.y + 1, {
    font: "bold",
    size: 10,
    width: half - 12
  });
  const buyer = [
    sale.customer?.phone && `Phone ${sale.customer.phone}`,
    sale.customer?.gstin && `GSTIN ${sale.customer.gstin}`,
    sale.customer?.stateCode && `State ${stateLabel(sale.customer.stateCode)}`
  ].filter((l) => Boolean(l));
  for (const line of buyer) y = text2(line, left, y, { color: MUTED, width: half - 12 });
  const leftBottom = y;
  const details = [
    ["Invoice no.", sale.invoiceNumber],
    ["Date", formatPdfDate(sale.soldAt)],
    ["Place of supply", stateLabel(sale.placeOfSupply)],
    ["Cashier", sale.cashier.name]
  ];
  let dy = top;
  for (const [label, value] of details) {
    text2(label, left + half, dy, { color: MUTED, width: 90 });
    dy = text2(value, left + half + 90, dy, { font: "bold", width: half - 90, align: "right" });
  }
  y = Math.max(leftBottom, dy) + 10;
  const taxCols = sale.interState ? [{ label: "IGST", width: 62, align: "right" }] : [
    { label: "CGST", width: 50, align: "right" },
    { label: "SGST", width: 50, align: "right" }
  ];
  const fixed = [
    { label: "#", width: 16, align: "center" },
    { label: "Item", width: 0 },
    { label: "HSN", width: 38 },
    { label: "Qty", width: 44, align: "right" },
    { label: "Price", width: 52, align: "right" },
    { label: "Disc.", width: 40, align: "right" },
    { label: "Taxable", width: 56, align: "right" },
    ...taxCols,
    { label: "Amount", width: 58, align: "right" }
  ];
  fixed[1].width = width - fixed.reduce((sum, c) => sum + c.width, 0);
  const pad = 3;
  const drawRow = (cells, opts = {}) => {
    const font = opts.header ? "bold" : opts.font ?? "regular";
    doc.font(font).fontSize(8);
    const height = Math.max(
      ...cells.map((c, i) => doc.heightOfString(c, { width: fixed[i].width - pad * 2 }))
    ) + pad * 2;
    if (y + height > bottom) {
      doc.addPage();
      y = PAGE.margin;
      if (!opts.header) drawHeader();
    }
    if (opts.header) doc.rect(left, y, width, height).fill(HEAD_FILL);
    let x = left;
    cells.forEach((c, i) => {
      const col = fixed[i];
      text2(c, x + pad, y + pad, {
        font,
        size: 8,
        width: col.width - pad * 2,
        align: col.align ?? "left",
        color: opts.header ? MUTED : INK
      });
      x += col.width;
    });
    y += height;
    hr(y);
  };
  const drawHeader = () => drawRow(
    fixed.map((c) => c.label),
    { header: true }
  );
  drawHeader();
  sale.items.forEach((item, index) => {
    const tax = sale.interState ? [`${money2(item.igst)}
${item.gstRate}%`] : [`${money2(item.cgst)}
${item.gstRate / 2}%`, `${money2(item.sgst)}
${item.gstRate / 2}%`];
    drawRow([
      String(index + 1),
      `${item.product.name}
${item.product.sku}`,
      item.hsnCode,
      `${qty(item.quantity)} ${item.product.unit}`,
      money2(item.unitPrice),
      item.discount ? money2(item.discount) : "\u2013",
      money2(item.taxable),
      ...tax,
      money2(item.total)
    ]);
  });
  const totals = [
    ["Total before discount", sale.gross],
    ...sale.discount ? [["Discount", -sale.discount]] : [],
    ["Taxable value", sale.taxable],
    ...sale.interState ? [["IGST", sale.igst]] : [
      ["CGST", sale.cgst],
      ["SGST", sale.sgst]
    ],
    ["Round off", sale.roundOff]
  ];
  const boxWidth = 210;
  const boxLeft = right - boxWidth;
  if (y + 14 * totals.length + 70 > bottom) {
    doc.addPage();
    y = PAGE.margin;
  }
  y += 8;
  const totalsTop = y;
  for (const [label, value] of totals) {
    text2(label, boxLeft, y, { color: MUTED, width: 120 });
    y = text2(value < 0 ? `\u2212${money2(-value)}` : money2(value), boxLeft + 120, y, {
      width: boxWidth - 120,
      align: "right"
    });
  }
  y += 3;
  doc.moveTo(boxLeft, y).lineTo(right, y).lineWidth(0.8).strokeColor(INK).stroke();
  y += 5;
  text2("Total", boxLeft, y, { font: "bold", size: 12, width: 100 });
  y = text2(formatINR(sale.grandTotal), boxLeft + 90, y, {
    font: "bold",
    size: 12,
    width: boxWidth - 90,
    align: "right"
  });
  const words = boxLeft - left - 16;
  let wy = totalsTop;
  text2("Amount in words", left, wy, { size: 8, color: MUTED });
  wy = text2(amountInWords(sale.grandTotal), left, doc.y + 1, { font: "bold", width: words });
  wy = text2("Paid by", left, wy + 8, { size: 8, color: MUTED });
  for (const p of sale.payments) {
    wy = text2(
      `${PAYMENT_METHOD_LABELS[p.method]} ${formatINR(p.amount)}${p.reference ? ` (ref. ${p.reference})` : ""}`,
      left,
      wy + 1,
      { width: words }
    );
  }
  y = Math.max(y, wy) + 16;
  const summary = hsnSummary(sale.items);
  const sumCols = [
    { label: "HSN", width: 70 },
    { label: "GST rate", width: 60, align: "right" },
    { label: "Taxable value", width: 100, align: "right" },
    ...sale.interState ? [{ label: "IGST", width: 100, align: "right" }] : [
      { label: "CGST", width: 90, align: "right" },
      { label: "SGST", width: 90, align: "right" }
    ],
    { label: "Total tax", width: 0, align: "right" }
  ];
  sumCols[sumCols.length - 1].width = width - sumCols.reduce((s, c) => s + c.width, 0);
  const rowH = 15;
  if (y + rowH * (summary.length + 3) > bottom) {
    doc.addPage();
    y = PAGE.margin;
  }
  y = text2("Tax summary by HSN", left, y, { font: "bold", size: 9 }) + 3;
  const sumRow = (cells, header = false) => {
    if (header) doc.rect(left, y, width, rowH).fill(HEAD_FILL);
    let x = left;
    cells.forEach((c, i) => {
      text2(c, x + pad, y + 3.5, {
        font: header ? "bold" : "regular",
        size: 8,
        width: sumCols[i].width - pad * 2,
        align: sumCols[i].align ?? "left",
        color: header ? MUTED : INK
      });
      x += sumCols[i].width;
    });
    y += rowH;
    hr(y);
  };
  sumRow(
    sumCols.map((c) => c.label),
    true
  );
  for (const g of summary) {
    sumRow([
      g.hsnCode,
      `${g.gstRate}%`,
      money2(g.taxable),
      ...sale.interState ? [money2(g.igst)] : [money2(g.cgst), money2(g.sgst)],
      money2(g.cgst + g.sgst + g.igst)
    ]);
  }
  sumRow([
    "Total",
    "",
    money2(sale.taxable),
    ...sale.interState ? [money2(sale.igst)] : [money2(sale.cgst), money2(sale.sgst)],
    money2(sale.totalTax)
  ]);
  if (y + 70 > bottom) {
    doc.addPage();
    y = PAGE.margin;
  }
  y += 18;
  if (shop.invoiceFooter) y = text2(shop.invoiceFooter, left, y, { width: width * 0.6 }) + 4;
  if (sale.notes) y = text2(`Note: ${sale.notes}`, left, y, { width: width * 0.6, color: MUTED });
  text2(`For ${shop.legalName ?? shop.shopName}`, left, y + 6, {
    font: "bold",
    width,
    align: "right"
  });
  text2("Authorised signatory", left, y + 40, { size: 8, color: MUTED, width, align: "right" });
  text2("This is a computer-generated invoice.", left, y + 40, { size: 8, color: MUTED });
  doc.end();
  return done;
}

// src/modules/sales/routes.ts
var salesRouter = Router12();
salesRouter.use(authenticate);
salesRouter.get("/", requirePermission("sales:read"), async (req, res) => {
  res.json(await listSales(saleListQuerySchema.parse(req.query)));
});
salesRouter.get("/:id", requirePermission("sales:read"), async (req, res) => {
  res.json({ sale: await getSale(idParam(req)) });
});
salesRouter.get("/:id/invoice.pdf", requirePermission("sales:read"), async (req, res) => {
  const sale = await getSale(idParam(req));
  const pdf = await renderInvoicePdf(sale, await getShopSettings());
  res.type("application/pdf").set("Content-Disposition", `inline; filename="${sale.invoiceNumber.replaceAll("/", "-")}.pdf"`).set("Cache-Control", "private, no-store").send(pdf);
});
salesRouter.post("/", requirePermission("sales:create"), async (req, res) => {
  const input = saleInputSchema.parse(req.body);
  const { sale, created } = await createSale(input, req.user.id);
  if (!created) return void res.json({ sale });
  await audit(req, "sale.create", "Sale", sale.id, {
    invoiceNumber: sale.invoiceNumber,
    grandTotal: sale.grandTotal,
    items: sale.items.length
  });
  res.status(201).json({ sale });
});

// src/modules/settings/routes.ts
import { Router as Router13 } from "express";
var settingsRouter = Router13();
settingsRouter.get("/", authenticate, async (_req, res) => {
  res.json({ settings: await getShopSettings() });
});

// src/modules/suppliers/routes.ts
import { Router as Router14 } from "express";
import { z as z2 } from "zod";

// src/modules/suppliers/service.ts
function toDto2(s, productCount) {
  const address = s.address && Object.values(s.address).some(Boolean) ? s.address : void 0;
  return {
    id: String(s._id),
    name: s.name,
    ...s.contactPerson && { contactPerson: s.contactPerson },
    ...s.phone && { phone: s.phone },
    ...s.email && { email: s.email },
    ...s.gstin && { gstin: s.gstin },
    stateCode: s.stateCode,
    ...address && {
      address: {
        ...address.line1 && { line1: address.line1 },
        ...address.line2 && { line2: address.line2 },
        ...address.city && { city: address.city },
        ...address.pincode && { pincode: address.pincode }
      }
    },
    leadTimeDays: s.leadTimeDays,
    isActive: s.isActive ?? true,
    productCount,
    createdAt: iso(s.createdAt),
    updatedAt: iso(s.updatedAt)
  };
}
async function countProducts2(ids) {
  const rows = await ProductModel.aggregate([
    { $match: { preferredSupplier: { $in: ids } } },
    { $group: { _id: "$preferredSupplier", count: { $sum: 1 } } }
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}
async function listSuppliers(search) {
  const filter = search ? {
    $or: [
      { name: containsPattern(search) },
      { contactPerson: containsPattern(search) },
      { gstin: containsPattern(search) }
    ]
  } : {};
  const suppliers = await SupplierModel.find(filter).collation({ locale: "en" }).sort({ name: 1 }).lean();
  const counts = await countProducts2(suppliers.map((s) => s._id));
  return suppliers.map((s) => toDto2(s, counts.get(String(s._id)) ?? 0));
}
async function findOr4044(id) {
  const supplier = await SupplierModel.findById(toObjectId(id, "Supplier not found"));
  if (!supplier) throw AppError.notFound("Supplier not found");
  return supplier;
}
async function dtoFor2(s) {
  return toDto2(s, (await countProducts2([s._id])).get(String(s._id)) ?? 0);
}
async function getSupplier(id) {
  return dtoFor2((await findOr4044(id)).toObject());
}
async function createSupplier(input) {
  return dtoFor2((await SupplierModel.create(input)).toObject());
}
async function updateSupplier(id, input) {
  const supplier = await findOr4044(id);
  supplier.set({
    contactPerson: void 0,
    phone: void 0,
    email: void 0,
    gstin: void 0,
    address: void 0,
    ...input
  });
  await supplier.save();
  return dtoFor2(supplier.toObject());
}
async function deleteSupplier(id) {
  const supplier = await findOr4044(id);
  const [hasProducts, hasOrders] = await Promise.all([
    ProductModel.exists({ preferredSupplier: supplier._id }),
    PurchaseOrderModel.exists({ supplier: supplier._id })
  ]);
  if (hasProducts || hasOrders) {
    throw AppError.conflict(
      "This supplier has products or purchase orders. Deactivate it instead."
    );
  }
  await supplier.deleteOne();
}

// src/modules/suppliers/routes.ts
var suppliersRouter = Router14();
suppliersRouter.use(authenticate);
suppliersRouter.get("/", requirePermission("purchases:read"), async (req, res) => {
  const { search } = z2.object({ search: z2.string().trim().max(100).optional() }).parse(req.query);
  res.json({ data: await listSuppliers(search) });
});
suppliersRouter.get("/:id", requirePermission("purchases:read"), async (req, res) => {
  res.json({ supplier: await getSupplier(idParam(req)) });
});
suppliersRouter.post("/", requirePermission("purchases:manage"), async (req, res) => {
  const supplier = await createSupplier(supplierInputSchema.parse(req.body));
  await audit(req, "supplier.create", "Supplier", supplier.id, { name: supplier.name });
  res.status(201).json({ supplier });
});
suppliersRouter.put("/:id", requirePermission("purchases:manage"), async (req, res) => {
  const input = supplierInputSchema.parse(req.body);
  const supplier = await updateSupplier(idParam(req), input);
  await audit(req, "supplier.update", "Supplier", supplier.id, { changes: input });
  res.json({ supplier });
});
suppliersRouter.delete("/:id", requirePermission("purchases:manage"), async (req, res) => {
  await deleteSupplier(idParam(req));
  await audit(req, "supplier.delete", "Supplier", idParam(req));
  res.status(204).end();
});

// src/modules/users/routes.ts
import { Router as Router15 } from "express";
import { z as z3 } from "zod";
var listQuerySchema = z3.object({
  search: z3.string().max(100).optional(),
  role: z3.enum(ROLES).optional(),
  status: z3.enum(["active", "inactive"]).optional()
});
var usersRouter = Router15();
usersRouter.use(authenticate, requirePermission("users:manage"));
usersRouter.get("/", async (req, res) => {
  res.json({ data: await listUsers(listQuerySchema.parse(req.query)) });
});
usersRouter.post("/", async (req, res) => {
  const user = await createUser(createUserSchema.parse(req.body));
  await audit(req, "user.create", "User", user.id, { email: user.email, role: user.role });
  res.status(201).json({ user });
});
usersRouter.get("/:id", async (req, res) => {
  res.json({ user: await getUser(req.params.id) });
});
usersRouter.patch("/:id", async (req, res) => {
  const input = updateUserSchema.parse(req.body);
  const user = await updateUser(req.user.id, req.params.id, input);
  await audit(req, "user.update", "User", user.id, { changes: input });
  res.json({ user });
});
usersRouter.post("/:id/reset-password", async (req, res) => {
  const { password } = resetPasswordSchema.parse(req.body);
  const user = await resetPassword(req.params.id, password);
  await audit(req, "user.reset_password", "User", user.id);
  res.json({ user });
});

// src/routes/health.ts
import { Router as Router16 } from "express";
var healthRouter = Router16();
healthRouter.get("/", (_req, res) => {
  const database = databaseStatus();
  res.status(database === "connected" ? 200 : 503).json({
    status: database === "connected" ? "ok" : "degraded",
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});

// src/routes/index.ts
function createApiRouter() {
  const api = Router17();
  api.use("/health", healthRouter);
  api.use("/auth", createAuthRouter());
  api.use("/users", usersRouter);
  api.use("/categories", categoriesRouter);
  api.use("/suppliers", suppliersRouter);
  api.use("/products", productsRouter);
  api.use("/inventory", inventoryRouter);
  api.use("/purchase-orders", purchaseOrdersRouter);
  api.use("/sales", salesRouter);
  api.use("/returns", returnsRouter);
  api.use("/reports", reportsRouter);
  api.use("/forecast", forecastRouter);
  api.use("/restock", restockRouter);
  api.use("/assistant", assistantRouter);
  api.use("/customers", customersRouter);
  api.use("/settings", settingsRouter);
  return api;
}

// src/app.ts
function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger, autoLogging: env.NODE_ENV !== "test" }));
  app.use("/api", createApiRouter());
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

// src/server.ts
async function main() {
  await connectDatabase();
  const server = createApp().listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT}`);
  });
  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 1e4).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
main().catch((err) => {
  logger.fatal({ err }, "Failed to start API");
  process.exit(1);
});
//# sourceMappingURL=server.js.map