"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const ctx={};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),ctx);
const analizar=(texto,nombre="Jarvis",alias)=>JSON.parse(JSON.stringify(ctx.mxRadio.analizar(texto,nombre,alias)));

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
test("el ingeniero solo reconoce el nombre configurado al principio",()=>{
  assert.equal(analizar("JÁRVIS modo ataque","járvis").tipo,"ataque");
  assert.equal(analizar("oye JÁRVIS modo ataque","járvis"),null);
  assert.equal(analizar("INGENIERO diferencias","Pepe"),null);
  assert.equal(analizar("boxes para la manga","Pepe").tipo,"finalizar_tanda");
  assert.equal(analizar("Pepe stop","Pepe").tipo,"finalizar_tanda");
  assert.equal(analizar("Ingeniero finalizar tanda","Pepe"),null);
  assert.equal(analizar("Pepe no parar","Pepe").tipo,"consulta");
  assert.equal(analizar("Járvis batería nueva").tipo,"reiniciar_bateria");
  assert.equal(analizar("ingeniero batería cargada"),null);
  assert.deepEqual(analizar("Boxes cambio de batería"),{tipo:"boxes",bateria:true});
});
test("los alias fonéticos no sustituyen el nombre configurado y se preservan canales reservados",()=>{
  const analizarAlias=(t,a)=>ctx.mxRadio.analizar(t,"Yiyi",a);
  assert.equal(analizarAlias("oye JÁRVIS modo ataque",["járvis"]),null);
  assert.equal(analizarAlias("jaryis stop",["jaryis"]),null);
  assert.equal(analizarAlias("Yiyi stop",["jaryis"]).tipo,"finalizar_tanda");
  assert.equal(analizarAlias("jarvises stop",["jarvis"]),null);
  assert.equal(analizarAlias("jarvises oye jarvis stop",["jarvis"]),null);
  assert.equal(analizarAlias("director caída",["director"]).tipo,"amarilla");
  assert.equal(analizarAlias("boxes entro",["boxes"]).tipo,"boxes");
  assert.equal(analizarAlias("pilotos pista limpia",["pilotos"]).tipo,"aviso");
});
test("la ruta privada del ESP32 permanece estable al cambiar el UID anónimo",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),
    inicio=codigo.indexOf("function rutaTelemetriaHardware("),
    fin=codigo.indexOf("function marcarWifiEnVivo()",inicio),
    c={FB_ROOT:"https://example.test/mx_pro",encodeURIComponent};
  assert.notEqual(inicio,-1);
  assert.notEqual(fin,-1);
  vm.createContext(c);
  vm.runInContext(codigo.slice(inicio,fin),c);
  const token="a".repeat(64);
  assert.equal(c.rutaTelemetriaHardware(token,"live"),
    "https://example.test/mx_pro/telemetria_esp/devices/"+token+"/live.json");
  assert.equal(c.rutaTelemetriaHardware(token,""),
    "https://example.test/mx_pro/telemetria_esp/devices/"+token+".json");
});
test("la espera Wi-Fi da 30 segundos y no abre BLE por una ruta atrasada",async()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),
    inicio=codigo.indexOf("function solicitarWifi()"),
    fin=codigo.indexOf("\n  function ",inicio+1);
  let conexionesBle=0;
  assert.notEqual(inicio,-1);
  assert.notEqual(fin,-1);
  const c={
    modoDemo:false,wifiEnVivo:()=>false,rutaWifiRequiereRebind:true,
    WIFI_TELEMETRIA_GRACIA_MS:30000,
    actualizarBotonWifi:()=>{},estadoWifi:()=>{},aviso:()=>{},
    escuchaFirebaseWifi:{},reintentoEscuchaFirebaseWifi:null,firebaseVinculoPromise:null,
    revisionEscuchaFirebaseWifi:7,conectarBLEManual:()=>{conexionesBle++;return Promise.resolve(true);},
    esperarWifiEnVivo:timeout=>{assert.equal(timeout,30000);return Promise.resolve(false);},
    diagnosticarRutaFirebaseWifi:()=>Promise.resolve(false)
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(inicio,fin),c);
  assert.equal(await c.solicitarWifi(),false);
  assert.equal(conexionesBle,0);
});
test("el wake word admite una sola variación fonética cercana",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),c={
    normalizarAliasIngenieroP:t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),
    nombreIngenieroP:"Jarvis",cargarAliasIngenieroP:()=>[]
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function normalizarFoneticamenteWakeIngenieroP("),codigo.indexOf("var _radioMicroP")),c);
  assert.equal(c.extraerConsultaWakeIngenieroP("Jaryis velocidad"),"velocidad");
  assert.equal(c.extraerConsultaWakeIngenieroP("oye Jarvis, batería"),"batería");
  assert.equal(c.extraerConsultaWakeIngenieroP("jarvises velocidad"),"");
});
test("el nombre Gigi reconoce las variantes de transcripción y rechaza otros nombres",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),c={
    normalizarAliasIngenieroP:t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),
    nombreIngenieroP:"Gigi",cargarAliasIngenieroP:()=>[]
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function pintarBotonesMicroP("),codigo.indexOf("var _radioMicroP")),c);
  ["yiyi","jiji","gigi","llilli"].forEach(nombre=>{
    assert.equal(c.extraerConsultaWakeIngenieroP(nombre+" inicia el crono"),"inicia el crono",nombre);
  });
  assert.equal(c.extraerConsultaWakeIngenieroP("kiki inicia el crono"),"");
});
test("el cronómetro vocal empieza con meta, cuenta intervalos y permite detenerse",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),c={
    normalizarAliasIngenieroP:t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[¡!¿?;:]/g," ").replace(/\s+/g," ").trim()
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function crearCronometroVozIngenieroP("),codigo.indexOf("var _cronometroVozIngenieroP=")),c);
  const crono=c.crearCronometroVozIngenieroP();
  assert.equal(c.interpretarComandoCronoVozIngenieroP("meta"),"meta");
  assert.equal(c.interpretarComandoCronoVozIngenieroP("Gigi, meta"),"");
  assert.equal(c.interpretarComandoCronoVozIngenieroP("parar el cronómetro"),"parar");
  assert.deepEqual(JSON.parse(JSON.stringify(crono.meta(1000))),{tipo:"iniciado",vueltas:0});
  assert.deepEqual(JSON.parse(JSON.stringify(crono.estado(3100))),{
    activo:true,vueltas:0,totalMs:2100,lapActualMs:2100,ultimaVueltaMs:0
  });
  assert.deepEqual(JSON.parse(JSON.stringify(crono.meta(6100))),{tipo:"vuelta",vueltas:1,lapMs:5100});
  assert.deepEqual(JSON.parse(JSON.stringify(crono.meta(11200))),{tipo:"vuelta",vueltas:2,lapMs:5100});
  assert.equal(c.formatearTiempoCronoVozIngenieroP(6100),"00:06.1");
  assert.deepEqual(JSON.parse(JSON.stringify(crono.parar(13000))),{
    tipo:"detenido",vueltas:2,totalMs:12000,ultimaVueltaMs:5100
  });
  assert.equal(crono.estado(14000).activo,false);
});
test("las tandas del cronómetro se guardan localmente y una sesión abierta se recupera como interrumpida",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8");
  const inicio=codigo.indexOf("var _tandasCronoVozIngenieroP=");
  const fin=codigo.indexOf("var _cronometroVozIngenieroP=");
  const valores=new Map(), almacen={
    getItem:clave=>valores.has(clave)?valores.get(clave):null,
    setItem:(clave,valor)=>valores.set(clave,valor)
  };
  const c={localStorage:almacen,uid:"piloto-1",circId:"circuito-1"};
  vm.createContext(c);
  vm.runInContext(codigo.slice(inicio,fin),c);
  const tanda={id:"sesion-1",inicioTs:1000,finTs:null,estado:"EN_CURSO",totalMs:5200,vueltas:[5100]};
  c.guardarTandaCronoVozIngenieroP(tanda);
  assert.equal(valores.size,1);

  const recarga={localStorage:almacen,uid:"piloto-1",circId:"circuito-1"};
  vm.createContext(recarga);
  vm.runInContext(codigo.slice(inicio,fin),recarga);
  const recuperadas=JSON.parse(JSON.stringify(recarga.cargarTandasCronoVozIngenieroP()));
  assert.equal(recuperadas.length,1);
  assert.equal(recuperadas[0].estado,"INTERRUMPIDA");
  assert.equal(recuperadas[0].totalMs,5200);
  assert.deepEqual(recuperadas[0].vueltas,[5100]);
});
test("el nombre configurado activa el turno siguiente y no acepta Ingeniero como activador",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),c={
    normalizarAliasIngenieroP:t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),
    nombreIngenieroP:"Jarvis",cargarAliasIngenieroP:()=>[]
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function normalizarFoneticamenteWakeIngenieroP("),codigo.indexOf("var _radioMicroP")),c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["Jarvis"],1000))),{tipo:"activado"});
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["cuánto voltaje tengo"],5000))),
    {tipo:"consulta",texto:"cuánto voltaje tengo"});
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["ingeniero, cómo voy"],10000))),
    {tipo:"ignorado"});
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["velocidad"],18001))),{tipo:"ignorado"});
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["Jarvis"],20000))),{tipo:"activado"});
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["velocidad"],28001))),{tipo:"ignorado"});
});
test("una alternativa del reconocimiento puede contener el nombre de activación",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),c={
    normalizarAliasIngenieroP:t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),
    nombreIngenieroP:"Jarvis",cargarAliasIngenieroP:()=>[]
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function normalizarFoneticamenteWakeIngenieroP("),codigo.indexOf("var _radioMicroP")),c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.resolverConsultaWakeIngenieroP(["Jaryis", "Jarvis velocidad"],1000))),
    {tipo:"consulta",texto:"velocidad"});
});
test("el diagnóstico muestra transcripción y consulta enviada, o si no se detectó el nombre",()=>{
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),c={
    normalizarAliasIngenieroP:t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),
    nombreIngenieroP:"Jarvis",cargarAliasIngenieroP:()=>[]
  };
  vm.createContext(c);
  vm.runInContext(codigo.slice(codigo.indexOf("function normalizarFoneticamenteWakeIngenieroP("),codigo.indexOf("var _radioMicroP")),c);
  const transcripciones=["Jarvis, cuánto voltaje tengo","Jaryis, cuánto voltaje tengo"];
  const resultado=c.resolverConsultaWakeIngenieroP(transcripciones,1000);
  const diagnostico=c.diagnosticoVozIngenieroP(transcripciones,resultado);
  assert.match(diagnostico,/Oído: «Jarvis, cuánto voltaje tengo»/);
  assert.match(diagnostico,/Frase usada: «Jarvis, cuánto voltaje tengo»/);
  assert.match(diagnostico,/Consulta enviada: «cuánto voltaje tengo»/);
  const sinActivacion=c.resolverConsultaWakeIngenieroP(["cuánto voltaje tengo"],1000);
  assert.match(c.diagnosticoVozIngenieroP(["cuánto voltaje tengo"],sinActivacion),/no se detectó el nombre/i);
});
test("el ingeniero reconoce una prueba de recepción de radio",()=>{
  assert.deepEqual(analizar("Jarvis, me recibes","Jarvis"),{tipo:"prueba_radio"});
  assert.equal(analizar("Boxes, prueba de radio","Jarvis").tipo,"desconocido");
  assert.deepEqual(analizar("Boxes, me recibes","Boxes"),{tipo:"prueba_radio"});
  assert.equal(analizar("Director, prueba de radio","Jarvis").tipo,"desconocido");
});
test("solo el nombre del ingeniero reconoce las órdenes directas de salida individual",()=>{
  for(const frase of ["salida","dar salida","dar la salida","iniciar tanda","empezar carrera"])
    assert.equal(analizar("Jarvis "+frase).tipo,"salida_solo");
  assert.notEqual(analizar("Director salida").tipo,"salida_solo");
  assert.equal(analizar("Jarvis cómo se da la salida").tipo,"consulta");
  assert.equal(analizar("salida"),null);
});
test("las notas conservan texto y tienen prioridad sobre comandos dentro del comentario",()=>{
  assert.deepEqual(analizar("Yiyi anota revisar holgura del freno delantero","Yiyi"),{tipo:"guardar_nota_voz",texto:"revisar holgura del freno delantero"});
  assert.deepEqual(analizar("Yiyi apunta: revisar Dirección y batería","Yiyi"),{tipo:"guardar_nota_voz",texto:"revisar Dirección y batería"});
  assert.deepEqual(analizar("Boxes recuerda cambio de batería","Yiyi"),{tipo:"guardar_nota_voz",texto:"cambio de batería"});
  assert.deepEqual(analizar("Yiyi nota caída en curva","Yiyi"),{tipo:"guardar_nota_voz",texto:"caída en curva"});
  assert.equal(analizar("Yiyi qué anoté","Yiyi").tipo,"leer_notas");
  assert.equal(analizar("Yiyi lee mis notas","Yiyi").tipo,"leer_notas");
  assert.equal(analizar("Yiyi notas de hoy","Yiyi").tipo,"leer_notas");
  assert.equal(analizar("Yiyi anota","Yiyi").tipo,"invalido");
  assert.equal(analizar("Yilli apunta revisar Batería","Yiyi",["yilli"]),null);
  assert.equal(analizar("Pilotos anota caída","Yiyi").tipo,"aviso");
  assert.equal(analizar("Director anota caída","Yiyi").tipo,"amarilla");
});
test("el micrófono en pista exige el nombre configurado aunque reciba alias",async()=>{
  let rec,alias=["yi yi"];const comandos=[];
  class SR {constructor(){rec=this;} start(){} abort(){}}
  const c={window:{SpeechRecognition:SR,addEventListener(){}},document:{visibilityState:"visible",addEventListener(){}},console,setTimeout,clearTimeout,Promise};
  vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),c);
  const micro=c.mxRadio.crearMicrofono({nombre:()=>"Yiyi",alias:()=>alias,estado(){},procesar:x=>comandos.push(x)});
  micro.alternar();rec.onresult({resultIndex:0,results:[{0:{transcript:"Yiyi modo ataque"},isFinal:true}]});
  await Promise.resolve();assert.equal(comandos[0].tipo,"ataque");
  alias=["yigi"];rec.onresult({resultIndex:1,results:[null,{0:{transcript:"Yigi stop"},isFinal:true}]});
  await Promise.resolve();assert.equal(comandos.length,1);
  rec.onresult({resultIndex:2,results:[null,null,{0:{transcript:"Yiyi stop"},isFinal:true}]});
  await Promise.resolve();assert.equal(comandos[1].tipo,"finalizar_tanda");micro.apagar();
});
test("el nombre del ingeniero y el comando pueden reconocerse por separado",async()=>{
  let rec;const comandos=[];
  class SR {constructor(){rec=this;} start(){} abort(){}}
  const c={window:{SpeechRecognition:SR,addEventListener(){}},document:{visibilityState:"visible",addEventListener(){}},console,setTimeout,clearTimeout,Promise};
  vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),c);
  const micro=c.mxRadio.crearMicrofono({nombre:()=>"Yiyi",nombreAtajo:t=>t==="Yiyi",estado(){},procesar:x=>comandos.push(x)});
  micro.alternar();
  rec.onresult({resultIndex:0,results:[{0:{transcript:"Yiyi"},isFinal:true}]});
  rec.onresult({resultIndex:1,results:[null,{0:{transcript:"batería"},isFinal:true}]});
  await Promise.resolve();assert.equal(comandos[0].tipo,"bateria");micro.apagar();
});

