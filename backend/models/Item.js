const mongoose = require("mongoose");
const ItemSchema = new mongoose.Schema({
  sku: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: String,
  quantity: { type: Number, default: 0 },
  location: String,
  reorder_point: { type: Number, default: 100 },
  cost_per_unit: { type: Number, default: 0 },
  last_updated: { type: Date, default: Date.now },
});
module.exports.Item = mongoose.model("Item", ItemSchema);
