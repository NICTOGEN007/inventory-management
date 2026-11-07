import {
  CategoryModel,
  CounterModel,
  CustomerModel,
  FESTIVAL_CALENDAR,
  ProductModel,
  PurchaseOrderModel,
  SaleModel,
  SaleReturnModel,
  SettingsModel,
  StockMovementModel,
  SupplierModel,
  UserModel,
  calculateGst,
  calculateInvoiceTotals,
  calculateLine,
  calculateReturnTotals,
  connectDatabase,
  disconnectDatabase,
  financialYear,
  formatDocumentNumber,
  formatINR,
  gstinCheckCharacter,
  hashPassword,
  isProduction,
  istDateParts,
  returnLineAmounts,
  rupeesToPaise,
  taxableFromInclusive
} from "./chunk-ZBLRYGIF.js";

// src/seed/cli.ts
import { parseArgs } from "util";

// src/seed/catalog.ts
var SHOP = {
  shopName: "StockSmart Demo Mart",
  legalName: "StockSmart Retail Private Limited",
  /** PAN-based part of the GSTIN; the check character is computed. */
  gstinBody: "29AABCS1234K1Z",
  stateCode: "29",
  address: {
    line1: "12, 4th Cross, HAL 2nd Stage",
    line2: "Indiranagar",
    city: "Bengaluru",
    pincode: "560038"
  },
  phone: "9876543210",
  email: "billing@stocksmart.test",
  invoiceFooter: "Thank you for shopping with us! Goods once sold can be returned within 7 days with the bill."
};
var DEMO_USERS = [
  { key: "admin", name: "Asha Rao", email: "admin@stocksmart.test", role: "admin", password: "Admin@123" },
  { key: "manager", name: "Vikram Shetty", email: "manager@stocksmart.test", role: "manager", password: "Manager@123" },
  { key: "cashier1", name: "Priya Nair", email: "cashier@stocksmart.test", role: "cashier", password: "Cashier@123" },
  { key: "cashier2", name: "Rahul Gowda", email: "cashier2@stocksmart.test", role: "cashier", password: "Cashier@123" }
];
var CATEGORIES = [
  {
    key: "STP",
    name: "Staples & Grains",
    description: "Rice, flour, pulses, oil, sugar, spices and dry fruits"
  },
  { key: "BEV", name: "Beverages", description: "Tea, coffee, soft drinks, juices and water" },
  {
    key: "SNK",
    name: "Snacks & Confectionery",
    description: "Biscuits, chips, namkeen, chocolates and instant food"
  },
  { key: "DRY", name: "Dairy", description: "Milk, curd, butter, paneer and ghee" },
  { key: "PRC", name: "Personal Care", description: "Soap, shampoo, toothpaste and hygiene" },
  { key: "HHC", name: "Household Cleaning", description: "Detergents, cleaners and repellents" },
  { key: "STN", name: "Stationery", description: "Notebooks, pens and cards" },
  {
    key: "ELC",
    name: "Electronics & Accessories",
    description: "Batteries, bulbs, cables and earphones"
  }
];
var SUPPLIERS = [
  {
    key: "agro",
    name: "Karnataka Agro Distributors",
    contactPerson: "Manjunath K",
    phone: "9845012345",
    email: "orders@kaagro.test",
    gstinBody: "29AAFFK2345M1Z",
    stateCode: "29",
    city: "Bengaluru",
    pincode: "560002",
    leadTimeDays: 3
  },
  {
    key: "bev",
    name: "Coastal Beverages Pvt Ltd",
    contactPerson: "Deepa Kamath",
    phone: "9886023456",
    email: "sales@coastalbev.test",
    gstinBody: "29AACCC3456N1Z",
    stateCode: "29",
    city: "Mangaluru",
    pincode: "575001",
    leadTimeDays: 4
  },
  {
    key: "dairy",
    name: "Greenfield Dairy Co-operative",
    contactPerson: "Suresh Hegde",
    phone: "9900134567",
    email: "supply@greenfielddairy.test",
    gstinBody: "29AABAG4567P1Z",
    stateCode: "29",
    city: "Bengaluru",
    pincode: "560029",
    leadTimeDays: 1
  },
  {
    key: "fmcg",
    name: "Western FMCG Traders",
    contactPerson: "Amit Kulkarni",
    phone: "9822045678",
    email: "orders@westernfmcg.test",
    gstinBody: "27AAFFW5678Q1Z",
    stateCode: "27",
    city: "Pune",
    pincode: "411001",
    leadTimeDays: 6
  },
  {
    key: "snacks",
    name: "Southern Snacks & Foods",
    contactPerson: "Lakshmi Iyer",
    phone: "9840056789",
    email: "trade@southernsnacks.test",
    gstinBody: "33AACCS6789R1Z",
    stateCode: "33",
    city: "Chennai",
    pincode: "600017",
    leadTimeDays: 5
  },
  {
    key: "metro",
    name: "Metro Office & Electronics Supply",
    contactPerson: "Farhan Ali",
    phone: "9741067890",
    email: "b2b@metrosupply.test",
    gstinBody: "29AAFFM7890S1Z",
    stateCode: "29",
    city: "Bengaluru",
    pincode: "560009",
    leadTimeDays: 7
  }
];
var LOOSE = [0.5, 1, 1, 1, 2, 2, 5];
var MULTI = [1, 1, 1, 2, 2, 3, 4];
var PRODUCTS = [
  // Staples & Grains
  { sku: "STP-001", name: "Basmati Rice 5 kg", category: "STP", brand: "HarvestCrown", unit: "pcs", hsnCode: "1006", gstRate: 5, mrp: 649, priceFactor: 0.95, margin: 0.12, supplier: "agro", popularity: 3 },
  { sku: "STP-002", name: "Whole Wheat Atta 10 kg", category: "STP", brand: "HarvestCrown", unit: "pcs", hsnCode: "1101", gstRate: 5, mrp: 499, margin: 0.1, supplier: "agro", popularity: 3.5 },
  { sku: "STP-003", name: "Toor Dal 1 kg", category: "STP", brand: "FarmFresh", unit: "pcs", hsnCode: "0713", gstRate: 5, mrp: 179, margin: 0.14, supplier: "agro", popularity: 4 },
  { sku: "STP-004", name: "Sugar (loose)", category: "STP", brand: "Loose", unit: "kg", hsnCode: "1701", gstRate: 5, mrp: 48, margin: 0.08, supplier: "agro", popularity: 5, season: "festival", quantities: LOOSE },
  { sku: "STP-005", name: "Iodised Salt 1 kg", category: "STP", brand: "FarmFresh", unit: "pcs", hsnCode: "2501", gstRate: 0, mrp: 28, margin: 0.15, supplier: "agro", popularity: 3 },
  { sku: "STP-006", name: "Sunflower Oil 1 L", category: "STP", brand: "SunGold", unit: "pcs", hsnCode: "1512", gstRate: 5, mrp: 165, margin: 0.09, supplier: "agro", popularity: 5, quantities: MULTI, lowStockDemo: true },
  { sku: "STP-007", name: "Turmeric Powder 200 g", category: "STP", brand: "SpiceTrail", unit: "pcs", hsnCode: "0910", gstRate: 5, mrp: 62, margin: 0.22, supplier: "agro", popularity: 2 },
  { sku: "STP-008", name: "Almonds 500 g", category: "STP", brand: "NutriNest", unit: "pcs", hsnCode: "0802", gstRate: 5, mrp: 549, margin: 0.2, supplier: "agro", popularity: 1, season: "festival" },
  { sku: "STP-009", name: "Cashews 250 g", category: "STP", brand: "NutriNest", unit: "pcs", hsnCode: "0801", gstRate: 5, mrp: 349, margin: 0.2, supplier: "agro", popularity: 0.8, season: "festival" },
  { sku: "STP-010", name: "Poha 1 kg", category: "STP", brand: "FarmFresh", unit: "pcs", hsnCode: "1904", gstRate: 5, mrp: 70, margin: 0.18, supplier: "agro", popularity: 2 },
  // Beverages
  { sku: "BEV-001", name: "Tea Leaves 500 g", category: "BEV", brand: "HillLeaf", unit: "pcs", hsnCode: "0902", gstRate: 5, mrp: 285, margin: 0.16, supplier: "bev", popularity: 4, season: "winter" },
  { sku: "BEV-002", name: "Instant Coffee 100 g", category: "BEV", brand: "BeanBrew", unit: "pcs", hsnCode: "2101", gstRate: 5, mrp: 310, margin: 0.16, supplier: "bev", popularity: 2, season: "winter" },
  { sku: "BEV-003", name: "Cola 750 ml", category: "BEV", brand: "FizzUp", unit: "pcs", hsnCode: "2202", gstRate: 40, mrp: 45, margin: 0.18, supplier: "bev", popularity: 4, season: "summer", quantities: MULTI },
  { sku: "BEV-004", name: "Lemon Soda 600 ml", category: "BEV", brand: "FizzUp", unit: "pcs", hsnCode: "2202", gstRate: 40, mrp: 40, margin: 0.18, supplier: "bev", popularity: 2.5, season: "summer", trend: "growing", quantities: MULTI, lowStockDemo: true },
  { sku: "BEV-005", name: "Packaged Drinking Water 1 L", category: "BEV", brand: "AquaPure", unit: "pcs", hsnCode: "2201", gstRate: 5, mrp: 20, margin: 0.3, supplier: "bev", popularity: 6, season: "summer", quantities: MULTI },
  { sku: "BEV-006", name: "Mango Juice 1 L", category: "BEV", brand: "OrchardJoy", unit: "pcs", hsnCode: "2009", gstRate: 5, mrp: 125, margin: 0.18, supplier: "bev", popularity: 1.5, season: "summer" },
  { sku: "BEV-007", name: "Energy Drink 250 ml", category: "BEV", brand: "VoltRush", unit: "pcs", hsnCode: "2202", gstRate: 40, mrp: 125, margin: 0.2, supplier: "bev", popularity: 1.2, trend: "growing" },
  // Snacks & Confectionery
  { sku: "SNK-001", name: "Cream Biscuits 150 g", category: "SNK", brand: "CrunchTime", unit: "pcs", hsnCode: "1905", gstRate: 5, mrp: 30, margin: 0.15, supplier: "snacks", popularity: 6, quantities: MULTI },
  { sku: "SNK-002", name: "Salted Potato Chips 90 g", category: "SNK", brand: "CrunchTime", unit: "pcs", hsnCode: "2005", gstRate: 5, mrp: 50, margin: 0.18, supplier: "snacks", popularity: 5, trend: "growing", quantities: MULTI },
  { sku: "SNK-003", name: "Masala Namkeen 400 g", category: "SNK", brand: "DesiBite", unit: "pcs", hsnCode: "2106", gstRate: 5, mrp: 110, margin: 0.18, supplier: "snacks", popularity: 3, season: "festival" },
  { sku: "SNK-004", name: "Milk Chocolate Bar 50 g", category: "SNK", brand: "CocoaJoy", unit: "pcs", hsnCode: "1806", gstRate: 5, mrp: 60, margin: 0.2, supplier: "snacks", popularity: 3, season: "festival", quantities: MULTI },
  { sku: "SNK-005", name: "Instant Noodles (4-pack)", category: "SNK", brand: "QuickBowl", unit: "pack", hsnCode: "1902", gstRate: 5, mrp: 56, margin: 0.14, supplier: "snacks", popularity: 5, quantities: MULTI },
  { sku: "SNK-006", name: "Tomato Ketchup 1 kg", category: "SNK", brand: "RedRipe", unit: "pcs", hsnCode: "2103", gstRate: 5, mrp: 145, margin: 0.16, supplier: "snacks", popularity: 1.5 },
  { sku: "SNK-007", name: "Gulab Jamun Mix 200 g", category: "SNK", brand: "DesiBite", unit: "pcs", hsnCode: "1901", gstRate: 5, mrp: 99, margin: 0.2, supplier: "snacks", popularity: 0.8, season: "festival" },
  // Dairy
  { sku: "DRY-001", name: "Toned Milk 1 L", category: "DRY", brand: "Greenfield", unit: "pcs", hsnCode: "0401", gstRate: 0, mrp: 56, margin: 0.06, supplier: "dairy", popularity: 8, quantities: MULTI },
  { sku: "DRY-002", name: "Butter 500 g", category: "DRY", brand: "Greenfield", unit: "pcs", hsnCode: "0405", gstRate: 5, mrp: 285, margin: 0.08, supplier: "dairy", popularity: 2 },
  { sku: "DRY-003", name: "Paneer 200 g", category: "DRY", brand: "Greenfield", unit: "pcs", hsnCode: "0406", gstRate: 0, mrp: 95, margin: 0.1, supplier: "dairy", popularity: 2.5 },
  { sku: "DRY-004", name: "Curd 400 g", category: "DRY", brand: "Greenfield", unit: "pcs", hsnCode: "0403", gstRate: 5, mrp: 40, margin: 0.1, supplier: "dairy", popularity: 3, season: "summer" },
  { sku: "DRY-005", name: "Ghee 1 L", category: "DRY", brand: "Greenfield", unit: "pcs", hsnCode: "0405", gstRate: 5, mrp: 650, margin: 0.08, supplier: "dairy", popularity: 1.2, season: "festival" },
  // Personal Care
  { sku: "PRC-001", name: "Bath Soap (4 \xD7 100 g)", category: "PRC", brand: "DailyCare", unit: "pack", hsnCode: "3401", gstRate: 5, mrp: 180, margin: 0.18, supplier: "fmcg", popularity: 3 },
  { sku: "PRC-002", name: "Anti-dandruff Shampoo 340 ml", category: "PRC", brand: "DailyCare", unit: "pcs", hsnCode: "3305", gstRate: 5, mrp: 345, margin: 0.2, supplier: "fmcg", popularity: 1.5, trend: "growing", lowStockDemo: true },
  { sku: "PRC-003", name: "Toothpaste 150 g", category: "PRC", brand: "BrightSmile", unit: "pcs", hsnCode: "3306", gstRate: 5, mrp: 105, margin: 0.18, supplier: "fmcg", popularity: 3 },
  { sku: "PRC-004", name: "Hand Wash Refill 750 ml", category: "PRC", brand: "DailyCare", unit: "pcs", hsnCode: "3401", gstRate: 5, mrp: 149, margin: 0.2, supplier: "fmcg", popularity: 1.5, trend: "declining" },
  // Household Cleaning
  { sku: "HHC-001", name: "Detergent Powder 2 kg", category: "HHC", brand: "Sparkle", unit: "pcs", hsnCode: "3402", gstRate: 18, mrp: 299, margin: 0.16, supplier: "fmcg", popularity: 2.5 },
  { sku: "HHC-002", name: "Dishwash Liquid 500 ml", category: "HHC", brand: "Sparkle", unit: "pcs", hsnCode: "3402", gstRate: 18, mrp: 115, margin: 0.18, supplier: "fmcg", popularity: 2.5 },
  { sku: "HHC-003", name: "Floor Cleaner 1 L", category: "HHC", brand: "Sparkle", unit: "pcs", hsnCode: "3402", gstRate: 18, mrp: 199, margin: 0.2, supplier: "fmcg", popularity: 1.5 },
  { sku: "HHC-004", name: "Mosquito Repellent Refill", category: "HHC", brand: "NightGuard", unit: "pcs", hsnCode: "3808", gstRate: 18, mrp: 85, margin: 0.2, supplier: "fmcg", popularity: 1.5, season: "monsoon" },
  // Stationery
  { sku: "STN-001", name: "Ruled Notebook 172 pages", category: "STN", brand: "ScribeMate", unit: "pcs", hsnCode: "4820", gstRate: 0, mrp: 60, margin: 0.25, supplier: "metro", popularity: 2, season: "school", quantities: MULTI },
  { sku: "STN-002", name: "Ball Pens (pack of 10)", category: "STN", brand: "ScribeMate", unit: "pack", hsnCode: "9608", gstRate: 18, mrp: 100, margin: 0.25, supplier: "metro", popularity: 1.2, season: "school" },
  { sku: "STN-003", name: "Greeting Cards (pack of 5)", category: "STN", brand: "ScribeMate", unit: "pack", hsnCode: "4909", gstRate: 18, mrp: 120, margin: 0.3, supplier: "metro", popularity: 0.4, deadForDays: 150 },
  // Electronics & Accessories
  { sku: "ELC-001", name: "AA Alkaline Batteries (4-pack)", category: "ELC", brand: "VoltEdge", unit: "pack", hsnCode: "8506", gstRate: 18, mrp: 160, margin: 0.22, supplier: "metro", popularity: 1 },
  { sku: "ELC-002", name: "LED Bulb 9 W", category: "ELC", brand: "VoltEdge", unit: "pcs", hsnCode: "8539", gstRate: 18, mrp: 99, margin: 0.25, supplier: "metro", popularity: 1, season: "festival" },
  { sku: "ELC-003", name: "USB-C Charging Cable 1 m", category: "ELC", brand: "VoltEdge", unit: "pcs", hsnCode: "8544", gstRate: 18, mrp: 299, margin: 0.35, supplier: "metro", popularity: 0.5 },
  { sku: "ELC-004", name: "Wired Earphones", category: "ELC", brand: "VoltEdge", unit: "pcs", hsnCode: "8518", gstRate: 18, mrp: 399, margin: 0.35, supplier: "metro", popularity: 0.5, deadForDays: 120 }
];
var FESTIVAL_EFFECTS = {
  Dussehra: { footfall: 1.3, festiveGoods: 2 },
  Diwali: { footfall: 1.8, festiveGoods: 4 },
  Christmas: { footfall: 1.2, festiveGoods: 1.5 },
  "Makar Sankranti": { footfall: 1.2, festiveGoods: 2 },
  Holi: { footfall: 1.3, festiveGoods: 2 },
  "Eid al-Fitr": { footfall: 1.3, festiveGoods: 2.5 },
  "Raksha Bandhan": { footfall: 1.2, festiveGoods: 2 },
  "Ganesh Chaturthi": { footfall: 1.4, festiveGoods: 2.5 }
};
var FESTIVALS = FESTIVAL_CALENDAR.map((f) => {
  const effect = FESTIVAL_EFFECTS[f.name];
  if (!effect) throw new Error(`No simulated effect for ${f.name}`);
  return f.name === "Dussehra" && f.date > "2026-01-01" ? { ...f, footfall: 1.25, festiveGoods: 1.8 } : { ...f, ...effect };
});
var FIRST_NAMES = [
  "Aarav",
  "Aditi",
  "Akash",
  "Ananya",
  "Arjun",
  "Bhavana",
  "Chetan",
  "Divya",
  "Ganesh",
  "Harini",
  "Imran",
  "Jyothi",
  "Karthik",
  "Kavya",
  "Lokesh",
  "Meera",
  "Mohan",
  "Nandini",
  "Naveen",
  "Pooja",
  "Pradeep",
  "Ramya",
  "Ravi",
  "Sahana",
  "Sandeep",
  "Shreya",
  "Sunil",
  "Tanvi",
  "Varun",
  "Zoya"
];
var LAST_NAMES = [
  "Acharya",
  "Bhat",
  "D\u2019Souza",
  "Gowda",
  "Hegde",
  "Iyer",
  "Joshi",
  "Kamath",
  "Khan",
  "Kumar",
  "Menon",
  "Murthy",
  "Naidu",
  "Patil",
  "Pillai",
  "Rao",
  "Reddy",
  "Shenoy",
  "Singh",
  "Verma"
];
var BUSINESS_CUSTOMERS = [
  { name: "Green Leaf Caf\xE9", gstinBody: "29AAFFG1111A1Z", stateCode: "29", city: "Bengaluru", pincode: "560038", phone: "9731100001", visitsPerWeek: 2 },
  { name: "Sunrise Boys Hostel", gstinBody: "29AAATS2222B1Z", stateCode: "29", city: "Bengaluru", pincode: "560008", phone: "9731100002", visitsPerWeek: 1 },
  { name: "Sharma Caterers", gstinBody: "29ABCPS3333C1Z", stateCode: "29", city: "Bengaluru", pincode: "560075", phone: "9731100003", visitsPerWeek: 1 },
  { name: "Hosur Mini Mart", gstinBody: "33AAFFH4444D1Z", stateCode: "33", city: "Hosur", pincode: "635109", phone: "9731100004", visitsPerWeek: 0.5 }
];
var RETURN_REASONS = [
  { reason: "Damaged packaging", restock: false },
  { reason: "Expired product", restock: false },
  { reason: "Wrong item picked", restock: true },
  { reason: "Customer changed mind", restock: true }
];
var ADJUSTMENTS = [
  { reason: "damaged", note: "Damaged in storage" },
  { reason: "expired", note: "Expired, written off" },
  { reason: "count", note: "Stock count correction" }
];

