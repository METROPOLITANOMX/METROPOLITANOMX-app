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
      destino.innerHTML=esCoche ?
        '<div class="ble-act-vistas"><svg viewBox="0 0 160 110" role="img" aria-label="Coche visto desde arriba"><g class="ble-heading" transform-origin="80 55"><rect x="51" y="12" width="58" height="86" rx="18" fill="#30cbb2" stroke="white" stroke-width="2"/><rect x="60" y="28" width="40" height="27" rx="7" fill="#193249"/><g class="ble-wheel-left" transform-origin="43 31"><rect x="36" y="19" width="14" height="24" rx="4" fill="#ddd"/></g><g class="ble-wheel-right" transform-origin="117 31"><rect x="110" y="19" width="14" height="24" rx="4" fill="#ddd"/></g><rect x="36" y="68" width="14" height="24" rx="4" fill="#ddd"/><rect x="110" y="68" width="14" height="24" rx="4" fill="#ddd"/><circle class="ble-load" cx="80" cy="59" r="6" fill="#ffca55"/></g></svg><svg viewBox="0 0 160 110" role="img" aria-label="Coche visto desde atrás"><g class="ble-roll" transform-origin="80 67"><path d="M37 78 L43 55 Q80 30 117 55 L123 78 Z" fill="#30cbb2" stroke="white" stroke-width="2"/><rect x="29" y="69" width="16" height="22" rx="4" fill="#ddd"/><rect x="115" y="69" width="16" height="22" rx="4" fill="#ddd"/></g></svg></div>' :
        '<div class="ble-act-vistas"><svg viewBox="0 0 160 110" role="img" aria-label="Moto vista desde atrás"><path d="M20 88 A62 62 0 0 1 140 88" fill="none" stroke="#718a99" stroke-width="2" stroke-dasharray="3 4"/><path class="ble-max-a" d="M80 28 L80 36" stroke="#ffc107" stroke-width="3" transform-origin="80 90"/><path class="ble-max-b" d="M80 28 L80 36" stroke="#ffc107" stroke-width="3" transform-origin="80 90"/><g class="ble-roll" transform-origin="80 90"><circle cx="80" cy="82" r="13" fill="#ddd"/><path d="M73 70 L68 39 L80 25 L92 39 L87 70 Z" fill="#30cbb2" stroke="white" stroke-width="2"/><path d="M60 45 L100 45" stroke="white" stroke-width="4"/></g></svg><svg viewBox="0 0 160 110" role="img" aria-label="Moto vista lateral"><g class="ble-pitch" transform-origin="80 72"><circle cx="42" cy="78" r="17" fill="none" stroke="#ddd" stroke-width="8"/><circle cx="119" cy="78" r="17" fill="none" stroke="#ddd" stroke-width="8"/><path d="M42 78 L65 48 L93 49 L119 78 L80 77 Z" fill="#30cbb2" stroke="white" stroke-width="2"/><path d="M82 49 L98 35 L109 37" fill="none" stroke="white" stroke-width="4"/></g></svg></div>';
      var datos=document.createElement("div");datos.className="ble-act-texto";destino.appendChild(datos);
    }
    function rotar(selector,angulo) {
      var el=destino.querySelector(selector);
      if(el)el.style.transform="rotate("+(typeof angulo==="number" && Number.isFinite(angulo)?angulo:0)+"deg)";
    }
    rotar(".ble-roll",m.roll);
    rotar(".ble-pitch",m.pitch===null || m.pitch===undefined?null:-m.pitch);
    rotar(".ble-heading",m.hdg);
    rotar(".ble-wheel-left",typeof m.s==="number"?m.s*0.35:null);
    rotar(".ble-wheel-right",typeof m.s==="number"?m.s*0.35:null);
    rotar(".ble-max-a",maxRoll);rotar(".ble-max-b",typeof maxRoll==="number"?-maxRoll:null);
    destino.querySelectorAll(".ble-max-a,.ble-max-b").forEach(function(el){el.style.display=typeof maxRoll==="number"?"":"none";});
    var carga=destino.querySelector(".ble-load");
    if(carga)carga.style.transform="translate("+(typeof m.gy==="number"?Math.max(-20,Math.min(20,-m.gy*10)):0)+"px,"+(typeof m.gx==="number"?Math.max(-20,Math.min(20,m.gx*10)):0)+"px)";
    destino.querySelector(".ble-act-texto").textContent=esCoche ?
      "Rumbo: "+valor(m.hdg,"°")+" · Giro: "+valor(m.yaw,"°/s")+" · G longitudinal/lateral: "+valor(m.gx,"G")+" / "+valor(m.gy,"G") :
      "Inclinación: "+valor(m.roll,"°")+" · Máxima: "+valor(maxRoll,"°")+" · Cabeceo: "+valor(m.pitch,"°");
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
