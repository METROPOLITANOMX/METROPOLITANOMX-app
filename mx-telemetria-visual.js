var mxTelemetriaVisual = (function() {
  function valor(v,unidad) {
    return typeof v==="number" && Number.isFinite(v) ? (Math.round(v*100)/100)+" "+unidad : "--";
  }
  function coche(disc) {
    return ["RALLY","TT_1_8","TT_1_10","TT_1_10_TOURING","TT_1_10_CRAWLER","TT_1_8_GT","TT_1_10_DRIFT","1_10TOURING","1_10CRAWLER","1_8GT","1_10DRIFT"].indexOf(String(disc||"").toUpperCase())>=0;
  }
  function dibujar(destino,m,disc,maxRoll) {
    if(!destino)return;
    m=m||{};
    var esCoche=coche(disc), plantilla=esCoche?"coche":"moto";
    if(destino.dataset.plantilla!==plantilla){
      destino.dataset.plantilla=plantilla;
      var silueta=esCoche ?
        '<svg class="ble-silueta-svg" viewBox="0 0 180 110" aria-label="Coche RC"><path d="M24 80 L34 53 53 42 68 23 119 23 140 43 154 52 159 80Z" fill="#d7e4e6" stroke="#efffff" stroke-width="3"/><path d="M65 42 L73 28 114 28 129 42Z" fill="#183444"/><path d="M41 54 L137 54 148 72 32 72Z" fill="#15d4a0"/><path d="M41 61 L62 61 M120 61 L141 61" stroke="#e9fff8" stroke-width="5"/><g class="ble-rueda-izq"><rect x="19" y="67" width="20" height="28" rx="5" fill="#10151b" stroke="#809098"/></g><g class="ble-rueda-der"><rect x="142" y="67" width="20" height="28" rx="5" fill="#10151b" stroke="#809098"/></g></svg>' :
        '<svg class="ble-silueta-svg" viewBox="0 0 180 110" aria-label="Moto de motocross RC"><path d="M81 91 L77 59 68 43 79 32 82 18 98 18 101 32 112 43 103 59 99 91Z" fill="#dae7e8" stroke="#f4ffff" stroke-width="2"/><path d="M80 57 L72 44 82 37 98 37 108 44 100 57 97 76 83 76Z" fill="#19d3a0"/><path d="M82 22 Q90 10 98 22 L99 31 81 31Z" fill="#253b49"/><path d="M70 43 L50 39 M110 43 L130 39" stroke="#e7f4f2" stroke-width="5" stroke-linecap="round"/><rect x="83" y="75" width="14" height="31" rx="7" fill="#11161b" stroke="#9eadae" stroke-width="2"/><path d="M86 46 H94" stroke="#fff" stroke-width="3"/></svg>';
      destino.innerHTML='<div class="ble-visual"><div class="ble-horizonte"></div><svg class="ble-arco" viewBox="0 0 320 150" aria-hidden="true"><path d="M52 119 A125 125 0 0 1 268 119" fill="none" stroke="#58707d" stroke-width="2"/><g fill="#a8bdc4" font-size="10" text-anchor="middle"><text x="44" y="135">−60°</text><text x="91" y="48">−30°</text><text x="160" y="23">0°</text><text x="229" y="48">+30°</text><text x="276" y="135">+60°</text></g><path d="M52 119 l9 -5 M96 42 l6 8 M160 30 v10 M224 42 l-6 8 M268 119 l-9 -5" stroke="#d7e7e9" stroke-width="2"/><path class="ble-max-a" d="M160 27 v12 M160 27 l-4 -5 h8z" fill="#ffc55e" stroke="#ffc55e" transform-origin="160 150"/><path class="ble-max-b" d="M160 27 v12 M160 27 l-4 -5 h8z" fill="#ffc55e" stroke="#ffc55e" transform-origin="160 150"/></svg><div class="ble-visual-chiffre"><small>INCLINACIÓN</small><strong class="ble-visual-roll">--</strong></div><div class="ble-visual-max"><small>MÁXIMA</small><strong class="ble-visual-maximum">--</strong></div><div class="ble-vehiculo"><div class="ble-vehiculo-pitch">'+silueta+'<span class="ble-transferencia" aria-label="Transferencia de fuerzas G" hidden></span></div></div><small class="ble-visual-dinamica"></small></div>';
      var contenedor=destino.querySelector(".ble-vehiculo-pitch"), imagen=document.createElement("img");
      imagen.className="ble-silueta-imagen";imagen.alt=esCoche?"Coche RC":"Moto RC";imagen.hidden=true;
      imagen.onload=function(){imagen.hidden=false;var svg=contenedor.querySelector(".ble-silueta-svg");if(svg)svg.hidden=true;};
      imagen.onerror=function(){imagen.remove();};
      contenedor.appendChild(imagen);imagen.src=esCoche?"assets/telemetria-coche.png":"assets/telemetria-moto.png";
    }
    function rotar(selector,angulo) {
      var el=destino.querySelector(selector);
      if(el)el.style.transform="rotate("+(typeof angulo==="number" && Number.isFinite(angulo)?angulo:0)+"deg)";
    }
    rotar(".ble-vehiculo",m.roll);
    var pitch=typeof m.pitch==="number" && Number.isFinite(m.pitch)?Math.max(-45,Math.min(45,m.pitch)):0;
    destino.querySelector(".ble-vehiculo-pitch").style.transform="rotateX("+(-pitch)+"deg)";
    rotar(".ble-rueda-izq",typeof m.s==="number"?m.s*0.25:null);
    rotar(".ble-rueda-der",typeof m.s==="number"?m.s*0.25:null);
    rotar(".ble-max-a",typeof maxRoll==="number"?Math.min(60,maxRoll):null);
    rotar(".ble-max-b",typeof maxRoll==="number"?-Math.min(60,maxRoll):null);
    destino.querySelectorAll(".ble-max-a,.ble-max-b").forEach(function(el){el.style.display=typeof maxRoll==="number"?"":"none";});
    destino.querySelector(".ble-visual-roll").textContent=valor(m.roll,"°");
    destino.querySelector(".ble-visual-maximum").textContent=valor(maxRoll,"°");
    var transferencia=destino.querySelector(".ble-transferencia");
    transferencia.hidden=!esCoche || !Number.isFinite(m.gx) || !Number.isFinite(m.gy);
    if(!transferencia.hidden)transferencia.style.transform="translate("+Math.max(-20,Math.min(20,-m.gy*10))+"px,"+Math.max(-20,Math.min(20,m.gx*10))+"px)";
    destino.querySelector(".ble-visual-dinamica").textContent=esCoche?"GIRO "+valor(m.yaw,"°/s")+" · RUMBO "+valor(m.hdg,"°"):"";
  }
  return {dibujar:dibujar};
})();

