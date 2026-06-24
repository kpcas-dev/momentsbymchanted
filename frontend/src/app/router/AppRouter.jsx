import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import { AppLayout } from "../../components/layout/AppLayout";
import { useAuth } from "../../features/auth/hooks/useAuth";
import { LoginPage } from "../../features/auth/pages/LoginPage";
import { DashboardPage } from "../../features/dashboard/pages/DashboardPage";
import { PosPage } from "../../features/pos/pages/PosPage";
import { ResourcePage } from "../../features/resources/pages/ResourcePage";
import { TurnoverApprovalsPage } from "../../features/shifts/pages/TurnoverApprovalsPage";
import { PackagesPage } from "../../features/packages/pages/PackagesPage";
import { PromoPage } from "../../features/promos/pages/PromoPage";
import { InventoryPage } from "../../features/inventory/pages/InventoryPage";
import { PaymentMethodsPage } from "../../features/payments/pages/PaymentMethodsPage";
import { OrdersPage } from "../../features/orders/pages/OrdersPage";
function Protected() {
  const { user } = useAuth();
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
const resourceRoutes = [
  [
    "/bookings",
    "bookings",
    "Bookings",
    "Plan and track each event from inquiry to completion.",
    ["customer_id", "event_date", "booking_status", "payment_status"],
    "Create booking",
  ],
  [
    "/customers",
    "customers",
    "Customers",
    "A clean record of your clients and their history.",
    ["full_name", "contact_number", "email", "is_active"],
    "Add customer",
  ],
  [
    "/addons",
    "addons",
    "Add-ons",
    "Optional moments that make a package feel personal.",
    ["name", "price"],
    "Add add-on",
  ],
  [
    "/promos",
    "promos",
    "Promos",
    "Time-bound offers with usage tracking.",
    ["code", "promo_name", "discount_value", "is_active"],
    "Create promo",
  ],
  [
    "/expenses",
    "expenses",
    "Expenses",
    "Business outflow, including cash-drawer disbursements.",
    ["expense_title", "expense_category", "amount", "date_paid"],
    "Record expense",
  ],
  [
    "/bills",
    "bills",
    "Bills Payable",
    "Installments, due dates, and remaining balances.",
    ["bill_title", "supplier_name", "total_amount", "status"],
    "Add bill",
  ],
  [
    "/reports",
    "reports",
    "Reports",
    "Export-ready operational and financial summaries.",
    ["report_name", "date_range", "status"],
    "Generate report",
  ],
  [
    "/users",
    "users",
    "Users",
    "Internal access and role assignments.",
    ["full_name", "email", "role", "is_active"],
    "Add user",
  ],
  [
    "/settings",
    "settings",
    "Settings",
    "Business identity, receipts, and operational defaults.",
    ["business_name", "contact_number", "timezone"],
    "Save settings",
  ],
];
export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<Protected />}>
          <Route element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="pos" element={<PosPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="turnovers" element={<TurnoverApprovalsPage />} />
            <Route path="packages" element={<PackagesPage />} />
            <Route path="promos" element={<PromoPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="payment-methods" element={<PaymentMethodsPage />} />
            {resourceRoutes.map(
              ([path, resource, title, description, fields, label]) => (
                <Route
                  key={path}
                  path={path.slice(1)}
                  element={
                    <ResourcePage
                      resource={resource}
                      title={title}
                      description={description}
                      fields={fields}
                      createLabel={label}
                    />
                  }
                />
              ),
            )}
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
