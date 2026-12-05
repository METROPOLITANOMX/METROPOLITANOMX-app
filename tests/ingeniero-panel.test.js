"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.join(__dirname,"..");
const pilot=fs.readFileSync(path.join(root,"mx-piloto.js"),"utf8");

function entorno() {
  const nodes={ultimaRespuestaIngenieroP:{},btnRepetirIngenieroP:{},estadoConsolaIngenieroP:{},jefaRespuestaP:{},jefaEstadoP:{},climaEstadoP:{},climaConsejoP:{}};
  const respuestas=[],voces=[];
  const ctx={
    document:{getElementById:id=>nodes[id]},window:{speechSynthesis:{}},console,
    vozP:true,_modoOfflineP:false,modoRally:false,_lipoP:{ms:0,vueltas:0},circId:"METROPOLITANO",
    mxGar:{_s:{hist:[],motos:[{}],idx:0}},tandaActualParaCompartir:()=>null,
    mxJefa:{analizar:(pregunta,contexto,respaldo,destino)=>{nodes[destino].textContent=respaldo;}},
    mxIngeniero:{
      mostrarRespuesta:(texto,etiqueta)=>{respuestas.push({texto,etiqueta});ctx.mostrarUltimaRespuestaIngenieroP(texto,etiqueta);},
      resumenMantenimiento:()=>"Uso de LiPo y desgaste.",humanizarTextoParaVoz:t=>t
    },
    fmt:n=>String(Math.round(n)),formatearDiferenciaMS:n=>String(Math.round(n)),
    vozConsultaIngenieroSegura:()=>true,desbloquearAudioCore(){},hablarEnCola:(...a)=>voces.push(a),
    conexionDisponiblePiloto:()=>true,consultarClimaCircuitoP:async()=>({current:{time:"2026-12-02T15:15",temperature_2m:18,wind_speed_10m:12},hourly:{time:["2026-12-02T15:00"],precipitation_probability:[70]}})
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root,"mx-ficha.js"),"utf8"),ctx);
  vm.runInContext(pilot.slice(pilot.indexOf("var _ultimaRespuestaIngenieroP"),pilot.indexOf("function tandaActualParaCompartir()")),ctx);
  return {ctx,nodes,respuestas,voces};
}

test("analiza la última tanda guardada, excluyendo vueltas con incidencias",()=>{
  const e=entorno();
  e.ctx.mxGar._s.hist=[{vtas:[20000,21000,10000],tandas:[
    {id:"anterior",circId:"METROPOLITANO",inicio:100,desde:0,hasta:2,incidentes:[null,"caida"],setup_snapshot:{ficha:{}}},
    {id:"otra",circId:"OTRO",inicio:200,desde:2,hasta:3}
  ]}];
  e.ctx.consultaRapidaIngenieroP("tanda");
  assert.match(e.nodes.jefaRespuestaP.textContent,/1 vuelta válida.*20000/);
  e.ctx.mostrarUltimaRespuestaIngenieroP(e.nodes.jefaRespuestaP.textContent);
  assert.equal(e.nodes.btnRepetirIngenieroP.disabled,false);
  e.ctx.repetirIngenieroP();
  assert.equal(e.voces.length,1);assert.match(e.voces[0][0],/20000/);
  e.ctx.vozP=false;e.ctx.repetirIngenieroP();assert.match(e.nodes.estadoConsolaIngenieroP.textContent,/Activa la voz/);
});

test("no confunde una sesión activa sin vuelta en curso con la última terminada",()=>{
  const e=entorno();
  e.ctx.tandaActualParaCompartir=()=>({id:"en-curso",fin:0,vueltaActiva:false});
  e.ctx.ingenieroEnPistaP=()=>true;
  e.ctx.mxGar._s.hist=[{vtas:[20000,10000],tandas:[
    {id:"anterior",circId:"METROPOLITANO",inicio:100,fin:150,desde:0,hasta:1},
    {id:"en-curso",circId:"METROPOLITANO",inicio:200,desde:1,hasta:2}
  ]}];
  e.ctx.consultaRapidaIngenieroP("tanda");
  assert.match(e.nodes.jefaRespuestaP.textContent,/Mejor 20000/);
});

test("clima muestra datos reales y una consulta posterior no es pisada por una respuesta tardía",async()=>{
  const e=entorno();
  e.ctx.consultaRapidaIngenieroP("clima");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.nodes.climaConsejoP.textContent,/18 °C.*70 %/);
  let terminar;
  e.ctx.consultarClimaCircuitoP=()=>new Promise(resolve=>{terminar=resolve;});
  e.ctx.consultaRapidaIngenieroP("clima");
  e.ctx.consultarClimaCircuitoP=async()=>({current:{temperature_2m:25,wind_speed_10m:2}});
  e.ctx.consultaRapidaIngenieroP("clima");
  await new Promise(resolve=>setImmediate(resolve));
  terminar({current:{temperature_2m:20,wind_speed_10m:2}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.nodes.climaConsejoP.textContent,/25 °C/);
});

test("el modal de comandos abre, mantiene el foco y vuelve al botón al cerrar",()=>{
  const nodos={modalComandosIngenieroP:{style:{}},btnCerrarComandosP:{},contenidoComandosP:{}}, origen={};
  const document={activeElement:origen,getElementById:id=>nodos[id]};
  [origen,nodos.btnCerrarComandosP,nodos.contenidoComandosP].forEach(el=>{el.focus=()=>{document.activeElement=el;};});
  const ctx={document};vm.createContext(ctx);
  vm.runInContext(pilot.slice(pilot.indexOf("var _comandosIngenieroFocoP"),pilot.indexOf("function guardarNombreIngenieroP()")),ctx);
  ctx.abrirComandosIngenieroP();
  assert.equal(nodos.modalComandosIngenieroP.style.display,"flex");
  assert.equal(document.activeElement,nodos.btnCerrarComandosP);
  let impedido=false;
  ctx.teclasComandosIngenieroP({key:"Tab",shiftKey:true,preventDefault(){impedido=true;}});
  assert.equal(impedido,true);assert.equal(document.activeElement,nodos.contenidoComandosP);
  ctx.teclasComandosIngenieroP({key:"Escape",preventDefault(){}});
  assert.equal(nodos.modalComandosIngenieroP.style.display,"none");
  assert.equal(document.activeElement,origen);
});
