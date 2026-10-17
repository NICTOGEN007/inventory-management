# Software Requirements Specification

**StockSmart: Digital Inventory and Sales Management System**
Version 1.0 · October 2026 · Community Project, Dept. of CSE (AI & ML), Dr. T. Thimmaiah Institute
of Technology, KGF

Structured after IEEE 830 / ISO/IEC/IEEE 29148. Diagrams are in [DIAGRAMS.md](DIAGRAMS.md), the
API in [API.md](API.md), the database in [DATABASE.md](DATABASE.md) and roles in [AUTH.md](AUTH.md).

## 1. Introduction

### 1.1 Purpose

This document states what StockSmart must do and how well, for the project team, the guide and
the review panel. Each requirement has an identifier (FR-x.y, NFR-x) that the tests in section 6
refer to.

### 1.2 Scope

StockSmart is a web application for a small or medium retail shop in India. It keeps the product
catalogue and stock, records purchases from suppliers, bills customers at the counter with
GST-compliant invoices, handles returns, reports sales, profit, GST and stock, forecasts demand,
prepares restock plans that a person confirms, and answers questions through an AI assistant.

Out of scope: accounting ledgers, payroll, e-invoicing (IRN) and e-way bills, online payments,
and running several shops from one installation.

### 1.3 Definitions

| Term            | Meaning                                                                               |
| --------------- | ------------------------------------------------------------------------------------- |
| GST             | Goods and Services Tax. CGST + SGST within the shop's state, IGST across states       |
| HSN code        | The government code of a kind of goods (4–8 digits), printed on invoices              |
| GSTIN           | A business's 15-character GST registration number; the first two digits are its state |
| Place of supply | The state where goods are supplied; decides CGST + SGST or IGST                       |
| Credit note     | The GST document for goods returned, reducing the tax of the original invoice         |
| Stock ledger    | An entry for every change in stock, so stock can always be explained                  |
| Lead time       | Days a supplier takes to deliver after an order                                       |
| Reorder point   | Stock level at which to order: sales expected over the lead time + safety stock       |
| Restock plan    | A draft list of what to order, grouped by supplier, that only a person can confirm    |
| Paise           | 1/100 of a rupee; all money is stored as whole paise                                  |
| IST             | Indian Standard Time; business days and reports follow it                             |

### 1.4 References

GST Act 2017 and CGST Rules (rules 46 and 53 on invoices and credit notes, section 49 and rule 88A
on set-off); IEEE 830-1998; MongoDB, Express, React and Node.js documentation; Google Gemini API
documentation.

## 2. Overall description

### 2.1 Product perspective

A three-tier web application (see the architecture diagram in DIAGRAMS.md): a React single-page
app in the browser, an Express REST API, and MongoDB. A shared TypeScript package holds the GST,
money and forecasting logic used by both sides. Google Gemini is an optional external service used
only by the assistant.

### 2.2 Users

| User          | Typical tasks                                                     | Technical skill |
| ------------- | ----------------------------------------------------------------- | --------------- |
| Admin (owner) | Everything, plus staff accounts, shop settings and the audit log  | Basic           |
| Manager       | Catalogue, stock, purchases, reports, Smart Restock, AI assistant | Basic           |
| Cashier       | Billing, returns, customer lookup, product and stock lookup       | Minimal         |

### 2.3 Operating environment

- Any current browser (Chrome, Edge, Firefox, Safari) on a computer, tablet or phone; a USB barcode
  scanner that types like a keyboard.
- Server: Node.js 22 and MongoDB 8 as a replica set, or the provided Docker images.

### 2.4 Constraints

- Indian GST rules decide tax, invoice numbering (at most 16 characters, unique per financial year)
  and invoice contents.
- Money must never be rounded wrongly: amounts are whole paise, and every invoice adds up exactly.
- The AI must not place orders or invent figures.
- Free and open-source software only; the assistant uses Gemini's free tier.

### 2.5 Assumptions

One shop, one GSTIN, one stock location. Prices are in rupees. The server clock is correct.

## 3. Functional requirements

### FR-1 Authentication and roles

- **FR-1.1** Users sign in with email and password; passwords are stored as bcrypt hashes.
- **FR-1.2** Sessions use a 15-minute access token kept in memory and a 7-day refresh token in an
  httpOnly cookie that is rotated on every use; reuse of an old refresh token ends the session.
