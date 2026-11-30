"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const ctx={};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),ctx);
const analizar=(texto,nombre="Jarvis")=>JSON.parse(JSON.stringify(ctx.mxRadio.analizar(texto,nombre)));

test("los canales solo se activan al principio y los prefijos reservados no son el ingeniero",()=>{
  assert.equal(analizar("la pista está mal, director caída"),null);
  assert.equal(analizar("jarvises caída"),null);
  assert.equal(analizar("Jarvis", "Jarvis"),null);
  assert.deepEqual(analizar("Boxes entro", "Boxes"),{tipo:"boxes"});
  assert.deepEqual(analizar("Boxes cambio de batería", "Jarvis"),{tipo:"boxes",bateria:true});
  assert.deepEqual(analizar("Pilotos curva 3 deslizante"),{tipo:"aviso",texto:"curva 3 deslizante"});
  assert.deepEqual(analizar("Director, caída en curva 5"),{tipo:"amarilla",zona:"curva 5"});
  assert.equal(analizar("Jarvis,"),null);
  assert.deepEqual(analizar("Pique ¡vamos!", "Jarvis"),{tipo:"pique",texto:"vamos"});
});

test("el micrófono ignora resultados tardíos y espera a que termine el audio antes de reiniciar",async()=>{
  const instancias=[], temporizadores=[], estados=[], comandos=[];
  class Reconocimiento {
    constructor(){ instancias.push(this); }
    start(){ this.iniciado=true; }
    abort(){ this.abortado=true; }
  }
  const doc={visibilityState:"visible",addEventListener(){}};
  const win={SpeechRecognition:Reconocimiento,addEventListener(){}};
  const contexto={window:win,document:doc,console,
    setTimeout(fn){temporizadores.push(fn);return temporizadores.length;},
    clearTimeout(id){temporizadores[id-1]=null;}};
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Jarvis",estado:(...x)=>estados.push(x),procesar:x=>comandos.push(x)});
  micro.alternar();
  const primero=instancias[0];
  assert.equal(primero.lang,"es-ES");
  assert.equal(primero.continuous,true);
  micro.voz(true);
  assert.equal(primero.abortado,true);
  primero.onresult({resultIndex:0,results:[{0:{transcript:"Director caída"},isFinal:true}]});
  await Promise.resolve();
  assert.equal(comandos.length,0);
  micro.voz(false);
  assert.equal(temporizadores.length,0);
  primero.onend();
  assert.equal(temporizadores.length,1);
  temporizadores[0]();
  const segundo=instancias[1];
  segundo.onresult({resultIndex:0,results:[{0:{transcript:"Jarvis modo ataque"},isFinal:true}]});
  await Promise.resolve();
  assert.equal(comandos[0].tipo,"ataque");
  micro.apagar();
  assert.equal(segundo.abortado,true);
  assert.equal(estados[estados.length-1][1],false);
});

