# BizPoa POS 🛒

**Smart Shop Management & Point of Sale System**

BizPoa POS is a shop management and Point of Sale (POS) system designed to simplify daily operations for small and medium-sized retail businesses.

The system provides a centralised platform for managing sales, products, inventory, customers, suppliers, stock deliveries and financial records.

---

## 🎯 Project Objectives

- Simplify daily shop operations.
- Improve sales and inventory management.
- Maintain accurate customer and supplier records.
- Track goods and money given to customers on credit.
- Monitor customer repayments and outstanding balances.
- Record stock received from suppliers.
- Improve business reporting and decision-making.

---

## ✨ Key Features

### 1. Dashboard (`/dashboard`)
- Overview of total sales.
- Available stock.
- Registered customers.
- Outstanding customer loans.
- Business performance summaries (revenue/profit KPIs, 7-day sales chart, payment method breakdown, popular products, and recent sales).

### 2. Sales Management (`/sales`)
- Process customer transactions (Cash and Safaricom M-Pesa Daraja STK Push).
- Add products to the shopping cart (including barcode scanning).
- Calculate purchase totals and change due.
- Generate sales records and printable thermal receipts.

### 3. Products & Inventory (`/products`)
- Add, edit and manage products (with image uploads and barcodes).
- Organise products into categories.
- Manage buying and selling prices.
- Track available stock with quick stock adjustments and barcode restocking.
- Monitor low-stock products and archive/restore items.

### 4. Customer Management (`/customers`)
- Register and manage customers.
- Store customer contact information.
- Support national ID scanning and image uploads.
- Maintain customer purchase and credit history.

### 5. Supplier Management (`/suppliers`)
- Register and manage suppliers.
- Store supplier contact information.
- View supplier delivery history.
- Track supplier payment records.

### 6. Stock Receiving (`/receiving`)
- Record incoming stock.
- Track quantities received.
- Record buying prices and delivery dates.
- Upload supplier invoices and delivery notes.
- Automatically update inventory after confirmed deliveries.

### 7. Loans & Credit Management (`/loans`)
- Record money or goods given to customers on credit.
- Set repayment deadlines.
- Track outstanding balances.
- View customer credit history.

### 8. Repayment Management (`/repayments`)
- Record full and partial repayments.
- Automatically update outstanding balances.
- Monitor overdue payments.
- Maintain repayment history.

### 9. Reports (`/reports`)
- Sales reports.
- Inventory reports.
- Supplier purchase reports.
- Customer credit reports.
- Repayment and financial summaries (with CSV export support on sales/records).

### 10. Settings (`/settings`)
- Manage shop information (and multi-shop support).
- Configure system preferences (multi-currency `KES`, `USD`, `EUR`, `GBP`, `UGX`, `TZS`, tax rate, low-stock threshold, M-Pesa Paybill/Till settings & STK Push tester).
- Manage user accounts and permissions (via Django Auth & Django Admin).

---

## 🛠️ Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.10+, Django 5.2+, Django REST Framework, `django-cors-headers`, `django-daraja`, `Pillow`, `python-decouple` |
| **Database** | SQLite (`db.sqlite3` by default) |
| **Frontend** | Node.js (v18+ / v20+ recommended), React 19, Vite 6, React Router 7, Axios, Bootstrap 5.3, Bootstrap Icons, `html5-qrcode` |
| **Payments** | Safaricom M-Pesa Daraja API (STK Push via `django-daraja`) & Cash |

---

## 📁 Project Structure

```text
BizPoa POS/
├── BizPoaPOS/                  # Django REST API backend
│   ├── BizPoaPOS/              # Project settings, URLs, ASGI/WSGI
│   ├── pos/                    # Core POS app (models, views, serializers, services, seed_pos)
│   ├── media/                  # Uploaded product, customer ID & supplier invoice files
│   ├── static/                 # Static assets
│   ├── templates/              # Django templates
│   ├── .env                    # Backend environment variables
│   ├── .env.example            # Backend environment template
│   ├── manage.py
│   └── requirements.txt
├── bizpoa-frontend/            # React + Vite frontend
│   ├── src/
│   │   ├── components/         # Sidebar, Topbar, ReceiptModal, BarcodeScannerModal, etc.
│   │   ├── context/            # PosContext (shop, auth, settings state)
│   │   ├── pages/              # Dashboard, Sales, Products, Suppliers, Receiving, Customers, Loans, Repayments, Reports, Settings
│   │   ├── services/           # Axios API client (api.js) & audio feedback
│   │   └── utils/
│   ├── .env                    # Frontend environment variables
│   ├── .env.example            # Frontend environment template
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## ⚙️ Environment Variables (`.env`)

Both the backend and frontend use `.env` files (with `.env.example` templates included).

### Backend (`BizPoaPOS/.env`)
Loaded automatically by `BizPoaPOS/BizPoaPOS/settings.py` via `python-decouple`:

```env
SECRET_KEY=django-insecure-bizpoa-pos-dev-key-change-in-production
DEBUG=True
ALLOWED_HOSTS=127.0.0.1,localhost,*
TIME_ZONE=Africa/Nairobi

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000,http://127.0.0.1:3000

