




console.log("🔥 TODOS API HIT");
console.log("🔥 /todos route hit");
const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const todoController = require("../controllers/todoController");

router.get("/todos", auth, todoController.getTodos);
router.post("/todos", auth, todoController.createTodo);
router.put("/todos/:id", auth, todoController.updateTodo);
router.delete("/todos/:id", auth, todoController.deleteTodo);

module.exports = router;