test("el micrófono se apaga ante permisos denegados y al ocultar la página",()=>{
  const instancias=[], eventos={}, estados=[];
  class Reconocimiento {
    constructor(){ instancias.push(this); }
    start(){}
    abort(){ this.abortado=true; }
  }
  const doc={visibilityState:"visible",addEventListener:(nombre,fn)=>eventos[nombre]=fn};
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},document:doc,console,setTimeout,clearTimeout};
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Jarvis",estado:(...x)=>estados.push(x),procesar(){}});
  micro.alternar();
  instancias[0].onerror({error:"not-allowed"});
  assert.equal(estados[estados.length-1][1],false);
  assert.match(estados[estados.length-1][0],/permisos/);
  instancias[0].onend();
  micro.alternar();
  doc.visibilityState="hidden";
  eventos.visibilitychange();
  assert.equal(instancias[1].abortado,true);
  assert.equal(estados[estados.length-1][1],false);
});
test("el taller espera a que el reconocimiento continuo haya liberado el micrófono",async()=>{
  const instancias=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){this.abortado=true;}}
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    document:{visibilityState:"visible",addEventListener(){}},console,setTimeout,clearTimeout,Promise};
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Jarvis",estado(){},procesar(){}});
  micro.alternar();
  let listo=false;
  const libre=micro.taller(true).then(()=>{listo=true;});
  await Promise.resolve();
  assert.equal(instancias[0].abortado,true);assert.equal(listo,false);
  instancias[0].onend();await libre;
  assert.equal(listo,true);
  micro.apagar();
});
test("Dirección distingue revisión, zona, bandera verde e información",()=>{
  assert.deepEqual(analizar("Director accidente en la curva 5"),{tipo:"amarilla",zona:"la curva 5"});
  assert.deepEqual(analizar("Director bandera amarilla"),{tipo:"amarilla",zona:"pista"});
  assert.equal(analizar("Director revisar toque en curva 5").tipo,"revision");
  assert.deepEqual(analizar("Director todo despejado"),{tipo:"verde"});
  assert.deepEqual(analizar("Director nada"),{tipo:"desconocido"});
});
test("el canal privado reconoce estrategia e incidentes sin inventar bandera azul",()=>{
  assert.deepEqual(analizar("Jarvis me he caído"),{tipo:"incidente",incidente:"caida"});
  assert.deepEqual(analizar("Jarvis tengo tráfico"),{tipo:"incidente",incidente:"trafico"});
  assert.equal(analizar("Jarvis patina").tipo,"nota");
  assert.equal(analizar("Jarvis qué reglaje hago si patina").tipo,"consulta");
  assert.deepEqual(analizar("Jarvis objetivo 21,5"),{tipo:"objetivo",ms:21500});
  assert.deepEqual(analizar("Jarvis objetivo 21 punto 53"),{tipo:"objetivo",ms:21530});
  assert.equal(analizar("Jarvis objetivo 0").tipo,"invalido");
  assert.equal(analizar("Jarvis bandera azul").tipo,"azul");
  assert.equal(analizar("Jarvis modo ataque").tipo,"ataque");
  assert.equal(analizar("Jarvis gaps").tipo,"gaps");
});
test("el canal sincroniza por sesión, no repite eventos y cierra la sala anterior",()=>{
  const fuentes=[], recibidos=[], errores=[];
  class Fuente {
    constructor(url){this.url=url;this.listeners={};fuentes.push(this);}
    addEventListener(tipo,fn){this.listeners[tipo]=fn;}
    close(){this.cerrada=true;}
    emitir(tipo,path,data){this.listeners[tipo]({type:tipo,data:JSON.stringify({path,data})});}
  }
  const contexto={EventSource:Fuente,encodeURIComponent,JSON,Object,Math,Number,Error};
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const feed=contexto.mxRadio.crearFeed("/radio",(_,nuevos)=>recibidos.push(...nuevos.map(x=>x.texto)),e=>errores.push(e));
  feed.conectar("amistosa:1234:manga");
  assert.match(decodeURIComponent(fuentes[0].url),/equalTo="amistosa:1234:manga"/);
  fuentes[0].emitir("put","/",{a:{ts:10,texto:"primero"}});
  fuentes[0].emitir("put","/",{a:{ts:10,texto:"primero"},b:{ts:11,texto:"segundo"}});
  assert.deepEqual(recibidos,["primero","segundo"]);
  feed.conectar("monitor:otra");
  assert.equal(fuentes[0].cerrada,true);
  fuentes[0].emitir("put","/c",{ts:12,texto:"obsoleto"});
  fuentes[1].emitir("put","/d",{ts:13,texto:"actual"});
  assert.deepEqual(recibidos,["primero","segundo","actual"]);
  assert.equal(errores.length,0);
  feed.cerrar();assert.equal(fuentes[1].cerrada,true);
});
test("boxes solo dura hasta el siguiente paso y los incidentes no cambian los tiempos",()=>{
  const eventos={a:{tipo:"boxes",uid:"ana",sala:"1234",ts:120}};
  assert.equal(ctx.mxRadio.enBoxes(eventos,"ana",100,"1234"),true);
  assert.equal(ctx.mxRadio.enBoxes(eventos,"ana",121,"1234"),false);
  assert.equal(ctx.mxRadio.enBoxes(eventos,"ana",100,"oficial"),false);
  const laps=[{ms:30,ts:130},{ms:31,ts:161}], original=JSON.stringify(laps);
  const marcadas=ctx.mxRadio.vueltasConIncidentes(laps,{"100":"caida"},false);
  assert.equal(marcadas[0].incidente,"caida");
  assert.equal(marcadas[1].incidente,undefined);
  assert.equal(JSON.stringify(laps),original);
});
test("el piloto envía bandera y avisos solo con radio habilitada y no permite pique oficial",async()=>{
  const peticiones=[], voces=[], elementos={}, fuentes=[];
  class Fuente {
    constructor(url){this.url=url;this.listeners={};fuentes.push(this);}
    addEventListener(tipo,fn){this.listeners[tipo]=fn;}
    close(){}
    emitir(path,data){this.listeners.put({type:"put",data:JSON.stringify({path,data})});}
  }
  const contexto={
    console,Promise,JSON,Number,Array,Object,Math,Date,Error,EventSource:Fuente,encodeURIComponent,setTimeout,clearTimeout,
    document:{visibilityState:"visible",addEventListener(){},getElementById(id){return elementos[id]||(elementos[id]={textContent:"",style:{},setAttribute(){}});}},
    window:{addEventListener(){}},localStorage:{getItem(){return null;},setItem(){}},
    FB_ROOT:"/mx_pro",FB:"/mx_pro/circuitos/x",circId:"x",uid:"ana",miNom:"Ana",nombreIngenieroP:"Jarvis",
    rootCache:{sala:{estado:"EN_CURSO",monitor:{id:"m1",estado:"ACTIVO",participantes:{ana:{dorsal:"7",vueltas:1,tsUltimoPaso:9000}}}},pilotos:{},radioControl:{permitir:false}},
    amistosaCache:{},amistosaId:"",_soloIndividual:null,_mxSpeechActive:null,vozP:true,
    usarSalaAmistosa:()=>false,ahoraSrv:()=>10000,vozConsultaIngenieroSegura:()=>true,
    hablarEnCola:(t,p)=>voces.push([t,p]),mxCancelarIngeniero(){},desbloquearAudioP(){},
    tandaActualParaCompartir:()=>({vueltaActiva:true}),
    mxIngeniero:{procesarRadio(){}},ordenarPilotos:()=>[],mxMonitor:{},
    fetch:async(url,opt)=>{peticiones.push({url,opt});return {ok:true,status:200};}
  };
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),contexto);
  contexto.radioComandoP(contexto.mxRadio.analizar("Director caída en curva 5","Jarvis"));
  assert.equal(peticiones.length,0);
  contexto.rootCache.radioControl.permitir=true;
  await contexto.radioComandoP(contexto.mxRadio.analizar("Director caída en curva 5","Jarvis"));
  assert.equal(peticiones[0].url,"/mx_pro/circuitos/x/sala.json");
  assert.equal(JSON.parse(peticiones[0].opt.body).zonaBandera,"curva 5");
  await contexto.radioComandoP(contexto.mxRadio.analizar("Pilotos mucho polvo","Jarvis"));
  const aviso=JSON.parse(peticiones[1].opt.body);
  assert.equal(aviso.sesion,"monitor:m1");assert.equal(aviso.vuelta,2);assert.equal(aviso.sala,"oficial");
  contexto.radioComandoP(contexto.mxRadio.analizar("Pique vamos","Jarvis"));
  assert.equal(peticiones.length,2);
  fuentes[0].emitir("/",{a:{...aviso,uid:"otro",ts:10000}});
  assert.match(elementos.avisoRadioP.textContent,/mucho polvo/);
  assert.ok(voces.some(([texto,prioridad])=>/precaución/.test(texto)&&prioridad===1));
  clearTimeout(contexto._radioAvisoTimerP);
});
