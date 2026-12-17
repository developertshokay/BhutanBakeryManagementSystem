import { bhutanDateKey, fromBhutanLocal } from "@/lib/time";
import type {
  CakeRequest,
  Customer,
  DemoState,
  Ingredient,
  Order,
  OrderItem,
  Payment,
  Product,
  Staff,
  StockMove,
  Task,
} from "./types";
import type { OrderStatus } from "@/lib/demo-enums";

export const DEMO_VERSION = 4;

/** Deterministic random numbers so the demo looks the same every time. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86_400_000;
const nu = (n: number) => n * 100;

/** Bhutan local date `days` from now, at "HH:MM", as ISO. */
function at(now: Date, days: number, hhmm: string) {
  return fromBhutanLocal(bhutanDateKey(new Date(now.getTime() + days * DAY)), hhmm).toISOString();
}

export function createSeed(now = new Date()): DemoState {
  const r = rng(20261217);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];

  const staff: Staff[] = [
    { id: "s-pema", name: "Pema Choden", phone: "+97517000002", role: "owner", active: true, branchId: "br-main" },
    { id: "s-tshering", name: "Tshering Yangzom", phone: "+97517110023", role: "manager", active: true, branchId: "br-main" },
    { id: "s-karma", name: "Karma Wangdi", phone: "+97517000003", role: "cashier", active: true, branchId: "br-main" },
    { id: "s-sonam", name: "Sonam Dorji", phone: "+97517000004", role: "baker", active: true, branchId: "br-main" },
    { id: "s-dechen", name: "Dechen Wangmo", phone: "+97577220145", role: "baker", active: true, branchId: "br-main" },
    { id: "s-ugyen", name: "Ugyen Tenzin", phone: "+97577310987", role: "cashier", active: true, branchId: "br-babesa" },
  ];
  const bakers = ["s-sonam", "s-dechen"];

  const ingredients: Ingredient[] = [
    { id: "i-flour", name: "All-purpose flour", unit: "kg", stock: 42, lowAt: 20, costPerUnit: nu(62), supplierId: "sup-fcb" },
    { id: "i-wwflour", name: "Whole wheat flour", unit: "kg", stock: 8, lowAt: 10, costPerUnit: nu(70), supplierId: "sup-fcb" },
    { id: "i-sugar", name: "Sugar", unit: "kg", stock: 25, lowAt: 10, costPerUnit: nu(68), supplierId: "sup-fcb" },
    { id: "i-butter", name: "Butter (Amul)", unit: "kg", stock: 4.5, lowAt: 5, costPerUnit: nu(620), supplierId: "sup-druk" },
    { id: "i-eggs", name: "Eggs", unit: "pcs", stock: 180, lowAt: 90, costPerUnit: nu(12), supplierId: "sup-paro", expiry: at(now, 9, "12:00") },
    { id: "i-cream", name: "Whipping cream", unit: "L", stock: 3, lowAt: 6, costPerUnit: nu(480), supplierId: "sup-druk", expiry: at(now, 4, "12:00") },
    { id: "i-choc", name: "Dark chocolate", unit: "kg", stock: 6, lowAt: 3, costPerUnit: nu(950), supplierId: "sup-druk" },
    { id: "i-cocoa", name: "Cocoa powder", unit: "kg", stock: 2.4, lowAt: 1, costPerUnit: nu(780), supplierId: "sup-druk" },
    { id: "i-milk", name: "Milk", unit: "L", stock: 14, lowAt: 10, costPerUnit: nu(60), supplierId: "sup-paro", expiry: at(now, 2, "12:00") },
    { id: "i-yeast", name: "Dry yeast", unit: "kg", stock: 1.2, lowAt: 0.5, costPerUnit: nu(520), supplierId: "sup-fcb", expiry: at(now, 60, "12:00") },
    { id: "i-cherry", name: "Cherries (tinned)", unit: "tin", stock: 7, lowAt: 4, costPerUnit: nu(240), supplierId: "sup-druk" },
    { id: "i-fruit", name: "Fresh seasonal fruit", unit: "kg", stock: 3, lowAt: 2, costPerUnit: nu(180), supplierId: "sup-paro", expiry: at(now, 3, "12:00") },
    { id: "i-fondant", name: "Fondant", unit: "kg", stock: 5, lowAt: 2, costPerUnit: nu(900), supplierId: "sup-druk" },
    { id: "i-pineapple", name: "Pineapple (tinned)", unit: "tin", stock: 9, lowAt: 4, costPerUnit: nu(210), supplierId: "sup-druk" },
  ];

  const products: Product[] = [
    { id: "p-bf", name: "Black Forest Cake", categoryId: "c-cakes", art: "cake", hue: 345, special: true,
      description: "Chocolate sponge layered with fresh cream and cherries, finished with chocolate shavings.",
      price: nu(900), variants: [{ id: "v-bf1", name: "1 lb", price: nu(900) }, { id: "v-bf2", name: "2 lb", price: nu(1700) }, { id: "v-bf3", name: "3 lb", price: nu(2500) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.25 }, { ingredientId: "i-eggs", qty: 4 }, { ingredientId: "i-cream", qty: 0.3 }, { ingredientId: "i-cherry", qty: 0.5 }, { ingredientId: "i-choc", qty: 0.1 }],
      available: true, archived: false },
    { id: "p-truffle", name: "Chocolate Truffle Cake", categoryId: "c-cakes", art: "cake", hue: 20, special: false,
      description: "Rich dark chocolate ganache over moist chocolate layers. Our best seller.",
      price: nu(1100), variants: [{ id: "v-tr1", name: "1 lb", price: nu(1100) }, { id: "v-tr2", name: "2 lb", price: nu(2100) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.25 }, { ingredientId: "i-eggs", qty: 4 }, { ingredientId: "i-choc", qty: 0.3 }, { ingredientId: "i-cream", qty: 0.2 }],
      available: true, archived: false },
    { id: "p-fruit", name: "Fresh Fruit Cake", categoryId: "c-cakes", art: "cake", hue: 40, special: false,
      description: "Vanilla sponge with whipped cream and seasonal fruit from Paro.",
      price: nu(1000), variants: [{ id: "v-fr1", name: "1 lb", price: nu(1000) }, { id: "v-fr2", name: "2 lb", price: nu(1900) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.25 }, { ingredientId: "i-eggs", qty: 4 }, { ingredientId: "i-cream", qty: 0.3 }, { ingredientId: "i-fruit", qty: 0.4 }],
      available: true, archived: false },
    { id: "p-redvelvet", name: "Red Velvet Cake", categoryId: "c-cakes", art: "cake", hue: 355, special: false,
      description: "Velvety cocoa sponge with cream cheese frosting.",
      price: nu(1200), variants: [{ id: "v-rv1", name: "1 lb", price: nu(1200) }, { id: "v-rv2", name: "2 lb", price: nu(2300) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.25 }, { ingredientId: "i-eggs", qty: 3 }, { ingredientId: "i-butter", qty: 0.15 }],
      available: false, archived: false },
    { id: "p-cupcake", name: "Vanilla Cupcakes", categoryId: "c-cakes", art: "cupcake", hue: 300, special: false,
      description: "Soft vanilla cupcakes with buttercream swirl.",
      price: nu(480), variants: [{ id: "v-cc6", name: "Box of 6", price: nu(480) }, { id: "v-cc12", name: "Box of 12", price: nu(900) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.2 }, { ingredientId: "i-eggs", qty: 3 }, { ingredientId: "i-butter", qty: 0.15 }, { ingredientId: "i-sugar", qty: 0.2 }],
      available: true, archived: false },
    { id: "p-eclair", name: "Chocolate Éclair", categoryId: "c-pastries", art: "pastry", hue: 25, special: false,
      description: "Choux pastry filled with vanilla custard and dipped in chocolate.",
      price: nu(60), variants: [], recipe: [{ ingredientId: "i-flour", qty: 0.03 }, { ingredientId: "i-eggs", qty: 1 }, { ingredientId: "i-choc", qty: 0.02 }],
      available: true, archived: false },
    { id: "p-pineapple", name: "Pineapple Pastry", categoryId: "c-pastries", art: "pastry", hue: 48, special: true,
      description: "Light sponge with pineapple and fresh cream.",
      price: nu(55), variants: [], recipe: [{ ingredientId: "i-flour", qty: 0.03 }, { ingredientId: "i-cream", qty: 0.03 }, { ingredientId: "i-pineapple", qty: 0.1 }],
      available: true, archived: false },
    { id: "p-croissant", name: "Butter Croissant", categoryId: "c-pastries", art: "pastry", hue: 35, special: false,
      description: "Flaky, buttery and baked every morning.",
      price: nu(80), variants: [], recipe: [{ ingredientId: "i-flour", qty: 0.06 }, { ingredientId: "i-butter", qty: 0.03 }],
      available: true, archived: false },
    { id: "p-milkbread", name: "Milk Bread Loaf", categoryId: "c-bread", art: "bread", hue: 38, special: false,
      description: "Soft, slightly sweet sandwich loaf.",
      price: nu(65), variants: [], recipe: [{ ingredientId: "i-flour", qty: 0.4 }, { ingredientId: "i-milk", qty: 0.2 }, { ingredientId: "i-yeast", qty: 0.01 }],
      available: true, archived: false },
    { id: "p-wwbread", name: "Whole Wheat Loaf", categoryId: "c-bread", art: "bread", hue: 28, special: false,
      description: "Hearty loaf made with whole wheat flour.",
      price: nu(80), variants: [], recipe: [{ ingredientId: "i-wwflour", qty: 0.45 }, { ingredientId: "i-yeast", qty: 0.01 }],
      available: true, archived: false },
    { id: "p-buns", name: "Sweet Buns (6 pcs)", categoryId: "c-bread", art: "bread", hue: 45, special: false,
      description: "Soft buns, perfect with suja.",
      price: nu(90), variants: [], recipe: [{ ingredientId: "i-flour", qty: 0.3 }, { ingredientId: "i-sugar", qty: 0.05 }, { ingredientId: "i-yeast", qty: 0.01 }],
      available: true, archived: false },
    { id: "p-butter-cookie", name: "Butter Cookies", categoryId: "c-cookies", art: "cookie", hue: 42, special: false,
      description: "Classic melt-in-the-mouth butter cookies.",
      price: nu(150), variants: [{ id: "v-bc250", name: "250 g", price: nu(150) }, { id: "v-bc500", name: "500 g", price: nu(280) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.12 }, { ingredientId: "i-butter", qty: 0.08 }, { ingredientId: "i-sugar", qty: 0.05 }],
      available: true, archived: false },
    { id: "p-chocochip", name: "Choco Chip Cookies", categoryId: "c-cookies", art: "cookie", hue: 22, special: false,
      description: "Crunchy outside, chewy inside, loaded with chocolate.",
      price: nu(180), variants: [{ id: "v-cc250", name: "250 g", price: nu(180) }, { id: "v-cc500", name: "500 g", price: nu(340) }],
      recipe: [{ ingredientId: "i-flour", qty: 0.12 }, { ingredientId: "i-butter", qty: 0.07 }, { ingredientId: "i-choc", qty: 0.05 }],
      available: true, archived: false },
  ];

  const names = [
    "Tashi Dema", "Kinley Wangchuk", "Deki Yangzom", "Jigme Norbu", "Sangay Lhamo", "Phuntsho Wangdi", "Yeshi Choden",
    "Ngawang Tobgay", "Choki Wangmo", "Dorji Penjor", "Namgay Zam", "Tandin Bidha", "Kezang Dorji", "Lhaki Dolma",
    "Rinzin Om", "Pelden Drukpa", "Thinley Norbu", "Dawa Pelzom",
  ];
  const customers: Customer[] = names.map((name, i) => ({
    id: `cu-${i + 1}`,
    name,
    phone: `+975${i % 2 ? "77" : "17"}${String(410000 + i * 7919).slice(0, 6)}`,
    notes: i === 0 ? "Regular — orders birthday cakes for her office every month." : i === 3 ? "Prefers less sugar." : "",
    preferences: i === 0 ? "Chocolate, eggless" : i === 5 ? "Fresh fruit cakes" : "",
    createdAt: at(now, -90 + i * 3, "10:00"),
  }));

  const orders: Order[] = [];
  const payments: Payment[] = [];
  const tasks: Task[] = [];
  let counter = 0;
  const nextNo = () => `DS-${String(++counter).padStart(5, "0")}`;

  const statusFlow: OrderStatus[] = ["pending", "confirmed", "preparing", "ready", "completed"];
  function historyUpTo(status: OrderStatus, createdAt: string, requiredAt: string, by: string) {
    const h: Order["history"] = [{ status: "pending", at: createdAt, by: null }];
    if (status === "cancelled" || status === "rejected") {
      h.push({ status, at: new Date(new Date(createdAt).getTime() + 3_600_000).toISOString(), by });
      return h;
    }
    const idx = statusFlow.indexOf(status);
    const start = new Date(createdAt).getTime();
    const end = Math.max(new Date(requiredAt).getTime(), start + 4 * 3_600_000);
    for (let s = 1; s <= idx; s++) {
      h.push({ status: statusFlow[s], at: new Date(start + ((end - start) * s) / (idx + 0.5)).toISOString(), by });
    }
    return h;
  }

  function mkOrder(o: {
    days: number;
    time: string;
    status: OrderStatus;
    customer: Customer;
    items: OrderItem[];
    fulfilment?: "pickup" | "delivery";
    instructions?: string;
    cake?: CakeRequest;
    pay?: "none" | "submitted" | "deposit" | "paid" | "cash";
    leadDays?: number;
    assign?: string;
  }) {
    const requiredAt = at(now, o.days, o.time);
    const createdAt = new Date(new Date(requiredAt).getTime() - (o.leadDays ?? 1) * DAY - 3 * 3_600_000).toISOString();
    const subtotal = o.items.reduce((s, it) => s + it.unitPrice * it.qty, 0);
    const delivery = o.fulfilment === "delivery";
    const deliveryFee = delivery ? nu(100) : 0;
    const by = pick(["s-karma", "s-tshering", "s-pema"]);
    const order: Order = {
      id: `o-${counter + 1}`,
      orderNo: nextNo(),
      type: o.cake ? "custom_cake" : "standard",
      customerId: o.customer.id,
      customerName: o.customer.name,
      phone: o.customer.phone,
      fulfilment: o.fulfilment ?? "pickup",
      address: delivery ? pick(["Changzamtog, near the school", "Motithang, House 12", "Babesa, opposite the petrol pump", "Olakha, Block 3"]) : undefined,
      requiredAt,
      createdAt,
      status: o.status,
      items: o.items,
      deliveryFee,
      discount: 0,
      total: subtotal + deliveryFee,
      assignedTo: o.assign ?? (o.status !== "pending" ? pick(bakers) : undefined),
      instructions: o.instructions,
      history: historyUpTo(o.status, createdAt, requiredAt, by),
      cake: o.cake,
      branchId: "br-main",
      stockDeducted: o.status === "completed",
    };
    orders.push(order);

    const pay = o.pay ?? (o.status === "completed" ? (r() < 0.5 ? "cash" : "paid") : "none");
    const pid = () => `pay-${payments.length + 1}`;
    if (pay === "paid" || pay === "submitted") {
      payments.push({
        id: pid(), orderId: order.id, kind: "payment", method: "qr_transfer", amount: order.total,
        ref: `JR${Math.floor(10_000_000 + r() * 89_999_999)}`, screenshot: "sample", byCustomer: true,
        createdAt: new Date(new Date(createdAt).getTime() + 600_000).toISOString(),
        status: pay === "paid" ? "verified" : "submitted",
        verifiedBy: pay === "paid" ? by : undefined,
        verifiedAt: pay === "paid" ? new Date(new Date(createdAt).getTime() + 3_600_000).toISOString() : undefined,
      });
    } else if (pay === "deposit") {
      const dep = o.cake?.deposit ?? Math.round(order.total / 2);
      payments.push({
        id: pid(), orderId: order.id, kind: "payment", method: "qr_transfer", amount: dep,
        ref: `JR${Math.floor(10_000_000 + r() * 89_999_999)}`, screenshot: "sample", byCustomer: true,
        createdAt: new Date(new Date(createdAt).getTime() + 7_200_000).toISOString(), status: "verified", verifiedBy: by,
        verifiedAt: new Date(new Date(createdAt).getTime() + 9_000_000).toISOString(),
      });
    } else if (pay === "cash") {
      payments.push({
        id: pid(), orderId: order.id, kind: "payment", method: "cash", amount: order.total, byCustomer: false,
        createdAt: requiredAt, status: "verified", verifiedBy: by, verifiedAt: requiredAt,
      });
    }

    if (["confirmed", "preparing", "ready"].includes(o.status) || (o.status === "completed" && o.days > -21)) {
      tasks.push({
        id: `t-${tasks.length + 1}`,
        title: o.cake ? `Custom cake: ${o.cake.theme || o.cake.flavour} (${order.orderNo})` : `Prepare ${order.orderNo}: ${o.items.map((i) => `${i.qty}× ${i.name}${i.variant ? ` ${i.variant}` : ""}`).join(", ")}`,
        notes: o.cake ? `${o.cake.size}, ${o.cake.tiers} tier(s), ${o.cake.flavour}. Message: "${o.cake.message}". ${o.cake.eggless ? "EGGLESS." : ""}` : (o.instructions ?? ""),
        orderId: order.id,
        assignedTo: order.assignedTo,
        dueAt: new Date(new Date(requiredAt).getTime() - 3_600_000).toISOString(),
        priority: o.cake ? "high" : "normal",
        status: o.status === "completed" || o.status === "ready" ? "completed" : o.status === "preparing" ? "in_progress" : "pending",
        source: "order",
        createdAt: order.history[1]?.at ?? createdAt,
        completedAt:
          o.status === "completed" || o.status === "ready"
            ? new Date(new Date(requiredAt).getTime() - (r() < 0.85 ? 90 : 20) * 60_000).toISOString()
            : undefined,
      });
    }
    return order;
  }

  const item = (pid: string, qty: number, variantIdx?: number): OrderItem => {
    const p = products.find((x) => x.id === pid)!;
    const v = variantIdx !== undefined ? p.variants[variantIdx] : undefined;
    return { productId: p.id, name: p.name, variant: v?.name, unitPrice: v?.price ?? p.price, qty };
  };

  // ---- 60 days of history ----
  const popular: [string, number?][] = [["p-bf", 0], ["p-truffle", 0], ["p-bf", 1], ["p-eclair"], ["p-croissant"], ["p-milkbread"], ["p-butter-cookie", 0], ["p-chocochip", 0], ["p-pineapple"], ["p-fruit", 0], ["p-cupcake", 0], ["p-truffle", 1], ["p-buns"], ["p-wwbread"]];
  for (let d = -60; d <= -1; d++) {
    const n = 2 + Math.floor(r() * 4) + (new Date(now.getTime() + d * DAY).getUTCDay() === 6 ? 3 : 0);
    for (let k = 0; k < n; k++) {
      const lines = 1 + Math.floor(r() * 2);
      const items: OrderItem[] = [];
      for (let l = 0; l < lines; l++) {
        const [pid, vi] = pick(popular);
        const qty = pid.startsWith("p-e") || pid.startsWith("p-c") || pid.startsWith("p-p") ? 2 + Math.floor(r() * 6) : 1;
        items.push(item(pid, qty, vi));
      }
      const roll = r();
      mkOrder({
        days: d,
        time: pick(["10:00", "11:30", "13:00", "15:30", "17:00", "18:30"]),
        status: roll < 0.06 ? "cancelled" : roll < 0.08 ? "rejected" : "completed",
        customer: pick(customers),
        items,
        fulfilment: r() < 0.25 ? "delivery" : "pickup",
      });
    }
    if (d % 4 === 0) {
      const [cakeType, flavour, size, price, theme, message] = pick<[string, string, string, number, string, string]>([
        ["Fresh cream", "Chocolate", "2 lb", 1600, "Football theme", "Happy Birthday Ugyen!"],
        ["Fondant", "Vanilla", "3 kg", 3200, "Pink castle", "Happy 6th Birthday Sonam"],
        ["Photo cake", "Black forest", "2 lb", 1500, "Family photo", "Happy Anniversary"],
        ["Fresh cream", "Butterscotch", "1 kg", 1800, "Office farewell", "Best wishes, Dawa la"],
      ]);
      mkOrder({
        days: d,
        time: pick(["11:00", "15:00", "17:00"]),
        status: "completed",
        customer: pick(customers),
        items: [{ productId: null, name: `Custom cake: ${theme}`, unitPrice: nu(price), qty: 1 }],
        cake: { cakeType, flavour, size, tiers: 1, theme, message, eggless: r() < 0.3, special: "", refImages: [`sample:${Math.floor(r() * 360)}`], quoteAmount: nu(price), deposit: nu(price / 2), quoteNotes: "", quoteStatus: "accepted", quotedAt: at(now, d - 3, "12:00") },
        leadDays: 4,
        pay: "paid",
      });
    }
  }

  // ---- today and upcoming: the interesting part of the demo ----
  const c = (i: number) => customers[i];
  mkOrder({ days: 0, time: "11:00", status: "completed", customer: c(4), items: [item("p-croissant", 6), item("p-eclair", 4)], pay: "cash" });
  mkOrder({ days: 0, time: "13:30", status: "ready", customer: c(2), items: [item("p-truffle", 1, 0)], instructions: "Write 'Happy Birthday Aum Deki' on top.", pay: "paid", assign: "s-sonam" });
  mkOrder({ days: 0, time: "16:00", status: "preparing", customer: c(6), items: [item("p-bf", 1, 1), item("p-pineapple", 6)], fulfilment: "delivery", pay: "paid", assign: "s-dechen" });
  mkOrder({ days: 0, time: "17:30", status: "confirmed", customer: c(9), items: [item("p-cupcake", 1, 1)], pay: "submitted", assign: "s-sonam" });
  mkOrder({ days: 0, time: "18:00", status: "pending", customer: c(11), items: [item("p-milkbread", 2), item("p-buns", 1)], pay: "submitted" });
  mkOrder({ days: 0, time: "19:00", status: "pending", customer: c(13), items: [item("p-fruit", 1, 0)], fulfilment: "delivery", instructions: "Please call before delivery." });
  mkOrder({
    days: 1, time: "10:30", status: "confirmed", customer: c(0), leadDays: 4, pay: "deposit", assign: "s-sonam",
    items: [{ productId: null, name: "Custom cake: Office anniversary", unitPrice: nu(3800), qty: 1 }],
    cake: { cakeType: "Fondant", flavour: "Chocolate truffle", size: "3 kg", tiers: 2, theme: "Company logo with blue and gold", message: "Happy 10th Anniversary, Druk Holdings", eggless: true, special: "Logo printed on edible sheet", refImages: ["sample:210", "sample:45"], quoteAmount: nu(3800), deposit: nu(1900), quoteNotes: "Includes edible logo print.", quoteStatus: "accepted", quotedAt: at(now, -3, "14:00") },
  });
  mkOrder({ days: 1, time: "12:00", status: "confirmed", customer: c(5), items: [item("p-fruit", 1, 1)], pay: "paid", assign: "s-dechen" });
  mkOrder({ days: 1, time: "16:30", status: "pending", customer: c(14), items: [item("p-bf", 1, 2)], fulfilment: "delivery", pay: "submitted" });
  mkOrder({
    days: 3, time: "15:00", status: "pending", customer: c(7), leadDays: 5,
    items: [{ productId: null, name: "Custom cake (awaiting quote)", unitPrice: 0, qty: 1 }],
    cake: { cakeType: "Fresh cream", flavour: "Vanilla with strawberry", size: "2 lb", tiers: 1, theme: "Unicorn, pastel pink and purple", message: "Happy 5th Birthday Yangchen!", eggless: false, special: "Not too sweet please", refImages: ["sample:300"], quoteStatus: "requested" },
  });
  mkOrder({
    days: 4, time: "11:00", status: "pending", customer: c(10), leadDays: 6,
    items: [{ productId: null, name: "Custom cake: Wedding", unitPrice: nu(9500), qty: 1 }],
    cake: { cakeType: "Fondant", flavour: "Red velvet & vanilla", size: "6 kg", tiers: 3, theme: "White and gold, fresh flowers", message: "Tandin & Kezang", eggless: false, special: "Delivery to Hotel Druk, set up by 10am", refImages: ["sample:40", "sample:330", "sample:15"], quoteAmount: nu(9500), deposit: nu(5000), quoteNotes: "Price includes delivery and setup at venue.", quoteStatus: "quoted", quotedAt: at(now, -1, "16:00") },
  });
  mkOrder({
    days: 2, time: "17:00", status: "pending", customer: c(15), leadDays: 3,
    items: [{ productId: null, name: "Custom cake (awaiting quote)", unitPrice: 0, qty: 1 }],
    cake: { cakeType: "Photo cake", flavour: "Butterscotch", size: "2 lb", tiers: 1, theme: "Photo of grandparents", message: "Happy 60th, Apa", eggless: true, special: "", refImages: ["sample:180"], quoteStatus: "requested" },
  });
  mkOrder({ days: 2, time: "10:00", status: "confirmed", customer: c(3), items: [item("p-wwbread", 4), item("p-butter-cookie", 2, 1)], pay: "deposit", assign: "s-dechen" });
  mkOrder({ days: 5, time: "14:00", status: "confirmed", customer: c(12), items: [item("p-truffle", 1, 1)], fulfilment: "delivery", pay: "paid", assign: "s-sonam" });
  mkOrder({ days: 6, time: "11:30", status: "pending", customer: c(16), items: [item("p-cupcake", 2, 1)], instructions: "School event, 24 cupcakes in two boxes." });

  // Manual tasks
  const manual: Omit<Task, "id">[] = [
    { title: "Deep-clean the oven", notes: "Remove trays, scrub racks.", assignedTo: "s-dechen", dueAt: at(now, 0, "20:00"), priority: "normal", status: "pending", source: "manual", createdAt: at(now, -1, "09:00") },
    { title: "Prepare morning bread batch", notes: "40 milk loaves, 20 whole wheat.", assignedTo: "s-sonam", dueAt: at(now, 1, "06:00"), priority: "high", status: "pending", source: "manual", createdAt: at(now, 0, "08:00") },
    { title: "Order cream and butter", notes: "Call Druk Dairy before 3 pm.", assignedTo: "s-tshering", dueAt: at(now, -1, "15:00"), priority: "urgent", status: "pending", source: "manual", createdAt: at(now, -2, "09:00") },
    { title: "Update festival menu board", notes: "Add Losar specials.", assignedTo: "s-karma", dueAt: at(now, 2, "12:00"), priority: "low", status: "in_progress", source: "manual", createdAt: at(now, -1, "11:00") },
  ];
  manual.forEach((t) => tasks.push({ ...t, id: `t-${tasks.length + 1}` }));

  // Stock movements
  const stockMoves: StockMove[] = [];
  ingredients.forEach((ing, i) => {
    stockMoves.push({ id: `sm-${stockMoves.length + 1}`, ingredientId: ing.id, type: "purchase", qty: Math.round(ing.lowAt * 3), at: at(now, -20 + (i % 5), "09:00"), note: "Weekly purchase", cost: Math.round(ing.lowAt * 3 * ing.costPerUnit) });
    stockMoves.push({ id: `sm-${stockMoves.length + 1}`, ingredientId: ing.id, type: "usage", qty: -Math.round(ing.lowAt * 1.5 * 10) / 10, at: at(now, -3, "18:00"), note: "Production (completed orders)" });
  });
  stockMoves.push({ id: `sm-${stockMoves.length + 1}`, ingredientId: "i-cream", type: "waste", qty: -1, at: at(now, -2, "19:00"), note: "Expired" });

  // ---- platform ----
  const dz = ["Thimphu", "Paro", "Punakha", "Chhukha", "Bumthang", "Sarpang", "Trashigang", "Mongar", "Wangdue Phodrang", "Samtse", "Haa", "Tsirang"];
  const bakeryNames = ["Druk Sweets", "Paro Pastry House", "Punakha Bake Studio", "Phuentsholing Cake World", "Bumthang Honey Bakery", "Gelephu Golden Crust", "Trashigang Treats", "Mongar Morning Bakes", "Wangdi Oven Fresh", "Samtse Sugar & Spice", "Haa Valley Breads", "Tsirang Cupcake Corner", "Thimphu Cake Lab", "Norzin Patisserie"];
  const statuses: PlatformBakeryStatus[] = ["active", "active", "active", "active", "active", "pending", "active", "suspended", "active", "pending", "active", "active", "active", "deactivated"];
  type PlatformBakeryStatus = DemoState["platform"]["bakeries"][number]["status"];
  const bakeries = bakeryNames.map((name, i) => ({
    id: `pb-${i + 1}`,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    dzongkhag: i === 0 || i >= 12 ? "Thimphu" : dz[i],
    owner: ["Pema Choden", "Tashi Lhamo", "Kinzang Wangmo", "Rajesh Gurung", "Ugyen Dorji", "Mon Maya Rai", "Sonam Tobgay", "Karma Lhamo", "Nima Tshering", "Bishnu Sharma", "Dorji Wangchuk", "Chimi Dema", "Leki Choden", "Sherab Gyeltshen"][i],
    phone: `+97517${String(100000 + i * 13579).slice(0, 6)}`,
    status: statuses[i],
    planId: i % 3 === 0 ? "plan-pro" : i % 3 === 1 ? "plan-standard" : "plan-basic",
    expiresAt: at(now, statuses[i] === "suspended" ? -6 : [3, 12, 25, 41, 60, 88][i % 6], "23:59"),
    joinedAt: at(now, -200 + i * 13, "10:00"),
    orders30d: statuses[i] === "active" ? 40 + Math.floor(r() * 260) : 0,
    revenue30d: statuses[i] === "active" ? nu(20000 + Math.floor(r() * 180000)) : 0,
    staff: 2 + Math.floor(r() * 8),
  }));

  return {
    version: DEMO_VERSION,
    settings: {
      name: "Druk Sweets",
      slug: "druk-sweets",
      tagline: "Fresh cakes and breads, baked every morning in Thimphu",
      about: "A family bakery on Norzin Lam since 2015. We bake fresh every morning and make custom cakes for birthdays, weddings and office celebrations.",
      phone: "+97517000002",
      whatsapp: "+97517000002",
      email: "hello@druksweets.bt",
      address: "Norzin Lam, near Clock Tower Square, Thimphu",
      dzongkhag: "Thimphu",
      hours: {
        mon: { open: "08:00", close: "20:00", closed: false },
        tue: { open: "08:00", close: "20:00", closed: false },
        wed: { open: "08:00", close: "20:00", closed: false },
        thu: { open: "08:00", close: "20:00", closed: false },
        fri: { open: "08:00", close: "20:00", closed: false },
        sat: { open: "08:00", close: "21:00", closed: false },
        sun: { open: "10:00", close: "18:00", closed: false },
      },
      pickup: true,
      delivery: true,
      deliveryFee: nu(100),
      deliveryArea: "Within Thimphu Thromde",
      minLeadHours: 2,
      cakeLeadDays: 2,
      acceptsCustomCakes: true,
      brandColor: "#a1520f",
    },
    branches: [
      { id: "br-main", name: "Norzin Lam (Main)", address: "Norzin Lam, Thimphu" },
      { id: "br-babesa", name: "Babesa", address: "Babesa Highway, Thimphu" },
    ],
    categories: [
      { id: "c-cakes", name: "Cakes", art: "cake" },
      { id: "c-pastries", name: "Pastries", art: "pastry" },
      { id: "c-bread", name: "Bread", art: "bread" },
      { id: "c-cookies", name: "Cookies", art: "cookie" },
    ],
    products,
    staff,
    customers,
    orders,
    payments,
    tasks,
    suppliers: [
      { id: "sup-fcb", name: "FCB Thimphu Depot", phone: "+97502322110", supplies: "Flour, sugar, yeast" },
      { id: "sup-druk", name: "Druk Dairy & Bakery Supplies", phone: "+97517345678", supplies: "Butter, cream, chocolate, fondant" },
      { id: "sup-paro", name: "Paro Farmers' Co-op", phone: "+97577889900", supplies: "Eggs, milk, fresh fruit" },
    ],
    ingredients,
    stockMoves,
    qrCodes: [
      { id: "qr-bob", label: "Bank of Bhutan (mBoB)", accountName: "Druk Sweets", accountNo: "200 123 456", active: true },
      { id: "qr-bnb", label: "Bhutan National Bank (mPAY)", accountName: "Pema Choden", accountNo: "011 004 5678", active: true },
    ],
    notifications: [
      { id: "n-1", kind: "cake", title: "New custom cake request", body: "Ngawang Tobgay — Unicorn cake for 5th birthday", href: "/demo/app/custom-cakes", at: at(now, 0, "09:12"), read: false },
      { id: "n-2", kind: "payment", title: "Payment submitted", body: "JR number entered for an order due today", href: "/demo/app/payments", at: at(now, 0, "10:05"), read: false },
      { id: "n-3", kind: "stock", title: "Low stock: Whipping cream", body: "3 L left (alert at 6 L)", href: "/demo/app/inventory", at: at(now, 0, "07:00"), read: false },
      { id: "n-4", kind: "task", title: "Task overdue", body: "Order cream and butter", href: "/demo/app/tasks", at: at(now, -1, "15:00"), read: true },
    ],
    counter,
    viewAs: "s-pema",
    cart: [],
    myOrders: [],
    platform: {
      bakeries,
      plans: [
        { id: "plan-basic", name: "Basic", priceMonthly: nu(1500), branches: 1, staff: 3, features: ["Online ordering page", "Custom cake requests", "QR payments", "Tasks"] },
        { id: "plan-standard", name: "Standard", priceMonthly: nu(3000), branches: 2, staff: 10, features: ["Everything in Basic", "Inventory & recipes", "Calendar", "Customer CRM", "SMS notifications"] },
        { id: "plan-pro", name: "Pro", priceMonthly: nu(5500), branches: 5, staff: 30, features: ["Everything in Standard", "Multiple branches", "Advanced reports", "Priority support"] },
      ],
      invoices: bakeries.flatMap((b, i) =>
        b.status === "deactivated" ? [] : [0, 1, 2].map((m) => ({
          id: `inv-${i + 1}-${m}`,
          bakeryId: b.id,
          planId: b.planId,
          amount: b.planId === "plan-pro" ? nu(5500) : b.planId === "plan-standard" ? nu(3000) : nu(1500),
          months: 1,
          status: (m === 0 && b.status === "suspended" ? "overdue" : m === 0 && i % 4 === 1 ? "due" : "paid") as "paid" | "due" | "overdue",
          ref: m === 0 && (b.status === "suspended" || i % 4 === 1) ? undefined : `JR${70000000 + i * 1000 + m}`,
          issuedAt: at(now, -m * 30 - (i % 7), "09:00"),
          paidAt: m === 0 && (b.status === "suspended" || i % 4 === 1) ? undefined : at(now, -m * 30 - (i % 7) + 2, "12:00"),
        })),
      ),
      tickets: [
        { id: "tk-1", bakeryId: "pb-4", subject: "How do I add a second QR code?", body: "We have accounts with BoB and BNB. Can customers choose?", status: "open", priority: "normal", createdAt: at(now, 0, "09:40"), replies: [] },
        { id: "tk-2", bakeryId: "pb-8", subject: "Account suspended", body: "We paid the subscription yesterday via mBoB, JR 81234567. Please reactivate.", status: "in_progress", priority: "high", createdAt: at(now, -1, "14:20"), replies: [{ by: "Support", at: at(now, -1, "15:00"), body: "Thank you, we're verifying the payment with the bank." }] },
        { id: "tk-3", bakeryId: "pb-2", subject: "Change bakery logo", body: "The logo looks blurry on phones.", status: "resolved", priority: "low", createdAt: at(now, -5, "11:00"), replies: [{ by: "Support", at: at(now, -5, "12:00"), body: "Please upload a square PNG of at least 512×512 px." }] },
        { id: "tk-4", bakeryId: "pb-6", subject: "Staff can't log in", body: "Our new cashier gets 'password incorrect'.", status: "open", priority: "high", createdAt: at(now, 0, "08:15"), replies: [] },
      ],
    },
  };
}
