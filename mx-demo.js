var modoDemo = new URLSearchParams(location.search).get("demo") === "1";
var mxDemo = null;
if (modoDemo) {
  (function() {
  try {
    var politica = document.createElement("meta");
    politica.httpEquiv = "Content-Security-Policy";
    politica.content = "connect-src 'self' blob: https://metropolitano-mx-circuit-default-rtdb.firebaseio.com; frame-src 'none'; worker-src 'none'; form-action 'none'";
    document.head.appendChild(politica);

    function almacenamientoDemo() {
      var datos = Object.create(null);
      return {
        getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(datos,k)?datos[k]:null;},
        setItem:function(k,v){datos[String(k)]=String(v);},
        removeItem:function(k){delete datos[String(k)];},
        clear:function(){datos=Object.create(null);},
        key:function(i){return Object.keys(datos)[i]||null;},
        get length(){return Object.keys(datos).length;}
      };
    }
    var memoriaDemo=almacenamientoDemo(), sesionDemo=almacenamientoDemo();
    Object.defineProperty(window,"localStorage",{value:memoriaDemo,configurable:false});
    Object.defineProperty(window,"sessionStorage",{value:sesionDemo,configurable:false});
    if(window.localStorage!==memoriaDemo || window.sessionStorage!==sesionDemo)throw new Error("No se pudo aislar el almacenamiento.");
    var fetchOriginalDemo=window.fetch.bind(window);
    window.fetch=function(entrada,opciones) {
      var url=new URL(typeof entrada==="string"?entrada:entrada.url,location.href);
      var metodo=String(opciones&&opciones.method || entrada&&entrada.method || "GET").toUpperCase();
      if(metodo==="GET" && (url.protocol==="blob:" || url.origin===location.origin && /\/models\/promoto-(?:mx|sm)\.glb$/.test(url.pathname)))
        return fetchOriginalDemo(entrada,opciones);
      return Promise.reject(new Error("Conexión desactivada en modo demo."));
    };
    window.EventSource=function(){throw new Error("Conexión desactivada en modo demo.");};
    window.WebSocket=function(){throw new Error("Conexión desactivada en modo demo.");};
    if (typeof navigator.sendBeacon==="function")
      navigator.sendBeacon=function(){throw new Error("Conexión desactivada en modo demo.");};
    var abrirXHRDemo=XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open=function(metodo,direccion){
      var url=new URL(direccion,location.href);
      if(String(metodo).toUpperCase()!=="GET" || !(url.protocol==="blob:" || url.origin===location.origin && /\/models\/promoto-(?:mx|sm)\.glb$/.test(url.pathname)))
        throw new Error("Conexión desactivada en modo demo.");
      return abrirXHRDemo.apply(this,arguments);
    };
    window.open=function(){alert("La conexión externa no está disponible en modo demo.");return null;};
    mxDemo={registrarVisita:function(){
      var ts=Date.now(), id="v_"+ts+"_"+Math.random().toString(36).slice(2,12);
      var visita={ts:ts,fecha:new Date(ts).toLocaleString("es-ES"),rol:"DEMO",tipo:"demo",
        circ:"METROPOLITANO",nom:"PILOTO INVITADO"};
      return fetchOriginalDemo("https://metropolitano-mx-circuit-default-rtdb.firebaseio.com/mx_pro/visitas/"+id+".json",{
        method:"PUT",keepalive:true,body:JSON.stringify(visita)
      }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);});
    },preparar:function(){
      var uid="demo99", ahora=Date.now(), fecha=new Date(ahora).toLocaleDateString("es-ES");
      var ficha={};
      MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(c){
        if(c.key!=="disc")ficha[c.key]=c.defecto!==undefined?c.defecto:c.opciones&&c.opciones.length?(Array.isArray(c.opciones[0])?c.opciones[0][0]:c.opciones[0]):c.ejemplo||"Serie";
      });});
      ficha.terreno="Tierra Media / Compacta";ficha.agarre="Medio (Estándar)";
      var fichaB=Object.assign({},ficha,{ganancia:"55",aceiteDel:"250 cSt",precargaTras:"9 mm",notas:"Ejemplo de ajuste para comparar."});
      var a={version:2,terr:"Tierra media",horq:"200 cSt",amort:"575 cSt",des:"20T / 50T",neum:"Serie",gyro:"50%",ficha:ficha};
      var b={version:2,terr:"Tierra media",horq:"250 cSt",amort:"575 cSt",des:"20T / 50T",neum:"Serie",gyro:"55%",ficha:fichaB};
      var moto={modelo:"Losi Promoto-MX",dorsal:"99",disc:"MX",colores:[],fotos:["","","",""],vtas:8,setup:a};
      var vueltas=[32500,31800,30900,31500,30700,31100,32900,31300];
      mxDemo.vueltas=vueltas.slice();
      var tandas=[
        {id:"demo-a",circId:"METROPOLITANO",circuito:"METROPOLITANO CIRCUIT",desde:0,hasta:4,inicio:ahora-3600000,fin:ahora-3300000,moto:moto,setup_snapshot:a,incidentes:["","","",""]},
        {id:"demo-b",circId:"METROPOLITANO",circuito:"METROPOLITANO CIRCUIT",desde:4,hasta:8,inicio:ahora-1800000,fin:ahora-1500000,moto:moto,setup_snapshot:b,incidentes:["","","caida",""]}
      ];
      mxDemo.ultimaTanda={id:"demo-b",vueltaActiva:false,inicio:tandas[1].inicio,fin:tandas[1].fin,
        circuito:"METROPOLITANO CIRCUIT",moto:moto,setup_snapshot:b,
        vueltas:vueltas.slice(4).map(function(ms,i){return i===2?{ms:ms,incidente:"caida"}:ms;})};
      function pack(id,nombre,tiempos,tanda) {
        var registro={};tiempos.forEach(function(ms,i){registro["i"+i]={ms:ms,manual:false,caida:tanda==="demo-b"&&i===2};});
        var sesiones={};sesiones[tanda]={fecha:fecha,vueltas:registro};
        return {id:id,nombre:nombre,mah:5000,destino:id==="1"?"Entreno":"Carrera",usoActual:{ms:tiempos.reduce(function(x,y){return x+y;},0),vueltas:4,avisada:false},tandas:sesiones};
      }
      memoriaDemo.setItem("mxp_uid",uid);memoriaDemo.setItem("mxp_nom","PILOTO INVITADO");
      memoriaDemo.setItem("mxp_circ_id","METROPOLITANO");memoriaDemo.setItem("mxp_circ_nom","METROPOLITANO CIRCUIT (MADRID)");
      memoriaDemo.setItem("mxp_modo_offline_METROPOLITANO_"+uid,"1");
      memoriaDemo.setItem("mxp_gar_"+uid,JSON.stringify([moto]));
      memoriaDemo.setItem("mxp_hist_"+uid,JSON.stringify([{fecha:fecha,vtas:vueltas,tandas:tandas}]));
      memoriaDemo.setItem("mxp_baterias_"+uid,JSON.stringify({version:1,activa:"1",packs:[pack("1","LiPo #1",vueltas.slice(0,4),"demo-a"),pack("2","LiPo #2",vueltas.slice(4),"demo-b")],sesiones:{}}));
    }};
  } catch(error) {
    console.error("No se pudo aislar la demo:",error);
    window.mxDemoError=error;
  }
  })();
}
