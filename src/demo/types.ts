import type { OrderStatus, QuoteStatus, Role } from "@/lib/demo-enums";

export type Art = "cake" | "pastry" | "bread" | "cookie" | "custom" | "cupcake";

export type Category = { id: string; name: string; art: Art };

export type Variant = { id: string; name: string; price: number };

export type Product = {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  price: number;
  variants: Variant[];
  available: boolean;
  special: boolean;
  archived: boolean;
  art: Art;
  hue: number;
  /** Uploaded photos (data URLs). When empty, a placeholder artwork is shown. */
  images?: string[];
  /** ingredientId -> quantity used per unit sold */
  recipe: { ingredientId: string; qty: number }[];
};

export type Staff = {
  id: string;
  name: string;
  phone: string;
  role: Role;
  active: boolean;
  branchId: string;
};

export type Branch = { id: string; name: string; address: string };

export type Customer = {
  id: string;
  name: string;
  phone: string;
  notes: string;
  preferences: string;
  createdAt: string;
};

export type OrderItem = {
  productId: string | null;
  name: string;
  variant?: string;
  unitPrice: number;
  qty: number;
};

export type CakeRequest = {
  cakeType: string;
  flavour: string;
  size: string;
  tiers: number;
  theme: string;
  message: string;
  eggless: boolean;
  special: string;
  /** data: URLs of uploaded reference photos, or "sample:<hue>" placeholders */
  refImages: string[];
  quoteAmount?: number;
  deposit?: number;
  quoteNotes?: string;
  quoteStatus: QuoteStatus;
  quotedAt?: string;
};

export type HistoryEntry = { status: OrderStatus; at: string; by: string | null; note?: string };

export type Order = {
  id: string;
  orderNo: string;
  type: "standard" | "custom_cake";
  customerId: string;
  customerName: string;
  phone: string;
  fulfilment: "pickup" | "delivery";
  address?: string;
  requiredAt: string;
  createdAt: string;
  status: OrderStatus;
  items: OrderItem[];
  deliveryFee: number;
  discount: number;
  total: number;
  assignedTo?: string;
  instructions?: string;
  internalNotes?: string;
  cancelReason?: string;
  history: HistoryEntry[];
  cake?: CakeRequest;
  branchId: string;
  stockDeducted?: boolean;
};

export type Payment = {
  id: string;
  orderId: string;
  kind: "payment" | "refund";
  method: "qr_transfer" | "cash";
  amount: number;
  ref?: string;
  /** data: URL or "sample" */
  screenshot?: string;
  status: "submitted" | "verified" | "rejected";
  byCustomer: boolean;
  createdAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  note?: string;
};

export type Task = {
  id: string;
  title: string;
  notes: string;
  orderId?: string;
  assignedTo?: string;
  dueAt: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: "pending" | "in_progress" | "completed";
  source: "manual" | "order";
  createdAt: string;
  completedAt?: string;
};

export type Supplier = { id: string; name: string; phone: string; supplies: string };

export type Ingredient = {
  id: string;
  name: string;
  unit: string;
  stock: number;
  lowAt: number;
  costPerUnit: number;
  supplierId?: string;
  expiry?: string;
};

export type StockMove = {
  id: string;
  ingredientId: string;
  type: "purchase" | "usage" | "waste" | "adjust";
  qty: number;
  at: string;
  note: string;
  cost?: number;
};

export type QrCode = { id: string; label: string; accountName: string; accountNo: string; active: boolean; image?: string };

export type DayHours = { open: string; close: string; closed: boolean };
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type BakerySettings = {
  name: string;
  slug: string;
  tagline: string;
  about: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  dzongkhag: string;
  hours: Record<Weekday, DayHours>;
  pickup: boolean;
  delivery: boolean;
  deliveryFee: number;
  deliveryArea: string;
  minLeadHours: number;
  cakeLeadDays: number;
  acceptsCustomCakes: boolean;
  brandColor: string;
  logo?: string;
  /** Prefix of order numbers, e.g. "DS" -> DS-00042. */
  orderPrefix?: string;
};

export type Notification = {
  id: string;
  kind: "order" | "cake" | "payment" | "task" | "stock";
  title: string;
  body: string;
  href: string;
  at: string;
  read: boolean;
};

/* ---------------- platform (super admin) ---------------- */

export type PlatformBakery = {
  id: string;
  name: string;
  slug: string;
  dzongkhag: string;
  owner: string;
  phone: string;
  status: "pending" | "active" | "suspended" | "deactivated";
  planId: string;
  expiresAt: string;
  joinedAt: string;
  orders30d: number;
  revenue30d: number;
  staff: number;
};

export type Plan = { id: string; name: string; priceMonthly: number; branches: number; staff: number; features: string[] };

export type Invoice = {
  id: string;
  bakeryId: string;
  planId: string;
  amount: number;
  months: number;
  status: "paid" | "due" | "overdue";
  ref?: string;
  issuedAt: string;
  paidAt?: string;
};

export type Ticket = {
  id: string;
  bakeryId: string;
  subject: string;
  body: string;
  status: "open" | "in_progress" | "resolved";
  priority: "low" | "normal" | "high";
  createdAt: string;
  replies: { by: string; at: string; body: string }[];
};

export type CartLine = { key: string; productId: string; variantId?: string; qty: number; note?: string };

export type DemoState = {
  version: number;
  settings: BakerySettings;
  branches: Branch[];
  categories: Category[];
  products: Product[];
  staff: Staff[];
  customers: Customer[];
  orders: Order[];
  payments: Payment[];
  tasks: Task[];
  suppliers: Supplier[];
  ingredients: Ingredient[];
  stockMoves: StockMove[];
  qrCodes: QrCode[];
  notifications: Notification[];
  counter: number;
  viewAs: string;
  cart: CartLine[];
  /** order ids placed from this browser (the customer's "my orders") */
  myOrders: string[];
  platform: {
    bakeries: PlatformBakery[];
    plans: Plan[];
    invoices: Invoice[];
    tickets: Ticket[];
  };
};