- **FR-1.3** Repeated failed sign-ins are limited (10 per account, 50 per address, per 15 minutes).
- **FR-1.4** Every API route checks the user's permission; the menu shows only what the role may use.
- **FR-1.5** Admins add users, change roles, deactivate accounts and reset passwords.

### FR-2 Catalogue

- **FR-2.1** Products have SKU, optional barcode (check digit verified), name, category, brand,
  unit (pcs, pack, kg, g, L, ml…), HSN code, GST rate, cost and selling price, MRP, whether prices
  include GST, reorder level, usual order quantity, pack size and preferred supplier.
- **FR-2.2** The selling price cannot exceed the MRP when it includes GST.
- **FR-2.3** Categories and suppliers (GSTIN, state, lead time) are managed; names are unique
  regardless of case.
- **FR-2.4** Products can be searched by name, brand, SKU and barcode, and filtered by category and
  stock status.

### FR-3 Inventory

- **FR-3.1** Stock changes only through the stock ledger: opening stock, purchases, sales, returns
  and adjustments.
- **FR-3.2** Stock can never go below zero, even with several cashiers billing at once.
- **FR-3.3** Adjustments need a reason (damage, expiry, theft, count correction, other with a note).
- **FR-3.4** Each product shows its stock history; the inventory screen shows stock value and low
  and out-of-stock items.

### FR-4 Purchasing

- **FR-4.1** Purchase orders are drafted, placed, received in one or more deliveries, and
  cancelled or closed short.
- **FR-4.2** GST on purchases is CGST + SGST or IGST from the supplier's state.
- **FR-4.3** Received goods enter stock through the ledger and update the product's cost to the
  weighted average.
- **FR-4.4** Goods still to arrive are shown as "on order"; overdue orders are flagged.

### FR-5 Point of sale and invoicing

- **FR-5.1** Products are added by barcode scan or search; quantities, line discounts and loose
  quantities (e.g. 1.25 kg) are supported.
- **FR-5.2** Tax is CGST + SGST for buyers in the shop's state and IGST for buyers with another
  state's GSTIN; the bill is rounded to the rupee with the round-off shown.
- **FR-5.3** Payment by cash (with change), UPI, card or a split of these.
- **FR-5.4** Each sale gets a gap-free invoice number per financial year (e.g. INV/26-27/00042) and
  a GST invoice PDF that can be printed or downloaded.
- **FR-5.5** A sale is saved exactly once, even if the network fails and the till retries.

### FR-6 Returns and customers

- **FR-6.1** Items from an invoice can be returned in part or in full, never more than was sold.
- **FR-6.2** Refunds are worked out from what the customer actually paid, after discounts and
  round-off; the final return of a bill refunds exactly what is left.
- **FR-6.3** A credit note (RET/26-27/00001) with its PDF is issued; goods in good condition go back
  into stock at the cost they were sold at, damaged goods do not.
- **FR-6.4** Customers (name, phone, GSTIN, state) can be added at the till; each customer has a
  purchase history and totals.

### FR-7 Dashboard and reports

- **FR-7.1** The dashboard shows net sales, gross profit, bills and average bill against the
  previous period, a daily sales chart, top products, payment methods and items to restock.
- **FR-7.2** Reports: sales (by day, week or month, payment method, cashier), products and
  categories, GST (liability with legal set-off, by rate, HSN summary, B2B invoices, credit notes,
  input tax credit) and stock (value, cover, dead stock).
- **FR-7.3** Every report table downloads as CSV and every report as PDF.

### FR-8 Smart Restock (AI forecasting)

- **FR-8.1** Each product's daily demand is forecast with Holt-Winters exponential smoothing
  (level, damped trend, weekly pattern) fitted to a year of sales, with festival lifts learned from
  past festivals.
- **FR-8.2** Days that ended with an empty shelf are not treated as low demand.
- **FR-8.3** For each product the system works out days until stockout, the reorder point with
  95% safety stock, and a suggested order rounded to whole packs, with plain-language reasons.
- **FR-8.4** Products are classed as reorder now, order soon, on order, enough stock, not selling
  (dead stock is never reordered) or no sales yet.
- **FR-8.5** Forecast accuracy on held-back weeks is shown against a moving average.
- **FR-8.6** A restock plan groups the items by supplier with GST and totals, can be limited to a
  supplier or a budget, and can be edited.
- **FR-8.7** Only a person with purchase rights can confirm a plan; confirming places one purchase
  order per supplier in a single transaction. A plan expires after 24 hours, when replaced, or when
  any of its items were ordered since it was made.