// src/seed/generate.ts
import { Types } from "mongoose";

// src/seed/random.ts
function createRng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = state + 1831565813 >>> 0;
    let t = state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (items) => {
      if (items.length === 0) throw new RangeError("Cannot pick from an empty list");
      return items[Math.floor(next() * items.length)];
    },
    weightedIndex: (weights) => {
      const total = weights.reduce((a, b) => a + b, 0);
      if (!(total > 0)) return -1;
      let r = next() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r < 0) return i;
      }
      return weights.length - 1;
    },
    poisson: (mean2) => {
      const limit = Math.exp(-mean2);
      let k = 0;
      let p = next();
      while (p > limit) {
        k++;
        p *= next();
      }
      return k;
    },
    string: (length, alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") => {
      let out = "";
      for (let i = 0; i < length; i++) out += alphabet[Math.floor(next() * alphabet.length)];
      return out;
    }
  };
  return rng;
}

// src/seed/generate.ts
var DAY_MS = 864e5;
var IST_OFFSET_MINUTES = 330;
function at(day, minutes) {
  return new Date(day + (minutes - IST_OFFSET_MINUTES) * 6e4);
}
var WEEKDAY_FACTOR = [1.35, 0.85, 0.85, 0.9, 0.95, 1.1, 1.3];
var SEASON_FACTOR = {
  summer: [0.8, 0.85, 1.3, 1.7, 1.8, 1.4, 1, 0.9, 0.9, 0.9, 0.8, 0.8],
  winter: [1.35, 1.3, 1.1, 0.8, 0.8, 0.8, 1, 1, 1, 1.1, 1.3, 1.35],
  monsoon: [0.7, 0.7, 0.7, 0.7, 0.8, 1.4, 2, 2, 1.6, 1.2, 0.8, 0.7],
  school: [0.8, 0.8, 1.1, 1.2, 1, 2.6, 1.6, 0.9, 0.8, 0.8, 0.8, 0.8],
  festival: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
};
function trendFactor(trend, t) {
  if (trend === "growing") return 0.6 + 0.9 * t;
  if (trend === "declining") return 1.4 - 0.9 * t;
  return 1;
}
var FESTIVAL_DAYS = FESTIVALS.map((f) => ({ ...f, day: Date.parse(`${f.date}T00:00:00Z`) }));
function festivalFactors(day) {
  let footfall = 1;
  let festiveGoods = 1;
  for (const f of FESTIVAL_DAYS) {
    const daysBefore = (f.day - day) / DAY_MS;
    if (daysBefore >= 0 && daysBefore <= f.leadDays) {
      const ramp = 1 - daysBefore / (f.leadDays + 1);
      footfall = Math.max(footfall, 1 + (f.footfall - 1) * ramp);
      festiveGoods = Math.max(festiveGoods, 1 + (f.festiveGoods - 1) * ramp);
    } else if (daysBefore === -1) {
      footfall = Math.min(footfall, 0.85);
    }
  }
  return { footfall, festiveGoods };
}
var BASE_BILLS_PER_DAY = 30;
var MEAN_LINES_PER_BILL = 2.7;
var DEFAULT_QUANTITIES = [1, 1, 1, 1, 2, 2, 3];
var PAYMENT_WEIGHTS = [
  ["cash", 0.42],
  ["upi", 0.48],
  ["card", 0.1]
];
var LOW_STOCK_DEMO_DAYS = 30;
var round3 = (value) => Math.round(value * 1e3) / 1e3;
var mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
function ean13(first12) {
  const sum = [...first12].reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return first12 + (10 - sum % 10) % 10;
}
var gstinFrom = (body) => body + gstinCheckCharacter(body);
function generateDataset({ days, seed, now }) {
  if (!Number.isInteger(days) || days < 7 || days > 1100) {
    throw new RangeError("days must be an integer between 7 and 1100");
  }
  const rng = createRng(seed);
  const idRng = createRng(seed ^ 24301);
  const newId = (date) => {
    const seconds = Math.floor(date.getTime() / 1e3).toString(16).padStart(8, "0");
    return new Types.ObjectId(seconds + idRng.string(16, "0123456789abcdef"));
  };
  const { year, month, day: dom } = istDateParts(now);
  const today = Date.UTC(year, month - 1, dom);
  const firstDay = today - (days - 1) * DAY_MS;
  const setupTime = at(firstDay - 7 * DAY_MS, 10 * 60);
  const users = DEMO_USERS.map((u) => ({
    _id: newId(setupTime),
    name: u.name,
    email: u.email,
    role: u.role,
    password: u.password
  }));
  const userByKey = new Map(DEMO_USERS.map((u, i) => [u.key, users[i]._id]));
  const adminId = userByKey.get("admin");
  const managerId = userByKey.get("manager");
  const cashierIds = [userByKey.get("cashier1"), userByKey.get("cashier2")];
  const settings = { ...SHOP, gstin: gstinFrom(SHOP.gstinBody) };
  const categories = CATEGORIES.map((c) => ({
    _id: newId(setupTime),
    name: c.name,
    description: c.description,
    createdAt: setupTime
  }));
  const categoryId = new Map(CATEGORIES.map((c, i) => [c.key, categories[i]._id]));
  const suppliers = SUPPLIERS.map((s) => ({
    _id: newId(setupTime),
    name: s.name,
    contactPerson: s.contactPerson,
    phone: s.phone,
    email: s.email,
    gstin: gstinFrom(s.gstinBody),
    stateCode: s.stateCode,
    address: { city: s.city, pincode: s.pincode },
    leadTimeDays: s.leadTimeDays,
    createdAt: setupTime
  }));
  const supplierIndex = new Map(SUPPLIERS.map((s, i) => [s.key, i]));
  const totalPopularity = PRODUCTS.reduce((sum, p) => sum + p.popularity, 0);
  const products = PRODUCTS.map((def, index) => {
    const sIndex = supplierIndex.get(def.supplier);
    if (sIndex === void 0) throw new Error(`Unknown supplier ${def.supplier} for ${def.sku}`);
    const leadTimeDays = SUPPLIERS[sIndex].leadTimeDays;
    const mrp = rupeesToPaise(def.mrp);
    const sellingPrice = rupeesToPaise(Math.round(def.mrp * (def.priceFactor ?? 1)));
    const costPrice = Math.round(
      taxableFromInclusive(sellingPrice, def.gstRate) * (1 - def.margin)
    );
    const meanQuantity = mean(def.quantities ?? DEFAULT_QUANTITIES);
    const expectedDaily = BASE_BILLS_PER_DAY * 1.1 * MEAN_LINES_PER_BILL * (def.popularity / totalPopularity) * meanQuantity;
    const pack = def.unit === "kg" ? 25 : def.mrp < 100 ? 12 : 6;
    const reorderLevel = Math.max(3, Math.ceil(expectedDaily * (leadTimeDays + 3) * 1.5));
    const reorderQuantity = Math.max(pack, Math.ceil(expectedDaily * 18 / pack) * pack);
    const openingStock = reorderQuantity + reorderLevel;
    const doc = {
      _id: newId(setupTime),
      sku: def.sku,
      barcode: ean13(`21${String(index + 1).padStart(10, "0")}`),
      name: def.name,
      category: categoryId.get(def.category),
      brand: def.brand,
      unit: def.unit,
      hsnCode: def.hsnCode,
      gstRate: def.gstRate,
      costPrice,
      sellingPrice,
      mrp,
      taxInclusive: true,
      stock: openingStock,
      reorderLevel,
      reorderQuantity,
      packSize: pack,
      preferredSupplier: suppliers[sIndex]._id,
      isActive: true,
      createdAt: setupTime
    };
    return { def, doc, meanQuantity, leadTimeDays, supplierIndex: sIndex, onOrder: false };
  });
  const usedPhones = new Set(BUSINESS_CUSTOMERS.map((b) => b.phone));
  const randomPhone = () => {
    for (; ; ) {
      const phone = String(rng.int(6, 9)) + rng.string(9, "0123456789");
      if (!usedPhones.has(phone)) {
        usedPhones.add(phone);
        return phone;
      }
    }
  };
  const individuals = Array.from({ length: 80 }, (_, i) => {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7 + Math.floor(i / FIRST_NAMES.length)) % LAST_NAMES.length];
    const since = at(firstDay + rng.int(-200, days - 10) * DAY_MS, 12 * 60);
    return {
      _id: newId(since),
      name: `${first} ${last}`,
      phone: randomPhone(),
      ...rng.chance(0.4) && {
        email: `${first}.${last}${i}@example.com`.toLowerCase().replace(/[^a-z0-9.@]/g, "")
      },
      stateCode: SHOP.stateCode,
      address: {
        city: "Bengaluru",
        pincode: String(rng.pick([560038, 560008, 560075, 560017, 560093]))
      },
      createdAt: since
    };
  });
  const businesses = BUSINESS_CUSTOMERS.map((b) => ({
    _id: newId(setupTime),
    name: b.name,
    phone: b.phone,
    gstin: gstinFrom(b.gstinBody),
    stateCode: b.stateCode,
    address: { city: b.city, pincode: b.pincode },
    createdAt: setupTime
  }));
  const customerWeights = individuals.map((_, i) => i < 16 ? 5 : 1);
  const counters = /* @__PURE__ */ new Map();
  const nextNumber = (kind, prefix, date) => {
    const key = `${kind}:${financialYear(date)}`;
    const seq = (counters.get(key) ?? 0) + 1;
    counters.set(key, seq);
    return formatDocumentNumber(prefix, date, seq);
  };
  const sales = [];
  const purchaseOrders = [];
  const saleReturns = [];
  const stockMovements = [];
  const receipts = [];
  const returnsByDay = /* @__PURE__ */ new Map();
  const move = (product, type, quantity, occurredAt, createdBy, ref, note, reason) => {
    product.doc.stock = round3(product.doc.stock + quantity);
    if (product.doc.stock < 0) throw new Error(`Stock went negative for ${product.def.sku}`);
    stockMovements.push({
      _id: newId(occurredAt),
      product: product.doc._id,
      type,
      quantity: round3(quantity),
      balanceAfter: product.doc.stock,
      unitCost: product.doc.costPrice,
      ...ref && { refModel: ref.model, refId: ref.id },
      ...note && { note },
      ...reason && { reason },
      createdBy,
      occurredAt
    });
  };
  const openingTime = at(firstDay, 8 * 60);
  for (const p of products) {
    const opening = p.doc.stock;
    p.doc.stock = 0;
    move(p, "opening", opening, openingTime, adminId, void 0, "Opening stock");
  }
  for (let dayIndex = 0; dayIndex < days; dayIndex++) {
    const day = firstDay + dayIndex * DAY_MS;
    const daysLeft = days - 1 - dayIndex;
    const t = days > 1 ? dayIndex / (days - 1) : 1;
    const date = new Date(day);
    const monthIndex = date.getUTCMonth();
    const festival = festivalFactors(day);
    const happened = (when) => when.getTime() <= now.getTime();
    const receiptTime = at(day, 8 * 60 + 30);
    if (happened(receiptTime)) {
      for (const receipt of receipts.filter((r) => r.day === dayIndex)) {
        const po = receipt.po;
        po.status = "received";
        po.receivedAt = receiptTime;
        po.supplierInvoiceNumber = `SI-${rng.string(6, "0123456789")}`;
        po.receipts.push({
          receivedAt: receiptTime,
          receivedBy: managerId,
          supplierInvoiceNumber: po.supplierInvoiceNumber,
          items: po.items.map((i) => ({ product: i.product, quantity: i.quantity }))
        });
        for (const item of po.items) {
          item.receivedQuantity = item.quantity;
          const product = products.find((p) => p.doc._id.equals(item.product));
          move(product, "purchase", item.quantity, receiptTime, managerId, {
            model: "PurchaseOrder",
            id: po._id
          });
          product.onOrder = false;
        }
      }
    }
    for (const [i, pending] of (returnsByDay.get(dayIndex) ?? []).entries()) {
      const returnedAt = at(day, 9 * 60 + 5 + i * 3);
      if (!happened(returnedAt)) continue;
      const item = pending.sale.items[pending.itemIndex];
      const product = products.find((p) => p.doc._id.equals(item.product));
      const { reason, restock } = rng.pick(RETURN_REASONS);
      const line = returnLineAmounts(item, pending.quantity);
      item.returnedQuantity = round3(item.returnedQuantity + pending.quantity);
      const completesSale = pending.sale.items.every((it) => it.returnedQuantity >= it.quantity);
      const totals = calculateReturnTotals([line], pending.sale, completesSale);
      const saleReturn = {
        _id: newId(returnedAt),
        returnNumber: nextNumber("return", "RET", returnedAt),
        sale: pending.sale._id,
        invoiceNumber: pending.sale.invoiceNumber,
        ...pending.sale.customer && { customer: pending.sale.customer },
        ...pending.sale.customerSnapshot && {
          customerName: pending.sale.customerSnapshot.name
        },
        placeOfSupply: pending.sale.placeOfSupply,
        interState: pending.sale.interState,
        items: [
          {
            product: item.product,
            name: item.name,
            sku: item.sku,
            hsnCode: item.hsnCode,
            unit: item.unit,
            gstRate: item.gstRate,
            quantity: pending.quantity,
            unitCost: item.unitCost,
            ...line,
            restock
          }
        ],
        ...totals,
        refundMethod: pending.sale.payments[0].method,
        reason,
        processedBy: managerId,
        returnedAt
      };
      item.refunded = {
        taxable: item.refunded.taxable + line.taxable,
        cgst: item.refunded.cgst + line.cgst,
        sgst: item.refunded.sgst + line.sgst,
        igst: item.refunded.igst + line.igst
      };
      pending.sale.refundedTotal += totals.totalRefund;
      saleReturns.push(saleReturn);
      pending.sale.status = completesSale ? "returned" : "partially_returned";
      if (restock) {
        move(product, "sale_return", pending.quantity, returnedAt, managerId, {
          model: "SaleReturn",
          id: saleReturn._id
        });
      }
    }
    const footfall = BASE_BILLS_PER_DAY * WEEKDAY_FACTOR[date.getUTCDay()] * (date.getUTCDate() <= 7 ? 1.15 : date.getUTCDate() >= 25 ? 0.92 : 1) * festival.footfall * (0.92 + 0.16 * t);
    const weights = products.map(({ def }) => {
      if (def.deadForDays && daysLeft < def.deadForDays) return 0;
      const seasonal = def.season ? SEASON_FACTOR[def.season][monthIndex] : 1;
      const festive = def.season === "festival" ? festival.festiveGoods : 1;
      return def.popularity * seasonal * festive * trendFactor(def.trend, t);
    });
    const baskets = [];
    const billCount = rng.poisson(footfall);
    for (let i = 0; i < billCount; i++) {
      const minutes = rng.chance(0.4) ? rng.int(9 * 60 + 30, 13 * 60) : rng.int(16 * 60 + 30, 21 * 60 + 30);
      const regular = rng.chance(0.3) ? individuals[rng.weightedIndex(customerWeights)] : void 0;
      const customer = regular && regular.createdAt.getTime() <= at(day, minutes).getTime() ? regular : void 0;
      baskets.push({ minutes, customer, bulk: false });
    }
    BUSINESS_CUSTOMERS.forEach((b, i) => {
      if (rng.chance(b.visitsPerWeek / 7)) {
        baskets.push({ minutes: rng.int(10 * 60, 12 * 60), customer: businesses[i], bulk: true });
      }
    });
    baskets.sort((a, b) => a.minutes - b.minutes);
    for (const basket of baskets) {
      const soldAt = at(day, basket.minutes);
      if (!happened(soldAt)) break;
      const interState = !!basket.customer && basket.customer.stateCode !== SHOP.stateCode;
      const lineCount = basket.bulk ? rng.int(4, 9) : Math.min(8, 1 + rng.poisson(MEAN_LINES_PER_BILL - 1));
      const available = [...weights];
      const lines = [];
      for (let l = 0; l < lineCount; l++) {
        const index = rng.weightedIndex(available);
        if (index < 0) break;
        available[index] = 0;
        const product = products[index];
        let quantity = rng.pick(product.def.quantities ?? DEFAULT_QUANTITIES);
        if (basket.bulk) quantity *= rng.int(4, 10);
        quantity = Math.min(
          quantity,
          product.doc.unit === "kg" ? product.doc.stock : Math.floor(product.doc.stock)
        );
        if (quantity > 0) lines.push({ product, quantity: round3(quantity) });
      }
      if (lines.length === 0) continue;
      const discountLine = rng.chance(0.08) ? rng.int(0, lines.length - 1) : -1;
      const items = [];
      const amounts = [];
      lines.forEach(({ product, quantity }, l) => {
        const gross = Math.round(product.doc.sellingPrice * quantity);
        const discount = l === discountLine && gross >= 1e4 ? Math.floor(gross * 0.05 / 100) * 100 : 0;
        const line = calculateLine(
          {
            unitPrice: product.doc.sellingPrice,
            quantity,
            discount,
            gstRate: product.doc.gstRate,
            taxInclusive: true
          },
          interState
        );
        amounts.push(line);
        items.push({
          product: product.doc._id,
          name: product.doc.name,
          sku: product.doc.sku,
          hsnCode: product.doc.hsnCode,
          unit: product.doc.unit,
          quantity,
          unitPrice: product.doc.sellingPrice,
          taxInclusive: true,
          gstRate: product.doc.gstRate,
          discount: line.discount,
          taxable: line.taxable,
          cgst: line.cgst,
          sgst: line.sgst,
          igst: line.igst,
          total: line.total,
          unitCost: product.doc.costPrice,
          returnedQuantity: 0,
          refunded: { taxable: 0, cgst: 0, sgst: 0, igst: 0 }
        });
      });
      const totals = calculateInvoiceTotals(amounts);
      const method = basket.bulk ? rng.pick(["upi", "card"]) : PAYMENT_WEIGHTS[rng.weightedIndex(PAYMENT_WEIGHTS.map(([, w]) => w))][0];
      const customer = basket.customer;
      const sale = {
        _id: newId(soldAt),
        invoiceNumber: nextNumber("invoice", "INV", soldAt),
        ...customer && {
          customer: customer._id,
          customerSnapshot: {
            name: customer.name,
            phone: customer.phone,
            ...customer.gstin && { gstin: customer.gstin },
            stateCode: customer.stateCode
          }
        },
        placeOfSupply: customer?.stateCode ?? SHOP.stateCode,
        interState,
        items,
        gross: totals.gross,
        discount: totals.discount,
        taxable: totals.taxable,
        cgst: totals.cgst,
        sgst: totals.sgst,
        igst: totals.igst,
        totalTax: totals.totalTax,
        roundOff: totals.roundOff,
        grandTotal: totals.grandTotal,
        refundedTotal: 0,
        payments: [
          {
            method,
            amount: totals.grandTotal,
            ...method === "upi" && { reference: rng.string(12, "0123456789") },
            ...method === "card" && { reference: rng.string(6) }
          }
        ],
        status: "completed",
        cashier: basket.bulk ? managerId : cashierIds[rng.chance(0.6) ? 0 : 1],
        soldAt
      };
      sales.push(sale);
      for (const { product, quantity } of lines) {
        move(product, "sale", -quantity, soldAt, sale.cashier, { model: "Sale", id: sale._id });
      }
      if (!basket.bulk && rng.chance(1 / 150)) {
        const itemIndex = rng.int(0, items.length - 1);
        const item = items[itemIndex];
        const quantity = item.unit === "kg" ? item.quantity : rng.int(1, Math.floor(item.quantity));
        const returnDay = dayIndex + rng.int(1, 4);
        const list = returnsByDay.get(returnDay) ?? [];
        list.push({ sale, itemIndex, quantity });
        returnsByDay.set(returnDay, list);
      }
    }
    const closingTime = at(day, 21 * 60 + 40);
    if (happened(closingTime) && rng.chance(0.05)) {
      const candidates = products.filter((p) => p.doc.stock >= 3 && p.doc.unit !== "kg");
      if (candidates.length > 0) {
        const product = rng.pick(candidates);
        const { reason, note } = rng.pick(ADJUSTMENTS);
        const quantity = reason === "count" && rng.chance(0.3) ? 1 : -rng.int(1, 2);
        move(product, "adjustment", quantity, closingTime, managerId, void 0, note, reason);
      }
    }
    const orderTime = at(day, 21 * 60 + 50);
    if (!happened(orderTime)) continue;
    const toOrder = products.filter(
      (p) => !p.onOrder && // Dead-stock items stop being reordered once demand dies, leaving unsold stock behind.
      !(p.def.deadForDays && daysLeft < p.def.deadForDays) && !(p.def.lowStockDemo && daysLeft < LOW_STOCK_DEMO_DAYS) && p.doc.stock <= p.doc.reorderLevel
    );
    const bySupplier = /* @__PURE__ */ new Map();
    for (const p of toOrder)
      bySupplier.set(p.supplierIndex, [...bySupplier.get(p.supplierIndex) ?? [], p]);
    for (const [sIndex, items] of bySupplier) {
      const supplier = suppliers[sIndex];
      const interState = supplier.stateCode !== SHOP.stateCode;
      const poItems = items.map((p) => {
        const gst = calculateGst(
          Math.round(p.doc.costPrice * p.doc.reorderQuantity),
          p.doc.gstRate,
          interState
        );
        p.onOrder = true;
        return {
          product: p.doc._id,
          name: p.doc.name,
          quantity: p.doc.reorderQuantity,
          receivedQuantity: 0,
          unitCost: p.doc.costPrice,
          gstRate: p.doc.gstRate,
          taxable: gst.taxable,
          cgst: gst.cgst,
          sgst: gst.sgst,
          igst: gst.igst,
          total: gst.total
        };
      });
      const arrivalDay = dayIndex + supplier.leadTimeDays + rng.int(0, 1);
      const sum = (key) => poItems.reduce((acc, item) => acc + item[key], 0);
      const po = {
        _id: newId(orderTime),
        poNumber: nextNumber("purchaseOrder", "PO", orderTime),
        supplier: supplier._id,
        status: "ordered",
        items: poItems,
        interState,
        taxable: sum("taxable"),
        cgst: sum("cgst"),
        sgst: sum("sgst"),
        igst: sum("igst"),
        total: sum("total"),
        orderedAt: orderTime,
        expectedAt: at(firstDay + arrivalDay * DAY_MS, 8 * 60 + 30),
        receipts: [],
        createdBy: managerId
      };
      purchaseOrders.push(po);
      receipts.push({ po, day: arrivalDay });
    }
  }
  return {
    settings,
    users,
    categories,
    suppliers,
    products: products.map((p) => p.doc),
    customers: [...individuals, ...businesses],
    purchaseOrders,
    sales,
    saleReturns,
    stockMovements,
    counters: [...counters].map(([_id, seq]) => ({ _id, seq }))
  };
}

