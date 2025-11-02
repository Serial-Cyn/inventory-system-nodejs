const mongoose = require("mongoose");

const TransactionSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: "Item" },
  type: {
    type: String,
    enum: ["purchase", "sale", "movement", "reduce"],
    required: true,
  },
  quantity: { type: Number, required: true },
  date: { type: Date, default: Date.now },
  cost_per_unit: Number,
  note: String,
});
module.exports.Transaction = mongoose.model("Transaction", TransactionSchema);