- **FR-8.8** The dashboard alerts when products need restocking and links to the waiting plan.

### FR-9 AI assistant

- **FR-9.1** Admins and managers can ask questions in plain language about sales, products, stock,
  forecasts and GST; answers come only from the system's own data, through tools.
- **FR-9.2** The assistant can prepare and change a restock plan on request but cannot confirm it.
- **FR-9.3** Without an API key the assistant is off and says how to turn it on; everything else
  works.

### FR-10 Demo data

- **FR-10.1** A seed command simulates up to a year of trading (customers, sales, purchases,
  returns, adjustments) with weekly, seasonal and festival patterns, consistent in every ledger,
  invoice and number series, and reproducible from a seed value.

## 4. Non-functional requirements

| Id     | Quality         | Requirement                                                                                                            |
| ------ | --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| NFR-1  | Correctness     | Money in integer paise; GST and invoice totals exact to the paisa; stock always equals the sum of its ledger.          |
| NFR-2  | Consistency     | Sales, returns, deliveries and plan confirmations are multi-document ACID transactions.                                |
| NFR-3  | Security        | Passwords hashed (bcrypt); short-lived tokens; httpOnly SameSite cookies; Helmet headers; input validated with Zod.    |
| NFR-4  | Privacy         | Only the questions and summary figures the assistant looks up are sent to Google, and the screen says so.              |
| NFR-5  | Auditability    | Sign-ins, price and stock changes, purchases, returns, plan confirmations and assistant use are audit-logged.          |
| NFR-6  | Performance     | Pages and API calls answer within a second for a year of a shop's data; forecasts for the catalogue in under a second. |
| NFR-7  | Usability       | Works on a phone (375 px wide) without sideways scrolling; keyboard-only billing; light and dark themes.               |
| NFR-8  | Accessibility   | Labelled controls, visible focus, status not shown by colour alone; charts readable from the keyboard and as tables.   |
| NFR-9  | Portability     | Runs anywhere Docker runs; one command starts database, API and web app.                                               |
| NFR-10 | Maintainability | TypeScript strict mode, lint and format checks, shared types for API and web, automated tests in CI on every push.     |

## 5. External interfaces

- **User interface:** the screens in [the README](../README.md#screenshots).
- **REST API:** JSON over HTTPS, documented in [API.md](API.md).
- **Printed documents:** GST invoice, credit note and report PDFs (A4).
- **Google Gemini:** `generateContent` with function calling (optional).
- **Barcode scanner:** keyboard-wedge USB scanner.

## 6. Verification

| Requirements       | Verified by                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| FR-1               | `apps/api/test/auth.test.ts`, `users.test.ts`; `apps/web/test/auth-flow.test.tsx`; `e2e/tests/auth.spec.ts`               |
| FR-2               | `apps/api/test/catalog.test.ts`; `packages/shared/test/catalog.test.ts`; `apps/web/test/catalog-pages.test.tsx`           |
| FR-3, NFR-1, NFR-2 | `apps/api/test/inventory.test.ts`, `models.test.ts`, `seed.test.ts`                                                       |
| FR-4               | `apps/api/test/purchase-orders.test.ts`; `e2e/tests/purchasing.spec.ts`                                                   |
| FR-5               | `apps/api/test/sales.test.ts`; `packages/shared/test/gst.test.ts`, `invoice.test.ts`; `e2e/tests/billing.spec.ts`         |
| FR-6               | `apps/api/test/returns.test.ts`, `customers.test.ts`; `packages/shared/test/returns.test.ts`; `e2e/tests/billing.spec.ts` |
| FR-7               | `apps/api/test/reports.test.ts`; `apps/web/test/dashboard-reports.test.tsx`; `e2e/tests/reports.spec.ts`                  |
| FR-8               | `packages/shared/test/forecast.test.ts`; `apps/api/test/restock.test.ts`; `e2e/tests/restock.spec.ts`                     |
| FR-9               | `apps/api/test/assistant.test.ts`, `gemini-provider.test.ts`; `apps/web/test/assistant.test.tsx`                          |
| FR-10              | `apps/api/test/seed.test.ts`                                                                                              |
| NFR-7, NFR-8       | Browser checks at 375 px, 1366 px, light and dark; keyboard and table views in the chart tests                            |
| NFR-10             | GitHub Actions: format, lint, typecheck, unit/API/web tests, end-to-end tests and Docker build on every push              |