// src/seed/write.ts
import mongoose from "mongoose";
var ALL_MODELS = [
  SettingsModel,
  UserModel,
  CategoryModel,
  SupplierModel,
  ProductModel,
  CustomerModel,
  PurchaseOrderModel,
  SaleModel,
  SaleReturnModel,
  StockMovementModel,
  CounterModel
];
async function resetDatabase() {
  await mongoose.connection.dropDatabase();
  for (const model of ALL_MODELS) {
    await model.createCollection();
    await model.syncIndexes();
  }
}
async function insertInBatches(model, docs, batchSize = 2e3) {
  for (let i = 0; i < docs.length; i += batchSize) {
    await model.insertMany(docs.slice(i, i + batchSize), { ordered: true });
  }
}
async function writeDataset(data) {
  const users = await Promise.all(
    data.users.map(async ({ password, ...user }) => ({
      ...user,
      passwordHash: await hashPassword(password)
    }))
  );
  await SettingsModel.create(data.settings);
  await UserModel.insertMany(users);
  await CategoryModel.insertMany(data.categories);
  await SupplierModel.insertMany(data.suppliers);
  await ProductModel.insertMany(data.products);
  await CustomerModel.insertMany(data.customers);
  await insertInBatches(PurchaseOrderModel, data.purchaseOrders);
  await insertInBatches(SaleModel, data.sales);
  await insertInBatches(SaleReturnModel, data.saleReturns);
  await insertInBatches(StockMovementModel, data.stockMovements);
  await CounterModel.insertMany(data.counters);
}

