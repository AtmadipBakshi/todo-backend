const mongoose = require("mongoose");

const TodoSchema = new mongoose.Schema({
  text: String,
  completed: Boolean,
  category: String,
  userId: String,
});

module.exports = mongoose.model("Todo", TodoSchema);