test("el micrófono envía el texto al Ingeniero y se pausa durante la consulta",async()=>{
  let rec,config; const consultas=[],pausas=[];
  class SR {constructor(){rec=this;} start(){} abort(){}}
  const c={window:{SpeechRecognition:SR,addEventListener(){}},document:{visibilityState:"visible",addEventListener(){},getElementById:()=>({setAttribute(){}})},
    console,Promise,TextDecoder,setTimeout,clearTimeout,setInterval:()=>1,clearInterval,Date,performance:{now:()=>1234},FB_ROOT:"/mx",circId:"x",uid:"ana",nombreIngenieroP:"Jarvis",vozP:true,
    localStorage:{getItem:()=>null},mxGar:{_s:{motos:[{}],idx:0}},
    mxIngeniero:{procesarRadio:(texto,voz)=>{consultas.push({texto,voz});}},
    cargarAliasIngenieroP:()=>[],_salidaVozLipoPendienteP:false,radioComandoP(){}};
  vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),c);
  const crear=c.mxRadio.crearMicrofono;
  c.mxRadio.crearFeed=()=>({});c.mxRadio.crearMicrofono=cfg=>{config=cfg;return {taller:pausa=>pausas.push(pausa)};};
  const piloto=fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8");
  const codigoPiloto=fs.readFileSync(path.join(__dirname,"..","mx-piloto.js"),"utf8");
  vm.runInContext(codigoPiloto.slice(codigoPiloto.indexOf("function normalizarAliasIngenieroP("),codigoPiloto.indexOf("function cargarAliasIngenieroP(")),c);
  vm.runInContext(piloto.slice(0,piloto.indexOf("window.mxRadioPausarVoz")),c);
  const micro=crear(config);micro.alternar();
  rec.onresult({resultIndex:0,results:[{0:{transcript:"Jarvis, ¿qué estrategia sigo?"},isFinal:true}]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(consultas,[{texto:"qué estrategia sigo?",voz:true}]);
  assert.deepEqual(pausas,[true,false]);
  micro.apagar();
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
  const liberacion=micro.voz(true);
  assert.equal(primero.abortado,true);
  primero.onresult({resultIndex:0,results:[{0:{transcript:"Director caída"},isFinal:true}]});
  await Promise.resolve();
  assert.equal(comandos.length,0);
  micro.voz(false);
  assert.equal(temporizadores.length,1);
  primero.onend();
  await liberacion;
  assert.equal(temporizadores.length,2);
  temporizadores[1]();
  const segundo=instancias[1];
  segundo.onresult({resultIndex:0,results:[{0:{transcript:"Jarvis modo ataque"},isFinal:true}]});
  await Promise.resolve();
  assert.equal(comandos[0].tipo,"ataque");
  micro.apagar();
  assert.equal(segundo.abortado,true);
  assert.equal(estados[estados.length-1][1],false);
});
test("la escucha directa entrega alternativas de transcripción al activador manos libres",async()=>{
  const instancias=[],recibidas=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){}}
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    document:{visibilityState:"visible",addEventListener(){}},console,Promise,setTimeout,clearTimeout};
  vm.createContext(contexto);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({maxAlternatives:5,consultaDirecta:(texto,alternativas)=>{
    recibidas.push({texto:texto,alternativas:alternativas});
  },estado(){}});
  micro.alternar();
  const resultado={0:{transcript:"Jarvis velocidad"},1:{transcript:"Jaryis velocidad"},length:2,isFinal:true};
  instancias[0].onresult({resultIndex:0,results:[resultado]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(instancias[0].maxAlternatives,5);
  assert.deepEqual(JSON.parse(JSON.stringify(recibidas)),[{
    texto:"Jarvis velocidad",alternativas:["Jarvis velocidad","Jaryis velocidad"]
  }]);
  micro.apagar();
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
test("el reconocimiento persistente se reinicia tras silencio sin desactivar el micrófono",()=>{
  const instancias=[],estados=[];
  class Reconocimiento {
    constructor(){instancias.push(this);}
    start(){this.iniciado=true;}
    abort(){this.abortado=true;}
  }
  const c={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    document:{visibilityState:"visible",addEventListener(){}},console,setTimeout,clearTimeout,setInterval:()=>1,clearInterval};
  vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),c);
  const micro=c.mxRadio.crearMicrofono({nombre:()=>"Jarvis",reinicioPersistente:true,
    estado:(texto,activo)=>estados.push({texto,activo}),procesar(){}});
  micro.alternar();instancias[0].onstart();
  instancias[0].onerror({error:"no-speech"});instancias[0].onend();
  assert.equal(instancias.length,2);
  assert.equal(estados[estados.length-1].activo,true);
  assert.match(estados[estados.length-1].texto,/activo|reconectando/i);
  micro.apagar();
});
test("en móvil mantiene escucha continua y no repite el mensaje en cada reinicio",()=>{
  const instancias=[], temporizadores=[], estados=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){}}
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    navigator:{userAgent:"Mozilla/5.0 (Linux; Android 14) Chrome/130"},document:{visibilityState:"visible",addEventListener(){}},
    console,setTimeout:fn=>{temporizadores.push(fn);return temporizadores.length;},clearTimeout(){}};
  vm.createContext(contexto);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Boxes",estado:t=>estados.push(t),procesar(){}});
  micro.alternar();assert.equal(instancias[0].continuous,true);
  instancias[0].onstart();instancias[0].onend();temporizadores[0]();
  instancias[1].onstart();
  assert.equal(estados.filter(t=>/Micrófono activo/.test(t)).length,1);
  micro.apagar();
});
test("los cierres inmediatos repetidos detienen el bucle y permiten reintentar",()=>{
  const instancias=[], temporizadores=[], estados=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){}}
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    document:{visibilityState:"visible",addEventListener(){}},console,
    setTimeout:fn=>{temporizadores.push(fn);return temporizadores.length;},clearTimeout(){}};
  vm.createContext(contexto);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Boxes",estado:(t,a)=>estados.push([t,a]),procesar(){}});
  micro.alternar();
  for(let i=0;i<3;i++){instancias[i].onstart();instancias[i].onend();if(i<2)temporizadores[i]();}
  assert.equal(temporizadores.length,2);
  assert.match(estados[estados.length-1][0],/detenido repetidamente/);
  assert.equal(estados[estados.length-1][1],false);
  micro.alternar();assert.equal(instancias.length,4);micro.apagar();instancias[3].onend();
});
test("la locución puede esperar a audioend sin esperar un onend tardío",async()=>{
  const instancias=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){}}
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    document:{visibilityState:"visible",addEventListener(){}},console,setTimeout,clearTimeout,Promise};
  vm.createContext(contexto);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Boxes",estado(){},procesar(){}});
  micro.alternar();
  const libre=micro.voz(true);let liberado=false;libre.then(()=>{liberado=true;});
  await Promise.resolve();assert.equal(liberado,false);
  instancias[0].onaudioend();await libre;assert.equal(liberado,true);
  micro.voz(false);assert.equal(instancias.length,1);
  instancias[0].onend();micro.apagar();
});
test("si no llega ninguna señal de liberación se informa del fallo sin solapar audio",async()=>{
  const instancias=[], temporizadores=[], estados=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){}}
  const contexto={window:{SpeechRecognition:Reconocimiento,addEventListener(){}},
    document:{visibilityState:"visible",addEventListener(){}},console,Promise,
    setTimeout:fn=>{temporizadores.push(fn);return temporizadores.length;},clearTimeout(){}};
  vm.createContext(contexto);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const micro=contexto.mxRadio.crearMicrofono({nombre:()=>"Boxes",estado:t=>estados.push(t),procesar(){}});
  micro.alternar();
  const libre=micro.voz(true);
  temporizadores[0]();
  await assert.rejects(libre,/no se ha liberado/);
  assert.match(estados[estados.length-1],/no se ha liberado/);
  micro.apagar();instancias[0].onend();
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
test("las preguntas sobre batería, caídas o gaps llegan al Ingeniero sin ejecutar comandos",()=>{
  assert.equal(analizar("Jarvis qué batería recomiendas").tipo,"consulta");
  assert.equal(analizar("Jarvis cómo evitar una caída").tipo,"consulta");
  assert.equal(analizar("Jarvis qué significan los gaps").tipo,"consulta");
  assert.equal(analizar("Jarvis recomiéndame una batería").tipo,"consulta");
  assert.equal(analizar("Jarvis mi batería se calienta").tipo,"consulta");
  assert.equal(analizar("Jarvis la batería cargada no dura").tipo,"consulta");
  assert.equal(analizar("Jarvis es peligroso parar la manga").tipo,"consulta");
  assert.equal(analizar("Jarvis quiero evitar una caída").tipo,"consulta");
  assert.equal(analizar("Jarvis cómo evitar parar la manga").tipo,"consulta");
  assert.equal(analizar("Jarvis puedes parar la manga").tipo,"finalizar_tanda");
  assert.equal(analizar("Jarvis cómo voy").tipo,"resumen");
});
test("el canal sincroniza por sesión, no repite eventos y cierra la sala anterior",()=>{
  const fuentes=[], recibidos=[], errores=[];
  class Fuente {
    constructor(url){this.url=url;this.listeners={};fuentes.push(this);}
    addEventListener(tipo,fn){this.listeners[tipo]=fn;}
    close(){this.cerrada=true;}
    emitir(tipo,path,data){this.listeners[tipo]({type:tipo,data:JSON.stringify({path,data})});}
  }
  const escuchas=new Set();
  const doc={visibilityState:"visible",addEventListener:(tipo,fn)=>escuchas.add(fn),removeEventListener:(tipo,fn)=>escuchas.delete(fn)};
  const contexto={EventSource:Fuente,encodeURIComponent,JSON,Object,Math,Number,Error,document:doc};
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  const feed=contexto.mxRadio.crearFeed("/radio",(_,nuevos)=>recibidos.push(...nuevos.map(x=>x.texto)),e=>errores.push(e));
  feed.conectar("amistosa:1234:manga");
  assert.match(decodeURIComponent(fuentes[0].url),/equalTo="amistosa:1234:manga"/);
  fuentes[0].emitir("put","/",{a:{ts:10,texto:"primero"}});
  fuentes[0].emitir("put","/",{a:{ts:10,texto:"primero"},b:{ts:11,texto:"segundo"}});
  assert.deepEqual(recibidos,["primero","segundo"]);
  assert.equal(escuchas.size,1);
  feed.conectar("monitor:otra");
  assert.equal(fuentes[0].cerrada,true);
  fuentes[0].emitir("put","/c",{ts:12,texto:"obsoleto"});
  fuentes[1].emitir("put","/d",{ts:13,texto:"actual"});
  assert.deepEqual(recibidos,["primero","segundo","actual"]);
  assert.equal(errores.length,0);
  feed.cerrar();assert.equal(fuentes[1].cerrada,true);assert.equal(escuchas.size,0);
  feed.conectar("monitor:nueva");assert.equal(escuchas.size,1);
  doc.visibilityState="hidden";escuchas.forEach(fn=>fn());
  assert.equal(fuentes[2].cerrada,true);
  doc.visibilityState="visible";escuchas.forEach(fn=>fn());
  assert.equal(fuentes.length,4);
  feed.cerrar();assert.equal(escuchas.size,0);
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
function entornoPiloto(){
  const peticiones=[], voces=[], elementos={}, fuentes=[];
  class Fuente {
    constructor(url){this.url=url;this.listeners={};fuentes.push(this);}
    addEventListener(tipo,fn){this.listeners[tipo]=fn;}
    close(){}
    emitir(path,data){this.listeners.put({type:"put",data:JSON.stringify({path,data})});}
  }
  const contexto={
    console:{error(){}},Promise,JSON,Number,Array,Object,Math,Date,Error,EventSource:Fuente,TextDecoder,encodeURIComponent,
    setInterval:()=>1,clearInterval,mxGar:{_s:{motos:[{}],idx:0,hist:[]}},
    mxCategoriaParticipante:p=>p && p.disc || "SIN_CLASIFICAR",
    setTimeout(fn,ms){const timer=setTimeout(fn,ms);timer.unref();return timer;},clearTimeout,
    document:{visibilityState:"visible",addEventListener(){},getElementById(id){return elementos[id]||(elementos[id]={textContent:"",style:{},setAttribute(){}});}},
    window:{addEventListener(){}},localStorage:{getItem(){return null;},setItem(){}},
    FB_ROOT:"/mx_pro",FB:"/mx_pro/circuitos/x",circId:"x",uid:"ana",miNom:"Ana",nombreIngenieroP:"Jarvis",
    rootCache:{sala:{estado:"EN_CURSO",monitor:{id:"m1",estado:"ACTIVO",participantes:{ana:{dorsal:"7",vueltas:1,tsUltimoPaso:9000}}}},pilotos:{},radioControl:{permitir:false}},
    amistosaCache:{},amistosaId:"",_soloIndividual:null,_mxSpeechActive:null,_ultimaBanderaPiloto:"",vozP:true,
    usarSalaAmistosa:()=>false,ahoraSrv:()=>10000,mxProgramarSalida(){},mxProgramarAudioPista(){},mxProgramarAudioPlan(){},vozConsultaIngenieroSegura:()=>true,
    getTratoPiloto:()=>"Jefa",performance:{now:()=>10000},
    hablarEnCola:(t,p)=>voces.push([t,p]),mxCancelarIngeniero(){},desbloquearAudioP(){},
    tandaActualParaCompartir:()=>({vueltaActiva:true}),
    guardarResultadoIndividual:()=>true,rutaSalaAmistosa:()=>"/amistosa",
    mxIngeniero:{procesarRadio(){},cancelarCharla(){},analizar:()=>({tipo:"recomendacion"})},ordenarPilotos:()=>[],mxMonitor:{
      marcarIncidente(base,id,piloto,paso,tipo){
        const p=contexto.rootCache.sala.monitor.participantes[piloto];
        (p.incidentesRadio||(p.incidentesRadio={}))[paso]=tipo;return Promise.resolve();
      },
      marcarIncidenteAmistoso(base,piloto,paso,tipo){
        const p=contexto.amistosaCache.pilotos[piloto];
        (p.incidentesRadio||(p.incidentesRadio={}))[paso]=tipo;return Promise.resolve();
      }
    },
    fetch:async(url,opt)=>{peticiones.push({url,opt});return {ok:true,status:200};}
  };
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio.js"),"utf8"),contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-radio-piloto.js"),"utf8"),contexto);
  return {contexto,peticiones,voces,elementos,fuentes};
}
test("las consultas directas de radio solicitan el trato sin aplicarlo a confirmaciones",()=>{
  const {contexto:c}=entornoPiloto(),opciones=[];
  c.hablarEnCola=(texto,prioridad,op)=>opciones.push(op);
  c.radioComandoP({tipo:"resumen"});
  assert.equal(opciones[0].trato,"siempre");
  c.radioComandoP({tipo:"ataque"});
  assert.equal(opciones[1].trato,undefined);
  c.mxIngeniero.procesarRadio=()=>assert.equal(c.window.mxRespuestaDirectaRadioP,true);
  c.radioComandoP({tipo:"consulta",texto:"qué reglaje uso"});
  assert.equal(c.window.mxRespuestaDirectaRadioP,false);
  c.mxIngeniero.analizar=()=>({tipo:"mantenimiento"});
  c.mxIngeniero.procesarRadio=()=>assert.equal(c.window.mxRespuestaDirectaRadioP,false);
  c.radioComandoP({tipo:"consulta",texto:"cadena nueva"});
});
test("la prueba de radio confirma recepción de micrófono y audio sin exigir sala compartida",()=>{
  const {contexto:c}=entornoPiloto(),voces=[];
  c.hablarEnCola=(texto,prioridad)=>voces.push({texto,prioridad});
  c.radioComandoP(c.mxRadio.analizar("Jarvis me recibes","Jarvis"));
  assert.equal(voces.length,1);
  assert.match(voces[0].texto,/micrófono y audio operativos/i);
});
test("la radio guarda notas y comprueba la seguridad antes de reproducir su lectura",()=>{
  const {contexto:c}=entornoPiloto(),voces=[];let permitido=true,guardada="";
  c.hablarEnCola=(t,p,o)=>voces.push({t,p,o});
  c.guardarNotaVozP=t=>{guardada=t;return "Nota guardada.";};
  c.leerNotasVozP=()=>"Notas de hoy: revisar freno.";
  c.lecturaNotasPermitidaP=()=>permitido;
  c.radioComandoP(c.mxRadio.analizar("Jarvis anota revisar freno","Jarvis"));
  assert.equal(guardada,"revisar freno");assert.equal(voces[0].p,1);
  c.radioComandoP(c.mxRadio.analizar("Jarvis lee mis notas","Jarvis"));
  assert.equal(voces[1].o.trato,"siempre");assert.equal(voces[1].o.valido(),true);
  permitido=false;assert.equal(voces[1].o.valido(),false);
});
test("el piloto envía bandera y avisos solo con radio habilitada y no permite pique oficial",async()=>{
  const {contexto,peticiones,voces,elementos,fuentes}=entornoPiloto();
  await contexto.radioComandoP(contexto.mxRadio.analizar("Director caída en curva 5","Jarvis"));
  assert.equal(peticiones.length,0);
  assert.match(elementos.estadoMicroRadioP.textContent,/caída anotada.*no se pudo lanzar.*bloqueada/i);
  contexto.rootCache.radioControl.permitir=true;
  await contexto.radioComandoP(contexto.mxRadio.analizar("Director caída en curva 5","Jarvis"));
  assert.equal(peticiones[0].url,"/mx_pro/circuitos/x/sala.json");
  assert.equal(JSON.parse(peticiones[0].opt.body).zonaBandera,"curva 5");
  assert.equal(contexto.rootCache.sala.monitor.participantes.ana.incidentesRadio["9000"],"caida");
  assert.equal(contexto._radioCaidasP["monitor:m1"],2);
  const piloto=fs.readFileSync(path.join(__dirname,"..","mx-piloto.js"),"utf8");
  vm.runInContext(piloto.slice(piloto.indexOf("function actualizarSemaforoP()"),piloto.indexOf("  var ov = document.getElementById(\"overlaySem\")",piloto.indexOf("function actualizarSemaforoP()")))+"}",contexto);
  contexto.aplicarBanderaUI=()=>{};contexto.mxHablar=t=>voces.push([t,1]);
  contexto.rootCache.sala.bandera="VERDE";contexto.rootCache.sala.banderaTs=9999;
  contexto.actualizarSemaforoP();
  contexto.rootCache.sala.bandera="AMARILLA";contexto.rootCache.sala.banderaTs=10000;
  contexto.actualizarSemaforoP();
  assert.equal(voces.filter(([t])=>/Atención, bandera amarilla/.test(t)).length,0);
  assert.equal(contexto.radioBanderaPropiaP("oficial:AMARILLA:10000"),false);
  assert.ok(voces.some(([t,p])=>t==="Jefa, bandera amarilla lanzada en curva 5 y caída anotada en tu vuelta. Pérdida orientativa: 12 segundos, estimando 6 por caída; no se ha medido. Medio segundo de margen durante 24 vueltas equivale a ese tiempo. Dosifica el gas y revisa giroscopio y precarga en boxes."&&p===1));
  const vueltas=contexto.mxRadio.vueltasConIncidentes([{ms:20000,ts:29000}],contexto.rootCache.sala.monitor.participantes.ana.incidentesRadio,false);
  assert.equal(vueltas[0].incidente,"caida");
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
test("Director anota la caída en solitario y el aviso privado no lanza bandera",async()=>{
  const {contexto,peticiones,voces}=entornoPiloto();
  contexto._soloIndividual={sessionId:"solo1",fase:"en_curso",ultimoPaso:9000,vueltas:1,tiempos:[20000]};
  await contexto.radioComandoP(contexto.mxRadio.analizar("Director peligro en curva 3","Jarvis"));
  assert.equal(contexto._soloIndividual.incidentesRadio["1"],"caida");
  assert.equal(contexto.mxRadio.vueltasConIncidentes([20000,21000],contexto._soloIndividual.incidentesRadio,true)[1].incidente,"caida");
  assert.deepEqual(voces[0],["Anotado caída en esta vuelta, Jefa. Pérdida orientativa: 6 segundos, estimando 6 por caída; no se ha medido. Medio segundo de margen durante 12 vueltas equivale a ese tiempo.",3]);
  contexto._soloIndividual.vueltas=2;
  await contexto.radioComandoP(contexto.mxRadio.analizar("Jarvis me he caído","Jarvis"));
  assert.equal(contexto._radioCaidasP.solo1,2);
  assert.equal(contexto._soloIndividual.incidentesRadio["2"],"caida");
  assert.deepEqual(voces[1],["Anotado caída en esta vuelta. Pérdida orientativa: 12 segundos, estimando 6 por caída; no se ha medido. Medio segundo de margen durante 24 vueltas equivale a ese tiempo. Dosifica el gas y revisa giroscopio y precarga en boxes.",3]);
  assert.equal(peticiones.length,0);
});
test("la sala amistosa marca únicamente al autor y publica su zona",async()=>{
  const {contexto,peticiones,voces}=entornoPiloto();
  contexto.usarSalaAmistosa=()=>true;contexto.amistosaId="1234";
  contexto.amistosaCache={sala:{estado:"EN_CURSO",heatId:"manga"},pilotos:{
    ana:{dorsal:"7",vueltas:1,tsUltimoPaso:9000},otro:{tsUltimoPaso:9000}
  }};
  contexto.rootCache.radioControl.permitir=true;
  await contexto.radioComandoP(contexto.mxRadio.analizar("Director accidente en la curva 3","Jarvis"));
  assert.equal(peticiones[0].url,"/amistosa/sala.json");
  assert.equal(JSON.parse(peticiones[0].opt.body).zonaBandera,"la curva 3");
  assert.equal(contexto.amistosaCache.pilotos.ana.incidentesRadio["9000"],"caida");
  assert.equal(contexto.amistosaCache.pilotos.otro.incidentesRadio,undefined);
  assert.equal(voces.length,1);assert.equal(voces[0][1],1);
});
test("los fallos parciales no confirman operaciones que no se realizaron",async()=>{
  const e=entornoPiloto(), c=e.contexto;
  c.rootCache.radioControl.permitir=true;
  c.mxMonitor.marcarIncidente=()=>Promise.reject(new Error("vuelta cambiada"));
  await c.radioComandoP(c.mxRadio.analizar("Director bandera amarilla","Jarvis"));
  assert.equal(e.peticiones.length,1);
  assert.match(e.voces[0][0],/bandera amarilla lanzada.*no se pudo anotar.*vuelta cambiada/i);
  assert.equal(c._radioCaidasP["monitor:m1"],0);
  c.mxMonitor.marcarIncidente=()=>Promise.resolve();
  c.fetch=async()=>({ok:false,status:403});
  await c.radioComandoP(c.mxRadio.analizar("Director caída","Jarvis"));
  assert.match(e.voces[1][0],/caída anotada.*no se pudo lanzar.*403/i);
  assert.equal(c._radioCaidasP["monitor:m1"],1);
});
test("una vuelta inválida no impide avisar a la sala ni se confirma como anotada",async()=>{
  const {contexto:c,peticiones,voces}=entornoPiloto();
  c.rootCache.radioControl.permitir=true;c.tandaActualParaCompartir=()=>({vueltaActiva:false});
  await c.radioComandoP(c.mxRadio.analizar("Director peligro","Jarvis"));
  assert.equal(peticiones.length,1);
  assert.match(voces[0][0],/bandera amarilla lanzada.*no se pudo anotar.*vuelta válida/i);
  c._soloIndividual={sessionId:"solo1",fase:"en_curso",ultimoPaso:9000,vueltas:1,vueltaInvalidada:true};
  await assert.rejects(c.radioComandoP(c.mxRadio.analizar("Director caída","Jarvis")),/vuelta válida/);
  assert.equal(c._soloIndividual.incidentesRadio,undefined);
});
test("la caída privada en sala no cambia la bandera",async()=>{
  const {contexto:c,peticiones,voces}=entornoPiloto();
  await c.radioComandoP(c.mxRadio.analizar("Jarvis caída","Jarvis"));
  assert.equal(c.rootCache.sala.monitor.participantes.ana.incidentesRadio["9000"],"caida");
  assert.equal(peticiones.length,0);assert.match(voces[0][0],/Anotado caída/);
});
