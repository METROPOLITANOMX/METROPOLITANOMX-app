"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=n=>fs.readFileSync(path.join(__dirname,"..",n),"utf8");

function cola() {
  let ahora=100000, siguiente=0, actual=null, cancelaciones=0;
  const timers=new Map(), dichos=[], locuciones=[];
  const speech={speak(u){actual=u;dichos.push(u.text);locuciones.push(u);if(u.onstart)u.onstart();},cancel(){cancelaciones++;const viejo=actual;actual=null;if(viejo&&viejo.onerror)viejo.onerror({error:"interrupted"});}};
  const ctx={console,window:{speechSynthesis:speech},speechSynthesis:speech,Date:{now:()=>ahora},
    setTimeout(fn,ms){const id=++siguiente;timers.set(id,{fn,at:ahora+ms});return id;},clearTimeout:id=>timers.delete(id),
    SpeechSynthesisUtterance:function(t){this.text=t;}};
  vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("var _mxAudioCtx"),core.indexOf("function flashRecord(")),ctx);
  return {ctx,dichos,locuciones,get cancelaciones(){return cancelaciones;},fin(){const u=actual;actual=null;u.onend();},tick(ms){
    const fin=ahora+ms;
    for(;;){let elegido=null;for(const [id,t] of timers)if(t.at<=fin&&(!elegido||t.at<elegido.t.at))elegido={id,t};if(!elegido)break;ahora=elegido.t.at;timers.delete(elegido.id);elegido.t.fn();}
    ahora=fin;
  }};
}
test("formato compartido conserva milésimas y signos incluso bajo un segundo",()=>{
  const ctx={Number,Math,String};vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function formatearMinutosSegundos("),core.indexOf("function hashTxt(")),ctx);
  assert.equal(ctx.formatearMinutosSegundos(74320),"01:14.320");
  assert.equal(ctx.formatearMinutosSegundos(29480),"00:29.480");
  assert.equal(ctx.formatearMinutosSegundos(215),"00:00.215");
  assert.equal(ctx.formatearDiferenciaMS(65120),"+01:05.120");
  assert.equal(ctx.formatearDiferenciaMS(-215),"-00:00.215");
  assert.equal(ctx.fmtCrono(1.235),"00:01.235");
  assert.match(ctx.fmtVoz(29480),/0 minutos, 29 segundos y 480 milésimas/);
});
test("las frases de taller esperan 250 ms y una bandera interrumpe también durante la pausa",()=>{
  const c=cola(),q=c.ctx;q.hablarEnCola("Mira. Primer ajuste; segunda explicación.",3,{natural:true});
  c.tick(5150);assert.deepEqual(c.dichos,["Mira."]);
  assert.equal(c.locuciones[0].rate,1.03);assert.equal(c.locuciones[0].pitch,1.02);
  c.fin();q.hablarEnCola("otro consejo",3);c.tick(249);
  assert.equal(c.dichos.length,1);c.tick(1);assert.equal(c.dichos[1],"Primer ajuste;");
  c.fin();c.tick(100);q.hablarEnCola("bandera",1);
  assert.equal(c.dichos[2],"bandera");c.tick(500);assert.equal(c.dichos.length,3);
});
test("el timbre por respuesta prevalece sobre el perfil vocal seleccionado",()=>{
  const c=cola(),q=c.ctx,voz={nombre:"perfil del piloto"};
  q.window.mxVozPiloto=()=>({voice:voz,pitch:1.2,rate:1.1});
  q.hablarEnCola("respuesta Gemini",3,{pitch:1.05,rate:1.03});
  c.tick(5150);
  assert.equal(c.locuciones[0].voice,voz);assert.equal(c.locuciones[0].pitch,1.05);assert.equal(c.locuciones[0].rate,1.03);
  c.fin();
  q.hablarEnCola("respuesta local",3,{pitch:0.86,rate:0.96});
  c.tick(5150);
  assert.equal(c.locuciones[1].pitch,0.86);assert.equal(c.locuciones[1].rate,0.96);
});
test("la cola prioriza Dirección, conserva la vuelta y separa el consejo cinco segundos de silencio",()=>{
  const c=cola(), q=c.ctx;
  q.hablarEnCola("vuelta",2);q.hablarEnCola("consejo",3);
  q.hablarEnCola("dirección",1);
  c.tick(120);
  assert.deepEqual(c.dichos,["vuelta","dirección"]);assert.equal(c.cancelaciones,1);
  c.fin();assert.deepEqual(c.dichos,["vuelta","dirección","vuelta"]);
  c.fin();c.tick(4999);assert.equal(c.dichos.length,3);
  c.tick(1);c.tick(149);assert.equal(c.dichos.length,3);
  c.tick(1);assert.equal(c.dichos[3],"consejo");
  q.hablarEnCola("siguiente vuelta",2);
  c.tick(120);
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
test("la cola omite una locución idéntica recibida de megafonía y del ingeniero",()=>{
  const c=cola(),q=c.ctx;
  q.hablarEnCola("Vuelta 4, treinta segundos",2);
  c.fin();
  q.hablarEnCola("Vuelta 4, treinta segundos.",1);
  assert.deepEqual(c.dichos,["Vuelta 4, treinta segundos"]);
});
test("una locución inmediata también espera la liberación del micrófono",async()=>{
  const c=cola(),pausas=[],opcionesMicro=[];let liberar;
  c.ctx.window.mxRadioPausarVoz=(pausa,inmediato)=>{
    pausas.push(pausa);
    opcionesMicro.push(inmediato);
    return pausa?new Promise(resolve=>{liberar=resolve;}):null;
  };
  c.ctx.hablarEnCola("Pista abierta",1,{inmediato:true});
  assert.deepEqual(c.dichos,[]);
  assert.deepEqual(opcionesMicro,[undefined]);
  liberar();await new Promise(setImmediate);
  assert.deepEqual(c.dichos,["Pista abierta"]);
  assert.equal(c.locuciones[0].volume,1);
  c.fin();assert.deepEqual(pausas,[true,false]);assert.deepEqual(opcionesMicro,[undefined,undefined]);
});
test("una locución normal espera a que el micrófono se libere",async()=>{
  const c=cola(),pausas=[],opcionesMicro=[];let liberar;
  c.ctx.window.mxRadioPausarVoz=(pausa,inmediato)=>{
    pausas.push(pausa);
    opcionesMicro.push(inmediato);
    return pausa?new Promise(resolve=>{liberar=resolve;}):null;
  };
  c.ctx.hablarEnCola("Pista abierta",1);
  assert.deepEqual(c.dichos,[]);
  liberar();await new Promise(setImmediate);
  assert.deepEqual(c.dichos,["Pista abierta"]);
  assert.equal(c.locuciones[0].volume,1);
  c.fin();assert.deepEqual(pausas,[true,false]);assert.deepEqual(opcionesMicro,[undefined,undefined]);
});
test("una voz del sistema fallida se reintenta con la voz predeterminada",()=>{
  const c=cola(),q=c.ctx,original=q.speechSynthesis.speak,voz={lang:"es-ES"},intentos=[];
  q.window.mxVozPiloto=()=>({voice:voz});
  q.speechSynthesis.speak=u=>{
    intentos.push(u);
    if(intentos.length===1)u.onerror({error:"voice-unavailable"});
    else original(u);
  };
  q.hablarEnCola("Radio lista",1);
  assert.equal(intentos[0].voice,voz);c.tick(120);
  assert.equal(intentos.length,2);assert.equal(intentos[1].voice,undefined);
  assert.deepEqual(c.dichos,["Radio lista"]);c.fin();
});
test("una síntesis fallida antes de iniciar cancela la voz seleccionada y reintenta con la predeterminada",()=>{
  const c=cola(),q=c.ctx,original=q.speechSynthesis.speak,vozSistema={lang:"es-ES"},vozLocal={lang:"es-ES",localService:true},intentos=[];
  q.window.mxVozPiloto=()=>({voice:vozSistema});
  q.speechSynthesis.getVoices=()=>[vozSistema,vozLocal];
  q.speechSynthesis.speak=u=>{
    intentos.push(u);
    if(intentos.length===1)u.onerror({error:"synthesis-failed"});
    else original(u);
  };
  q.hablarEnCola("Pista abierta",3,{inmediato:true});
  assert.equal(intentos[0].voice,vozSistema);
  c.tick(120);
  assert.equal(intentos.length,2);
  assert.equal(intentos[1].voice,undefined);
  assert.equal(c.cancelaciones,1);
  assert.deepEqual(c.dichos,["Pista abierta"]);c.fin();
});
test("una síntesis fallida sin voz seleccionada se reinicia una vez antes de informar",()=>{
  const c=cola(),q=c.ctx,estado={textContent:""},original=q.speechSynthesis.speak,intentos=[];
  q.document={getElementById:()=>estado};
  q.window.mxVozPiloto=()=>({voice:null});
  q.speechSynthesis.speak=u=>{
    intentos.push(u);
    if(intentos.length===1)u.onerror({error:"synthesis-failed"});
    else original(u);
  };
  q.hablarEnCola("Pista abierta",3,{inmediato:true});
  assert.equal(intentos.length,1);
  c.tick(120);
  assert.equal(intentos.length,2);
  assert.equal(c.cancelaciones,1);
  assert.equal(intentos[1].voice,undefined);
  assert.deepEqual(c.dichos,["Pista abierta"]);
  c.fin();
});
test("una síntesis que vuelve a fallar después del reinicio informa el error",()=>{
  const c=cola(),q=c.ctx,estado={textContent:""},intentos=[];
  q.document={getElementById:()=>estado};
  q.window.mxVozPiloto=()=>({voice:null});
  q.speechSynthesis.speak=u=>{
    intentos.push(u);
    u.onerror({error:"synthesis-failed"});
  };
  q.hablarEnCola("Pista abierta",3,{inmediato:true});
  c.tick(120);
  assert.equal(intentos.length,2);
  assert.equal(c.cancelaciones,1);
  assert.match(estado.textContent,/synthesis-failed/);
  assert.deepEqual(c.dichos,[]);
});
test("una locución atascada antes de empezar cancela la síntesis antes de reintentar",()=>{
  const c=cola(),q=c.ctx,original=q.speechSynthesis.speak,intentos=[];
  q.window.mxVozPiloto=()=>({voice:{lang:"es-ES"}});
  q.speechSynthesis.speak=u=>{
    intentos.push(u);
    if(intentos.length>1)original(u);
  };
  q.desbloquearAudioCore();
  assert.equal(intentos.length,0);
  q.hablarEnCola("Pista abierta",1);
  assert.deepEqual(c.dichos,[]);
  c.tick(6000);assert.equal(c.cancelaciones,1);
  c.tick(120);assert.deepEqual(c.dichos,["Pista abierta"]);
  intentos[0].onerror({error:"interrupted"});intentos[0].onend();
  assert.equal(q._mxSpeechActive.texto,"Pista abierta");c.fin();
});
test("cancelar consejos no bloquea la recuperación de una locución de pista",()=>{
  const c=cola(),q=c.ctx,original=q.speechSynthesis.speak;
  let intentos=0;
  q.window.mxVozPiloto=()=>({voice:{lang:"es-ES"}});
  q.speechSynthesis.speak=u=>{if(++intentos===1)u.onerror({error:"voice-unavailable"});else original(u);};
  q.hablarEnCola("Radio lista",1);
  q.mxCancelarIngeniero();c.tick(120);
  assert.deepEqual(c.dichos,["Radio lista"]);c.fin();
});
test("si tampoco arranca la voz predeterminada informa y libera la radio",()=>{
  const c=cola(),q=c.ctx,estado={textContent:""},pausas=[];
  q.window.mxVozPiloto=()=>({voice:{lang:"es-ES"}});
  q.document={getElementById:()=>estado};
  q.window.mxRadioPausarVoz=pausa=>{pausas.push(pausa);};
  q.speechSynthesis.speak=()=>{};
  q.hablarEnCola("Pista abierta",1);c.tick(6000);c.tick(120);c.tick(6000);
  assert.match(estado.textContent,/no inició la voz/);
  assert.deepEqual(pausas,[true,false]);assert.equal(q._mxSpeechActive,null);
  c.tick(10000);assert.equal(estado.textContent,"");
});
test("un fallo de síntesis informa del código y permite repetir inmediatamente",()=>{
  const c=cola(),q=c.ctx,estado={textContent:""};let intentos=0;
  q.document={getElementById:()=>estado};
  q.speechSynthesis.speak=u=>{intentos++;u.onerror({error:"not-allowed"});};
  q.hablarEnCola("Radio lista",1);
  assert.match(estado.textContent,/not-allowed/);
  q.hablarEnCola("Radio lista",1);
  assert.equal(intentos,2);
});
test("la voz automática usa la predeterminada sin forzar otra voz ni reanudar si no está pausada",()=>{
  const c=cola(),q=c.ctx;let reanudaciones=0;
  q.speechSynthesis.getVoices=()=>[{lang:"es-ES"}];
  q.speechSynthesis.resume=()=>{reanudaciones++;};
  q.window.mxVozPiloto=()=>({voice:{lang:"es-ES"}});
  q.desbloquearAudioCore();
  q.hablarEnCola("Radio lista",1,{voice:null});
  assert.equal(c.locuciones[0].voice,undefined);
  assert.equal(reanudaciones,0);c.fin();
  q.speechSynthesis.paused=true;
  q.desbloquearAudioCore();assert.equal(reanudaciones,1);
});
test("si la voz predeterminada no comienza no se repite el mismo intento",()=>{
  const c=cola(),q=c.ctx,estado={textContent:""};let intentos=0;
  q.document={getElementById:()=>estado};
  q.speechSynthesis.speak=()=>{intentos++;};
  q.hablarEnCola("Radio lista",1);c.tick(6000);
  assert.equal(intentos,1);assert.match(estado.textContent,/no inició la voz/);
  assert.equal(q._mxSpeechActive,null);
});
test("un error tras el reintento con la voz predeterminada muestra el error original",()=>{
  const c=cola(),q=c.ctx,intentos=[],estado={textContent:""};
  q.document={getElementById:()=>estado};
  const voz={name:"Voz móvil",lang:"es-MX",localService:false};
  q.window.mxVozPiloto=()=>({voice:voz});
  q.speechSynthesis.speak=u=>{intentos.push(u);u.onerror({error:"synthesis-failed"});};
  q.hablarEnCola("Pista abierta",3,{inmediato:true});
  c.tick(120);
  assert.equal(intentos.length,2);
  assert.equal(intentos[0].voice,voz);
  assert.equal(intentos[1].voice,undefined);
  assert.match(estado.textContent,/synthesis-failed/);
  assert.doesNotMatch(estado.textContent,/Intento 1:/);
  c.tick(9999);assert.notEqual(estado.textContent,"");
  c.tick(1);assert.equal(estado.textContent,"");
});
test("los avisos de audio caducan sin borrar estados nuevos y se limpian al empezar la voz",()=>{
  const c=cola(),q=c.ctx,estado={textContent:""};
  q.document={getElementById:()=>estado};
  q.mxAvisarErrorVoz();assert.match(estado.textContent,/navegador/);
  estado.textContent="Micrófono activo";c.tick(10000);assert.equal(estado.textContent,"Micrófono activo");
  q.mxAvisarErrorVoz();c.tick(9999);assert.notEqual(estado.textContent,"");
  c.tick(1);assert.equal(estado.textContent,"");
  q.mxAvisarErrorVoz();q.hablarEnCola("Radio lista",1);
  assert.equal(estado.textContent,"");c.fin();
});
test("radio y cola coordinan audioend, locución y reinicio después de onend",async()=>{
  const c=cola(),q=c.ctx,instancias=[],comandos=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){this.abortado=true;}}
  q.window.SpeechRecognition=Reconocimiento;q.window.addEventListener=()=>{};
  q.document={visibilityState:"visible",addEventListener(){},getElementById(){return null;}};
  vm.runInContext(leer("mx-radio.js"),q);
  const micro=q.mxRadio.crearMicrofono({nombre:()=>"Boxes",estado(){},procesar:x=>comandos.push(x.tipo)});
  q.window.mxRadioPausarVoz=pausa=>micro.voz(pausa);
  micro.alternar();instancias[0].onstart();
  instancias[0].onresult({resultIndex:0,results:[{0:{transcript:"Boxes me recibes"},isFinal:true}]});
  await new Promise(setImmediate);assert.deepEqual(comandos,["prueba_radio"]);
  q.hablarEnCola("Radio recibida",1);
  assert.equal(instancias[0].abortado,true);assert.deepEqual(c.dichos,[]);
  instancias[0].onaudioend();await new Promise(setImmediate);
  assert.deepEqual(c.dichos,["Radio recibida"]);
  c.fin();c.tick(500);assert.equal(instancias.length,1);
  instancias[0].onend();c.tick(300);assert.equal(instancias.length,2);
  micro.apagar();instancias[1].onend();
});
test("la cola se recupera si el navegador no termina una locución",()=>{
  const c=cola();
  c.ctx.hablarEnCola("Primera vuelta",2);
  c.ctx.hablarEnCola("Segunda vuelta",2);
  c.tick(15000);assert.equal(c.cancelaciones,1);
  c.tick(120);assert.deepEqual(c.dichos,["Primera vuelta","Segunda vuelta"]);
  c.fin();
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
  const ctx={ingenieroOn:true,nombreIngenieroP:"Ingeniero MX",document:{getElementById:()=>boton},localStorage:{setItem:(k,v)=>datos[k]=v},
    desbloquearAudioP(){},mxCancelarIngeniero:()=>cancelados.push("ingeniero")};
  vm.createContext(ctx);const codigo=leer("mx-piloto.js");
  vm.runInContext(codigo.slice(codigo.indexOf("function pintarIngeniero()"),codigo.indexOf("function hablarVueltaP(")),ctx);
  ctx.toggleIngenieroP();assert.equal(datos.mxp_ingeniero,"off");assert.equal(boton["aria-pressed"],"false");assert.deepEqual(cancelados,["ingeniero"]);
  ctx.toggleIngenieroP();assert.equal(datos.mxp_ingeniero,"on");assert.equal(boton["aria-pressed"],"true");assert.deepEqual(cancelados,["ingeniero"]);
});
test("la configuración admite Boxes y reserva los demás prefijos de radio",()=>{
  const datos={}, input={value:""}, estado={textContent:""}, titulo={}, toggle={setAttribute(){}}, botones=[{}];
  const els={nombreIngenieroP:input,estadoNombreIngenieroP:estado,ingenieroTitulo:titulo,btnIngenieroP:toggle,
    apodoIngenieroP:{value:"Jefe"},vozIngenieroP:{value:"perfil_natural"},estiloIngenieroP:{value:"jefa"},configIngenieroP:{open:true},modalConfigIngenieroP:{style:{}}};
  const ctx={console,uid:"ana",ingenieroOn:true,nombreIngenieroP:"Ingeniero MX",detenerEntrenamientoIngenieroP(){},
    _recargaVocesTimerP:null,
    window:{addEventListener(){}},document:{getElementById:id=>els[id],querySelectorAll:q=>q===".ingeniero-nombre"?botones:[],addEventListener(){}},
    localStorage:{setItem:(k,v)=>datos[k]=v,getItem:k=>datos[k]||null}};
  vm.createContext(ctx);const codigo=leer("mx-piloto.js");
  vm.runInContext(codigo.slice(codigo.indexOf("function pintarNombreIngenieroP()"),codigo.indexOf("function toggleIngenieroP()")),ctx);
  input.value="  Jarvis  ";ctx.guardarNombreIngenieroP();
  assert.equal(datos.mxp_nombre_ingeniero_ana,"Jarvis");assert.equal(botones[0].textContent,"🎙️ Hablar con Jarvis");
  assert.equal(datos.vozIngeniero,"perfil_natural");assert.equal(datos.estiloIngeniero,"jefa");
  assert.equal(toggle.textContent,"🎙️ Jarvis: ON");assert.equal(titulo.textContent,"🎙️ Jarvis");
  input.value="Boxes";ctx.guardarNombreIngenieroP();assert.equal(datos.mxp_nombre_ingeniero_ana,"Boxes");
  input.value="Director equipo";ctx.guardarNombreIngenieroP();assert.match(estado.textContent,/reservados/);
  input.value="";ctx.guardarNombreIngenieroP();assert.match(estado.textContent,/letras o números/);
});
function entrenamiento() {
  const datos={},elementos={estadoNombreIngenieroP:{textContent:""},btnEntrenarIngenieroP:{disabled:false},nombreIngenieroP:{value:""}},pausas=[],timers=[];
  let rec,falla=false;
  class SR {constructor(){rec=this;} start(){this.iniciado=true;} stop(){this.detenido=true;this.onend();} abort(){this.abortado=true;this.onend();}}
  const c={console,Promise,Array,JSON,String,window:{SpeechRecognition:SR,mxRadioTallerCambio:p=>{pausas.push(p);return Promise.resolve();}},
    document:{getElementById:id=>elementos[id]},nombreIngenieroP:"Yiyi",_mxSpeechActive:null,
    mxRegistrarCapturaVoz:()=>()=>{},
    localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{if(falla)throw Error("sin espacio");datos[k]=v;}},
    setTimeout:(f,ms)=>{timers.push({f,ms});return timers.length;},clearTimeout(){}};
  vm.createContext(c);const codigo=leer("mx-piloto.js");
  vm.runInContext(codigo.slice(codigo.indexOf("function normalizarAliasIngenieroP("),codigo.indexOf("function pintarVocesIngenieroP()")),c);
  return {c,datos,elementos,pausas,timers,get rec(){return rec;},fallar:()=>falla=true};
}
test("entrenamiento guarda alternativas normalizadas y las vincula al nombre",async()=>{
  const e=entrenamiento();e.c.entrenarNombreIngenieroP();await new Promise(setImmediate);
  assert.equal(e.rec.lang,"es-ES");assert.equal(e.rec.maxAlternatives,10);assert.equal(e.timers[0].ms,3000);
  e.rec.onresult({results:[[{transcript:"Yíyi."},{transcript:"Yi Yi"},{transcript:"YIYI"},{transcript:"Director"}]]});
  assert.equal(e.elementos.nombreIngenieroP.value,"Yíyi");
  assert.deepEqual(JSON.parse(e.datos["aliasFonéticosIngeniero"]),["yiyi","yi yi","director"]);
  assert.deepEqual(Array.from(e.c.cargarAliasIngenieroP()),["yiyi","yi yi","director"]);
  e.c.nombreIngenieroP="Jarvis";assert.deepEqual(Array.from(e.c.cargarAliasIngenieroP()),[]);
  e.timers[0].f();assert.equal(e.rec.detenido,true);assert.deepEqual(e.pausas,[true,false]);assert.equal(e.elementos.btnEntrenarIngenieroP.disabled,false);
});
test("entrenamiento cancela resultados tardíos y muestra fallos de almacenamiento",async()=>{
  const e=entrenamiento();e.c.entrenarNombreIngenieroP();await new Promise(setImmediate);
  e.c.detenerEntrenamientoIngenieroP();
  e.rec.onresult({results:[[{transcript:"Jarvis"}]]});
  assert.equal(e.datos["aliasFonéticosIngeniero"],undefined);assert.deepEqual(e.pausas,[true,false]);
  e.c.entrenarNombreIngenieroP();await new Promise(setImmediate);e.fallar();
  e.rec.onresult({results:[[{transcript:"Yiyi"}]]});
  assert.match(e.elementos.estadoNombreIngenieroP.textContent,/No se pudo guardar/);e.rec.onend();
});
test("cancelar mientras la radio libera el micrófono no inicia el entrenamiento",async()=>{
  const e=entrenamiento();let resolver;
  e.c.window.mxRadioTallerCambio=p=>{e.pausas.push(p);return p?new Promise(r=>resolver=r):Promise.resolve();};
  e.c.entrenarNombreIngenieroP();await Promise.resolve();e.c.detenerEntrenamientoIngenieroP();
  resolver();await new Promise(setImmediate);
  assert.equal(e.rec,undefined);assert.deepEqual(e.pausas,[true,false]);assert.equal(e.elementos.btnEntrenarIngenieroP.disabled,false);
});
test("los permisos denegados se muestran y la radio se libera",async()=>{
  const e=entrenamiento();e.c.entrenarNombreIngenieroP();await new Promise(setImmediate);
  e.rec.onerror({error:"not-allowed"});e.rec.onend();
  assert.match(e.elementos.estadoNombreIngenieroP.textContent,/permiso de micrófono denegado/);
  assert.deepEqual(e.pausas,[true,false]);assert.equal(e.elementos.btnEntrenarIngenieroP.disabled,false);
});
test("la cola avisa al dictado antes de mensajes prioritarios",()=>{
  const c=cola();let cortes=0;c.ctx.mxIngeniero={interrumpirEscucha:()=>cortes++};
  c.ctx.hablarEnCola("consejo",3);assert.equal(cortes,0);
  c.ctx.hablarEnCola("vuelta",2);assert.equal(cortes,1);
  c.ctx.hablarEnCola("dirección",1);c.tick(120);assert.equal(cortes,2);
});
test("el trato respeta la pausa de 45 segundos y las excepciones",()=>{
  const c=cola(),codigo=leer("mx-piloto.js");
  c.ctx.miNom="Ana";c.ctx.getTratoPiloto=()=>"Jefa";
  vm.runInContext(codigo.slice(codigo.indexOf("var ultimoUsoNombreMs"),codigo.indexOf("function guardarApodoIngenieroP()")),c.ctx);
  const q=c.ctx;
  q.hablarEnCola("Pista abierta, Jefa, radio operativa.",1,{trato:"siempre"});
  assert.equal(c.dichos[0],"Pista abierta, Jefa, radio operativa.");c.fin();
  q.hablarEnCola("Bandera amarilla",1);assert.equal(c.dichos[1],"Bandera amarilla");c.fin();
  q.hablarEnCola("Vuelta 2, treinta segundos",2,{trato:"nunca"});assert.equal(c.dichos[2],"Vuelta 2, treinta segundos");c.fin();
  q.hablarEnCola("Tanda detenida, Jefa, mejor vuelta.",1,{trato:"siempre"});assert.match(c.dichos[3],/Jefa/);c.fin();
  c.tick(45000);q.hablarEnCola("Jefa, precaución",1);assert.equal(c.dichos[4],"precaución");c.fin();
  c.tick(1);q.hablarEnCola("Ritmo constante",1);assert.equal(c.dichos[5],"Jefa, Ritmo constante");c.fin();
  q.hablarEnCola("Vas en cabeza",1,{trato:"siempre"});assert.equal(c.dichos[6],"Jefa, Vas en cabeza");c.fin();
  q.hablarEnCola("Batería reiniciada, Jefa, listo.",1);assert.equal(c.dichos[7],"Batería reiniciada, listo.");
});
test("un consejo cancelado no consume el intervalo del trato",()=>{
  const c=cola(),codigo=leer("mx-piloto.js");c.ctx.miNom="Ana";c.ctx.getTratoPiloto=()=>"Ana";
  vm.runInContext(codigo.slice(codigo.indexOf("var ultimoUsoNombreMs"),codigo.indexOf("function guardarApodoIngenieroP()")),c.ctx);
  c.ctx.hablarEnCola("Consejo",3,{valido:()=>false});c.tick(5200);
  assert.equal(c.ctx.ultimoUsoNombreMs,0);
  c.ctx.hablarEnCola("Aviso",1);assert.equal(c.dichos[0],"Ana, Aviso");
});
test("el intervalo comienza al iniciar la voz, no al encolarla",()=>{
  const c=cola(),codigo=leer("mx-piloto.js");c.ctx.miNom="Ana";c.ctx.getTratoPiloto=()=>"Ana";
  vm.runInContext(codigo.slice(codigo.indexOf("var ultimoUsoNombreMs"),codigo.indexOf("function guardarApodoIngenieroP()")),c.ctx);
  let locucion;c.ctx.speechSynthesis.speak=u=>{locucion=u;};
  c.ctx.hablarEnCola("Aviso",1);
  assert.equal(c.ctx.ultimoUsoNombreMs,0);
  c.tick(4000);locucion.onstart();assert.equal(c.ctx.ultimoUsoNombreMs,104000);
});
function logicaCaidaIngeniero() {
  const codigo=leer("mx-ingeniero.js"),frases=[],temporizadores=[];
  let caidas=0,datos={sesionId:"tanda-1",lecturaActual:null,velocidadMaxima:18.4,vueltasTotales:3,tiempoTranscurridoMs:45000};
  const c={cfg:{enPista:()=>true,telemetria:()=>datos,contextoPista:()=>({}),registrarCaida:()=>{caidas++;return Promise.resolve();}},
    window:{},console,Number,Math,String,Date,Promise,
    setTimeout:(fn,ms)=>{temporizadores.push({fn,ms,activo:true});return temporizadores.length;},
    clearTimeout:id=>{if(temporizadores[id-1])temporizadores[id-1].activo=false;},
    responder:texto=>frases.push(texto),notificarEstadoRadio(){},estado(){}};
  vm.createContext(c);
  const vars=codigo.slice(codigo.indexOf("var preguntaCaida = null"),codigo.indexOf("var _geminiApiKey"));
  const funcs=codigo.slice(codigo.indexOf("function normalizar(s)"),codigo.indexOf("function terrenoTexto("));
  vm.runInContext(vars+funcs,c);
  return {c,frases,temporizadores,get caidas(){return caidas;},datos};
}
test("la caída pide confirmación, registra una sola vez y desbloquea al volver a rodar",async()=>{
  const x=logicaCaidaIngeniero(),m={roll:70,spd:0,gx:0,gy:0,gz:1};
  x.c.actualizarSensores(m,1000);x.c.actualizarSensores(m,2500);
  assert.deepEqual(x.frases,["¿Es una caída?"]);
  assert.notEqual(x.c.preguntaCaida,null);
  assert.equal(x.c.resolverPreguntaCaida("Sí",true,true),true);
  await new Promise(setImmediate);
  assert.equal(x.caidas,1);assert.equal(x.frases[1],"Caída anotada");
  x.c.actualizarSensores(m,3000);assert.equal(x.caidas,1);
  x.c.actualizarSensores({roll:0,spd:6,gx:0,gy:0,gz:1},4000);
  x.c.actualizarSensores({roll:0,spd:6,gx:0,gy:0,gz:1},4700);
  assert.equal(x.c.preguntaCaida,null);
  x.c.actualizarSensores(m,4800);x.c.actualizarSensores(m,6300);
  assert.notEqual(x.c.preguntaCaida,null);
});
test("los comandos rápidos contestan con datos locales sin consultar Gemini",()=>{
  const x=logicaCaidaIngeniero();
  assert.equal(x.c.comandoRapido("velocidad",true,true),true);
  assert.match(x.frases[0],/18\.4 kilómetros por hora/);
  assert.equal(x.c.comandoRapido("caída",true,true),true);
  return new Promise(setImmediate).then(()=>{
    assert.equal(x.caidas,1);assert.equal(x.frases[1],"Caída anotada");
  });
});
test("las respuestas de pista quedan limitadas a una frase de hasta 15 palabras",()=>{
  const codigo=leer("mx-ingeniero.js"),c={String};
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function limitarFrases("),codigo.indexOf("function motivoBloqueoGemini(")),c);
  const respuesta=c.limitarPalabrasEnPista("Velocidad actual 18.4 km/h. Mantén el ritmo y revisa la batería después de la manga.",15);
  assert.ok(respuesta.trim().split(/\s+/).length<=15);
  assert.equal((respuesta.match(/[.!?](?:\s|$)/g)||[]).length,1);
});
test("el récord de tanda exige mejorar una vuelta válida anterior",()=>{
  const codigo=leer("mx-piloto.js"),ctx={Number,Array,Math};vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function esRecordTandaP("),codigo.indexOf("function cantarVueltaAmistosa(")),ctx);
  assert.equal(ctx.esRecordTandaP([30000,29000],29000),true);
  assert.equal(ctx.esRecordTandaP([29000,29000],29000),false);
  assert.equal(ctx.esRecordTandaP([{ms:30000,manual:true},29000],29000),false);
  assert.equal(ctx.esRecordTandaP([30000,{ms:29000,incidente:"caida"}],29000),false);
});
test("la megafonía de Dirección identifica los cantos de vuelta destinados a un piloto",async()=>{
  const codigo=leer("mx-director-carrera.js"), envios=[], programados=[];
  const ctx={FB:"/circuito",ahoraSrv:()=>1000,Math,JSON,tokenRadioDir:()=>Promise.resolve(""),document:{getElementById:()=>null},
    mxProgramarAudioPista:(...args)=>programados.push(args),fetch:(url,opt)=>{envios.push({url,datos:JSON.parse(opt.body)});return Promise.resolve({ok:true});}};
  vm.createContext(ctx);
  ctx.fetchCarreraFirebase=ctx.fetch;
  vm.runInContext(codigo.slice(codigo.indexOf("function hablarYAntenas("),codigo.indexOf("function ejecutarComandoVozDirector(")),ctx);
  await ctx.hablarYAntenas("Ana, 30 segundos",false,true,false,"VUELTA","ana");
  assert.equal(programados.length,1);assert.equal(programados[0][2],false);assert.equal(programados[0][3],"Ana, 30 segundos");
  assert.equal(envios[0].datos.playAt,programados[0][1]);
  assert.equal(envios[0].datos.tipo,"VUELTA");assert.equal(envios[0].datos.destinoUid,"ana");
  await ctx.hablarYAntenas("Bandera amarilla",true,true,true);
  assert.equal(programados.length,2);
  assert.equal(envios[1].datos.destinoUid,"");assert.equal(envios[1].datos.texto,"Bandera amarilla");
});
test("la megafonía muestra el error cuando Firebase rechaza el envío",async()=>{
  const codigo=leer("mx-director-carrera.js"),estado={textContent:""},programados=[],ctx={FB:"/circuito",ahoraSrv:()=>1000,Math,JSON,console,
    tokenRadioDir:()=>Promise.resolve(""),document:{getElementById:()=>estado},mxProgramarAudioPista:(...args)=>programados.push(args),
    fetch:()=>Promise.resolve({ok:false,status:403})};
  vm.createContext(ctx);
  ctx.fetchCarreraFirebase=ctx.fetch;
  vm.runInContext(codigo.slice(codigo.indexOf("function hablarYAntenas("),codigo.indexOf("function ejecutarComandoVozDirector(")),ctx);
  await ctx.hablarYAntenas("Pista abierta",false);
  assert.equal(programados.length,1);
  assert.match(estado.textContent,/HTTP 403.*inicia sesión Firebase/);
});
test("en amistosa se canta la propia vuelta una sola vez y no se repiten datos antiguos",()=>{
  const codigo=leer("mx-piloto.js"), dichos=[];
  let ahora=100000;
  const ctx={_vozAmistosaSesion:"",_vozAmistosaVueltas:0,_vozAmistosaPaso:0,
    ahoraSrv:()=>ahora,fmtVoz:ms=>ms+" ms",hablarVueltaP:t=>dichos.push(t),Number,Array};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function cantarVueltaAmistosa("),codigo.indexOf("function evaluarIngeniero(")),ctx);
  const sala={estado:"EN_CURSO",heatId:"a"},p={vueltas:1,tsUltimoPaso:90000,ultimaMs:30000,tiempos:[]};
  ctx.cantarVueltaAmistosa(sala,p,"1234");assert.equal(dichos.length,0);
  p.vueltas=2;p.tsUltimoPaso=100000;p.tiempos=[{ms:30000,manual:true}];
  ctx.cantarVueltaAmistosa(sala,p,"1234");ctx.cantarVueltaAmistosa(sala,p,"1234");
  assert.deepEqual(dichos,["Vuelta 2, 30000 ms, tiempo manual aproximado"]);
  ahora=120001;p.vueltas=3;p.tsUltimoPaso=110000;ctx.cantarVueltaAmistosa(sala,p,"1234");
  assert.equal(dichos.length,1);
  ctx.cantarVueltaAmistosa({...sala,heatId:"b"},p,"1234");assert.equal(dichos.length,1);
});
function inteligencia() {
  const ctx={Number,Array,Object,Math,JSON};vm.createContext(ctx);
  const core=leer("mx-core.js");vm.runInContext(core.slice(core.indexOf("function formatearMinutosSegundos("),core.indexOf("function hashTxt(")),ctx);
  const f=leer("mx-ficha.js");vm.runInContext(f.slice(f.indexOf("function mxEstadisticasTanda("),f.indexOf("function mxGenerarTandaCanvas(")),ctx);return ctx;
}
test("detecta patrones y excluye vueltas inválidas o manuales",()=>{
  const x=inteligencia();
  assert.match(x.mxConsejoEnPista([32000,31000,30000]),/progresión/);
  assert.match(x.mxConsejoEnPista([30000,30100,30050,30080]),/constante/);
  assert.match(x.mxConsejoEnPista([30000,30700,30800]),/regularidad/);
  assert.match(x.mxConsejoEnPista([30000,30000,30000,31000,31000,31000]),/cayendo/);
  assert.equal(x.mxConsejoEnPista([32000,{ms:31000,manual:true},30000]),"");
  assert.equal(x.mxConsejoEnPista([32000,{ms:31000,incidente:"caida"},30000]),"");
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
  const ctx={Number,Array,Math,ingenieroOn:true,nombreIngenieroP:"Ingeniero MX",_ingenieroSesion:"",_ingenieroPaso:0,_ingenieroUltimoConsejo:-3,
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
