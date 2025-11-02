const expressItems = require("express");
const itemsRouter = expressItems.Router();
const { Item } = require("../models/Item");

itemsRouter.get("/", async (req, res) => {
  const items = await Item.find().sort("name");
  res.json(items);
});

itemsRouter.post("/", async (req, res) => {
  const it = new Item(req.body);
  await it.save();
  res.json(it);
});

itemsRouter.put("/:id", async (req, res) => {
  const it = await Item.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
  });
  res.json(it);
});

itemsRouter.delete("/:id", async (req, res) => {
  await Item.findByIdAndDelete(req.params.id);
  res.json({ message: "deleted" });
});

itemsRouter.get("/low/list", async (req, res) => {
  const items = await Item.find();
  const low = items.filter((i) => i.quantity <= i.reorder_point);
  res.json(low);
});

module.exports.itemsRouter = itemsRouter;
