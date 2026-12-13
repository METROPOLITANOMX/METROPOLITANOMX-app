"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");
const {cargarCategoriasMx}=require("./test-helpers");

function entorno() {
  const elementos = {}, writes = [], avisos = [], compartidas = [], almacen = {};
  const ctx = {
    console, Promise, JSON, Array, Object, String, Number, Math,
    document: {
      getElementById: id => elementos[id] || null,
      querySelector: () => null,
      createElement: () => ({ setAttribute(){}, remove(){} })
    },
    localStorage: { setItem:(k,v) => { almacen[k] = v; } },
    alert: msg => avisos.push(msg),
    confirm: () => true,
    mxCompartirFichaVisual: (m,o) => compartidas.push({m,o}),
    ahoraSrv: () => 123,
    FB_ROOT: "/fb",
    fetch: (url, opts) => { writes.push({url, data:JSON.parse(opts.body)}); return Promise.resolve({ok:true}); },
    fbJson: (url, opts) => { writes.push({url, data:JSON.parse(opts.body)}); return Promise.resolve({}); }
  };
  vm.createContext(ctx);
  cargarCategoriasMx(ctx);
  const core = leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function esc("), core.indexOf("function mxMinLapValido")), ctx);
  vm.runInContext(leer("mx-garaje.js"), ctx);
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    const id = campo.id || "setup_" + campo.key;
    elementos[id] = {value:"", focus(){ this.focused = true; }, closest(){ return this.parent || (this.parent = {}); }};
    if (campo.opciones) {
      elementos[id].options = campo.opciones.map(x => ({value:Array.isArray(x) ? x[0] : x}));
      elementos[id].querySelectorAll = () => [];
      elementos[id].appendChild = o => elementos[id].options.push(o);
    }
  }
  for (const id of ["gMod","gDor","gTerr","gHorq","gAmort","gDes","gNeum","gGyroLegacy","gEstadoSetup"]) elementos[id] = {value:"",textContent:""};
  ctx.mxGar._s.cfg = {uid:"ana",fbCirc:"/circuito",circNom:"Circuito",getNom:()=>"Ana",isSoloDir:()=>true};
  ctx.mxGar._s.motos = [{modelo:"Losi",dorsal:"7",disc:"MX",colores:[],fotos:[],setup:{terr:"Seco",gyro:"60% / Dirt",extra:"conservar",ficha:{futuro:"conservar"}}}];
  ctx.mxGar.pintarGaraje = () => {};
  elementos.gMod.value = "Losi"; elementos.gDor.value = "7"; elementos.gTerr.value = "Seco"; elementos.gGyroLegacy.value = "60% / Dirt";
  return {ctx, elementos, writes, avisos, compartidas, almacen};
}

test("el garaje se inicializa y resuelve el color guardado de cada moto", () => {
  const {ctx}=entorno();
  assert.equal(ctx.mxGar.colorMoto3D({colores:[{r:32,g:64,b:128}]}),"#204080");
  assert.equal(ctx.mxGar.colorMoto3D({color3d:"#FF0000",colores:[{r:32,g:64,b:128}]}),"#ff0000");
  assert.equal(ctx.mxGar.colorMoto3D({colorPrincipal:"#a3c"}),"#aa33cc");
  assert.equal(ctx.mxGar.colorMoto3D({color:"rgb(12,34,56)",colorPrincipal:"#abc"}),"#0c2238");
});

test("al guardar la firma su primer color actualiza la pintura 3D y revierte si falla el guardado", () => {
  const {ctx}=entorno(), moto=ctx.mxGar._s.motos[0];
  vm.runInContext(leer("mx-garaje-color.js"),ctx);
  moto.color3d="#0000ff";
  ctx.mxGar._s.cols=[{r:255,g:0,b:0}];
  ctx.mxGar.guardarMoto=()=>true;
  ctx.mxGar.cerrarCapColor=()=>{};
  ctx.mxGar.guardarFirma();
  assert.equal(moto.color3d,"#ff0000");
  assert.equal(ctx.mxGar.colorMoto3D(moto),"#ff0000");
  ctx.mxGar._s.cols=[{r:0,g:255,b:0}];
  ctx.mxGar.guardarMoto=()=>false;
  ctx.mxGar.guardarFirma();
  assert.equal(moto.color3d,"#ff0000");
  assert.equal(moto.colores[0].r,255);
});

