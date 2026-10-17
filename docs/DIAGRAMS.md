# Design diagrams

Use-case, data-flow and sequence diagrams for StockSmart. They are written in Mermaid, so GitHub
draws them; the ER diagram is in [DATABASE.md](DATABASE.md) and the sign-in sequence in
[AUTH.md](AUTH.md). Requirements (FR-x) are in [SRS.md](SRS.md).

## 1. Architecture

```mermaid
flowchart TB
  subgraph Browser["Browser (desktop or phone)"]
    UI["React 19 single-page app<br/>Vite · Tailwind · TanStack Query · React Router"]
  end
  subgraph Server["API server: Node.js 22 · Express 5"]
    MW["Middleware: Helmet, CORS, rate limits,<br/>JWT sign-in check, role permissions, Zod validation"]
    SV["Services: catalogue, stock ledger, purchasing,<br/>sales and GST, returns, reports,<br/>forecasting and restock, assistant"]
    MW --> SV
  end
  SH["@ims/shared: GST, money, dates,<br/>forecasting, schemas, permissions"]
  DB[("MongoDB 8 replica set<br/>(multi-document transactions)")]
  G["Google Gemini API<br/>(optional)"]
  UI -- "HTTPS · JSON · access token + refresh cookie" --> MW
  SV -- Mongoose --> DB
  SV -- "function calling" --> G
  SH -.- UI
  SH -.- SV
```

## 2. Use cases

```mermaid
flowchart LR
  Cashier(["👤 Cashier"])
  Manager(["👤 Manager"])
  Admin(["👤 Admin (owner)"])
  Gemini(["🤖 Google Gemini"])
  Admin -- "has all rights of" --> Manager
  Manager -- "has all rights of" --> Cashier

  subgraph StockSmart
    direction TB
    UC1([Sign in])
    UC2([Bill a customer, print the GST invoice])
    UC3([Process a return, issue a credit note])
    UC4([Look up products, stock and customers])
    UC5([Manage products, categories, suppliers])
    UC6([Adjust stock with a reason])
    UC7([Order from suppliers, receive goods])
    UC8([Dashboard and reports, CSV/PDF])
    UC9([Review forecasts and restock plans])
    UC10([Confirm a restock plan: place orders])
    UC11([Ask the AI assistant])
    UC12([Manage users and shop settings])
    UC13([View the audit log])
  end

  Cashier --- UC1 & UC2 & UC3 & UC4
  Manager --- UC5 & UC6 & UC7 & UC8 & UC9 & UC10 & UC11
  Admin --- UC12 & UC13
  UC11 --- Gemini
  UC11 -. "prepares a plan for" .-> UC9
```

Each role can do everything the role below it can. The assistant can prepare a plan (UC9), but
confirming it (UC10) is always a person's action.

| Use case               | Main flow                                                                                                  | Requirements |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- | ------------ |
| UC2 Bill a customer    | Scan or search items → set quantities and discounts → choose customer (optional) → take payment → invoice  | FR-5         |
| UC3 Process a return   | Find the invoice → choose items and quantities → reason and refund method → credit note; stock back if fit | FR-6         |
| UC7 Order and receive  | Draft order for a supplier → place it → record each delivery → stock and average cost updated              | FR-4         |
| UC9 / UC10 Restock     | Forecasts flag items → prepare plan (supplier, budget) → edit → confirm → one order per supplier           | FR-8         |
| UC11 Ask the assistant | Question → model calls tools over the shop's data → answer, or a draft plan to review                      | FR-9         |

## 3. Data-flow diagrams

### Level 0 (context)

```mermaid
flowchart LR
  C[Cashier] -- "items scanned, payment,<br/>returns" --> S((StockSmart))
  S -- "GST invoices, credit notes,<br/>stock levels" --> C
  M[Manager / Admin] -- "products, prices, purchase orders,<br/>deliveries, adjustments, plan decisions" --> S
  S -- "dashboard, reports, forecasts,<br/>restock plans, alerts" --> M
  S -- "purchase orders" --> Sup[Supplier]
  Sup -- "goods and bills (recorded as deliveries)" --> M
  S -- "questions + figures looked up" --> G[Google Gemini]
  G -- "answers, tool calls" --> S
```

### Level 1

```mermaid
flowchart LR
  C[Cashier]
  M[Manager]
  G[Google Gemini]

  P1(("1.0<br/>Authenticate"))
  P2(("2.0<br/>Maintain<br/>catalogue"))
  P3(("3.0<br/>Billing"))
  P4(("4.0<br/>Returns"))
  P5(("5.0<br/>Purchasing"))
  P6(("6.0<br/>Stock<br/>ledger"))
  P7(("7.0<br/>Reports"))
  P8(("8.0<br/>Forecast<br/>and restock"))
  P9(("9.0<br/>Assistant"))

  D1[("D1 Users, sessions")]
  D2[("D2 Products, suppliers")]
  D3[("D3 Sales")]
  D4[("D4 Returns")]
  D5[("D5 Purchase orders")]
  D6[("D6 Stock movements")]
  D7[("D7 Restock plans")]

  C -- credentials --> P1
  P1 <--> D1
  C -- "items, payment" --> P3
  P3 -- "GST invoice" --> C
  P3 --> D3
  C -- "items returned" --> P4
  D3 -- "original invoice" --> P4
  P4 --> D4
  P3 -- "sold" --> P6
  P4 -- "back on shelf" --> P6
  P5 -- "received" --> P6
  P6 <--> D6
  P6 -- "stock, cost" --> D2
  M -- "products, prices" --> P2
  P2 <--> D2
  M -- "orders, deliveries" --> P5
  P5 <--> D5
  D3 & D4 & D6 --> P7
  P7 -- "reports, CSV, PDF" --> M
  D3 & D6 & D5 --> P8
  P8 <--> D7
  P8 -- "forecasts, plans, alerts" --> M
  M -- "confirm plan" --> P8
  P8 -- "purchase orders" --> P5
  M -- question --> P9
  P9 <--> G
  P9 -- "tool calls" --> P7
  P9 -- "tool calls" --> P8
  P9 -- answer --> M
```

