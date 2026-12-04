"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=n=>fs.readFileSync(path.join(__dirname,"..",n),"utf8");

function entorno(procesarNotaVoz, opciones={}) {
  const elementos={}, voces=[], listeners={}, ventana={}, moto={id:1,disc:"MX",setup:{ficha:{precargaTras:"7 mm"}}};
  let actual=moto, garaje=true, seguro=true, pista=false, rec;
  const document={visibilityState:"visible",getElementById:id=>elementos[id]||null,addEventListener:(k,f)=>listeners[k]=f};
  class SR {constructor(){rec=this;} start(){this.iniciado=true;} stop(){this.onend();} abort(){this.abortado=true;} }
  const ctx={console:opciones.console||console,document,window:{speechSynthesis:{},SpeechRecognition:SR,addEventListener:(k,f)=>ventana[k]=f},
    setTimeout:opciones.setTimeout||((fn,ms)=>{if(ms===400)setImmediate(fn);return 1;}),clearTimeout:opciones.clearTimeout||(()=>{}),desbloquearAudioCore(){},mxCancelarIngeniero(){},_mxSpeechActive:null,
    setInterval:opciones.setInterval||setInterval,clearInterval:opciones.clearInterval||clearInterval,EventSource:opciones.EventSource,
    hablarEnCola:(t,p,o)=>voces.push({t,p,o}),Number,Object,Array,String,Math,RegExp,Error,
    FB_ROOT:opciones.fbRoot||"/mx_pro",navigator:opciones.navigator||{onLine:true},
    fetch:opciones.fetch && ((url,opt)=>url.includes("/v1beta/models?") ?
      (opciones.modelosFetch ? opciones.modelosFetch(url,opt) : Promise.resolve({ok:true,json:async()=>({models:[
        {name:"models/gemini-2.5-flash",supportedGenerationMethods:["generateContent"]}
      ]})})) : opciones.fetch(url,opt)),
    localStorage:opciones.localStorage||{_data:{},getItem(k){return this._data[k]||null;},setItem(k,v){this._data[k]=String(v);}}};
  vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("var MX_FICHA_GRUPOS"),core.indexOf("var MX_FICHA_LEGACY")),ctx);
  ctx.MX_FICHA_GRUPOS.forEach(g=>g.campos.forEach(c=>{
    const id=c.id||"setup_"+c.key;
    elementos[id]={value:"",options:(c.opciones||[]).map(o=>({value:Array.isArray(o)?o[0]:o}))};
    if(c.tipo==="porcentaje")elementos[id+"_slider"]={value:""};
  }));
  elementos.gDisc.value="MX";elementos.setup_precargaTras.value="7 mm";
  for(const id of ["ingenieroVista","ingenieroRespuesta","gEstadoSetup","ingenieroTexto"])elementos[id]={textContent:"",value:""};
  elementos.ingenieroTerreno={value:"blanda"};elementos.ingenieroPerfil={value:"tecnica"};elementos.ingenieroModal={style:{}};
  if(opciones.cuotaAlAbrir)elementos.cuotaJefaP={textContent:"",style:{}};
  vm.runInContext(leer("mx-ingeniero.js"),ctx);
  ctx.mxIngeniero.init({cuotaAlAbrir:opciones.cuotaAlAbrir,nombre:()=>"Jarvis",trato:()=>"Ana",uid:()=>"piloto-test",moto:()=>actual,
    enGaraje:()=>garaje,enPista:()=>pista,vozSegura:()=>seguro,procesarNotaVoz,
    offline:opciones.offline||(()=>false),telemetria:opciones.telemetria,
    contextoPista:opciones.contextoPista,contextoJefe:opciones.contextoJefe,coordenadas:opciones.coordenadas,estadoRadio:opciones.estadoRadio,alResponder:opciones.alResponder,
    estiloVozPersonalizado:opciones.estiloVozPersonalizado});
  return {ctx,el:elementos,voces,listeners,get rec(){return rec;},setMoto:m=>actual=m,setGaraje:v=>garaje=v,setSeguro:v=>seguro=v,setPista:v=>pista=v,
    texto(t){elementos.ingenieroTexto.value=t;ctx.mxIngeniero.consultarTexto();}};
}
test("la cuota abre conexiones solo al mostrar Ingeniero y las cierra al salir",async()=>{
  const fuentes=[],peticiones=[];
  class Fuente {
    constructor(url){this.url=url;this.eventos={};fuentes.push(this);}
    addEventListener(tipo,fn){this.eventos[tipo]=fn;}
    close(){this.cerrada=true;}
  }
  const e=entorno(null,{cuotaAlAbrir:true,EventSource:Fuente,setInterval:()=>1,clearInterval(){},
    fetch:async url=>{peticiones.push(url);return {ok:true,json:async()=>url.includes("jefaLimiteDiario")?15:url.includes("jefaCuotaDiaria")?2:null};}});
  await new Promise(setImmediate);
  assert.equal(fuentes.length,0);
  e.ctx.mxIngeniero.verCuotaJefa(true);await new Promise(setImmediate);
  assert.equal(fuentes.length,2);assert.match(e.el.cuotaJefaP.textContent,/13\/15/);
  e.ctx.mxIngeniero.verCuotaJefa(true);assert.equal(fuentes.length,2);
  e.ctx.mxIngeniero.verCuotaJefa(false);
  assert.ok(fuentes.every(f=>f.cerrada));
  const antes=peticiones.length;fuentes[0].eventos.put();await new Promise(setImmediate);
  assert.equal(peticiones.length,antes);
  e.ctx.mxIngeniero.verCuotaJefa(true);assert.equal(fuentes.length,4);
  e.ctx.mxIngeniero.verCuotaJefa(false);
});
test("consola recibe respuestas completas y revisión muestra desgaste y LiPo sin modificar la moto",()=>{
  const respuestas=[],e=entorno(null,{alResponder:(...args)=>respuestas.push(args),contextoPista:()=>({bateriaLipoMinutos:9})});
  e.setMoto({disc:"MX",mantenimiento:{total:150,componentes:{}}});
  const informe=e.ctx.mxIngeniero.resumenMantenimiento();
  assert.match(informe,/cadena.*0 %/);assert.match(informe,/LiPo: 9 minutos.*no mide la carga/);
  e.ctx.mxIngeniero.mostrarRespuesta(informe,"🔧 Local");
  assert.equal(respuestas[0][0],informe);assert.equal(respuestas[0][1],"🔧 Local");
  assert.equal(e.voces.length,0);
});
test("las notas del taller se confirman y la lectura en boxes se cancela si cambia el contexto",()=>{
  let permitido=true;
  const e=entorno(texto=>texto==="apunta freno" ? {texto:"Nota guardada.",lectura:false} :
    {texto:"Notas de hoy: revisar freno.",lectura:true,valido:()=>permitido});
  e.setPista(true);e.texto("apunta freno");
  assert.equal(e.el.ingenieroRespuesta.textContent,"Nota guardada.");
  assert.equal(e.voces[0].o.trato,"auto");
  e.texto("lee mis notas");
  assert.equal(e.voces[1].o.trato,"siempre");assert.equal(e.voces[1].o.valido(),true);
  permitido=false;assert.equal(e.voces[1].o.valido(),false);
});
test("catálogo recomienda un solo modelo según terreno y advierte incompatibilidades",()=>{
  const e=entorno(),i=e.ctx.mxIngeniero;
  const esperados={blanda:"MX33",media:"MX53",dura:"Positron",arena:"MX14",asfalto:"Street Fighter"};
  for(const [terreno,neum] of Object.entries(esperados)){
    const r=i.recomendacion(terreno,"saltos");
    assert.match(r.texto,new RegExp(neum));assert.equal(r.campos.aceiteDel,"300 cSt");assert.equal(r.campos.aceiteTras,"650 cSt");
  }
  const arena=i.recomendacion("arena","tecnica");
  assert.equal(arena.campos.neumaticoDel,undefined);assert.match(arena.campos.neumaticoTras,/MX14/);assert.match(arena.texto,/V2/);
  assert.match(i.recomendacion("dura","tecnica").texto,/compatibilidad.*sin confirmar/);
  assert.equal(i.recomendacion("asfalto","deslizante").campos.modo,undefined);
  assert.match(i.recomendacion("blanda","deslizante").campos.modo,/Dirt/);
});
test("la valoración breve del carrusel analiza la ficha actual sin modificar ajustes",()=>{
  const e=entorno(),i=e.ctx.mxIngeniero;
  e.el.gGyro.value="95";
  assert.match(i.resumenSetup(),/MS6X al 95 % es extremo/);
  assert.equal(e.el.gGyro.value,"95");
  e.el.gDisc.value="MIXTO";
  assert.match(i.resumenSetup(),/Selecciona MX Tierra o Supermoto/);
});
test("consultas y comandos reconocen las frases y números, con errores explícitos",()=>{
  const i=entorno().ctx.mxIngeniero;
  for(const frase of ["tierra blanda","tierra media","tierra dura","arena","barro","asfalto","supermoto"])assert.equal(i.analizar("Qué neumático pongo para "+frase).tipo,"recomendacion");
  assert.equal(i.analizar("la moto rebota en saltos").perfil,"saltos");
  assert.equal(i.analizar("no gira bien").perfil,"tecnica");
  assert.match(i.analizar("patina mucho").texto,/Indica el terreno/);
  assert.equal(i.analizar("quiero más velocidad punta").perfil,"rectas");
  assert.equal(i.analizar("rebote en dirección").perfil,"direccion");
  assert.equal(i.analizar("sube MS6X al sesenta por ciento").campos.ganancia,"60");
  assert.equal(i.analizar("sube MS seis equis al sesenta y cinco por ciento").campos.ganancia,"65");
  assert.equal(i.analizar("pon piñón 21T").campos.pinon,"21T");
  assert.equal(i.analizar("horquilla a trescientos").campos.aceiteDel,"300 cSt");
  assert.equal(i.analizar("horquilla a trescientos veinticinco").tipo,"error");
  assert.equal(i.analizar("sube MS6X al 110%").tipo,"error");
  assert.equal(i.analizar("pon piñón 40").tipo,"error");
  assert.equal(i.analizar("cadena nueva").componente,"cadena");
  assert.equal(i.analizar("freno revisado").componente,"freno");
  assert.equal(i.analizar("aceites cambiados").componente,"aceites");
  assert.equal(i.analizar("mantenimiento completo").componente,"todos");
  assert.equal(i.analizar("batería cargada").tipo,"reiniciar_bateria");
  assert.equal(i.analizar("aplica el ajuste").tipo,"aplicar");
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
test("mantenimiento por voz exige Garaje y tanda parada",()=>{
  const e=entorno(),revisiones=[];
  e.ctx.mxGar={revisarMantenimiento:(c)=>revisiones.push(c)};
  e.texto("cadena nueva");assert.deepEqual(revisiones,["cadena"]);
  assert.match(e.el.ingenieroRespuesta.textContent,/contador de mantenimiento reiniciado/);
  e.setPista(true);e.texto("freno revisado");
  assert.deepEqual(revisiones,["cadena"]);assert.match(e.el.ingenieroRespuesta.textContent,/Detén la tanda/);
  e.setPista(false);e.setGaraje(false);e.texto("mantenimiento completo");
  assert.deepEqual(revisiones,["cadena"]);
});
test("una recomendación consultada fuera del garaje puede aplicarse a la misma moto",()=>{
  const e=entorno();e.setGaraje(false);e.texto("neumáticos para arena");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX14/);
  e.setGaraje(true);e.ctx.mxIngeniero.previsualizar();
  e.texto("aplica la recomendación");assert.match(e.el.setup_neumaticoTras.value,/MX14/);
  assert.equal(e.el.gGyro.value,"");
});
test("recomendaciones respetan disciplina y valores actuales de la ficha",()=>{
  const e=entorno();
  e.el.setup_terreno.value="Tierra Media / Compacta";
  e.el.setup_aceiteTras.value="650 cSt";e.el.setup_precargaTras.value="8 mm";e.el.gGyro.value="50";
  e.texto("quiero más tracción atrás");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX Tierra/);
  assert.match(e.el.ingenieroRespuesta.textContent,/650 cSt/);
  assert.match(e.el.ingenieroRespuesta.textContent,/MX53/);
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/Hot Lap|Supermoto/);
  e.texto("aplica la recomendación");
  assert.equal(e.el.setup_aceiteTras.value,"575 cSt (Serie - 45wt TLR)");
  assert.equal(e.el.setup_precargaTras.value,"7 mm");
  assert.equal(e.el.gGyro.value,"55");
  e.el.gDisc.value="SM";e.el.setup_terreno.value="Asfalto Liso";e.el.setup_aceiteDel.value="400 cSt";
  e.texto("más agarre delante y frenada fuerte");
  assert.match(e.el.ingenieroRespuesta.textContent,/Supermoto Asfalto/);
  assert.match(e.el.ingenieroRespuesta.textContent,/400 cSt/);
  assert.match(e.el.ingenieroRespuesta.textContent,/Street Fighter/);
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/Hot Lap/);
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/Geomax|MX33|MX53|MX14/);
  e.texto("aplica la recomendación");
  assert.equal(e.el.setup_aceiteDel.value,"500 cSt");
  assert.equal(e.el.setup_freno.value,"70");
  e.texto("pon MX33");assert.match(e.el.ingenieroRespuesta.textContent,/no se pueden aplicar/i);
});
test("elige exactamente un neumático para cada consulta, incluido asfalto muy frío",()=>{
  const e=entorno();
  for(const [disc,pregunta,modelo] of [
    ["MX","neumáticos para tierra blanda húmeda","MX33"],
    ["MX","neumáticos para tierra compacta","MX53"],
    ["MX","neumáticos para tierra muy dura y polvorienta","Positron"],
    ["MX","neumáticos para barro","MX14"],
    ["SM","neumáticos para karting","Street Fighter"],
    ["SM","neumáticos para asfalto muy frío","Hot Lap"]
  ]){
    e.el.gDisc.value=disc;e.el.setup_terreno.value="";e.texto(pregunta);
    const texto=e.el.ingenieroRespuesta.textContent;
    assert.match(texto,new RegExp(modelo),pregunta);
    for(const otro of ["MX33","MX53","Positron","MX14","Street Fighter","Hot Lap"])
      if(otro!==modelo)assert.doesNotMatch(texto,new RegExp(otro),pregunta);
  }
  e.el.gDisc.value="MX";e.texto("neumáticos para tierra");
  assert.match(e.el.ingenieroRespuesta.textContent,/Indica cómo está la tierra/);
  e.setPista(true);e.texto("neumáticos para arena");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX14/);
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/MX33|MX53/);
});
test("la voz del taller convierte símbolos y mantiene el texto técnico en pantalla",()=>{
  const e=entorno();e.el.setup_aceiteTras.value="650 cSt";e.el.setup_precargaTras.value="8 mm";e.el.gGyro.value="50";
  e.texto("más tracción atrás");
  const voz=e.voces[0];
  assert.equal(voz.o.natural,true);assert.match(voz.t,/seiscientos cincuenta/);
  assert.match(voz.t,/ocho milímetros/);assert.match(voz.t,/eme ese seis equis/);
  assert.match(voz.t,/Mira, te explico por qué/);
  assert.doesNotMatch(voz.t,/cSt|\bmm\b|%|\bESC\b|\//);
  assert.match(e.el.ingenieroRespuesta.textContent,/650 cSt/);
  e.el.gDisc.value="SM";e.el.setup_aceiteDel.value="200 cSt";e.el.setup_barras.value="+2 mm";
  e.texto("frenada en asfalto");
  assert.match(e.voces[1].t,/doscientos/);assert.match(e.voces[1].t,/dos milímetros/);
  assert.match(e.voces[1].t,/por ciento/);
  assert.doesNotMatch(e.voces[1].t,/cSt|\bmm\b|%|\bESC\b|\//);
});
test("la recomendación caduca si cambia la ficha y rechaza disciplina o terreno incompatibles",()=>{
  const e=entorno();e.el.gDisc.value="SM";e.el.setup_terreno.value="Asfalto Liso";
  e.texto("más tracción atrás");e.el.gGyro.value="60";
  e.texto("aplica la recomendación");assert.match(e.el.ingenieroRespuesta.textContent,/ficha ha cambiado/i);
  e.texto("neumáticos para arena");assert.match(e.el.ingenieroRespuesta.textContent,/no coincide/i);
  e.el.gDisc.value="MIXTO";e.texto("más tracción");assert.match(e.el.ingenieroRespuesta.textContent,/Selecciona MX Tierra o Supermoto/);
});
test("en taller explica el motivo de cada ajuste y en pista responde de forma breve",()=>{
  const e=entorno();e.el.setup_aceiteTras.value="650 cSt";e.el.setup_aceiteDel.value="300 cSt";
  e.el.setup_terreno.value="Tierra Media / Compacta";e.el.gGyro.value="50";e.el.setup_barras.value="+2 mm";
  const casos=[
    ["MX","más tracción atrás",/Por qué:.*amortiguador.*Punch.*Slipper.*MS6X/],
    ["MX","se va recta al girar",/Por qué:.*barras.*horquilla.*Lean Bars.*MS6X/],
    ["MX","hace tope en saltos",/Por qué:.*compresión.*rebote.*muelle.*precarga/],
    ["SM","derrapa al salir de curva en asfalto",/Por qué:.*Punch.*suspensión.*precarga.*MS6X/],
    ["SM","frenada fuerte en asfalto",/Por qué:.*frenar.*horquilla.*barras.*Lean Bars.*frenos/]
  ];
  for(const [disc,pregunta,explicacion] of casos) {
    e.el.gDisc.value=disc;e.setPista(false);e.texto(pregunta);
    const larga=e.el.ingenieroRespuesta.textContent;
    assert.match(larga,disc==="MX"?/MX Tierra/:/Supermoto Asfalto/);
    assert.match(larga,/Ficha actual:/);assert.match(larga,explicacion);
    e.setPista(true);e.texto(pregunta);
    const corta=e.el.ingenieroRespuesta.textContent;
    assert.ok(corta.length<160 && corta.length<larga.length/2, pregunta);
    assert.doesNotMatch(corta,/Por qué:/);assert.match(corta,/Ana/);
  }
});
test("aplica estos cambios usa la última consulta y no modifica ajustes ajenos",()=>{
  const e=entorno();e.el.setup_barras.value="+1 mm";e.el.gGyro.value="50";
  e.texto("se va recta al girar");e.texto("aplica estos cambios");
  assert.match(e.el.ingenieroRespuesta.textContent,/actualizado/i);
  assert.equal(e.el.setup_barras.value,"+3 mm");assert.equal(e.el.setup_pinon.value,"");
});
test("una explicación extensa pendiente no comienza si el piloto vuelve a pista",()=>{
  const e=entorno();e.texto("más tracción atrás");
  assert.equal(e.voces.length,1);assert.equal(e.voces[0].o.valido(),true);
  e.setPista(true);assert.equal(e.voces[0].o.valido(),false);
  assert.match(e.el.ingenieroRespuesta.textContent,/Voz omitida por seguridad en pista/);
});
test("el contexto distingue pista activa de taller y boxes",()=>{
  const codigo=leer("mx-piloto.js"), ctx={_tabAct:"sala",_soloIndividual:null,uid:"ana",
    _radioDatosP:{},mxRadio:{enBoxes:(datos,id,paso)=>!!datos.enBoxes && paso===100},
    radioContextoP:()=>({piloto:{tsUltimoPaso:100},sala:{estado:"EN_CURSO"},salaId:"oficial"})};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function ingenieroEnPistaP()"),codigo.indexOf("mxIngeniero.init(")),ctx);
  assert.equal(ctx.ingenieroEnPistaP(),true);
  ctx._radioDatosP.enBoxes=true;assert.equal(ctx.ingenieroEnPistaP(),false);
  ctx._radioDatosP.enBoxes=false;ctx._tabAct="garaje";assert.equal(ctx.ingenieroEnPistaP(),true);
  ctx._tabAct="sala";ctx._soloIndividual={fase:"en_curso"};assert.equal(ctx.ingenieroEnPistaP(),true);
  ctx._soloIndividual={fase:"preparando"};assert.equal(ctx.ingenieroEnPistaP(),false);
});
test("el apodo y la voz elegida se usan en la cola sin cambiar el nombre oficial",()=>{
  const codigo=leer("mx-piloto.js"), core=leer("mx-core.js"), datos={apodoIngeniero:"  Campeón  ",vozIngeniero:"voz-es"};
  const voz={voiceURI:"voz-es",lang:"es-ES",name:"Español"}, habladas=[];
  const speech={getVoices:()=>[voz,{voiceURI:"en",lang:"en-US"}],speak:u=>habladas.push(u),cancel(){}};
  const ctx={console,miNom:"Ana",window:{speechSynthesis:speech},speechSynthesis:speech,
    localStorage:{getItem:k=>datos[k]||null},SpeechSynthesisUtterance:function(t){this.text=t;},
    setTimeout,clearTimeout,Date};
  vm.createContext(ctx);
  vm.runInContext(core.slice(core.indexOf("var _mxAudioCtx"),core.indexOf("function flashRecord(")),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("function pintarNombreIngenieroP()")),ctx);
  ctx.window.mxVozPiloto=ctx.vozIngenieroSeleccionadaP;
  ctx.hablarEnCola("Ana, bandera amarilla",1);
  assert.equal(habladas[0].text,"Campeón, bandera amarilla");assert.equal(habladas[0].voice,voz);
  assert.equal(ctx.miNom,"Ana");
  assert.equal(ctx.window.mxPrepararVozPiloto("Hola Campeón, radio lista."),"Hola Campeón, radio lista.");
  datos.apodoIngeniero="   ";assert.equal(ctx.getTratoPiloto(),"Ana");
  datos.vozIngeniero="desaparecida";assert.equal(ctx.vozIngenieroSeleccionadaP().voice,voz);
});
test("perfiles y voces españolas se actualizan al cargarse y se aplican a la locución",()=>{
  const codigo=leer("mx-piloto.js"),core=leer("mx-core.js"),datos={vozIngeniero:"perfil_veterano"},habladas=[];
  let voces=[],cambio;
  const select={children:[],value:"",set textContent(v){this.children=[];},appendChild(o){this.children.push(o);}},estado={};
  const speech={getVoices:()=>voces,addEventListener:(evento,fn)=>{if(evento==="voiceschanged")cambio=fn;},speak:u=>habladas.push(u),cancel(){}};
  const ctx={console,miNom:"Ana",window:{speechSynthesis:speech},speechSynthesis:speech,
    document:{getElementById:id=>id==="vozIngenieroP"?select:estado,createElement:()=>({})},
    localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}},SpeechSynthesisUtterance:function(t){this.text=t;},
    setTimeout,clearTimeout,Date};
  vm.createContext(ctx);
  vm.runInContext(core.slice(core.indexOf("var _mxAudioCtx"),core.indexOf("function flashRecord(")),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("function pintarNombreIngenieroP()")),ctx);
  const inicio=codigo.indexOf('if ("speechSynthesis" in window) {',codigo.indexOf("window.mxVozPiloto ="));
  ctx.pintarVocesIngenieroP();
  vm.runInContext(codigo.slice(inicio,codigo.indexOf("if(!modoDemo)",inicio)),ctx);
  assert.equal(select.children.length,2);assert.equal(select.value,"perfil_veterano");assert.match(estado.textContent,/todavía/);
  const voz={voiceURI:"es-mx",lang:"es-MX",name:"Paulina"};
  voces=[voz,{voiceURI:"en",lang:"en-US",name:"English"}];cambio();
  assert.equal(select.children.length,3);assert.equal(select.value,"perfil_veterano");
  ctx.window.mxVozPiloto=ctx.vozIngenieroSeleccionadaP;
  ctx.hablarEnCola("Prueba",2);
  assert.equal(habladas[0].voice,voz);assert.equal(habladas[0].pitch,0.84);assert.equal(habladas[0].rate,0.98);
  select.value="perfil_agil";ctx.guardarVozIngenieroP();assert.equal(datos.vozIngeniero,"perfil_agil");
  assert.equal(ctx.vozIngenieroSeleccionadaP().pitch,1.14);assert.equal(ctx.vozIngenieroSeleccionadaP().rate,1.08);
  habladas[0].onend();ctx.hablarEnCola("Otra prueba",2);
  assert.equal(habladas[1].pitch,1.14);assert.equal(habladas[1].rate,1.08);
  select.value=select.children[2].value;ctx.guardarVozIngenieroP();cambio();assert.equal(select.value,datos.vozIngeniero);
  assert.equal(ctx.vozIngenieroSeleccionadaP().voice,voz);
  datos.vozIngeniero="perfil_femenina";assert.equal(ctx.vozIngenieroSeleccionadaP().voice,voz);
  voces=[{voiceURI:"es",lang:"es-ES",name:"Otra"}];assert.equal(ctx.vozIngenieroSeleccionadaP().pitch,1.22);
});
test("las voces instaladas se distinguen y el estilo se combina con la voz en prueba y cola",()=>{
  const codigo=leer("mx-piloto.js"),core=leer("mx-core.js"),datos={},habladas=[];
  const voces=[{voiceURI:"repetida",lang:"es-ES",name:"Primera"},{voiceURI:"repetida",lang:"es_MX",name:"Segunda"},
    {voiceURI:"en",lang:"en-US",name:"English"}];
  const select=()=>({children:[],value:"",set textContent(v){this.children=[];},appendChild(o){this.children.push(o);}});
  const els={vozIngenieroP:select(),estiloIngenieroP:select(),estadoVozIngenieroP:{},nombreIngenieroP:{value:"Gigi"},apodoIngenieroP:{value:"Ana"}};
  const speech={getVoices:()=>voces,speak:u=>habladas.push(u),cancel(){}};
  const ctx={console,miNom:"Ana",window:{speechSynthesis:speech},speechSynthesis:speech,
    document:{getElementById:id=>els[id],createElement:()=>({})},
    localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}},SpeechSynthesisUtterance:function(t){this.text=t;},
    setTimeout,clearTimeout,Date};
  vm.createContext(ctx);
  vm.runInContext(core.slice(core.indexOf("var _mxAudioCtx"),core.indexOf("function flashRecord(")),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("function pintarNombreIngenieroP()")),ctx);
  ctx.desbloquearAudioP=()=>{};ctx.mxCancelarVoz=()=>{};
  ctx.pintarVocesIngenieroP();ctx.pintarEstilosIngenieroP();
  assert.equal(els.vozIngenieroP.children.length,3);
  assert.match(els.vozIngenieroP.children[2].textContent,/Voz Sistema 2 \(es_MX\).*Segunda/);
  assert.notEqual(els.vozIngenieroP.children[1].value,els.vozIngenieroP.children[2].value);
  assert.equal(els.estiloIngenieroP.children.length,5);
  const estilos={jefa:[1.03,1.05],supercross:[1.18,1.22],mecanico:[0.90,0.78],androide:[1.08,0.65],spotter:[1.28,1.10]};
  for(const [id,[rate,pitch]] of Object.entries(estilos)){
    const seleccion=ctx.vozIngenieroSeleccionadaP(els.vozIngenieroP.children[2].value,id);
    assert.equal(seleccion.voice,voces[1]);assert.equal(seleccion.rate,rate);assert.equal(seleccion.pitch,pitch);
  }
  els.vozIngenieroP.value=els.vozIngenieroP.children[2].value;els.estiloIngenieroP.value="androide";
  ctx.probarRadioP();assert.equal(habladas[0].voice,voces[1]);assert.equal(habladas[0].rate,1.08);assert.equal(habladas[0].pitch,0.65);
  habladas[0].onend();
  datos.vozIngeniero=els.vozIngenieroP.children[2].value;
  ctx.window.mxVozPiloto=ctx.vozIngenieroSeleccionadaP;
  els.vozIngenieroP.value="auto";
  ctx.probarRadioP();assert.equal(habladas[1].voice,undefined);
  habladas[1].onend();
  assert.equal(datos.vozIngeniero,els.vozIngenieroP.children[2].value);assert.equal(datos.estiloIngeniero,undefined);
  datos.vozIngeniero=els.vozIngenieroP.children[2].value;datos.estiloIngeniero="spotter";
  ctx.window.mxVozPiloto=ctx.vozIngenieroSeleccionadaP;
  ctx.hablarEnCola("Prueba en cola",2);
  assert.equal(habladas[2].voice,voces[1]);assert.equal(habladas[2].rate,1.28);assert.equal(habladas[2].pitch,1.10);
  assert.equal(ctx.estiloPersonalizadoIngenieroP(),true);
});
test("la carga tardía y una voz ausente conservan las preferencias y los borradores",()=>{
  const codigo=leer("mx-piloto.js"),datos={vozIngeniero:"perfil_veterano"},temporizadores=new Map();
  let voces=[],id=0;
  const select=()=>({children:[],value:"",set textContent(v){this.children=[];},appendChild(o){this.children.push(o);}});
  const els={vozIngenieroP:select(),estiloIngenieroP:select(),estadoVozIngenieroP:{},nombreIngenieroP:{focus(){}},
    apodoIngenieroP:{},estadoNombreIngenieroP:{},modalConfigIngenieroP:{style:{}}};
  const speech={getVoices:()=>voces};
  const ctx={console,uid:"ana",window:{speechSynthesis:speech},speechSynthesis:speech,
    document:{getElementById:k=>els[k],createElement:()=>({}),activeElement:null},
    localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}},
    setTimeout:(fn,ms)=>{temporizadores.set(++id,{fn,ms});return id;},clearTimeout:k=>temporizadores.delete(k),
    detenerEntrenamientoIngenieroP(){}};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("function pintarNombreIngenieroP()")),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function cargarConfigIngenieroP()"),codigo.indexOf("var _comandosIngenieroFocoP")),ctx);
  ctx.pintarNombreIngenieroP=()=>{};
  ctx.abrirConfigIngenieroP();
  assert.equal(els.estiloIngenieroP.value,"anterior:perfil_veterano");assert.equal(ctx.estiloPersonalizadoIngenieroP(),false);
  assert.equal([...temporizadores.values()][0].ms,250);
  voces=[{voiceURI:"es1",lang:"es-ES",name:"Una"},{voiceURI:"es2",lang:"es-MX",name:"Dos"}];
  [...temporizadores.values()][0].fn();ctx.pintarVocesIngenieroP();
  ctx.vozIngenieroBorradorP=els.vozIngenieroP.children[3].value;els.estiloIngenieroP.value="spotter";
  ctx.pintarVocesIngenieroP();assert.equal(els.vozIngenieroP.value,ctx.vozIngenieroBorradorP);assert.equal(els.estiloIngenieroP.value,"spotter");
  datos.vozIngeniero=ctx.vozIngenieroBorradorP;datos.estiloIngeniero="spotter";ctx.vozIngenieroBorradorP=null;
  const elegida=datos.vozIngeniero;voces=[voces[0]];ctx.pintarVocesIngenieroP();
  assert.equal(els.vozIngenieroP.value,elegida);assert.match(els.estadoVozIngenieroP.textContent,/no está disponible.*conserva/);
  assert.equal(ctx.vozIngenieroSeleccionadaP().voice,voces[0]);assert.equal(datos.vozIngeniero,elegida);
  voces.push({voiceURI:"es2",lang:"es-MX",name:"Dos"});ctx.pintarVocesIngenieroP();
  assert.equal(els.vozIngenieroP.value,elegida);assert.equal(ctx.vozIngenieroSeleccionadaP().voice,voces[1]);
  ctx.abrirConfigIngenieroP();const pendiente=ctx._recargaVocesTimerP;ctx.cerrarConfigIngenieroP();assert.equal(temporizadores.has(pendiente),false);
});
test("las respuestas del ingeniero respetan el estilo elegido sin cambiar las opciones heredadas",()=>{
  const personalizado=entorno(null,{estiloVozPersonalizado:()=>true});
  personalizado.texto("me recibes");
  assert.ok(personalizado.voces.length);assert.equal(personalizado.voces[0].o.pitch,undefined);assert.equal(personalizado.voces[0].o.rate,undefined);
  const anterior=entorno(null,{estiloVozPersonalizado:()=>false});
  anterior.texto("me recibes");
  assert.equal(anterior.voces[0].o.pitch,0.86);assert.equal(anterior.voces[0].o.rate,0.96);
});
test("el cierre cuenta solo vueltas válidas y las caídas respetan la personalidad elegida",()=>{
  const piloto=leer("mx-piloto.js"), radio=leer("mx-radio-piloto.js"), voces=[], respuestas=[];
  let divertido=false;
  const ctx={Number,Array,Math,window:{},vozP:true,_cierresIngeniero:{},_radioCaidasP:{},tonoEscuderiaP:(pro,fun)=>divertido?fun:pro,
    hablarEnCola:(t,p)=>voces.push({t,p}),radioResponderP:t=>respuestas.push(t),
    getTratoPiloto:()=>"Jefe",fmtVoz:n=>(n/1000).toFixed(2)};
  vm.createContext(ctx);
  vm.runInContext(piloto.slice(piloto.indexOf("function vueltasValidasIngeniero("),piloto.indexOf("function tandaIngenieroActiva(")),ctx);
  vm.runInContext(radio.slice(radio.indexOf("function confirmarIncidenteRadioP("),radio.indexOf("function radioEnviarBanderaP(")),ctx);
  ctx.cerrarTandaIngeniero("a",[30000,{ms:29000,invalidada:true}],"fin");assert.equal(voces.length,0);
  ctx.cerrarTandaIngeniero("a",[30000,{ms:31000,incidente:"caida"},{ms:29000,manual:true}],"fin");
  ctx.cerrarTandaIngeniero("a",[30000,31000],"fin");
  assert.equal(voces.length,1);assert.match(voces[0].t,/Jefe.*30\.00/);assert.equal(voces[0].p,2);
  const oficial={id:"oficial",salaId:"oficial",sala:{modoJuego:"NORMAL"}};
  ctx.confirmarIncidenteRadioP(oficial,"caida");ctx.confirmarIncidenteRadioP(oficial,"caida");
  assert.match(respuestas[1],/Revisa la moto/);
  divertido=true;
  const amistosa={id:"amistosa",salaId:"1234",sala:{}};
  ctx.confirmarIncidenteRadioP(amistosa,"caida");ctx.confirmarIncidenteRadioP(amistosa,"caida");
  assert.match(respuestas[3],/herramientas/);
});
test("el tono usa marcas reales y conserva los avisos de seguridad",()=>{
  const codigo=leer("mx-piloto.js"), voces=[];
  const ctx={Number,Array,Math,ingenieroOn:true,_ingenieroSesion:"",_ingenieroPaso:0,_ingenieroUltimoConsejo:-3,
    _soloIndividual:{},circId:"METROPOLITANO",rootCache:{sala:{modoJuego:"NORMAL"}},
    mxGar:{_s:{hist:[{vtas:[30000],tandas:[{id:"previa",circId:"METROPOLITANO",desde:0,hasta:1}]}]}},
    usarSalaAmistosa:()=>false,mxCancelarIngeniero(){},hablarEnCola:(t,p,o)=>voces.push({t,p,o}),
    mxConsejoEnPista:()=>"Ritmo cayendo, gestiona gatillo y batería.",
    mxEstadisticasTanda:()=>({regularidad:99}),tandaIngenieroActiva:()=>true,
    getTratoPiloto:()=>"Jefe",fmtVoz:n=>(n/1000).toFixed(2)};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function evaluarIngeniero("),codigo.indexOf("function tandaIngenieroActiva(")),ctx);
  ctx.evaluarIngeniero("a",[31000,30500,29000],1000,true,()=>1000,false);
  assert.match(voces[0].t,/Vueltón.*Jefe.*29\.00/);
  ctx._soloIndividual=null;
  ctx.evaluarIngeniero("b",[31000,30500,29000],2000,true,()=>2000,false);
  assert.match(voces[1].t,/mejor vuelta personal/);assert.doesNotMatch(voces[1].t,/Vueltón/);
  ctx.evaluarIngeniero("c",[30000,31000,32000,33000],3000,true,()=>3000,false);
  assert.match(voces[2].t,/Ritmo cayendo/);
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
test("un síntoma nuevo genera diagnóstico propio, valores numéricos y se puede aplicar",()=>{
  const e=entorno();
  e.el.setup_aceiteDel.value="200 cSt (Serie - 20wt)";e.el.setup_freno.value="60";
  e.texto("la moto rebota al frenar");
  const t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/Diagnóstico:.*frenar/);assert.match(t,/aceite de horquilla: de 200 cSt \(Serie - 20wt\) a 250 cSt/);
  assert.match(t,/Ficha relevante:/);assert.doesNotMatch(t,/Ficha actual:/);
  e.texto("aplica la recomendación");
  assert.equal(e.el.setup_aceiteDel.value,"250 cSt");assert.equal(e.el.setup_freno.value,"50");
  e.setPista(true);e.texto("se calienta mucho");
  assert.ok(e.el.ingenieroRespuesta.textContent.length<160);
});
test("una frase sin síntoma conocido pide datos en vez de repetir la ficha",()=>{
  const e=entorno();e.texto("hoy me siento raro");
  assert.match(e.el.ingenieroRespuesta.textContent,/delante o detrás/);
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/Ficha actual/);
});
test("consulta abierta revisa coherencia separando neumáticos MX y SM",()=>{
  const e=entorno();
  e.el.gDisc.value="SM";e.el.setup_terreno.value="Asfalto Liso";e.el.setup_neumaticoDel.value="Losi Dunlop Geomax MX53";e.el.setup_aceiteDel.value="200 cSt (Serie - 20wt)";
  e.texto("analiza mi setup");
  let t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/Revisión general/);assert.match(t,/tacos MX/);assert.match(t,/Street Fighter/);assert.doesNotMatch(t,/MX33|MX14|Hot Lap/);
  e.texto("aplica la recomendación");
  assert.match(e.el.setup_neumaticoDel.value,/Street Fighter/);assert.equal(e.el.setup_aceiteDel.value,"350 cSt");
  e.el.gDisc.value="MX";e.el.setup_terreno.value="Tierra Media / Compacta";e.el.setup_neumaticoDel.value="Pro-Line Supermoto Street Fighter";e.el.setup_aceiteDel.value="";
  e.texto("qué me recomiendas");
  t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/neumáticos de asfalto/);assert.match(t,/MX53/);assert.doesNotMatch(t,/Hot Lap|Slick/);
  e.texto("aplica la recomendación");assert.match(e.el.setup_neumaticoDel.value,/MX53/);
});
test("Gemini usa contexto, humaniza la respuesta y deja ajustes permitidos para aplicar con cuota diaria",async()=>{
  const llamadas=[],storage={_data:{},getItem(k){return this._data[k]||null;},setItem(k,v){this._data[k]=String(v);}};
  const fetch=async(url,opt)=>{
    llamadas.push({url,opt});
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>1};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{temperature_2m:20,precipitation:0,wind_speed_10m:5,weather_code:1}})};
    if(url.includes("generateContent"))return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({respuesta:"Ajusta MS6X al 65%.",ajustes:{ganancia:"65"}})}]}}]})};
    throw new Error("URL externa inesperada");
  };
  const e=entorno(null,{fetch,localStorage:storage,contextoPista:()=>({bateriaLipoMinutos:12,posicion:2,totalPilotos:5,gapDelanteMs:850,banderaActiva:"AMARILLA"}),
    telemetria:()=>({vueltas:[30000],ultimaVueltaMs:30000,mejorVueltaMs:30000})});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("batería cargada");
  assert.equal(llamadas.filter(x=>x.url.includes("generateContent")).length,0);
  e.texto("neumáticos para arena");
  await new Promise(resolve=>setImmediate(resolve));
  const gemini=llamadas.find(x=>x.url.includes("generateContent"));
  assert.ok(gemini);assert.match(gemini.url,/gemini-2\.5-flash:generateContent\?key=clave-prueba/);
  const body=JSON.parse(gemini.opt.body),prompt=body.contents[0].parts[0].text;
  assert.match(body.systemInstruction.parts[0].text,/máximo 3 frases/);
  assert.match(prompt,/bateriaLipoMinutos/);assert.match(prompt,/gapDelanteMs/);assert.match(prompt,/meteorologia/);
  assert.match(body.systemInstruction.parts[0].text,/Jefa de Equipo, Telemetrista e Ingeniera Mecánica/);
  assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
  assert.equal(e.voces[e.voces.length-1].o.pitch,1.05);assert.equal(e.voces[e.voces.length-1].o.rate,1.03);
  assert.match(e.voces[e.voces.length-1].t,/eme ese seis equis/);assert.doesNotMatch(e.voces[e.voces.length-1].t,/MS6X|%/);
  e.texto("aplica la recomendación");assert.equal(e.el.gGyro.value,"65");
  e.texto("la moto rebota al frenar");
  assert.equal(llamadas.filter(x=>x.url.includes("generateContent")).length,1);
  assert.match(e.el.ingenieroRespuesta.textContent,/Diagnóstico:/);
  assert.match(e.el.ingenieroRespuesta.textContent,/límite diario alcanzado/);
  assert.deepEqual(JSON.parse(storage._data["mx_gemini_uso_piloto-test"]),{fecha:new Date().getFullYear()+"-"+String(new Date().getMonth()+1).padStart(2,"0")+"-"+String(new Date().getDate()).padStart(2,"0"),consultas:1});
});
test("el Jefe consulta Gemini con setup guardado y contexto de tanda, y comunica el límite",async()=>{
  let cuerpo, cuota=0;
  const fetch=async(url,opt)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>1};
    if(url.includes("jefaLimiteDiario.json"))return {ok:true,json:async()=>null};
    if(url.includes("jefaCuotaDiaria/"))return {ok:true,json:async()=>cuota};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{temperature_2m:20}})};
    if(url.includes("generateContent")){cuerpo=JSON.parse(opt.body);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Mantén un ritmo constante."}'}]}}]})};}
    throw new Error("URL externa inesperada");
  };
  const e=entorno(null,{fetch,contextoJefe:()=>({moto:{modelo:"Promoto"},tanda:{vueltas:[{ms:30000,incidente:"caida"}]},lipo:{tiempoUsoMs:120000}})});
  e.ctx.mxTransaccionFirebase=async(url,modificar)=>{const siguiente=modificar(cuota||null);if(siguiente===undefined)return false;cuota=siguiente;return true;};
  e.el.setup_precargaTras.value="12 mm";
  await e.ctx.mxIngeniero.consultarJefe("analiza mis últimas vueltas",false,true);
  const prompt=cuerpo.contents[0].parts[0].text;
  assert.match(prompt,/7 mm/);assert.doesNotMatch(prompt,/12 mm/);
  assert.match(prompt,/Promoto/);assert.match(prompt,/caida/);assert.match(prompt,/120000/);
  assert.match(e.el.ingenieroRespuesta.textContent,/Jefe\/a · Gemini/);
  await e.ctx.mxIngeniero.consultarJefe("otra consulta",false,true);
  assert.match(e.el.ingenieroRespuesta.textContent,/límite diario alcanzado/);
  assert.equal(cuota,1);
});
test("el cupo compartido de Jefe/a impide consultas concurrentes al agotarse",async()=>{
  let cuota=0,llamadas=0;
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("jefaLimiteDiario.json"))return {ok:true,json:async()=>1};
    if(url.includes("jefaCuotaDiaria/"))return {ok:true,json:async()=>cuota};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{temperature_2m:20}})};
    if(url.includes("generateContent")){llamadas++;return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Ritmo constante."}'}]}}]})};}
    throw new Error("URL externa inesperada");
  };
  const a=entorno(null,{fetch}),b=entorno(null,{fetch});
  const transaccion=async(url,modificar)=>{const valor=modificar(cuota||null);if(valor===undefined)return false;cuota=valor;return true;};
  a.ctx.mxTransaccionFirebase=transaccion;b.ctx.mxTransaccionFirebase=transaccion;
  await Promise.all([a.ctx.mxIngeniero.consultarJefe("estrategia",false),b.ctx.mxIngeniero.consultarJefe("ritmo",false)]);
  assert.equal(cuota,1);assert.equal(llamadas,1);
  assert.match(a.el.ingenieroRespuesta.textContent+" "+b.el.ingenieroRespuesta.textContent,/Cupo diario agotado \(1\/1\)/);
});
test("una consulta hecha antes de acabar la carga de Firebase espera la clave y no la filtra con reglas locales",async()=>{
  const llamadas=[];let liberarClave;
  const fetch=(url)=>{
    llamadas.push(url);
    if(url.includes("geminiApiKey.json"))return new Promise(resolve=>{liberarClave=resolve;});
    if(url.includes("geminiLimiteDiario.json"))return Promise.resolve({ok:true,json:async()=>15});
    if(url.includes("open-meteo.com"))return Promise.resolve({ok:true,json:async()=>({current:{temperature_2m:18,precipitation:0,wind_speed_10m:2,weather_code:0}})});
    if(url.includes("generateContent"))return Promise.resolve({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({respuesta:"Te recomiendo revisar el terreno antes de cambiar el setup."})}]}}]})});
    throw new Error("URL externa inesperada");
  };
  const e=entorno(null,{fetch});
  e.texto("hoy me siento raro");
  assert.match(e.el.ingenieroRespuesta.textContent,/Consultando al Ingeniero/);
  await Promise.resolve();
  liberarClave({ok:true,json:async()=>"clave-demorada"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamadas.filter(url=>url.includes("generateContent")).length,1);
  assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
});
test("una clave guardada después de iniciar se vuelve a leer sin recargar la app",async()=>{
  let clave=null,peticiones=0;
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>clave};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent")){peticiones++;return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Prueba el ajuste."}'}]}}]})};}
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota al frenar");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/sin API key/);
  clave="clave-nueva";
  e.texto("la moto rebota al frenar");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(peticiones,1);assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
});
test("precarga el catálogo al recibir la clave y reutiliza la misma petición si se consulta antes de terminar",async()=>{
  let listas=0,liberar;const generaciones=[];
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent")){generaciones.push(url);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Revisa el ajuste."}'}]}}]})};}
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,modelosFetch:()=>{listas++;return new Promise(resolve=>{liberar=resolve;});}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listas,1);assert.equal(generaciones.length,0);
  e.texto("la moto rebota");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listas,1);assert.equal(generaciones.length,0);
  liberar({ok:true,json:async()=>({models:[{name:"models/gemini-2.5-flash",supportedGenerationMethods:["generateContent"]}]})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(generaciones.length,1);assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
  e.texto("la moto no gira");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listas,1);assert.equal(generaciones.length,2);
});
test("Gemini no espera al clima pendiente y usa el clima cuando ya está cacheado",async()=>{
  let liberarClima;const preguntas=[];
  const fetch=async(url,opt)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return new Promise(resolve=>{liberarClima=resolve;});
    if(url.includes("generateContent")){preguntas.push(JSON.parse(opt.body).contents[0].parts[0].text);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Revisa el ajuste."}'}]}}]})};}
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof liberarClima,"function");
  e.texto("la moto rebota");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(preguntas.length,1);assert.doesNotMatch(preguntas[0],/meteorologia/);
  assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
  liberarClima({ok:true,json:async()=>({current:{temperature_2m:22,precipitation:0,wind_speed_10m:5,weather_code:1}})});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto no gira");await new Promise(resolve=>setImmediate(resolve));
  assert.match(preguntas[1],/"temperaturaC":22/);
});
test("generateContent dispone de quince segundos completos, incluida la lectura del cuerpo",async()=>{
  let ahora=0,id=0;const timers=new Map();
  function setTimer(fn,ms){timers.set(++id,{fn,vence:ahora+ms});return id;}
  function avanzar(ms){
    ahora+=ms;
    for(const [clave,timer] of [...timers])if(timer.vence<=ahora){timers.delete(clave);timer.fn();}
  }
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent"))return {ok:true,json:()=>new Promise(()=>{})};
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,setTimeout:setTimer,clearTimeout:clave=>timers.delete(clave)});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setImmediate(resolve));
  avanzar(8000);await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/Consultando/);
  avanzar(6999);await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/Consultando/);
  avanzar(1);await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/tiempo agotado en Gemini/);
});
test("descubre modelos paginados, reintenta un 404 y conserva el modelo que respondió",async()=>{
  const listas=[],generaciones=[];
  const modelosFetch=async url=>{
    listas.push(url);
    if(url.includes("pageToken="))return {ok:true,json:async()=>({models:[
      {name:"models/gemini-2.5-flash",supportedGenerationMethods:["generateContent"]},
      {name:"models/gemini-2.0-flash",supportedGenerationMethods:["generateContent"]}
    ]})};
    return {ok:true,json:async()=>({models:[
      {name:"models/gemini-flash-latest",supportedGenerationMethods:["generateContent"]},
      {name:"models/gemini-2.5-flash-embedding",supportedGenerationMethods:["embedContent"]},
      {name:"models/gemini-pro",supportedGenerationMethods:["generateContent"]}
    ],nextPageToken:"otra pagina"})};
  };
  const fetch=async(url,opt)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent")){
      generaciones.push({url,body:JSON.parse(opt.body)});
      if(url.includes("gemini-flash-latest:"))return {ok:false,status:404};
      return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Ajusta el ritmo."}'}]}}]})};
    }
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,modelosFetch,console:{warn(){},error(){},log(){}}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(listas.length,2);assert.match(listas[1],/pageToken=otra%20pagina/);
  assert.match(generaciones[0].url,/gemini-flash-latest:generateContent/);
  assert.match(generaciones[1].url,/gemini-2\.5-flash:generateContent/);
  assert.equal(generaciones[0].body.generationConfig.thinkingConfig,undefined);
  assert.deepEqual(generaciones[1].body.generationConfig.thinkingConfig,{thinkingBudget:0});
  assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
  e.texto("la moto no gira");await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(listas.length,2);assert.equal(generaciones.length,3);
  assert.match(generaciones[2].url,/gemini-2\.5-flash:generateContent/);
});
test("rota por modelos estables: 503 y 404 consecutivos y éxito en el tercero, que queda como preferido",async()=>{
  const usados=[],esperas=[];
  const nombres=["gemini-2.5-flash-preview-05-20","gemini-2.5-pro-exp","gemini-2.5-flash","gemini-3.1-flash-lite","gemini-flash-lite-latest","gemini-flash-latest"];
  const modelosFetch=async()=>({ok:true,json:async()=>({models:nombres.map(name=>({name:"models/"+name,supportedGenerationMethods:["generateContent"]}))})});
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent")){
      usados.push(url);
      if(url.includes("gemini-flash-lite-latest:"))return {ok:false,status:503};
      if(url.includes("gemini-3.1-flash-lite:"))return {ok:false,status:404};
      return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'{"respuesta":"Revisa el ajuste."}'}]}}]})};
    }
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,modelosFetch,setTimeout:(fn,ms)=>{if(ms===400){esperas.push(ms);setImmediate(fn);}return 1;},console:{warn(){},error(){},log(){}}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(usados.length,3);assert.deepEqual(esperas,[400,400]);
  assert.match(usados[0],/gemini-flash-lite-latest:/);assert.match(usados[1],/gemini-3\.1-flash-lite:/);assert.match(usados[2],/gemini-flash-latest:/);
  assert.ok(!usados.some(u=>/preview|exp:/.test(u)));
  assert.match(e.el.ingenieroRespuesta.textContent,/✨ IA/);
  e.texto("la moto no gira");await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(usados.length,4);assert.match(usados[3],/gemini-flash-latest:/);
});
test("si fallan tres modelos distintos cae al local con el último motivo y no prueba un cuarto",async()=>{
  const usados=[];
  const nombres=["gemini-2.5-flash","gemini-2.0-flash","gemini-flash-latest","gemini-2.0-flash-lite"];
  const modelosFetch=async()=>({ok:true,json:async()=>({models:nombres.map(name=>({name:"models/"+name,supportedGenerationMethods:["generateContent"]}))})});
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent")){usados.push(url);return {ok:false,status:usados.length===3?503:429};}
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,modelosFetch,console:{warn(){},error(){},log(){}}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(usados.length,3);assert.match(e.el.ingenieroRespuesta.textContent,/⚠️ Radio.*Gemini error HTTP 503.*problemas con la radio/);
});test("un fallo al listar modelos informa el HTTP y no intenta generar contenido",async()=>{
  let generaciones=0;
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent"))generaciones++;
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,modelosFetch:async()=>({ok:false,status:403}),console:{warn(){},error(){},log(){}}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(generaciones,0);assert.match(e.el.ingenieroRespuesta.textContent,/Gemini error HTTP 403/);
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/clave-prueba/);
});
test("sin modelos compatibles se conserva el respaldo local y se vuelve a consultar el catálogo",async()=>{
  let listas=0;
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    throw new Error("No debe generarse contenido");
  };
  const e=entorno(null,{fetch,modelosFetch:async()=>{listas++;return {ok:true,json:async()=>({models:[
    {name:"models/gemini-embedding",supportedGenerationMethods:["embedContent"]}
  ]})};}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/Gemini sin modelos compatibles/);
  e.texto("la moto no gira");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listas,3);
});
test("el plazo incluye el listado de modelos y no genera contenido si llega tarde",async()=>{
  let vencer,liberar,generaciones=0;
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent"))generaciones++;
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,modelosFetch:()=>new Promise(resolve=>{liberar=resolve;}),setTimeout:(fn,ms)=>{if(ms===8000)vencer=fn;return 1;}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota");await new Promise(resolve=>setImmediate(resolve));
  vencer();await new Promise(resolve=>setImmediate(resolve));
  liberar({ok:true,json:async()=>({models:[{name:"models/gemini-2.5-flash",supportedGenerationMethods:["generateContent"]}]})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(generaciones,0);assert.match(e.el.ingenieroRespuesta.textContent,/tiempo agotado en Gemini/);
});
test("los errores de lectura Firebase identifican el nodo y código sin exponer claves",async()=>{
  const fetch=async(url)=>url.includes("geminiApiKey.json")
    ? {ok:false,status:403} : {ok:true,json:async()=>15};
  const e=entorno(null,{fetch,console:{warn(){},error(){},log(){}}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota al frenar");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/Firebase clave: HTTP 403/);
  assert.doesNotMatch(e.voces[0].t,/HTTP 403/);
});
test("una respuesta vacía de Gemini muestra el motivo sin atribuirse al motor IA",async()=>{
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent"))return {ok:true,json:async()=>({candidates:[{finishReason:"MAX_TOKENS"}]})};
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota al frenar");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/Gemini sin respuesta \(MAX_TOKENS\)/);
});
test("el diagnóstico de radio informa HTTP 403 sin revelar la clave ni leer el error",async()=>{
  const estados=[];
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-secreta-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent"))return {ok:false,status:403};
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,estadoRadio:t=>estados.push(t),console:{warn(){},error(){},log(){}}});
  await new Promise(resolve=>setImmediate(resolve));
  e.ctx.mxIngeniero.procesarRadio("cómo mejorar el agarre");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(estados[estados.length-1],/Gemini error HTTP 403/);
  assert.doesNotMatch(estados.join(" "),/clave-secreta-prueba/);
  assert.doesNotMatch(e.voces[0].t,/HTTP 403/);
});
test("el timeout de Gemini incluye la lectura del cuerpo de la respuesta",async()=>{
  let vencerGemini;
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{}})};
    if(url.includes("generateContent"))return {ok:true,json:()=>new Promise(()=>{})};
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,setTimeout:(fn,ms)=>{if(ms===15000)vencerGemini=fn;return 1;}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota al frenar");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof vencerGemini,"function");vencerGemini();
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.el.ingenieroRespuesta.textContent,/tiempo agotado en Gemini/);
});
test("Gemini no recibe comandos operativos ni consulta cuando no hay conexión; fallback local inmediato",async()=>{
  const llamadas=[];
  const fetch=async(url)=>{
    llamadas.push(url);
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    throw new Error("No debe usarse la red en offline");
  };
  const e=entorno(null,{fetch,navigator:{onLine:false}});
  await new Promise(resolve=>setImmediate(resolve));
  e.texto("batería cargada");
  assert.doesNotMatch(e.el.ingenieroRespuesta.textContent,/Consultando al Ingeniero/);
  e.texto("la moto rebota al frenar");
  assert.match(e.el.ingenieroRespuesta.textContent,/Diagnóstico:/);
  assert.match(e.el.ingenieroRespuesta.textContent,/📴 Local/);
  assert.match(e.el.ingenieroRespuesta.textContent,/sin conexión/);
  assert.equal(llamadas.filter(url=>url.includes("generateContent")).length,0);
});
test("HTTP 429 de Gemini muestra el motivo solo en pantalla y usa reglas locales",async()=>{
  let consultas=0;const warnings=[];
  const fetch=async(url)=>{
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{temperature_2m:19,precipitation:0,wind_speed_10m:3,weather_code:0}})};
    if(url.includes("generateContent")){consultas++;return {ok:false,status:429};}
    throw new Error("URL inesperada");
  };
  const e=entorno(null,{fetch,console:{warn:(...args)=>warnings.push(args),error(){},log(){}}});await new Promise(resolve=>setImmediate(resolve));
  e.texto("la moto rebota al frenar");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(consultas,1);assert.match(e.el.ingenieroRespuesta.textContent,/problemas con la radio, estamos arreglándolo en el equipo/);
  assert.match(e.el.ingenieroRespuesta.textContent,/⚠️ Radio/);
  assert.equal(warnings.length,1);assert.match(warnings[0][0],/HTTP/);assert.equal(warnings[0][1],429);
  assert.equal(e.voces[0].o.pitch,0.86);assert.equal(e.voces[0].o.rate,0.96);
  assert.match(e.el.ingenieroRespuesta.textContent,/Gemini error HTTP 429/);
  assert.doesNotMatch(e.voces[0].t,/HTTP 429|cuota|Gemini/);
});
test("briefing post-manga Gemini usa todas las métricas y solo encola su veredicto",async()=>{
  const llamadas=[],fetch=async(url,opt)=>{
    llamadas.push({url,opt});
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-prueba"};
    if(url.includes("geminiLimiteDiario.json"))return {ok:true,json:async()=>15};
    if(url.includes("open-meteo.com"))return {ok:true,json:async()=>({current:{temperature_2m:20,precipitation:0,wind_speed_10m:5,weather_code:1}})};
    if(url.includes("generateContent"))return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({respuesta:"Ajusta MS6X al 65%. Revisa sectores. Mantén regularidad. Cuida la LiPo."})}]}}]})};
    throw new Error("URL externa inesperada");
  };
  const e=entorno(null,{fetch});let cancelaciones=0,completado;
  e.ctx.mxCancelarVoz=()=>{cancelaciones++;};
  await new Promise(resolve=>setImmediate(resolve));
  const datos={vueltas:[{ms:30000},{ms:32000}],sectores:{historial:[{vuelta:1,parciales:[12000,18000]}]},
    mejorVueltaMs:30000,caidaRitmoFinalPct:6.7,caidasAnotadas:{v1:"caída en curva"},minutosLipo:8.5};
  const resultado=await e.ctx.mxIngeniero.briefingPostManga(datos,"Resumen local",true,(texto,gemini)=>{completado={texto,gemini};});
  const peticion=llamadas.find(x=>x.url.includes("generateContent"));
  assert.ok(peticion);assert.match(peticion.opt.body,/sectores/);assert.match(peticion.opt.body,/caidasAnotadas/);
  assert.equal(resultado.gemini,true);assert.equal(completado.gemini,true);
  assert.doesNotMatch(completado.texto,/Cuida la LiPo/);
  assert.equal(e.voces.length,1);assert.equal(e.voces[0].o.pitch,1.05);assert.equal(e.voces[0].o.rate,1.03);
  assert.match(e.voces[0].t,/M S 6 equis/);assert.equal(cancelaciones,0);
});
test("briefing post-manga sin conexión usa y locuta solo el resumen local",async()=>{
  const e=entorno(null,{navigator:{onLine:false}});let completado;
  const resultado=await e.ctx.mxIngeniero.briefingPostManga({vueltas:[30000,32000]},"Resumen local",true,
    (texto,gemini)=>{completado={texto,gemini};});
  assert.equal(resultado.gemini,false);assert.equal(completado.texto,"Resumen local");assert.equal(completado.gemini,false);
  assert.equal(e.voces.length,1);assert.equal(e.voces[0].o.pitch,0.86);assert.equal(e.voces[0].o.rate,0.96);
  assert.match(e.el.ingenieroRespuesta.textContent,/📴 Local/);
});
test("el diagnóstico añade desgaste de mantenimiento y telemetría de la tanda",()=>{
  const e=entorno(),moto={id:1,disc:"MX",setup:{},mantenimiento:{total:140,componentes:{}}};
  e.ctx.mxIngeniero.init({nombre:()=>"Ana",moto:()=>moto,enGaraje:()=>true,enPista:()=>false,vozSegura:()=>true,
    telemetria:()=>({vueltas:[30000,30200,31500,32500]})});
  e.texto("se calienta el variador");
  const t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/Desgaste:.*cadena y piñón o corona al 7 %/);
  assert.match(t,/Telemetría de esta tanda: 4 vueltas/);assert.match(t,/ritmo cae/);
});
test("MX33 con precarga trasera: no quitar precarga y proponer valores aplicables",()=>{
  const e=entorno();
  e.el.setup_aceiteTras.value="450 cSt";
  e.texto("si monto el MX33 qué hago con la precarga trasera");
  let t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/taco blando/);assert.match(t,/NO quites precarga/);assert.match(t,/precarga trasera: de 7 mm a 8mm/);
  e.texto("aplica la recomendación");assert.equal(e.el.setup_precargaTras.value,"8mm");
  e.texto("MX33 y bajo precarga y aceite");
  t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/hundiría aún más/);assert.match(t,/aceite del amortiguador: de 450 cSt a 500 cSt/);
  e.el.setup_terreno.value="Tierra Blanda / Suelta";
  e.texto("MX33 en circuito muy roto, qué precarga");
  assert.match(e.el.ingenieroRespuesta.textContent,/sí puedes quitar 1 mm/);
});
test("otros neumáticos aplican su física y la disciplina equivocada no propone cambios",()=>{
  const e=entorno();
  e.el.setup_terreno.value="Tierra Dura";e.texto("monto el MX53");
  assert.match(e.el.ingenieroRespuesta.textContent,/bajar la precarga/);
  e.texto("aplica la recomendación");assert.equal(e.el.setup_precargaTras.value,"6mm");
  e.texto("con el MX14 qué hago");assert.match(e.el.ingenieroRespuesta.textContent,/arena y barro.*Punch/);
  e.el.gDisc.value="SM";e.texto("monto el MX33");
  assert.match(e.el.ingenieroRespuesta.textContent,/no se montan en asfalto/);
  e.texto("aplica la recomendación");assert.match(e.el.ingenieroRespuesta.textContent,/no propone cambios/);
  e.texto("monto el slick");assert.match(e.el.ingenieroRespuesta.textContent,/Lean Bars/);
  e.texto("aplica la recomendación");assert.equal(e.el.setup_alturaLean.value,"Alta (Máxima inclinación)");
});
test("pieza más síntoma prioriza la interacción y revierte cambios que empeoran",()=>{
  const e=entorno();
  e.el.setup_aceiteDel.value="300 cSt";
  e.texto("subí aceite y ahora no gira");
  let t=e.el.ingenieroRespuesta.textContent;
  assert.match(t,/va en contra/);assert.match(t,/aceite de horquilla: de 300 cSt a 250 cSt/);
  e.texto("aplica la recomendación");assert.equal(e.el.setup_aceiteDel.value,"250 cSt");
  e.el.setup_terreno.value="Tierra Dura";e.texto("con el MX33 me derrapa");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX53/);
  e.el.setup_muelleTras.value="Medio (Serie)";e.texto("quiero subir el muelle trasero");
  t=e.el.ingenieroRespuesta.textContent;assert.match(t,/Endurecer la trasera/);assert.match(t,/Ficha relevante/);
});
test("humanizarTextoParaVoz expande abreviaturas y elige voces naturales",()=>{
  const {mxIngeniero:i}=entorno().ctx;
  const h=i.humanizarTextoParaVoz("🔧 MS6X +5 • ESC → LiPo: 650 cSt, 6-8 mm | #1 *ok*");
  assert.match(h,/M S 6 equis más 5/);assert.match(h,/variador/);assert.match(h,/batería lipo/);
  assert.match(h,/650 centistokes/);assert.match(h,/6 a 8 milímetros/);
  assert.doesNotMatch(h,/[🔧•→|*#]|\+|cSt|\bmm\b/u);
  const v=(name,lang="es-ES")=>({name,lang});
  const voces=[v("Microsoft Helena"),v("Microsoft Elvira"),v("Google español"),v("Microsoft Alvaro Online (Natural)"),v("Jorge","en-US")];
  assert.equal(i.elegirVoz(voces).name,"Microsoft Alvaro Online (Natural)");
  assert.equal(i.elegirVoz(voces.slice(0,3)).name,"Google español");
  assert.equal(i.elegirVoz([v("Microsoft Helena")]),null);
});
test("las consultas permanecen en pantalla si la voz no es segura en pista",()=>{
  const e=entorno();e.setSeguro(false);e.texto("tierra blanda");
  assert.match(e.el.ingenieroRespuesta.textContent,/MX33/);assert.match(e.el.ingenieroRespuesta.textContent,/cerca de meta/);assert.equal(e.voces.length,0);
});