// src/seed/cli.ts
var USAGE = `Usage: npm run seed -- [--reset] [--days 365] [--seed 2026] [--force]

  --reset   Required when the database already has data: wipes it first.
  --days    Days of sales history to generate, ending today (default 365).
  --seed    Random seed; the same seed gives the same data (default 2026).
  --force   Allow running with NODE_ENV=production.`;
async function main() {
  const { values } = parseArgs({
    options: {
      reset: { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      days: { type: "string", default: "365" },
      seed: { type: "string", default: "2026" },
      help: { type: "boolean", short: "h", default: false }
    }
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const days = Number(values.days);
  const seed = Number(values.seed);
  if (!Number.isInteger(days) || !Number.isInteger(seed)) {
    throw new Error(`--days and --seed must be integers

${USAGE}`);
  }
  if (isProduction && !values.force) {
    throw new Error("Refusing to seed with NODE_ENV=production. Pass --force if you are sure.");
  }
  await connectDatabase();
  try {
    if (await UserModel.estimatedDocumentCount() > 0 && !values.reset) {
      throw new Error(
        "The database already has data. Run again with --reset to wipe it and reseed."
      );
    }
    const started = Date.now();
    console.log(`Generating ${days} days of demo data (seed ${seed})\u2026`);
    const data = generateDataset({ days, seed, now: /* @__PURE__ */ new Date() });
    await resetDatabase();
    await writeDataset(data);
    const revenue = data.sales.reduce((sum, s) => sum + s.grandTotal, 0);
    const lowStock = data.products.filter((p) => p.stock <= p.reorderLevel);
    const onOrder = new Set(
      data.purchaseOrders.filter((po) => po.status === "ordered").flatMap((po) => po.items.map((i) => String(i.product)))
    );
    console.table({
      Products: data.products.length,
      Customers: data.customers.length,
      Suppliers: data.suppliers.length,
      "Sales (invoices)": data.sales.length,
      "Purchase orders": data.purchaseOrders.length,
      Returns: data.saleReturns.length,
      "Stock movements": data.stockMovements.length,
      "At or below reorder level": lowStock.length,
      "\u2026of which not yet ordered": lowStock.filter((p) => !onOrder.has(String(p._id))).length
    });
    console.log(`Total sales: ${formatINR(revenue)}`);
    console.log(`Done in ${((Date.now() - started) / 1e3).toFixed(1)} s.

Demo logins:`);
    console.table(DEMO_USERS.map(({ email, password, role }) => ({ role, email, password })));
  } finally {
    await disconnectDatabase();
  }
}
main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
//# sourceMappingURL=seed.js.map