MPESA_ENVIRONMENT=sandbox
MPESA_CONSUMER_KEY=your-daraja-consumer-key
MPESA_CONSUMER_SECRET=your-daraja-consumer-secret
MPESA_SHORTCODE=174379
MPESA_EXPRESS_SHORTCODE=174379
MPESA_SHORTCODE_TYPE=paybill
MPESA_PASSKEY=your-daraja-passkey
MPESA_INITIATOR_USERNAME=testapi
MPESA_INITIATOR_SECURITY_CREDENTIAL=your-security-credential
MPESA_CALLBACK_URL=https://darajambili.herokuapp.com/express-payment
```

> **Note:** Never commit real production secrets (`SECRET_KEY`, live `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_PASSKEY`) to version control. Update `DEBUG=False`, set a strong `SECRET_KEY`, and restrict `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` before deploying to production.

### Frontend (`bizpoa-frontend/.env`)
Loaded automatically by Vite (`src/services/api.js`):

```env
VITE_API_URL=http://127.0.0.1:8000/api/
```

---

## 🚀 Step-by-Step Installation & Setup

### Prerequisites
Make sure the following are installed on your machine:
1. **Python 3.10+** (`python --version`)
2. **Node.js 18+ (or 20+/22+) & npm** (`node --version`, `npm --version`)
3. **Git** (optional, if cloning from a repository)

---

### Step 1: Set Up the Backend Stack (Django + DRF + Daraja)

#### Windows (PowerShell)
```powershell
# 1. Navigate to the backend folder
cd "C:\Users\User\Desktop\BizPoa POS\BizPoaPOS"

# 2. Create a Python virtual environment (skip if venv already exists)
python -m venv venv

# 3. Activate the virtual environment
.\venv\Scripts\Activate.ps1

# 4. Upgrade pip and install Python dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# 5. Create .env from .env.example (skip if .env already exists)
if (-not (Test-Path .env)) { Copy-Item .env.example .env }

# 6. Apply database migrations
python manage.py migrate

# 7. Seed initial shop, categories, products, suppliers, customers, loans & admin user
python manage.py seed_pos

# 8. (Optional) Create your own Django superuser
python manage.py createsuperuser

# 9. Start the Django development server
python manage.py runserver
```

#### macOS / Linux (Bash)
```bash
# 1. Navigate to the backend folder
cd "BizPoaPOS"

# 2. Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate

# 3. Install Python dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# 4. Create .env from .env.example (if not present)
cp -n .env.example .env 2>/dev/null || true

# 5. Run migrations and seed demo data
python manage.py migrate
python manage.py seed_pos

# 6. Start the Django development server
python manage.py runserver
```

The backend will now be available at:
- **API Root:** `http://127.0.0.1:8000/api/`
- **Django Admin:** `http://127.0.0.1:8000/admin/` (seeded login: `admin` / `admin123`)

---

### Step 2: Set Up the Frontend Stack (React + Vite + Bootstrap)

Open a **new terminal** window/tab while keeping the Django server running:

#### Windows (PowerShell)
```powershell
# 1. Navigate to the frontend folder
cd "C:\Users\User\Desktop\BizPoa POS\bizpoa-frontend"

# 2. Create .env from .env.example (skip if .env already exists)
if (-not (Test-Path .env)) { Copy-Item .env.example .env }

# 3. Install Node.js dependencies
npm install

# 4. Start the Vite development server
npm run dev
```

#### macOS / Linux (Bash)
```bash
# 1. Navigate to the frontend folder
cd "bizpoa-frontend"

# 2. Create .env from .env.example (if not present)
cp -n .env.example .env 2>/dev/null || true

# 3. Install Node.js dependencies
npm install

# 4. Start the Vite development server
npm run dev
```

The frontend will now be available at:
- **Web App:** `http://localhost:5173`

---

## 🧪 Verification & Useful Commands

### Backend Checks & Unit Tests
```powershell
cd "C:\Users\User\Desktop\BizPoa POS\BizPoaPOS"
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py test
```

### Frontend Lint & Production Build
```powershell
cd "C:\Users\User\Desktop\BizPoa POS\bizpoa-frontend"
npm run lint
npm run build
```