test("la ficha guarda los ocho bloques por moto sin perder ajustes anteriores ni campos futuros", async () => {
  const {ctx,elementos,writes,almacen,compartidas} = entorno();
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    const el = elementos[campo.id || "setup_" + campo.key];
    el.value = campo.key === "disc" ? "MIXTO" : campo.opciones ? (Array.isArray(campo.opciones[0]) ? campo.opciones[0][0] : campo.opciones[0]) : campo.tipo === "porcentaje" ? "0" : campo.tipo === "numero" ? "3650" : campo.key === "notas" ? "Curvas y saltos" : "dato";
  }
  assert.equal(ctx.mxGar.guardarMoto(), true);
  await new Promise(resolve => setImmediate(resolve));
  const guardada = JSON.parse(almacen.mxp_gar_ana)[0], publicada = writes[0].data;
  assert.equal(guardada.disc,"MIXTO");
  assert.equal(guardada.setup.gyro,"60% / Dirt");
  assert.equal(guardada.setup.extra,"conservar");
  assert.equal(guardada.setup.ficha.futuro,"conservar");
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    if (campo.key !== "disc") assert.equal(publicada.setup.ficha[campo.key],guardada.setup.ficha[campo.key],campo.key);
  }
  assert.equal(publicada.setup.gyro,"60% / Dirt");
  assert.ok(publicada.setupTxt.length <= 290);
  const otra = {disc:"SM",setup:{ficha:{ganancia:"100",notas:"otra moto"}}};
  ctx.mxFichaPintar(otra);
  assert.equal(elementos.gGyro.value,"100");
  assert.equal(elementos.setup_notas.value,"otra moto");
  ctx.mxFichaPintar(guardada);
  assert.equal(elementos.gGyro.value,"0");
  assert.equal(elementos.setup_notas.value,"Curvas y saltos");
  ctx.mxGar.compartirWa();
  assert.equal(compartidas[0].m.setup.ficha.notas,"Curvas y saltos");
  ctx.mxGar.publicarPaddock();
  await new Promise(resolve => setImmediate(resolve));
  const paddock = writes.find(x=>x.url.includes("/paddock/"));
  assert.equal(paddock.data.setup.ficha.notas,"Curvas y saltos");
});

test("los reglajes antiguos se conservan sin convertir y el contenido público se escapa", () => {
  const {ctx} = entorno();
  const antiguo = {disc:"MX",setup:{gyro:"60% / Dirt",des:"12T/40T",terr:"<img src=x onerror=alert(1)>"}};
  const bloques = ctx.mxFichaBloques(antiguo);
  assert.equal(bloques.length,10);
  assert.equal(bloques[1].campos.find(x=>x.label.includes("MS6X Gain")).valor,"50");
  const publico = {disc:"MX",setup:ctx.mxFichaPublica(antiguo.setup)};
  const html = ctx.mxFichaHtml(publico);
  assert.match(html,/60% \/ Dirt/);
  assert.match(html,/12T\/40T/);
  assert.match(html,/&lt;img/);
  assert.doesNotMatch(html,/<img/);
  assert.match(ctx.mxFichaHtml({setupTxt:"<script>antiguo</script>"}),/&lt;script&gt;antiguo/);
});

test("peso, lean bars y piezas se validan y persisten en la ficha local y pública", async () => {
  const {ctx,elementos,almacen,writes} = entorno();
  elementos.gDisc.value="MX";
  elementos.setup_pesoMoto.value="3650";
  elementos.setup_alturaLean.value="Alta (Máxima inclinación)";
  elementos.setup_grosorLean.value="Carbono";
  elementos.setup_chasisAftermarket.value="Aluminio 7075";
  elementos.setup_tijasAftermarket.value="Cartuchos mejorados";
  elementos.setup_basculanteAftermarket.value="Bieletas regulables";
  elementos.setup_frenoAftermarket.value="Hidráulico / Sobredimensionado";
  elementos.setup_pesoFlywheel.value="Pesado";
  elementos.setup_notasPiezas.value="Tornillos de titanio";
  assert.equal(ctx.mxGar.guardarMoto(),true);
  await new Promise(resolve=>setImmediate(resolve));
  const ficha=JSON.parse(almacen.mxp_gar_ana)[0].setup.ficha, publica=writes[0].data.setup.ficha;
  for(const key of ["pesoMoto","alturaLean","grosorLean","chasisAftermarket","tijasAftermarket","basculanteAftermarket","frenoAftermarket","pesoFlywheel","notasPiezas"]) {
    assert.equal(publica[key],ficha[key],key);
    assert.ok(ficha[key],key);
  }
  elementos.setup_pesoMoto.value="-2";
  assert.equal(ctx.mxGar.guardarMoto(),false);
  assert.equal(JSON.parse(almacen.mxp_gar_ana)[0].setup.ficha.pesoMoto,"3650");
});

