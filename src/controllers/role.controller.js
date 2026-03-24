const roleModel = require("../models/role.model");
const { isEmptyOrNull, logError } = require("../config/servives");

const getAll = async (req, res) => {
  try {
    const list = await roleModel.getAll();
    res.json({
      list: list,
    });
  } catch (err) {
    logError("role.controller.getAll", err.message, res);
  }
};

const getById = async (req, res) => {
  try {
    const id = req.params.id;
    const list = await roleModel.getById(id);
    res.json({
      list: list,
    });
  } catch (err) {
    logError("role.controller.getById", err.message, res);
  }
};

const create = async (req, res) => {
  try {
    const { name } = req.body;
    if (isEmptyOrNull(name)) {
      return res.status(400).json({ message: "Name is required" });
    }
    const result = await roleModel.create(name);
    res.json({
      message: "Role created successfully",
      id: result.insertId,
    });
  } catch (err) {
    logError("role.controller.create", err.message, res);
  }
};

const update = async (req, res) => {
  try {
    const id = req.params.id;
    const { name } = req.body;
    if (isEmptyOrNull(name)) {
      return res.status(400).json({ message: "Name is required" });
    }
    await roleModel.update(id, name);
    res.json({
      message: "Role updated successfully",
    });
  } catch (err) {
    logError("role.controller.update", err.message, res);
  }
};

const remove = async (req, res) => {
  try {
    const id = req.params.id;
    await roleModel.remove(id);
    res.json({
      message: "Role deleted successfully",
    });
  } catch (err) {
    logError("role.controller.remove", err.message, res);
  }
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};
