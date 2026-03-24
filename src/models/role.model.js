const db = require("../config/db");

const getAll = async () => {
  const [list] = await db.query("SELECT * FROM roles ORDER BY id DESC");
  return list;
};

const getById = async (id) => {
  const [list] = await db.query("SELECT * FROM roles WHERE id = ?", [id]);
  return list;
};

const create = async (name) => {
  const [result] = await db.query("INSERT INTO roles (name) VALUES (?)", [name]);
  return result;
};

const update = async (id, name) => {
  const [result] = await db.query("UPDATE roles SET name = ? WHERE id = ?", [name, id]);
  return result;
};

const remove = async (id) => {
  const [result] = await db.query("DELETE FROM roles WHERE id = ?", [id]);
  return result;
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};
