"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const core = fs.readFileSync(path.join(__dirname, "..", "mx-core.js"), "utf8");

function cargarCategoriasMx(contexto) {
  const inicio = core.indexOf("var CATEGORIAS_RC = [");
  const fin = core.indexOf("\nif (typeof mxAuthAnonimo", inicio);
  if (inicio < 0 || fin < 0) throw new Error("No se encontraron las definiciones de categorías MX.");
  vm.runInContext(core.slice(inicio, fin), contexto);
  const inicioEsc = core.indexOf("function esc(");
  const finEsc = core.indexOf("\nfunction mxFotoDataValida", inicioEsc);
  if (inicioEsc < 0 || finEsc < 0) throw new Error("No se encontró el helper de escape MX.");
  vm.runInContext(core.slice(inicioEsc, finEsc), contexto);
}

function cargarEmailAdminMx(contexto) {
  const inicio = core.indexOf("var MX_ADMIN_EMAIL = ");
  const fin = core.indexOf(";", inicio);
  if (inicio < 0 || fin < 0) throw new Error("No se encontró la configuración de administración MX.");
  vm.runInContext(core.slice(inicio, fin + 1), contexto);
}

module.exports = { cargarCategoriasMx, cargarEmailAdminMx };
