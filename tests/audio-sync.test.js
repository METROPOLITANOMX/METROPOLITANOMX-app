"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

test("el entrenamiento programa la cuenta antes de la salida compartida", () => {
  const codigo = fs.readFileSync(path.join(__dirname, "..", "mx-director-carrera.js"), "utf8");
  const inicio = codigo.indexOf("function crearAudioPlanSalida(");
  const fin = codigo.indexOf("\nfunction ejecutarComandoVozDirector(", inicio);
  const contexto = {};
  vm.createContext(contexto);
  vm.runInContext(codigo.slice(inicio, fin), contexto);

  const plan = JSON.parse(JSON.stringify(contexto.crearAudioPlanSalida("sesion", "ENTRENAMIENTO", 20000)));
  assert.deepEqual(plan.map(cue => [cue.ts, cue.texto, cue.beep]), [
    [15000, "5", false],
    [16000, "4", false],
    [17000, "3", false],
    [18000, "2", false],
    [19000, "1", false],
    [20000, "¡Salida!", true]
  ]);
});

test("cancelar un plan de audio elimina sus señales aún pendientes", () => {
  let ahora = 100000;
  let siguienteId = 0;
  const temporizadores = new Map();
  const contexto = {
    Date: { now: () => ahora },
    Math,
    Number,
    Object,
    document: { visibilityState: "visible" },
    ahoraSrv: () => ahora,
    setTimeout: (callback, retraso) => {
      const id = ++siguienteId;
      temporizadores.set(id, { callback, ts: ahora + retraso });
      return id;
    },
    clearTimeout: id => temporizadores.delete(id),
    mxBeep: () => {},
    hablarEnCola: () => {}
  };
  vm.createContext(contexto);
  const codigo = fs.readFileSync(path.join(__dirname, "..", "mx-core.js"), "utf8");
  const inicio = codigo.indexOf("function mxProgramarAudioPista(");
  const fin = codigo.indexOf("\nfunction mxHablar(", inicio);
  vm.runInContext(
    "var _mxAudioPistaProgramado = {}; var _mxAudioPistaUltimaPoda = 0; var _mxAudioPlanClaves = {};\n" +
      codigo.slice(inicio, fin),
    contexto
  );

  const plan = [{ id: "salida_sesion_0", ts: ahora + 1000, beep: true, texto: "¡Salida!" }];
  contexto.mxProgramarAudioPlan(plan);
  contexto.mxProgramarAudioPlan(plan);
  assert.equal(temporizadores.size, 1);

  contexto.mxProgramarAudioPlan([]);
  assert.equal(temporizadores.size, 0);
  assert.equal(contexto._mxAudioPistaProgramado.salida_sesion_0, undefined);
});
