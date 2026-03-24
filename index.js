const express = require("express");
const cors = require("cors");
const roleRoutes = require("./src/routes/role.route");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.send("Hello Express Latest");
});

app.use("/api/roles", roleRoutes);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});