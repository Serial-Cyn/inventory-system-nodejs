"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Line } from "react-chartjs-2";
import { Chart, registerables } from "chart.js";
Chart.register(...registerables);

type Item = {
  _id?: string;
  sku: string;
  name: string;
  description?: string;
  quantity: number;
  location: string;
  reorder_point: number;
  cost_per_unit?: number;
};

type Transaction = {
  _id?: string;
  date: string;
  type: string;
  item?: Item | null;
  quantity: number;
  cost_per_unit?: number;
};

type Analytics = {
  totalSales?: number;
  totalExpenses?: number;
  salesByMonth?: Record<string, { sales?: number }>;
};

type NewItem = Omit<Item, "_id">;

function simpleForecast(monthlySales: { [month: string]: number }) {
  const keys = Object.keys(monthlySales).sort();
  if (keys.length < 2)
    return { months: keys, values: keys.map((k) => monthlySales[k]) };
  const xs = keys.map((k, i) => i + 1);
  const ys = keys.map((k) => monthlySales[k]);
  const n = xs.length;
  const sumX = xs.reduce((a, b) => a + b, 0);
  const sumY = ys.reduce((a, b) => a + b, 0);
  const sumXY = xs.reduce((s, x, i) => s + x * ys[i], 0);
  const sumXX = xs.reduce((s, x) => s + x * x, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  const forecast = [];
  for (let k = 1; k <= 3; k++) {
    const x = n + k;
    forecast.push(Math.max(0, Math.round(intercept + slope * x)));
  }
  return {
    months: keys.concat(["f+1", "f+2", "f+3"]),
    values: keys.map((k) => monthlySales[k]).concat(forecast),
  };
}

// generate SKU like ProductName-### using existing items to pick next batch number
function generateSKUForName(items: Item[], name: string) {
  const base = name.replace(/\s+/g, "").replace(/[^A-Za-z0-9]/g, "");
  const matches = items
    .map((it) => it.sku)
    .filter((s) => s && s.toLowerCase().startsWith(base.toLowerCase() + "-"));
  const nums = matches
    .map((s) => {
      const m = s.split("-").pop();
      const n = Number(m);
      return Number.isFinite(n) ? n : 0;
    })
    .filter(Boolean);
  const next = nums.length ? Math.max(...nums) + 1 : 1;
  return `${base}-${String(next).padStart(3, "0")}`;
}

// Helper component: ReduceStockForm
function ReduceStockForm({
  items,
  onComplete,
}: {
  items: Item[];
  onComplete?: (res?: any) => void;
}) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState<number>(1);
  const [location, setLocation] = useState<string>("Kitchen");
  const [batchCost, setBatchCost] = useState<number | null>(null);
  const [msg, setMsg] = useState<string>("");

  // removed in-component SKU generator - use top-level generateSKUForName

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (!name || quantity <= 0)
      return setMsg("Provide name and a positive quantity");

    // enforce selection from existing products (no duplicates)
    const existingNames = Array.from(
      new Set(items.map((it) => it.name.toLowerCase()))
    );
    if (!existingNames.includes(name.toLowerCase())) {
      return setMsg("Please select an existing product from the list.");
    }

    // find existing item by name (case-insensitive)
    const existing = items.find(
      (it) => it.name.toLowerCase() === name.toLowerCase()
    );

    try {
      let itemToUse: Item | null = null;
      // find batches for this product by matching SKU base
      const base = name.replace(/\s+/g, "").replace(/[^A-Za-z0-9]/g, "");
      const batches = items
        .filter(
          (it) =>
            it.sku && it.sku.toLowerCase().startsWith(base.toLowerCase() + "-")
        )
        .map((it) => ({
          item: it,
          num: Number(it.sku.split("-").pop() || 0),
        }))
        .filter((b) => Number.isFinite(b.num))
        .sort((a, b) => a.num - b.num);

      if (batches.length === 0) {
        setMsg("No existing batch found for this product to reduce.");
        return;
      }

      // pick earliest batch (lowest numeric suffix)
      const chosen = batches[0].item;
      // update shown batch cost
      setBatchCost(chosen.cost_per_unit || 0);
      if (!chosen || (chosen.quantity || 0) <= 0) {
        setMsg("Selected product has no stock to reduce.");
        return;
      }
      if (quantity > chosen.quantity) {
        setMsg(
          `Insufficient stock in selected batch (available: ${chosen.quantity}).`
        );
        return;
      }
      const newQty = Math.max(0, chosen.quantity - quantity);
      try {
        await fetch(`http://localhost:4000/api/items/${chosen._id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity: newQty }),
        });
      } catch (err) {
      }
      itemToUse = { ...chosen, quantity: newQty };

      // create transaction using the batch's stored cost_per_unit
      const transaction: Transaction = {
        date: new Date().toISOString(),
        type: "reduce",
        item: itemToUse,
        quantity,
        cost_per_unit: chosen.cost_per_unit || 0,
      };
      try {
        await fetch("http://localhost:4000/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(transaction),
        });
      } catch (err) {
        // ignore
      }

  setName("");
  setQuantity(1);
      if (onComplete) onComplete(transaction);
      setMsg("Reduced stock successfully (UI updated). Refreshing...");
    } catch (err) {
      setMsg("Error reducing stock");
    }
  }

  // update batchCost when name changes so UI shows selected batch cost
  // find earliest batch matching current name
  useEffect(() => {
    if (!name) return setBatchCost(null);
    const base = name.replace(/\s+/g, "").replace(/[^A-Za-z0-9]/g, "");
    const batches = items
      .filter((it) => it.sku && it.sku.toLowerCase().startsWith(base.toLowerCase() + "-"))
      .map((it) => ({ it, num: Number(it.sku.split("-").pop() || 0) }))
      .filter((b) => Number.isFinite(b.num))
      .sort((a, b) => a.num - b.num);
    if (batches.length === 0) return setBatchCost(null);
    setBatchCost(batches[0].it.cost_per_unit || 0);
  }, [name, items]);

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <label className="block text-sm">Product name</label>
      <input
        className="w-full border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
        list="product-names"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Select existing product"
        aria-label="Product name (choose existing)"
      />
      <datalist id="product-names">
        {Array.from(new Set(items.map((it) => it.name))).map((n) => (
          <option value={n} key={n} />
        ))}
      </datalist>

      <label className="block text-sm">Quantity to reduce</label>
      <input
        className="w-full border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
        type="number"
        min={1}
        value={quantity}
        onChange={(e) => setQuantity(Number(e.target.value))}
      />

      {/* show selected batch cost read-only for confirmation */}
      <label className="block text-sm">Batch cost per unit</label>
      <input
        className="w-full border rounded px-2 py-1 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
        type="number"
        value={batchCost ?? ""}
        readOnly
        aria-readonly
      />

      <label className="block text-sm">Location</label>
      <input
        className="w-full border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
      />

      <div className="flex gap-2">
        <button
          className="ml-auto bg-sky-700 text-white px-3 py-1 rounded"
          type="submit"
        >
          Apply
        </button>
      </div>
      {msg ? <div className="text-sm text-slate-700">{msg}</div> : null}
    </form>
  );
}

// Helper component: RecordSaleForm
function RecordSaleForm({ items, onRecord }: { items: Item[]; onRecord: (sale: Transaction) => void }) {
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState<number>(1);
  const [cost, setCost] = useState<number>(0);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    // if SKU matches an item, prefill name and cost
    const it = items.find((i) => i.sku === sku);
    if (it) {
      setName(it.name);
      if (it.cost_per_unit) setCost(it.cost_per_unit);
    }
  }, [sku, items]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (!name || quantity <= 0)
      return setMsg("Provide name and positive quantity");

    // find item
    let item =
      items.find(
        (i) => i.name.toLowerCase() === name.toLowerCase() || i.sku === sku
      ) || null;

    // disallow sales for non-existent products or zero stock
    if (!item) {
      setMsg("Please select an existing product to record a sale.");
      return;
    }
    if (!item.quantity || item.quantity <= 0) {
      setMsg("Selected product has no stock to sell.");
      return;
    }
    if (quantity > item.quantity) {
      setMsg(`Insufficient stock (available: ${item.quantity}).`);
      return;
    }

    const sale: Transaction = {
      date: new Date().toISOString(),
      type: "sale",
      item,
      quantity,
      cost_per_unit: cost,
    };
    // optimistic UI
    onRecord(sale);
    setName("");
    setSku("");
    setQuantity(1);
    setCost(0);
    setMsg("Recorded sale");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <label className="block text-sm">Product name</label>
      <input
        className="w-full border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
        list="record-product-names"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Select or type product name"
        aria-label="Product name (choose existing)"
      />
      <datalist id="record-product-names">
        {items.map((it) => (
          <option value={it.name} key={it._id}>
            {it.name}
          </option>
        ))}
      </datalist>

      <label className="block text-sm">SKU (optional)</label>
      <input
        className="w-full border rounded px-2 py-1"
        value={sku}
        onChange={(e) => setSku(e.target.value)}
      />

      <label className="block text-sm">Quantity</label>
      <input
        className="w-full border rounded px-2 py-1"
        type="number"
        min={1}
        value={quantity}
        onChange={(e) => setQuantity(Number(e.target.value))}
      />

      <label className="block text-sm">Price per unit</label>
      <input
        className="w-full border rounded px-2 py-1"
        type="number"
        min={0}
        step="0.01"
        value={cost}
        onChange={(e) => setCost(Number(e.target.value))}
      />

      <div className="flex gap-2">
        <button
          className="ml-auto bg-sky-700 text-white px-3 py-1 rounded"
          type="submit"
        >
          Record Sale
        </button>
      </div>
      {msg ? <div className="text-sm text-slate-700">{msg}</div> : null}
    </form>
  );
}

// Helper component: ExpenseForm
function ExpenseForm({
  items,
  onRecorded,
}: {
  items: Item[];
  onRecorded?: () => void;
}) {
  const [itemRef, setItemRef] = useState(""); // name or sku
  const [quantity, setQuantity] = useState<number>(1);
  const [cost, setCost] = useState<number>(0);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (!itemRef || itemRef.trim() === "") return setMsg("Item is required");
    if (cost <= 0) return setMsg("Provide a positive cost amount");
    if (quantity <= 0) return setMsg("Provide a positive quantity");

    // try to resolve item by SKU or name
    let found = items.find(
      (i) => i.sku === itemRef || i.name.toLowerCase() === itemRef.toLowerCase()
    );
    let itemId = found ? found._id : undefined;

    // if not found, create a new item so purchases must reference an item
    if (!itemId) {
      const sku = generateSKUForName(items, itemRef || "item");
      const newItem: NewItem = {
        sku,
        name: itemRef,
        description: "",
        quantity: 0,
        location: "Kitchen",
        reorder_point: 100,
        cost_per_unit: cost,
      };
      try {
        const res = await fetch("http://localhost:4000/api/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newItem),
        });
        const created = await res.json();
        itemId = created._id;
        // refresh local items list will happen via onRecorded caller
      } catch (err) {
        // if create fails, stop
        return setMsg("Failed to create referenced item");
      }
    }

    const txBody: any = {
      itemId,
      type: "purchase",
      quantity,
      cost_per_unit: cost,
      date: new Date().toISOString(),
      note,
    };

    try {
      await fetch("http://localhost:4000/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(txBody),
      });
      setMsg("Expense recorded");
      setItemRef("");
      setQuantity(1);
      setCost(0);
      setNote("");
      if (onRecorded) onRecorded();
    } catch (err) {
      setMsg("Failed to record expense");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <label className="block text-sm">Item (name or SKU) *</label>
      <input
        className="w-full border rounded px-2 py-1"
        value={itemRef}
        onChange={(e) => setItemRef(e.target.value)}
        placeholder="Enter product name or SKU"
        required
      />

      <label className="block text-sm">Quantity *</label>
      <input
        className="w-full border rounded px-2 py-1"
        type="number"
        min={1}
        value={quantity}
        onChange={(e) => setQuantity(Number(e.target.value))}
        required
      />

      <label className="block text-sm">Cost per unit *</label>
      <input
        className="w-full border rounded px-2 py-1"
        type="number"
        min={0}
        step="0.01"
        value={cost}
        onChange={(e) => setCost(Number(e.target.value))}
        required
      />

      <label className="block text-sm">Note (optional)</label>
      <input
        className="w-full border rounded px-2 py-1"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <div className="flex gap-2">
        <button
          className="ml-auto bg-sky-700 text-white px-3 py-1 rounded"
          type="submit"
        >
          Record Expense
        </button>
      </div>
      {msg ? <div className="text-sm text-slate-700">{msg}</div> : null}
    </form>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [tx, setTx] = useState<Transaction[]>([]);
  const [low, setLow] = useState<Item[]>([]);
  const [analytics, setAnalytics] = useState<Analytics>({});
  const [accessDenied, setAccessDenied] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [newItem, setNewItem] = useState<NewItem>({
    sku: "",
    name: "",
    description: "",
    quantity: 0,
    location: "Kitchen",
    reorder_point: 100,
    cost_per_unit: 0,
  });

  useEffect(() => {
    // Security flow:
    // 1) Require that the login page set a sessionStorage flag "auth_via_login" when navigating here.
    //    If that flag is absent, treat as direct/unauthorized access and show ACCESS DENIED.
    // 2) If the flag exists, verify the server-side JWT by calling /auth/me. If invalid, redirect to /login.
    // 3) On success, clear the sessionStorage flag (so direct reloads without a fresh login are denied)
    async function init() {
      try {
        const passed = (() => {
          try {
            return sessionStorage.getItem("auth_via_login") === "1";
          } catch (e) {
            return false;
          }
        })();
        if (!passed) {
          setAccessDenied(true);
          setAuthChecking(false);
          return;
        }

        const r = await fetch("http://localhost:4000/auth/me", {
          credentials: "include",
        });
        if (!r.ok) {
          // server-side auth failed; redirect to login
          router.push("/login");
          return;
        }

        // authorized: clear the short-lived flag to avoid reuse
        try {
          sessionStorage.removeItem("auth_via_login");
        } catch (e) {
          // ignore
        }

        await loadAll();
        setAuthChecking(false);
      } catch (err) {
        router.push("/login");
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadAll() {
    const [rit, rtx, rlow, ran] = await Promise.all([
      fetch("http://localhost:4000/api/items").then((r) => r.json()),
      fetch("http://localhost:4000/api/transactions").then((r) => r.json()),
      fetch("http://localhost:4000/api/items/low/list").then((r) => r.json()),
      fetch("http://localhost:4000/api/transactions/analytics").then((r) =>
        r.json()
      ),
    ]);
    setItems(rit as Item[]);
    setTx(rtx as Transaction[]);
    setLow(rlow as Item[]);
    setAnalytics(ran as Analytics);
  }

  async function addItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // auto-generate SKU from name and existing items
    const sku = generateSKUForName(items, newItem.name || "item");
    // create the item record with zero quantity so the purchase transaction
    // is the single source of truth that increments stock (prevents double-counting)
    const initialQty = newItem.quantity || 0;
    const itemToPost = { ...newItem, sku, quantity: 0 };
    const res = await fetch("http://localhost:4000/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(itemToPost),
    });
    const created = await res.json();
    // record a purchase transaction for this initial stock
    try {
      await fetch("http://localhost:4000/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: created._id,
          type: "purchase",
          // use the original quantity the user entered for the purchase
          quantity: initialQty,
          cost_per_unit: itemToPost.cost_per_unit,
          date: new Date().toISOString(),
          note: "Initial stock added",
        }),
      });
    } catch (err) {
      // ignore transaction errors, item was created
    }
    setNewItem({
      sku: "",
      name: "",
      description: "",
      quantity: 0,
      location: "Kitchen",
      reorder_point: 100,
      cost_per_unit: 0,
    });
    loadAll();
  }

  async function removeItem(itemId: string | undefined) {
    if (!itemId) return;
    try {
      await fetch(`http://localhost:4000/api/items/${itemId}`, {
        method: "DELETE",
      });
    } catch (e) {
      // ignore
    }
    await loadAll();
  }

  const forecastData = analytics.salesByMonth
    ? simpleForecast(
        Object.fromEntries(
          Object.entries(analytics.salesByMonth).map(([k, v]) => [
            k,
            v?.sales || 0,
          ])
        )
      )
    : null;

  const nextMonthPrediction =
    forecastData && forecastData.values && forecastData.values.length >= 3
      ? forecastData.values[forecastData.values.length - 3]
      : null;
  if (authChecking) {
    return (
      <div className="p-6 bg-slate-50 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-sky-700 font-semibold">Checking authentication...</div>
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="p-6 bg-slate-50 min-h-screen flex items-center justify-center">
        <div className="text-center bg-white p-8 rounded shadow">
          <h1 className="text-3xl font-bold text-red-700">ACCESS DENIED</h1>
          <p className="mt-2 text-slate-600">You must login through the login page to access this dashboard.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-slate-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <header className="mb-6">
          <h1 className="text-3xl font-extrabold text-sky-800">
            Christian's FoodHub Inventory Dashboard
          </h1>
          <p className="text-slate-600 mt-1">
            Overview of stock levels, recent transactions and a short-term sales
            forecast.
          </p>
        </header>

        <section className="mb-8 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-sky-700">Add New Item</h2>
          <form
            onSubmit={addItem}
            className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
          >
            {/* SKU is auto-generated: ProductName-### */}
            <div className="md:col-span-4">
              <label
                htmlFor="name"
                className="block text-sm font-medium text-slate-700"
              >
                Product name
              </label>
              <input
                id="name"
                className="border rounded p-2 w-full focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
                placeholder="e.g. Burger"
                value={newItem.name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setNewItem({ ...newItem, name: e.target.value })
                }
                aria-label="Name"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="quantity"
                className="block text-sm font-medium text-slate-700"
              >
                Quantity
              </label>
              <input
                id="quantity"
                className="border rounded p-2 w-full focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
                placeholder="Quantity"
                type="number"
                value={newItem.quantity}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setNewItem({ ...newItem, quantity: Number(e.target.value) })
                }
                aria-label="Quantity"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="cost"
                className="block text-sm font-medium text-slate-700"
              >
                Cost per unit
              </label>
              <input
                id="cost"
                className="border rounded p-2 w-full focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
                placeholder="0.00"
                type="number"
                min={0}
                step="0.01"
                value={newItem.cost_per_unit}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setNewItem({
                    ...newItem,
                    cost_per_unit: Number(e.target.value),
                  })
                }
                aria-label="Cost per unit"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="location"
                className="block text-sm font-medium text-slate-700"
              >
                Location
              </label>
              <input
                id="location"
                className="border rounded p-2 w-full focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
                placeholder="Kitchen"
                value={newItem.location}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setNewItem({ ...newItem, location: e.target.value })
                }
                aria-label="Location"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="reorder"
                className="block text-sm font-medium text-slate-700"
              >
                Reorder point
              </label>
              <input
                id="reorder"
                className="border rounded p-2 w-full focus:outline-none focus:ring-2 focus:ring-sky-300 mt-1"
                placeholder="Reorder"
                type="number"
                value={newItem.reorder_point}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setNewItem({
                    ...newItem,
                    reorder_point: Number(e.target.value),
                  })
                }
                aria-label="Reorder point"
              />
            </div>

            <div className="flex gap-2 md:col-span-4">
              <button
                className="ml-auto bg-sky-700 hover:bg-sky-800 text-white font-semibold py-2 px-4 rounded focus:outline-none focus:ring-2 focus:ring-sky-300"
                type="submit"
              >
                Add
              </button>
            </div>
          </form>
        </section>

        {/* Quick Transactions: reduce stock & record sales */}
        <section className="mb-8 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-sky-700">
            Quick Transactions
          </h2>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Reduce stock form */}
            <div
              className="space-y-3 bg-slate-50 p-4 rounded"
              aria-label="Reduce stock form wrapper"
            >
              <h3 className="font-semibold text-sky-700">
                Reduce Stock / Adjust
              </h3>
              <ReduceStockForm
                items={items}
                onComplete={async (result) => {
                  // optimistic reload after backend operations
                  await loadAll();
                }}
              />
            </div>

            {/* Sales recording form */}
            <div
              className="space-y-3 bg-slate-50 p-4 rounded"
              aria-label="Record sale form wrapper"
            >
              <h3 className="font-semibold text-sky-700">Record Sale</h3>
              <RecordSaleForm
                items={items}
                onRecord={async (sale) => {
                  // update local analytics & tx immediately
                  const month = new Date().toLocaleString("default", {
                    year: "numeric",
                    month: "short",
                  });
                  setAnalytics((a) => {
                    const next = { ...a } as Analytics;
                    next.totalSales =
                      (next.totalSales || 0) +
                      (sale.cost_per_unit || 0) * sale.quantity;
                    next.salesByMonth = next.salesByMonth || {};
                    next.salesByMonth[month] = {
                      sales:
                        (next.salesByMonth[month]?.sales || 0) +
                        (sale.cost_per_unit || 0) * sale.quantity,
                    };
                    return next;
                  });

                  setTx((t) => [{ ...sale, _id: String(Date.now()) }, ...t]);
                  // try to persist
                  try {
                    await fetch("http://localhost:4000/api/transactions", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        ...sale,
                        date: new Date().toISOString(),
                        type: "sale",
                      }),
                    });
                  } catch (e) {
                    // ignore — we already updated UI optimistically
                  }
                  await loadAll();
                }}
              />
            </div>
            {/* (Expenses removed — purchases are recorded when adding items) */}
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-sky-700">
              Remaining Stocks
            </h3>
            <div className="mt-4 overflow-auto">
              <table className="min-w-full text-left text-sm" role="table">
                <thead>
                  <tr className="text-slate-700">
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Qty</th>
                    <th className="px-3 py-2">Location</th>
                    <th className="px-3 py-2">Reorder</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr
                      key={i._id}
                      className={`border-t ${
                        i.quantity <= 50
                          ? "bg-red-50 text-red-900"
                          : i.quantity <= 100
                          ? "bg-yellow-50 text-yellow-900"
                          : "bg-white text-slate-800"
                      }`}
                    >
                      <td className="px-3 py-2">{i.sku}</td>
                      <td className="px-3 py-2">{i.name}</td>
                      <td className="px-3 py-2">{i.quantity}</td>
                      <td className="px-3 py-2">{i.location}</td>
                      <td className="px-3 py-2">{i.reorder_point}</td>
                      <td className="px-3 py-2">
                        <button
                          className="text-sm text-red-600 hover:underline"
                          onClick={async () => {
                            if (
                              !confirm(
                                `Remove item ${i.name} (${i.sku})? This will delete the batch.`
                              )
                            )
                              return;
                            await removeItem(i._id);
                          }}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-sky-700">
              Low Stock Alerts
            </h3>
            <div className="mt-4 overflow-auto">
              <table className="min-w-full text-left text-sm" role="table">
                <thead>
                  <tr className="text-slate-700">
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {low.map((i) => (
                    <tr
                      key={i._id}
                      className={`border-t ${
                        i.quantity <= 50
                          ? "bg-red-50 text-red-900"
                          : "bg-yellow-50 text-yellow-900"
                      }`}
                    >
                      <td className="px-3 py-2">{i.sku}</td>
                      <td className="px-3 py-2">{i.name}</td>
                      <td className="px-3 py-2">{i.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="text-md font-semibold text-slate-700 mt-6">
              Summary
            </h3>
            <div className="mt-2 text-slate-800">
              Total Sales:{" "}
              <span className="font-medium">{analytics.totalSales || 0}</span>{" "}
              PHP
            </div>
            <div className="text-slate-800">
              Total Expenses:{" "}
              <span className="font-medium">
                {analytics.totalExpenses || 0}
              </span>{" "}
              PHP
            </div>
            {nextMonthPrediction !== null ? (
              <div className="text-slate-800 mt-2">
                Predicted next-month sales:{" "}
                <span className="font-medium">{nextMonthPrediction}</span> PHP
              </div>
            ) : null}
          </div>
        </section>

        <section className="mt-6 bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-sky-700">
            Transactions (Recent)
          </h3>
          <div className="mt-4 overflow-auto">
            <table className="min-w-full text-left text-sm" role="table">
              <thead>
                <tr className="text-slate-700">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Cost/Unit</th>
                </tr>
              </thead>
              <tbody>
                {tx.map((t, idx) => (
                  <tr
                    key={t._id}
                    className={`border-t ${
                      idx % 2 === 0 ? "bg-white" : "bg-slate-50"
                    } text-slate-800`}
                  >
                    <td className="px-3 py-2">
                      {new Date(t.date).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 capitalize">{t.type}</td>
                    <td className="px-3 py-2">{t.item?.name}</td>
                    <td className="px-3 py-2">{t.quantity}</td>
                    <td className="px-3 py-2">{t.cost_per_unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Expenses list removed — purchases are recorded on item creation */}

        <section className="mt-6 bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-sky-700">Sales Forecast</h3>
          <div className="mt-4">
            {forecastData ? (
              <div className="w-full max-w-3xl">
                <Line
                  data={{
                    labels: forecastData.months,
                    datasets: [
                      {
                        label: "Sales",
                        data: forecastData.values,
                        fill: false,
                        borderColor: "#0369A1",
                      },
                    ],
                  }}
                />
              </div>
            ) : (
              <div className="text-slate-600">
                No forecast (need transaction data)
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