test("ingeniero y comparativa reciben las piezas y el peso de cada moto", () => {
  const {ctx,elementos}=entorno();
  const propia=ctx.mxGar._s.motos[0];propia.setup.ficha={pesoMoto:"3650",grosorLean:"Carbono",chasisAftermarket:"Aluminio 7075"};
  ctx.cfg={moto:()=>propia,enGaraje:()=>false};
  const ingeniero=leer("mx-ingeniero.js");
  vm.runInContext(ingeniero.slice(ingeniero.indexOf("  function fichaActual("),ingeniero.indexOf("  function cargarConfigGemini()")),ctx);
  assert.equal(ctx.fichaActual().pesoMoto,"3650");
  assert.equal(ctx.fichaActual().grosorLean,"Carbono");
  elementos.selRivalDuelo={value:"rival"};elementos.boxDuelo={};
  ctx.mxGar._s.cfg.getRoot=()=>({pilotos:{rival:{nombre:"Rival"}},garaje:{rival:{setup:{ficha:{pesoMoto:"3800",chasisAftermarket:"Fibra de Carbono"}}}}});
  ctx.fmt=()=>"--";
  vm.runInContext(leer("mx-tiempos.js"),ctx);
  ctx.mxGar.pintarDuelo();
  for(const valor of ["3650","Carbono","Aluminio 7075","3800","Fibra de Carbono"]) assert.ok(elementos.boxDuelo.innerHTML.includes(valor),valor);
});

test("migración idempotente conserva datos y campos actuales incluso vacíos", () => {
  const {ctx}=entorno();
  const moto={modelo:"Losi",fotos:["original"],colores:[{hex:"#f00"}],vtas:42,setup:{gyro:"60% / Dirt",ficha:{ganancia:"",pinon:"12T Serie",notas:"Mis notas",direccion:"75"}}};
  ctx.migrarReglajesLosi(moto);
  assert.equal(moto.setup.ficha.ganancia,"");
  assert.equal(moto.setup.ficha.pinon,"12T Serie");
  assert.equal(moto.setup.ficha.escPunch,"Nivel 4 (Serie)");
  assert.equal(moto.setup.ficha.clima,"Sin especificar");
  assert.equal(moto.setup.ficha.muelleSalva,"");
  assert.equal(moto.setup.ficha.notas,"Mis notas");
  assert.equal(moto.setup.gyro,"60% / Dirt");
  assert.deepEqual(moto.fotos,["original"]);
  const unaVez=JSON.stringify(moto);
  ctx.migrarReglajesLosi(moto);
  assert.equal(JSON.stringify(moto),unaVez);
  assert.equal(ctx.mxFichaPublica(moto.setup).ficha.direccion,"75");
});
test("los estados de neumáticos migran, se guardan por separado y se ocultan si no están definidos",()=>{
  const {ctx,elementos,almacen}=entorno(), moto=ctx.mxGar._s.motos[0];
  ctx.mxFichaPintar(moto);
  assert.equal(moto.setup.ficha.estadoNeumaticoDel,"Sin especificar");
  assert.equal(moto.setup.ficha.estadoNeumaticoTras,"Sin especificar");
  assert.doesNotMatch(ctx.mxFichaHtml(moto),/Estado neumático (delantero|trasero)/);
  assert.match(ctx.mxFichaFormulario(),/setup_estadoNeumaticoDel/);
  elementos.gDisc.value="MX";elementos.setup_estadoNeumaticoDel.value="🟢 Nuevo";elementos.setup_estadoNeumaticoTras.value="🔴 Usado";
  assert.equal(ctx.mxGar.guardarMoto(),true);
  const guardada=JSON.parse(almacen.mxp_gar_ana)[0], publico=ctx.mxFichaPublica(guardada.setup);
  assert.equal(publico.ficha.estadoNeumaticoDel,"🟢 Nuevo");assert.equal(publico.ficha.estadoNeumaticoTras,"🔴 Usado");
  assert.match(ctx.mxFichaHtml({disc:"MX",setup:publico}),/Estado neumático delantero.*🟢 Nuevo/);
  assert.match(ctx.mxFichaHtml({disc:"MX",setup:publico}),/Estado neumático trasero.*🔴 Usado/);
});
test("el showroom refleja los reglajes guardados de la moto seleccionada",()=>{
  const {ctx}=entorno(), nodos={showroomHud:{},showroomEscena:{setAttribute(){}},showroomSetup:{}};
  ctx.document.getElementById=id=>nodos[id];
  ctx.miNom="Ana";ctx.modoRally=false;ctx.mxPlacaTv=()=>"";ctx.mxHangarHtml=()=>"";ctx.mxFotoHangar=()=>"";
  ctx.idCategoriaActualP=moto=>ctx.mxCategoriaId(moto&&moto.disc||"MX");
  ctx.actualizarCabeceraPilotoP=()=>{};ctx.actualizarVisor3DP=()=>{};ctx.actualizarControlesTallerP=()=>{};
  ctx.mxGar.actualizarRango=()=>({rng:"Pro"});
  ctx.guardarCategoriaActivaNubeP=()=>{};ctx.pintarControlesDisciplinaP=()=>{};
  ctx.consejoTecnicoCategoriaP=()=>"";ctx.cargarSetupsPublicosCategoriaP=()=>{};
  const piloto=leer("mx-piloto.js");
  vm.runInContext(piloto.slice(piloto.indexOf("function pintarShowroom()"),piloto.indexOf("function verFotoFinish()")),ctx);
  ctx.mxGar._s.motos[0].setup.ficha={ganancia:"45",modo:"Dirt",pinon:"21T",escPunch:"Nivel 2",aceiteDel:"200 cSt",aceiteTras:"650 cSt",neumaticoDel:"MX33",estadoNeumaticoDel:"🟢 Nuevo",neumaticoTras:"MX53",estadoNeumaticoTras:"Sin especificar"};
  ctx.pintarShowroom();
  for(const valor of ["45 %","Dirt","21T","Nivel 2","200 cSt","650 cSt","MX33","🟢 Nuevo","MX53"])assert.ok(nodos.showroomSetup.innerHTML.includes(valor),valor);
  ctx.mxGar._s.motos.push({setup:{ficha:{ganancia:"70",neumaticoDel:"Otra"}}});ctx.mxGar._s.idx=1;ctx.pintarShowroom();
  assert.match(nodos.showroomSetup.innerHTML,/70 %/);assert.doesNotMatch(nodos.showroomSetup.innerHTML,/MX33/);
});