var mxTelemetriaPublica = (function() {
  var datos={}, feed=null, seleccionado="", callback=null, firma="", timer=null, conectado=false;
  function vigente(item) {return conectado && item && item.circuito===circId && Number(item.ts)>0 && Math.abs(ahoraSrv()-Number(item.ts))<7000;}
  function disponible(id) {return vigente(datos[id]);}
  function actualizar() {
    var nueva=Object.keys(datos).filter(disponible).sort().join("|");
    if(nueva!==firma){firma=nueva;if(callback)callback();}
    var box=document.getElementById("mxTelemetriaPublica");
    if(!box || !seleccionado)return;
    var item=datos[seleccionado];
    if(!vigente(item)){box.querySelector(".ble-publica-datos").textContent="Telemetría no disponible o conexión perdida.";box.querySelector(".ble-publica-actitud").replaceChildren();box.querySelector(".ble-publica-actitud").removeAttribute("data-plantilla");box.querySelectorAll("progress").forEach(function(p){p.hidden=true;});return;}
    var m=item.muestra||{}, v=function(n,u){return typeof n==="number"&&Number.isFinite(n)?Math.round(n*100)/100+" "+u:"--";};
    box.querySelector(".ble-publica-titulo").textContent="📡 "+String(item.nombre||"Piloto")+" · "+String(item.disc||"");
    box.querySelector(".ble-publica-datos").textContent="Dirección: "+v(m.s,"%")+" · Gas / freno trasero: "+v(m.g,"%")+" · Freno delantero: "+v(m.fb,"%")+
      " · Velocidad: "+v(m.spd,"km/h")+" · Inclinación: "+v(m.roll,"°")+" · Motor / ESC / LiPo: "+v(m.t1,"°C")+" / "+v(m.t2,"°C")+" / "+v(m.t3,"°C")+
      " · G longitudinal / lateral: "+v(m.gx,"G")+" / "+v(m.gy,"G")+
      " · GPS: "+(typeof m.lat==="number"&&typeof m.lon==="number"?m.lat.toFixed(6)+" / "+m.lon.toFixed(6):"oculto o no disponible");
    [["s",100],["g",100],["fb",0]].forEach(function(par){var barra=box.querySelector('[data-canal="'+par[0]+'"]');barra.hidden=typeof m[par[0]]!=="number";if(!barra.hidden)barra.value=m[par[0]]+par[1];});
    mxTelemetriaVisual.dibujar(box.querySelector(".ble-publica-actitud"),m,item.disc,item.inclinacionMax);
  }
  function iniciar(alCambiar) {
    callback=alCambiar;
  }
  function cerrarFeed() {
    if(feed)feed.close();feed=null;conectado=false;datos={};
    if(timer)clearInterval(timer);timer=null;
  }
  function conectar() {
    cerrarFeed();
    if(!seleccionado || document.visibilityState!=="visible" || typeof EventSource==="undefined" || typeof FB_ROOT!=="string")return;
    var id=seleccionado, abierto=new EventSource(FB_ROOT+"/telemetriaEnVivo/"+encodeURIComponent(id)+".json");
    feed=abierto;
    function aviso(texto){var el=document.getElementById("estadoTelemetriaPublica");if(el)el.textContent=texto;}
    abierto.onopen=function(){if(feed!==abierto)return;conectado=true;aviso("");actualizar();};
    ["put","patch"].forEach(function(tipo){abierto.addEventListener(tipo,function(evento){
      if(feed!==abierto)return;
      try {
        var mensaje=JSON.parse(evento.data);
        if(mensaje.path==="/" && tipo==="put")datos[id]=mensaje.data;
        else {if(!datos[id])datos[id]={};applySsePatch(datos[id],mensaje.path,mensaje.data,tipo==="put");}
        actualizar();
      } catch(err){console.error("No se pudo actualizar la telemetría pública:",err);}
    });});
    abierto.onerror=function(){if(feed!==abierto)return;conectado=false;actualizar();aviso("Telemetría pública desconectada; intentando reconectar.");};
    abierto.addEventListener("cancel",function(evento){if(feed!==abierto)return;conectado=false;actualizar();aviso("Firebase denegó la lectura de telemetría pública; revisa las reglas desplegadas.");console.error("Firebase denegó la lectura de telemetría pública:",evento.data);});
    timer=setInterval(actualizar,2000);
  }
  function abrir(id) {
    seleccionado=id;
    var box=document.getElementById("mxTelemetriaPublica");
    if(!box){
      box=document.createElement("div");box.id="mxTelemetriaPublica";box.className="modal";
      box.innerHTML='<div class="modal-box"><b class="ble-publica-titulo">📡 Telemetría</b><div class="ble-publica-actitud"></div><p class="ble-publica-datos"></p><label>Dirección <progress data-canal="s" max="200"></progress></label><label>Gas / freno trasero <progress data-canal="g" max="200"></progress></label><label>Freno delantero <progress data-canal="fb" max="100"></progress></label><button type="button" class="ble-publica-cerrar">CERRAR</button></div>';
      box.querySelector(".ble-publica-cerrar").onclick=function(){box.style.display="none";seleccionado="";cerrarFeed();};
      document.body.appendChild(box);
    }
    box.style.display="flex";conectar();actualizar();
  }
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")conectar();else{cerrarFeed();actualizar();}});
  window.addEventListener("pagehide",cerrarFeed);
  window.addEventListener("pageshow",function(ev){if(ev.persisted)conectar();});
  return {iniciar:iniciar,disponible:disponible,abrir:abrir};
})();
