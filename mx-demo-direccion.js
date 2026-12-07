(function(){
  "use strict";
  var politica=document.createElement("meta");
  politica.httpEquiv="Content-Security-Policy";
  politica.content="connect-src 'none'; img-src 'self' data: blob:; frame-src 'none'; worker-src 'none'; form-action 'none'";
  document.head.appendChild(politica);
  function almacenamiento(inicial) {
    var datos=Object.assign(Object.create(null),inicial||{});
    return {
      getItem:function(k){return Object.prototype.hasOwnProperty.call(datos,String(k))?datos[String(k)]:null;},
      setItem:function(k,v){datos[String(k)]=String(v);},
      removeItem:function(k){delete datos[String(k)];},
      clear:function(){datos=Object.create(null);},
      key:function(i){return Object.keys(datos)[i]||null;},
      get length(){return Object.keys(datos).length;}
    };
  }
  var local=almacenamiento({mxp_inst_role:"DIRECCION",mxp_dir_ok:"1",mxp_uid:"demo_director",mxp_nom:"Dirección Demo",mxp_circ_id:"METROPOLITANO",mxp_circ_nom:"CIRCUITO DEMO"});
  var sesion=almacenamiento();
  Object.defineProperty(window,"localStorage",{value:local,configurable:false});
  Object.defineProperty(window,"sessionStorage",{value:sesion,configurable:false});
  if(window.localStorage!==local || window.sessionStorage!==sesion)throw new Error("No se pudo aislar el almacenamiento de Dirección.");
  var ahora=Date.now(), version=1, feeds=[];
  var base={mx_pro:{circuitos:{METROPOLITANO:{
    sala:{estado:"ESPERA",modoDet:"HIBRIDO",modoJuego:"NORMAL",minLapSec:5},
    pilotos:{
      demo1:{nombre:"Piloto Demo 1",dorsal:"11",enPista:true,tsActivo:ahora,activo:true},
      demo2:{nombre:"Piloto Demo 2",dorsal:"22",enPista:true,tsActivo:ahora,activo:true}
    },
    garaje:{
      demo1:{modelo:"Vehículo demo",dorsal:"11",disc:"MX",colores:[{hex:"#f44336"}]},
      demo2:{modelo:"Vehículo demo",dorsal:"22",disc:"MX",colores:[{hex:"#2196f3"}]}
    },
    antenas:{},radioControl:{permitir:false},campeonato:{},eventos:{}
  }}}};
  function ruta(url) {
    var u=new URL(String(url),location.href);
    if(u.hostname!=="metropolitano2-fb8ff-default-rtdb.europe-west1.firebasedatabase.app" || !/\.json$/.test(u.pathname))
      throw new Error("Conexión externa desactivada en la demo de Dirección.");
    return u.pathname.replace(/\.json$/,"").split("/").filter(Boolean).map(decodeURIComponent);
  }
  function copia(v){return v===undefined?null:JSON.parse(JSON.stringify(v));}
  function leer(path) {
    var actual=base;
    for(var i=0;i<path.length;i++){if(!actual || typeof actual!=="object")return null;actual=actual[path[i]];}
    return copia(actual);
  }
  function escribir(path,valor) {
    if(!path.length)throw new Error("No se puede sustituir la raíz de la simulación.");
    var actual=base;
    for(var i=0;i<path.length-1;i++){
      if(!actual[path[i]] || typeof actual[path[i]]!=="object")actual[path[i]]={};
      actual=actual[path[i]];
    }
    if(valor===null)delete actual[path[path.length-1]];
    else actual[path[path.length-1]]=copia(valor);
    version++;
    feeds.slice().forEach(function(f){f.notificar();});
  }
  window.fetch=function(entrada,opciones) {
    try {
      var path=ruta(typeof entrada==="string"?entrada:entrada.url), opt=opciones||{}, metodo=String(opt.method||"GET").toUpperCase();
      var cabeceras=new Headers(opt.headers||{}), etag='"demo-'+version+'"';
      if(metodo==="GET")return Promise.resolve(new Response(JSON.stringify(leer(path)),{status:200,headers:{"Content-Type":"application/json","ETag":etag}}));
      if(cabeceras.has("if-match") && cabeceras.get("if-match")!==etag)return Promise.resolve(new Response("null",{status:412,headers:{"ETag":etag}}));
      if(metodo==="DELETE")escribir(path,null);
      else if(metodo==="PUT")escribir(path,JSON.parse(opt.body));
      else if(metodo==="PATCH"){
        var previo=leer(path)||{}, cambios=JSON.parse(opt.body);
        Object.keys(cambios).forEach(function(k){if(cambios[k]===null)delete previo[k];else previo[k]=cambios[k];});
        escribir(path,previo);
      } else throw new Error("Operación no disponible en la simulación: "+metodo);
      return Promise.resolve(new Response(JSON.stringify(leer(path)),{status:200,headers:{"Content-Type":"application/json","ETag":'"demo-'+version+'"'}}));
    } catch(err){return Promise.reject(err);}
  };
  window.EventSource=function(url) {
    var self=this,path=ruta(url),oyentes={};
    this.readyState=1;
    this.addEventListener=function(tipo,fn){(oyentes[tipo]||(oyentes[tipo]=[])).push(fn);};
    this.close=function(){self.readyState=2;var i=feeds.indexOf(self);if(i>=0)feeds.splice(i,1);};
    this.notificar=function(){
      if(self.readyState!==1)return;
      var evento={type:"put",data:JSON.stringify({path:"/",data:leer(path)})};
      (oyentes.put||[]).slice().forEach(function(fn){fn(evento);});
    };
    feeds.push(this);setTimeout(function(){self.notificar();},0);
  };
  window.WebSocket=function(){throw new Error("WebSocket desactivado en la demo.");};
  XMLHttpRequest.prototype.open=function(){throw new Error("Conexión desactivada en la demo.");};
  if(typeof navigator.sendBeacon==="function")navigator.sendBeacon=function(){throw new Error("Conexión desactivada en la demo.");};
  window.open=function(){alert("La demo no abre conexiones externas.");return null;};
  window.simularPasoDireccion=function(id) {
    var sala=window.rootCache && window.rootCache.sala||{}, monitor=sala.monitor;
    if(!monitor || monitor.estado!=="ACTIVO" || Date.now()<Number(sala.tsInicio)){
      alert("Inicia una manga y espera a la salida para simular un paso.");return;
    }
    registrarVueltaDir(id,ahoraSrv(),false,true);
  };
  setInterval(function(){
    var pilotos=base.mx_pro.circuitos.METROPOLITANO.pilotos;
    ["demo1","demo2"].forEach(function(id){if(pilotos[id])pilotos[id].tsActivo=Date.now();});
    version++;feeds.slice().forEach(function(f){f.notificar();});
  },5000);
  window.mxDemoDireccionSegura=true;
})();