Every process that changes data also writes who did what to the audit log (D8), left out of the
drawing to keep it readable.

## 4. Sequence diagrams

### Billing a customer (FR-5)

```mermaid
sequenceDiagram
  actor Cashier
  participant POS as POS screen (React)
  participant API as Sales API
  participant DB as MongoDB
  Cashier->>POS: Scan barcodes, set quantities, choose UPI
  POS->>POS: Work out GST and round-off (shared package)
  Cashier->>POS: Complete sale (F9)
  POS->>API: POST /sales {items, payments, clientRef}
  API->>DB: Start transaction
  API->>DB: Same clientRef already saved? (retry after a network error)
  API->>DB: Products, customer, shop settings
  API->>API: Validate prices, stock, payment = total, GST per line
  API->>DB: Next invoice number for the financial year
  API->>DB: Insert sale
  loop each line
    API->>DB: Decrease stock if enough is left, add ledger entry
  end
  API->>DB: Commit (or roll back everything)
  API-->>POS: 201 Sale with invoice number
  POS-->>Cashier: "Sale complete": print or download the GST invoice PDF
```

### Receiving goods from a supplier (FR-4)

```mermaid
sequenceDiagram
  actor Manager
  participant Web as Purchase order page
  participant API as Purchase orders API
  participant DB as MongoDB
  Manager->>Web: Receive goods (quantities, supplier bill number)
  Web->>API: POST /purchase-orders/:id/receive
  API->>DB: Start transaction
  API->>DB: Order is open, quantities not more than still to come
  loop each line received
    API->>DB: Increase stock, add ledger entry (purchase)
    API->>DB: Cost price = weighted average of old stock and new goods
  end
  API->>DB: Status partly received / received, add delivery record
  API->>DB: Commit
  API-->>Web: Updated order
```

### Confirming a restock plan (FR-8)

```mermaid
sequenceDiagram
  actor Owner as Owner (manager)
  participant Web as Restock plan page
  participant API as Restock API
  participant F as Forecasting (shared)
  participant DB as MongoDB
  Owner->>Web: Prepare restock plan (optional supplier, budget)
  Web->>API: POST /restock/plans
  API->>DB: A year of daily sales and closing stock per product
  API->>F: Fit Holt-Winters, learn festival lifts, advise each product
  F-->>API: Reorder now / soon, quantities, reasons
  API->>DB: Save draft (expires in 24 h), expire older drafts
  API-->>Web: Plan grouped by supplier with GST
  Owner->>Web: Change quantities, remove lines, save
  Web->>API: PATCH /restock/plans/:id
  Owner->>Web: Confirm & place orders
  Web->>API: POST /restock/plans/:id/confirm
  API->>DB: Goods on order changed since the plan was made?
  alt yes
    API->>DB: Mark plan expired
    API-->>Web: 409 "Prepare a new plan"
  else no
    API->>DB: Start transaction, claim the draft (draft → confirmed)
    loop each supplier
      API->>DB: Insert placed purchase order
    end
    API->>DB: Commit, audit log entry
    API-->>Web: Confirmed plan with order numbers
  end
```

### Asking the AI assistant (FR-9)

```mermaid
sequenceDiagram
  actor Owner
  participant Chat as Assistant page
  participant API as Assistant API
  participant T as Tools (reports, forecasts, plans)
  participant G as Google Gemini
  Owner->>Chat: "Restock based on previous demand, keep it under ₹50,000"
  Chat->>API: POST /assistant/chat {messages}
  API->>G: System prompt, conversation, tool declarations
  G-->>API: Call create_restock_plan {budget_inr: 50000}
  API->>T: Prepare draft plan (never confirm)
  T-->>API: Plan summary
  API->>G: Tool result
  G-->>API: Text answer
  API-->>Chat: Reply + plan
  Chat-->>Owner: Answer and a plan card
  Owner->>Chat: Confirm & place orders (a person's click)
  Chat->>API: POST /restock/plans/:id/confirm
```

## 5. Restock plan states

```mermaid
stateDiagram-v2
  [*] --> Draft: prepared (page, dashboard alert or assistant)
  Draft --> Draft: quantities changed, lines removed or added
  Draft --> Confirmed: a person confirms → purchase orders placed
  Draft --> Cancelled: cancelled
  Draft --> Expired: 24 hours old, replaced by a newer plan,<br/>or its items were ordered meanwhile
  Confirmed --> [*]
  Cancelled --> [*]
  Expired --> [*]
```
