"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "mx-core.js"), "utf8");
const functionSource = source.slice(source.indexOf("function mxAvisarNuevaVersion()"), source.indexOf('\nif (typeof modoDemo==="undefined" || !modoDemo) mxAvisarNuevaVersion();'));

function setup(initialController) {
  const listeners = {};
  const nodes = [];
  let updates = 0, reloads = 0, timer;
  const document = {
    body: { insertBefore(node) { nodes.push(node); } },
    getElementById(id) { return nodes.find(node => node.id === id); },
    createElement() {
      return {
        style: {}, children: [], events: {},
        setAttribute() {},
        appendChild(node) { this.children.push(node); },
        addEventListener(name, fn) { this.events[name] = fn; }
      };
    }
  };
  const serviceWorker = {
    controller: initialController ? {} : null,
    addEventListener(name, fn) { listeners[name] = fn; },
    getRegistration: async () => ({ update: async () => { updates++; } })
  };
  const context = {
    navigator: { serviceWorker }, document, console,
    location: { reload() { reloads++; } },
    setInterval(fn, delay) { assert.equal(delay, 300000); timer = fn; }
  };
  vm.createContext(context);
  vm.runInContext(functionSource + "\nmxAvisarNuevaVersion();", context);
  return { listeners, nodes, timer, getUpdates: () => updates, getReloads: () => reloads };
}

test("avisa una sola vez cuando cambia el controlador y permite actualizar", async () => {
  const state = setup(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.getUpdates(), 1);
  state.timer();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.getUpdates(), 2);
  state.listeners.controllerchange();
  state.listeners.controllerchange();
  assert.equal(state.nodes.length, 1);
  assert.match(state.nodes[0].children[0].textContent, /nueva versión/);
  state.nodes[0].children[1].events.click();
  assert.equal(state.getReloads(), 1);
});

test("la primera instalación no se confunde con una actualización", () => {
  const state = setup(false);
  state.listeners.controllerchange();
  assert.equal(state.nodes.length, 0);
  state.listeners.controllerchange();
  assert.equal(state.nodes.length, 1);
});
