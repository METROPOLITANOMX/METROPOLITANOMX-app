"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const codigo = fs.readFileSync(path.join(__dirname, "..", "mx-core.js"), "utf8");
const {cargarCategoriasMx}=require("./test-helpers");

function entorno(fetchImpl) {
  const datos = new Map(), escrituras = [];
  const ctx = {
    Promise, console,
    localStorage: { getItem:k => datos.has(k) ? datos.get(k) : null, setItem:(k,v) => datos.set(k, v) },
    fetch:(url, opciones) => { escrituras.push({ url, opciones }); return fetchImpl ? fetchImpl(url, opciones) : Promise.resolve({ok:true}); }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var mxColaMinLap"), codigo.indexOf("function b64Enc")), ctx);
  return { ctx, datos, escrituras };
}
test("guarda los segundos exactos por circuito y rechaza valores inválidos", async () => {
  const { ctx, escrituras } = entorno();
  for (const n of [1, 4, 7, 14, 22, 45, 300]) {
    await ctx.mxGuardarMinLap("A", "/circuitos/A", String(n));
    assert.equal(JSON.parse(escrituras.at(-1).opciones.body).minLapSec, n);
    assert.equal(ctx.mxMinLapLocal("A"), n);
  }
  await ctx.mxGuardarMinLap("B", "/circuitos/B", "8");
  assert.equal(ctx.mxMinLapLocal("A"), 300);
  assert.equal(ctx.mxMinLapLocal("B"), 8);
  for (const n of ["", "0", "301", "2.5", "-1", "abc"]) await assert.rejects(ctx.mxGuardarMinLap("A", "/circuitos/A", n), /entero/);
  assert.equal(escrituras.length, 8);
});
test("una amistosa guarda la preferencia del circuito sin cambiar la carrera oficial", async () => {
  const { ctx, escrituras } = entorno();
  await ctx.mxGuardarMinLap("A", "/circuitos/A", "22", "/amistosas/A/1234");
  assert.deepEqual(JSON.parse(escrituras[0].opciones.body), {minLapConfiguradoSec:22});
  assert.equal(escrituras[1].url, "/amistosas/A/1234/sala/minLapSec.json");
  assert.equal(JSON.parse(escrituras[1].opciones.body), 22);
});
test("cambiar el modo de una amistosa conserva su anti-rebote", async () => {
  const piloto = fs.readFileSync(path.join(__dirname, "..", "mx-piloto.js"), "utf8");
  let escrito;
  const ctx = {
    asegurarOrganizadorAmistoso:() => true, amistosaCache:{sala:{estado:"ESPERA",minLapSec:22}},
    document:{getElementById:id => ({value:id === "selModoAmistosa" ? "NORMAL" : "10"})},
    rutaSalaAmistosa:() => "/amistosa",
    escribirSalaAmistosa:(url, metodo, datos) => { escrito = datos; return Promise.resolve(); },
    renderSalaAmistosa(){}, pintarSalaUI(){}, mostrarErrorSalaAmistosa(err){ throw err; }, alert(){}
  };
  vm.createContext(ctx);
  vm.runInContext(piloto.slice(piloto.indexOf("function guardarConfigSalaAmistosa()"), piloto.indexOf("function reiniciarDatosMangaAmistosa(")), ctx);
  ctx.guardarConfigSalaAmistosa();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(Object.hasOwn(escrito, "minLapSec"), false);
  assert.equal(ctx.amistosaCache.sala.minLapSec, 22);
});
test("los errores de Firebase se notifican y no bloquean el siguiente guardado", async () => {
  let llamada = 0;
  const { ctx, escrituras } = entorno(() => Promise.resolve(++llamada === 1 ? {ok:false,status:403} : {ok:true}));
  await assert.rejects(ctx.mxGuardarMinLap("A", "/circuitos/A", "7"), /403/);
  await ctx.mxGuardarMinLap("A", "/circuitos/A", "14");
  assert.equal(ctx.mxMinLapLocal("A"), 14);
  assert.equal(JSON.parse(escrituras.at(-1).opciones.body).minLapSec, 14);
});
test("los guardados rápidos se escriben en orden aunque Firebase responda lento", async () => {
  let liberar;
  const { ctx, escrituras } = entorno(() => escrituras.length === 1 ? new Promise(resolve => { liberar = resolve; }) : Promise.resolve({ok:true}));
  const primero = ctx.mxGuardarMinLap("A", "/circuitos/A", "7");
  const segundo = ctx.mxGuardarMinLap("A", "/circuitos/A", "45");
  await Promise.resolve();
  assert.equal(escrituras.length, 1);
  liberar({ok:true});
  await Promise.all([primero, segundo]);
  assert.deepEqual(escrituras.map(x => JSON.parse(x.opciones.body).minLapSec), [7, 45]);
  assert.equal(ctx.mxMinLapLocal("A"), 45);
});

test("al abrir Dirección se respeta el ajuste remoto y no se modifica una manga en curso", async () => {
  const { ctx, datos, escrituras } = entorno();
  const campo = { value:"" }, estado = { textContent:"" };
  ctx.document = { activeElement:null, getElementById:id => id === "selMinLap" ? campo : estado };
  ctx.circId = "A"; ctx.FB = "/circuitos/A";
  ctx.setTimeout = setTimeout; ctx.clearTimeout = clearTimeout;
  const director = fs.readFileSync(path.join(__dirname, "..", "mx-director-cam.js"), "utf8");
  ctx.fetchFirebaseCamDir = ctx.fetch;
  vm.runInContext(director.slice(director.indexOf("var temporizadorMinLapDir"), director.indexOf("function cfgDir()")), ctx);
  datos.set("mxp_minlap_A", "7");
  ctx.sincronizarMinLapDir({estado:"EN_CURSO", minLapSec:5, minLapConfiguradoSec:22});
  assert.equal(campo.value, "5");
  assert.match(estado.textContent, /22 s/);
  assert.equal(ctx.mxMinLapLocal("A"), 22);
  assert.equal(escrituras.length, 0);
  ctx.document.activeElement = campo;
  campo.value = "14";
  ctx.sincronizarMinLapDir({estado:"EN_CURSO", minLapSec:5, minLapConfiguradoSec:22});
  assert.equal(campo.value, "14");
});

test("Dirección aplica la preferencia al volver a espera con una escritura condicional", async () => {
  const { ctx, escrituras } = entorno((url, opciones) => {
    if (!opciones.method) return Promise.resolve({ok:true,headers:{get:() => '"v1"'},json:async () => ({estado:"ESPERA",minLapSec:5,minLapConfiguradoSec:22,otroDato:"conservar"})});
    return Promise.resolve({ok:true});
  });
  const campo = { value:"" }, estado = { textContent:"" };
  ctx.document = { activeElement:null, getElementById:id => id === "selMinLap" ? campo : estado };
  ctx.circId = "A"; ctx.FB = "/circuitos/A"; ctx.setTimeout = setTimeout; ctx.clearTimeout = clearTimeout;
  const director = fs.readFileSync(path.join(__dirname, "..", "mx-director-cam.js"), "utf8");
  ctx.fetchFirebaseCamDir = ctx.fetch;
  vm.runInContext(director.slice(director.indexOf("var temporizadorMinLapDir"), director.indexOf("function cfgDir()")), ctx);
  ctx.sincronizarMinLapDir({estado:"ESPERA",minLapSec:5,minLapConfiguradoSec:22});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(campo.value, "22");
  assert.equal(escrituras[1].opciones.headers["If-Match"], '"v1"');
  assert.deepEqual(JSON.parse(escrituras[1].opciones.body), {estado:"ESPERA",minLapSec:22,minLapConfiguradoSec:22,otroDato:"conservar"});
});

test("el hangar muestra solo imágenes locales válidas o el logo", () => {
  const ctx = { esc:s => String(s), console };
  vm.createContext(ctx);
  cargarCategoriasMx(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function mxFotoDataValida"), codigo.indexOf("function escJs")), ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function mxColorTv"), codigo.indexOf("function mxFirmaTv")), ctx);
  const moto = { colores:[{hex:"#00e676"}] };
  assert.match(ctx.mxHangarHtml(moto, "data:image/png;base64,abcd"), /data:image\/png;base64,abcd/);
  assert.match(ctx.mxHangarHtml(moto, "https://ejemplo.invalid/foto"), /logo\.png/);
  assert.match(ctx.mxHangarHtml(moto, ""), /--hangar-color:#00e676/);
});
