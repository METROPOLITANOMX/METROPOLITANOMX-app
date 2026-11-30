"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=n=>fs.readFileSync(path.join(__dirname,"..",n),"utf8");

function cola() {
  let ahora=100000, siguiente=0, actual=null, cancelaciones=0;
  const timers=new Map(), dichos=[];
  const speech={speak(u){actual=u;dichos.push(u.text);},cancel(){cancelaciones++;const viejo=actual;actual=null;if(viejo&&viejo.onerror)viejo.onerror({error:"interrupted"});}};
  const ctx={console,window:{speechSynthesis:speech},speechSynthesis:speech,Date:{now:()=>ahora},
    setTimeout(fn,ms){const id=++siguiente;timers.set(id,{fn,at:ahora+ms});return id;},clearTimeout:id=>timers.delete(id),
    SpeechSynthesisUtterance:function(t){this.text=t;}};
  vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("var _mxAudioCtx"),core.indexOf("function flashRecord(")),ctx);
  return {ctx,dichos,get cancelaciones(){return cancelaciones;},fin(){const u=actual;actual=null;u.onend();},tick(ms){
    const fin=ahora+ms;
    for(;;){let elegido=null;for(const [id,t] of timers)if(t.at<=fin&&(!elegido||t.at<elegido.t.at))elegido={id,t};if(!elegido)break;ahora=elegido.t.at;timers.delete(elegido.id);elegido.t.fn();}
    ahora=fin;
  }};
}
test("la cola prioriza Dirección, conserva la vuelta y separa el consejo cinco segundos de silencio",()=>{
  const c=cola(), q=c.ctx;
  q.hablarEnCola("vuelta",2);q.hablarEnCola("consejo",3);
  q.hablarEnCola("dirección",1);
  assert.deepEqual(c.dichos,["vuelta","dirección"]);assert.equal(c.cancelaciones,1);
  c.fin();assert.deepEqual(c.dichos,["vuelta","dirección","vuelta"]);
  c.fin();c.tick(4999);assert.equal(c.dichos.length,3);
  c.tick(1);c.tick(149);assert.equal(c.dichos.length,3);
  c.tick(1);assert.equal(c.dichos[3],"consejo");
  q.hablarEnCola("siguiente vuelta",2);
  assert.equal(c.dichos[4],"siguiente vuelta");assert.equal(c.cancelaciones,2);
  q.mxCancelarIngeniero();assert.equal(c.dichos[4],"siguiente vuelta");
});
test("otros avisos reinician el silencio y el consejo obsoleto no se reproduce",()=>{
  const c=cola(),q=c.ctx;let vigente=true;
  q.hablarEnCola("vuelta",2);q.hablarEnCola("consejo",3,{valido:()=>vigente});
  c.fin();c.tick(3000);q.hablarEnCola("bandera",1);c.fin();
  c.tick(4999);assert.deepEqual(c.dichos,["vuelta","bandera"]);
  vigente=false;c.tick(200);assert.deepEqual(c.dichos,["vuelta","bandera"]);
});
test("el pulso Bluetooth dura 150 ms y el apagado no borra avisos obligatorios",()=>{
  const c=cola(),q=c.ctx,tiempos=[];
  q._mxAudioCtx={state:"running",currentTime:20,destination:{},createGain:()=>({gain:{},connect(){},disconnect(){}}),
    createOscillator:()=>({frequency:{},connect(){},disconnect(){},start:t=>tiempos.push(t),stop:t=>tiempos.push(t)})};
  q.hablarEnCola("consejo",3);c.tick(5000);
  assert.ok(Math.abs((tiempos[1]-tiempos[0])-.15)<1e-9);
  q.hablarEnCola("bandera",1);q.hablarEnCola("vuelta",2);q.mxCancelarIngeniero();c.tick(200);
  assert.deepEqual(c.dichos,["bandera"]);c.fin();assert.deepEqual(c.dichos,["bandera","vuelta"]);
});
test("el interruptor guarda su estado y solo cancela el ingeniero",()=>{
  const datos={},boton={setAttribute(k,v){this[k]=v;}},cancelados=[];
  const ctx={ingenieroOn:true,document:{getElementById:()=>boton},localStorage:{setItem:(k,v)=>datos[k]=v},
    desbloquearAudioP(){},mxCancelarIngeniero:()=>cancelados.push("ingeniero")};
  vm.createContext(ctx);const codigo=leer("mx-piloto.js");
  vm.runInContext(codigo.slice(codigo.indexOf("function pintarIngeniero()"),codigo.indexOf("function hablarVueltaP(")),ctx);
  ctx.toggleIngenieroP();assert.equal(datos.mxp_ingeniero,"off");assert.equal(boton["aria-pressed"],"false");assert.deepEqual(cancelados,["ingeniero"]);
  ctx.toggleIngenieroP();assert.equal(datos.mxp_ingeniero,"on");assert.equal(boton["aria-pressed"],"true");assert.deepEqual(cancelados,["ingeniero"]);
});
test("la cola avisa al dictado antes de mensajes prioritarios",()=>{
  const c=cola();let cortes=0;c.ctx.mxIngeniero={interrumpirEscucha:()=>cortes++};
  c.ctx.hablarEnCola("consejo",3);assert.equal(cortes,0);
  c.ctx.hablarEnCola("vuelta",2);assert.equal(cortes,1);
  c.ctx.hablarEnCola("dirección",1);assert.equal(cortes,2);
});
function inteligencia() {
  const ctx={Number,Array,Object,Math,JSON};vm.createContext(ctx);
  const f=leer("mx-ficha.js");vm.runInContext(f.slice(f.indexOf("function mxEstadisticasTanda("),f.indexOf("function mxGenerarTandaCanvas(")),ctx);return ctx;
}
test("detecta patrones y excluye vueltas inválidas o manuales",()=>{
  const x=inteligencia();
  assert.match(x.mxConsejoEnPista([32000,31000,30000]),/progresión/);
  assert.match(x.mxConsejoEnPista([30000,30100,30050,30080]),/constante/);
  assert.match(x.mxConsejoEnPista([30000,30700,30800]),/regularidad/);
  assert.match(x.mxConsejoEnPista([30000,30000,30000,31000,31000,31000]),/cayendo/);
  assert.equal(x.mxConsejoEnPista([32000,{ms:31000,manual:true},30000]),"");
});
test("recomendaciones usan el snapshot y comparan medias sin atribuir causalidad",()=>{
  const x=inteligencia(), setup={ficha:{ganancia:"96"}};
  let r=x.mxInformeIngeniero([10000,30000,10000],setup,{stats:{media:16000},cambios:[{campo:"MS6X Gain",antes:"86",despues:"96"}]}).join(" ");
  assert.match(r,/regularidad baja/i);assert.match(r,/100 %/);assert.match(r,/MS6X Gain \(86 → 96\)/);assert.match(r,/más lento/);assert.match(r,/pista y batería/);
  r=x.mxInformeIngeniero([30000,30000,30000,30600,30600,30600],setup,null).join(" ");
  assert.match(r,/temperatura/);assert.match(r,/poca mejora/);
  assert.match(x.mxInformeIngeniero([10000],null,null).join(" "),/no registrado/);
});
test("el ingeniero respeta cadencia, corte al 60 % y no analiza reinicios o vueltas manuales",()=>{
  let ahora=1000, encolados=[];
  const ctx={Number,Array,Math,ingenieroOn:true,_ingenieroSesion:"",_ingenieroPaso:0,_ingenieroUltimoConsejo:-3,
    document:{getElementById:()=>null},mxCancelarIngeniero(){},hablarEnCola:(t,p,o)=>encolados.push({t,p,o}),
    mxConsejoEnPista:inteligencia().mxConsejoEnPista,tandaIngenieroActiva:()=>true};
  vm.createContext(ctx);const codigo=leer("mx-piloto.js");
  vm.runInContext(codigo.slice(codigo.indexOf("function pintarIngeniero()"),codigo.indexOf("function tandaIngenieroActiva(")),ctx);
  const clock=()=>ahora;
  ctx.evaluarIngeniero("s",[32000,31000,30000],1000,true,clock,false);assert.equal(encolados.length,1);
  ahora=1000+18600;assert.equal(encolados[0].o.valido(),true);
  ahora++;assert.equal(encolados[0].o.valido(),false);
  ahora=30000;ctx.evaluarIngeniero("s",[32000,31000,30000,29000],30000,true,clock,false);assert.equal(encolados.length,1);
  ahora=40000;ctx.evaluarIngeniero("s",[32000,31000,30000,29000,28000,27000],40000,true,clock,false);assert.equal(encolados.length,2);
  ahora=50000;ctx.evaluarIngeniero("s",[{ms:30000,ts:40000}],50000,true,clock,false);assert.equal(encolados.length,2);
});
