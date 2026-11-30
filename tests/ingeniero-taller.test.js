"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=n=>fs.readFileSync(path.join(__dirname,"..",n),"utf8");

function entorno() {
  const elementos={}, voces=[], listeners={}, ventana={}, moto={id:1};
  let actual=moto, garaje=true, seguro=true, rec;
  const document={visibilityState:"visible",getElementById:id=>elementos[id]||null,addEventListener:(k,f)=>listeners[k]=f};
  class SR {constructor(){rec=this;} start(){this.iniciado=true;} stop(){this.onend();} abort(){this.abortado=true;} }
  const ctx={console,document,window:{speechSynthesis:{},SpeechRecognition:SR,addEventListener:(k,f)=>ventana[k]=f},
    setTimeout:()=>1,clearTimeout(){},desbloquearAudioCore(){},mxCancelarIngeniero(){},_mxSpeechActive:null,
    hablarEnCola:(t,p,o)=>voces.push({t,p,o}),Number,Object,Array,String,Math,RegExp,Error};
  vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("var MX_FICHA_GRUPOS"),core.indexOf("var MX_FICHA_LEGACY")),ctx);
  ctx.MX_FICHA_GRUPOS.forEach(g=>g.campos.forEach(c=>{
    const id=c.id||"setup_"+c.key;
    elementos[id]={value:"",options:(c.opciones||[]).map(o=>({value:Array.isArray(o)?o[0]:o}))};
    if(c.tipo==="porcentaje")elementos[id+"_slider"]={value:""};
  }));
  for(const id of ["ingenieroVista","ingenieroRespuesta","gEstadoSetup","ingenieroTexto"])elementos[id]={textContent:"",value:""};
  elementos.ingenieroTerreno={value:"blanda"};elementos.ingenieroPerfil={value:"tecnica"};elementos.ingenieroModal={style:{}};
  vm.runInContext(leer("mx-ingeniero.js"),ctx);
  ctx.mxIngeniero.init({nombre:()=>"Ana",moto:()=>actual,enGaraje:()=>garaje,vozSegura:()=>seguro});
  return {ctx,el:elementos,voces,listeners,get rec(){return rec;},setMoto:m=>actual=m,setGaraje:v=>garaje=v,setSeguro:v=>seguro=v,
    texto(t){elementos.ingenieroTexto.value=t;ctx.mxIngeniero.consultarTexto();}};
}
test("catálogo distingue modelos, llantas e información no verificada",()=>{
  const e=entorno(),i=e.ctx.mxIngeniero;
  const esperados={blanda:"MX33",media:"MX53",dura:"MX53",arena:"MX14",asfalto:"Supermoto"};
  for(const [terreno,neum] of Object.entries(esperados)){
    const r=i.recomendacion(terreno,"saltos");
    assert.match(r.texto,new RegExp(neum));assert.equal(r.campos.aceiteDel,"300 cSt");assert.equal(r.campos.aceiteTras,"650 cSt");
  }
  const arena=i.recomendacion("arena","tecnica");
  assert.match(arena.campos.neumaticoDel,/MX33/);assert.match(arena.campos.neumaticoTras,/MX14/);assert.match(arena.texto,/V2/);
  assert.match(i.recomendacion("dura","tecnica").texto,/compatibilidad Promoto sin confirmar/);
  assert.equal(i.recomendacion("asfalto","deslizante").campos.modo,undefined);
  assert.match(i.recomendacion("blanda","deslizante").campos.modo,/Dirt/);
});
test("consultas y comandos reconocen las frases y números, con errores explícitos",()=>{
  const i=entorno().ctx.mxIngeniero;
  for(const frase of ["tierra blanda","tierra media","tierra dura","arena","barro","asfalto","supermoto"])assert.equal(i.analizar("Qué neumático pongo para "+frase).tipo,"recomendacion");
  assert.equal(i.analizar("la moto rebota en saltos").perfil,"saltos");
  assert.equal(i.analizar("no gira bien").perfil,"tecnica");
  assert.match(i.analizar("patina mucho").texto,/MX33.*MX53/);
  assert.equal(i.analizar("quiero más velocidad punta").perfil,"rectas");
  assert.equal(i.analizar("rebote en dirección").perfil,"direccion");
  assert.equal(i.analizar("sube MS6X al sesenta por ciento").campos.ganancia,"60");
  assert.equal(i.analizar("sube MS seis equis al sesenta y cinco por ciento").campos.ganancia,"65");
  assert.equal(i.analizar("pon piñón 21T").campos.pinon,"21T");
  assert.equal(i.analizar("horquilla a trescientos").campos.aceiteDel,"300 cSt");
  assert.equal(i.analizar("horquilla a trescientos veinticinco").tipo,"error");
  assert.equal(i.analizar("sube MS6X al 110%").tipo,"error");
  assert.equal(i.analizar("pon piñón 40").tipo,"error");
});
test("aplicar modifica solo la hoja activa, sin guardar ni pisar otros campos",()=>{
  const e=entorno(),i=e.ctx.mxIngeniero;
  e.el.setup_notas.value="No borrar";
  e.texto("Sube MS6X al 60%");
  assert.equal(e.el.gGyro.value,"60");assert.equal(e.el.gGyro_slider.value,"60");
  assert.equal(e.el.setup_notas.value,"No borrar");assert.match(e.el.gEstadoSetup.textContent,/sin guardar/);
  assert.match(e.el.ingenieroRespuesta.textContent,/Hecho Ana/);
  e.texto("Pon los Geomax MX33");assert.match(e.el.setup_neumaticoDel.value,/MX33/);
  e.el.ingenieroTerreno.value="arena";e.el.ingenieroPerfil.value="saltos";i.aplicarVisual();
  assert.match(e.el.setup_neumaticoTras.value,/MX14/);assert.equal(e.el.setup_precargaTras.value,"9 mm");
  assert.match(e.el.ingenieroVista.textContent,/Piñón:.*Punch:.*MS6X:.*Barras:/);
  assert.equal(e.el.setup_notas.value,"No borrar");
  e.setGaraje(false);e.texto("pon piñón 21");assert.match(e.el.ingenieroRespuesta.textContent,/Abre el Garaje/);
  assert.equal(e.el.setup_pinon.value,"");
});
test("una recomendación consultada fuera del garaje puede aplicarse a la misma moto",()=>{
  const e=entorno();e.setGaraje(false);e.texto("neumáticos para arena");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX14/);
  e.setGaraje(true);e.ctx.mxIngeniero.previsualizar();
  e.texto("aplica la recomendación");assert.match(e.el.setup_neumaticoTras.value,/MX14/);
  assert.equal(e.el.gGyro.value,"");
});
test("micrófono rechaza cambios si se cambia de moto y ofrece alternativa ante error",()=>{
  const e=entorno();e.ctx.mxIngeniero.abrir(true);assert.equal(e.rec.iniciado,true);assert.equal(e.rec.lang,"es-ES");
  e.setMoto({id:2});e.rec.onresult({results:[[{transcript:"pon piñón 21"}]]});e.rec.onend();
  assert.match(e.el.ingenieroRespuesta.textContent,/selecciona la moto/);assert.equal(e.el.setup_pinon.value,"");
  e.ctx.mxIngeniero.escuchar();e.rec.onerror({error:"not-allowed"});e.rec.onend();
  assert.match(e.el.ingenieroRespuesta.textContent,/permisos o escribe/);
  e.ctx.window.SpeechRecognition=undefined;e.ctx.mxIngeniero.escuchar();assert.match(e.el.ingenieroRespuesta.textContent,/Escribe/);
});
test("un aviso de pista interrumpe el micrófono y descarta resultados tardíos",()=>{
  const e=entorno();e.ctx.mxIngeniero.abrir(true);const rec=e.rec;
  e.ctx.mxIngeniero.interrumpirEscucha();assert.equal(rec.abortado,true);
  rec.onresult({results:[[{transcript:"pon piñón 21"}]]});rec.onend();
  assert.equal(e.el.setup_pinon.value,"");assert.match(e.el.ingenieroRespuesta.textContent,/aviso de pista/);
});
test("las consultas permanecen en pantalla si la voz no es segura en pista",()=>{
  const e=entorno();e.setSeguro(false);e.texto("tierra blanda");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX33/);assert.match(e.el.ingenieroRespuesta.textContent,/cerca de meta/);assert.equal(e.voces.length,0);
});
