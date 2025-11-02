const expressTx = require("express");
const txRouter = expressTx.Router();
const { Transaction } = require("../models/Transaction");
const { Item: ItemModel } = require("../models/Item");

txRouter.get("/", async (req, res) => {
  const tx = await Transaction.find().populate("item").sort("-date");
  res.json(tx);
});

txRouter.post("/", async (req, res) => {
  // Accept either itemId or a full item object in the body. Create item when necessary.
  let { itemId, type, quantity, cost_per_unit, date, item } = req.body;
  // if item is provided as object, try to get id or find/create by SKU
  if (!itemId && item) {
    if (item._id) itemId = item._id;
    else if (item.sku) {
      const found = await ItemModel.findOne({ sku: item.sku });
      if (found) itemId = found._id;
      else {
        // create new item record
        try {
          const created = await ItemModel.create({
            sku: item.sku,
            name: item.name || "Item",
            description: item.description || "",
            quantity: item.quantity || 0,
            location: item.location || "Kitchen",
            reorder_point: item.reorder_point || 100,
            cost_per_unit: item.cost_per_unit || 0,
          });
          itemId = created._id;
        } catch (err) {
          // if create fails (unique constraint), try to find again
          const found2 = await ItemModel.findOne({ sku: item.sku });
          if (found2) itemId = found2._id;
        }
      }
    }
  }

  // Validate cost_per_unit is present and a number for accounting accuracy
  if (typeof cost_per_unit === 'undefined' || cost_per_unit === null || isNaN(Number(cost_per_unit))) {
    return res.status(400).json({ error: 'cost_per_unit is required and must be a number' });
  }

  const t = new Transaction({
    item: itemId,
    type,
    quantity,
    cost_per_unit: Number(cost_per_unit),
    date,
  });
  await t.save();

  // update item quantity when possible
  if (itemId) {
    const itemRecord = await ItemModel.findById(itemId);
    if (itemRecord) {
      if (type === "sale" || type === "reduce") itemRecord.quantity -= Math.abs(quantity);
      else if (type === "purchase") itemRecord.quantity += Math.abs(quantity);
      itemRecord.last_updated = new Date();
      await itemRecord.save();
    }
  }
  res.json(t);
});

txRouter.get("/analytics", async (req, res) => {
  const tx = await Transaction.find().populate("item");
  const sales = {};
  let totalSales = 0;
  let totalExpenses = 0;
  tx.forEach((t) => {
    const m =
      t.date.getFullYear() +
      "-" +
      String(t.date.getMonth() + 1).padStart(2, "0");
    if (!sales[m]) sales[m] = { sales: 0, expenses: 0 };
    if (t.type === "sale") {
      sales[m].sales += (t.cost_per_unit || 0) * Math.abs(t.quantity);
      totalSales += (t.cost_per_unit || 0) * Math.abs(t.quantity);
    }
    if (t.type === "purchase") {
      sales[m].expenses += (t.cost_per_unit || 0) * Math.abs(t.quantity);
      totalExpenses += (t.cost_per_unit || 0) * Math.abs(t.quantity);
    }
  });
  res.json({ salesByMonth: sales, totalSales, totalExpenses });
});

module.exports.txRouter = txRouter;
