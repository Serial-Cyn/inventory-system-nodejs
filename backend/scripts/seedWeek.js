require('dotenv').config();
const mongoose = require('mongoose');
const { Item } = require('../models/Item');
const { Transaction } = require('../models/Transaction');

const MONGO_URI = process.env.MONGO_URI || process.env.MONGO_URL || 'mongodb://localhost:27017/fastfood';

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

async function ensureConnected() {
  if (mongoose.connection.readyState === 1) return;
  await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
}

async function seed() {
  console.log('Connecting to', MONGO_URI);
  await ensureConnected();

  const itemsData = [
    { name: 'Fries', description: 'Crispy fries', cost_per_unit: 0.3, location: 'Freezer' },
    { name: 'Burger Patty', description: 'Beef patty', cost_per_unit: 0.8, location: 'Fridge' },
    { name: 'Bun', description: 'Burger bun', cost_per_unit: 0.2, location: 'Pantry' },
    { name: 'Ketchup', description: 'Condiment', cost_per_unit: 0.05, location: 'Pantry' },
    { name: 'Lettuce', description: 'Fresh lettuce', cost_per_unit: 0.1, location: 'Fridge' },
  ];

  const createdItems = [];

  // Create items if not exists; otherwise load existing matching SKU pattern
  for (let i = 0; i < itemsData.length; i++) {
    const idx = String(i + 1).padStart(3, '0');
    const name = itemsData[i].name;
    const sku = `${name.replace(/\s+/g, '-')}-${idx}`;

    let item = await Item.findOne({ sku });
    if (!item) {
      const initialQty = randInt(40, 120);
      item = new Item({
        sku,
        name,
        description: itemsData[i].description,
        quantity: initialQty,
        location: itemsData[i].location,
        reorder_point: 10,
        cost_per_unit: itemsData[i].cost_per_unit,
        last_updated: new Date(),
      });
      await item.save();

      // record a purchase transaction dated 7 days ago
      const purchase = new Transaction({
        item: item._id,
        type: 'purchase',
        quantity: initialQty,
        date: daysAgo(7),
        cost_per_unit: item.cost_per_unit,
        note: 'Initial seeded purchase',
      });
      await purchase.save();
      console.log('Created item and purchase:', sku, 'qty', initialQty);
    } else {
      console.log('Item exists, skipping create:', sku);
    }
    createdItems.push(item);
  }

  // Simulate sales over the past 7 days
  for (let day = 7; day >= 1; day--) {
    const salesCount = randInt(1, 4); // 1-4 sales events that day
    for (let s = 0; s < salesCount; s++) {
      const item = createdItems[randInt(0, createdItems.length - 1)];
      if (!item) continue;
      // reload to get latest quantity
      const fresh = await Item.findById(item._id);
      if (!fresh) continue;
      const maxSale = Math.min(6, Math.max(1, Math.floor(fresh.quantity / 4) || 1));
      const qty = Math.min(fresh.quantity, randInt(1, maxSale));
      if (qty <= 0) continue;

      const sale = new Transaction({
        item: fresh._id,
        type: 'sale',
        quantity: -Math.abs(qty),
        date: daysAgo(day - randInt(0, 1)),
        cost_per_unit: fresh.cost_per_unit,
        note: 'Seeded sale',
      });
      await sale.save();

      fresh.quantity = Math.max(0, fresh.quantity - qty);
      fresh.last_updated = new Date();
      await fresh.save();
      console.log('Seeded sale for', fresh.sku, 'qty', qty, 'on', sale.date.toISOString().slice(0, 10));
    }
  }

  console.log('Seeding complete. Items:', await Item.countDocuments(), 'Transactions:', await Transaction.countDocuments());
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seeding failed', err);
  process.exit(1);
});