test("clonar copia el setup de la misma categoría sin alterar fotos, colores o identidad", () => {
  const {ctx,elementos,almacen}=entorno();
  const destino=ctx.mxGar._s.motos[0];
  const origen={modelo:"Otra",dorsal:"99",disc:destino.disc,setup:{ficha:{ganancia:"78",notas:"ajuste original"}}};
  destino.fotos=["foto propia"]; destino.colores=[{hex:"#f00"}];
  ctx.mxGar._s.motos.push(origen);
  elementos.selClonarSetup={value:"1"};
  ctx.mxGar.clonarSetup();
  const copia=JSON.parse(almacen.mxp_gar_ana)[0];
  assert.equal(copia.disc,destino.disc); assert.equal(copia.dorsal,"7");
  assert.equal(copia.setup.ficha.ganancia,"78");
  assert.deepEqual(copia.fotos,["foto propia"]); assert.equal(copia.colores[0].hex,"#f00");
  destino.setup.ficha.notas="cambiado";
  assert.equal(origen.setup.ficha.notas,"ajuste original");
});

test("rechaza porcentajes inválidos antes de guardar y permite los extremos 0 y 100", () => {
  const {ctx,elementos,almacen,avisos} = entorno();
  elementos.gDisc.value = "MX";
  for (const valor of ["-1","101","1.5"]) {
    elementos.gGyro.value = valor;
    assert.equal(ctx.mxGar.guardarMoto(),false);
    assert.equal(almacen.mxp_gar_ana,undefined);
  }
  elementos.gGyro.value = ""; elementos.gGyro.validity = {badInput:true};
  assert.equal(ctx.mxGar.guardarMoto(),false);
  elementos.gGyro.validity.badInput = false;
  assert.equal(elementos.gGyro.parent.open,true);
  assert.ok(avisos.some(x=>x.includes("entre 0 y 100")));
  elementos.gGyro.value = "0"; elementos.setup_freno.value = "100";
  assert.equal(ctx.mxGar.guardarMoto(),true);
});

test("los cambios rápidos se sincronizan en orden y conservan la última moto activa", async () => {
  const {ctx,elementos} = entorno();
  elementos.gDisc.value = "MX";
  const pendientes = [], datos = [];
  ctx.fetch = (url, opts) => new Promise(resolve => { datos.push(JSON.parse(opts.body)); pendientes.push(resolve); });
  elementos.setup_notas.value = "primera";
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  elementos.setup_notas.value = "segunda";
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(datos.length,1);
  pendientes[0]({ok:true});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(datos.length,2);
  assert.equal(datos[0].setup.ficha.notas,"primera");
  assert.equal(datos[1].setup.ficha.notas,"segunda");
  pendientes[1]({ok:true});
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elementos.gEstadoSetup.textContent,/sincronizados/);
});

test("informa del fallo de sincronización y permite volver a guardar", async () => {
  const {ctx,elementos} = entorno();
  elementos.gDisc.value = "MX";
  let intento = 0;
  ctx.fetch = () => Promise.resolve(++intento === 1 ? {ok:false,status:403} : {ok:true});
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elementos.gEstadoSetup.textContent,/No se pudieron sincronizar.*403/);
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elementos.gEstadoSetup.textContent,/sincronizados/);
});
