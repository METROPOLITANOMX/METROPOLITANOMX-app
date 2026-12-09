var tipoDemo = new URLSearchParams(location.search).get("demo");
var modoRally = tipoDemo === "rally";
var modoPistaDemo = tipoDemo === "1_5pista";
var modoDemo = ["1","mx","sm","rally","1_5pista","1_8tt","1_10tt","1_10touring","1_10crawler","1_8gt","1_10drift"].indexOf(tipoDemo)>=0;
var mxDemo = null;
if (modoDemo) {
  (function() {
  try {
    var politica = document.createElement("meta");
    politica.httpEquiv = "Content-Security-Policy";
    politica.content = "connect-src 'self' blob:; frame-src 'none'; worker-src 'none'; form-action 'none'";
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
    function modeloPermitidoDemo(url) {
      var base=new URL("models/",location.href);
      if(url.origin!==location.origin || url.pathname.indexOf(base.pathname)!==0 || typeof mxModelos==="undefined")return false;
      var nombre=url.pathname.slice(base.pathname.length);
      return nombre.indexOf("/")<0 && !!mxModelos.buscar("models/"+nombre);
    }
    window.fetch=function(entrada,opciones) {
      var url=new URL(typeof entrada==="string"?entrada:entrada.url,location.href);
      var metodo=String(opciones&&opciones.method || entrada&&entrada.method || "GET").toUpperCase();
      if((metodo==="GET" && url.protocol==="blob:") || ((metodo==="GET" || metodo==="HEAD") && modeloPermitidoDemo(url)))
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
      if(!(String(metodo).toUpperCase()==="GET" && (url.protocol==="blob:" || modeloPermitidoDemo(url))))
        throw new Error("Conexión desactivada en modo demo.");
      return abrirXHRDemo.apply(this,arguments);
    };
    window.open=function(){alert("La conexión externa no está disponible en modo demo.");return null;};
    mxDemo={responderLocal:function(pregunta,disc){
      var texto=String(pregunta||"").toLowerCase();
      if(/clima|lluvia|tiempo meteorol/.test(texto))return "La demo no consulta el clima real. Revisa el parte antes de elegir neumáticos.";
      if(/tiempo|vuelta|ritmo/.test(texto))return "En esta demostración la mejor vuelta de ejemplo es 30,7 segundos. Busca constancia antes de cambiar el reglaje.";
      if(/bater|lipo/.test(texto)){
        var motoDemo=typeof mxGar!=="undefined"&&mxGar._s&&mxGar._s.motos[mxGar._s.idx]||{};
        var nitroDemo=motoDemo.setup&&motoDemo.setup.ficha&&String(motoDemo.setup.ficha.propulsion||"").toUpperCase()==="NITRO";
        return nitroDemo?"En Nitro no se usa LiPo para propulsión: comprueba combustible, bujía y temperatura de culata. En la demo no se mide el depósito.":
          "Comprueba la batería y la temperatura en boxes. En la demo no se mide la carga.";
      }
      if(disc==="RALLY")return "En el coche de ejemplo revisa diferenciales, suspensión y neumáticos. Cambia una variable cada vez y compara el comportamiento.";
      if(disc==="PISTA_1_5")return "En la Superbike de ejemplo revisa la dirección y las barras laterales. Ajusta una variable cada vez y comprueba la estabilidad en recta.";
      if(disc==="TT_1_8" || disc==="TT_1_10")return "Para el buggy, revisa diferenciales, suspensión y neumáticos según la superficie. Cambia una variable y compara el comportamiento.";
      if(disc==="SM")return "En asfalto, prueba cambios pequeños en las barras y la suspensión. Busca agarre estable en frenada y al abrir gas.";
      return "En tierra, prueba cambios pequeños en suspensión y neumáticos. Busca tracción y una recepción estable en los saltos.";
    },preparar:function(){
      var uid="demo99", ahora=Date.now(), fecha=new Date(ahora).toLocaleDateString("es-ES");
      var categoriaDemo=typeof mxCategoriaMeta==="function"?mxCategoriaMeta(tipoDemo):null;
      var discDemo=categoriaDemo?categoriaDemo.disc:"MX";
      var gruposDemo=typeof mxFichaGrupos==="function"?mxFichaGrupos(discDemo):MX_FICHA_GRUPOS;
      var ficha={};
      gruposDemo.forEach(function(g){g.campos.forEach(function(c){
        if(c.key!=="disc")ficha[c.key]=c.defecto!==undefined?c.defecto:c.opciones&&c.opciones.length?(Array.isArray(c.opciones[0])?c.opciones[0][0]:c.opciones[0]):c.ejemplo||"Serie";
      });});
      ficha.terreno=modoRally?"Tierra":"Tierra Media / Compacta";
      if(!modoRally)ficha.agarre="Medio (Estándar)";
      var fichaB=Object.assign({},ficha,{ganancia:"55",aceiteDel:"250 cSt",precargaTras:"9 mm",notas:"Ejemplo de ajuste para comparar."});
      var a={version:2,terr:"Tierra media",horq:"200 cSt",amort:"575 cSt",des:"20T / 50T",neum:"Serie",gyro:"50%",ficha:ficha};
      var b={version:2,terr:"Tierra media",horq:"250 cSt",amort:"575 cSt",des:"20T / 50T",neum:"Serie",gyro:"55%",ficha:fichaB};
      var modelosDemo={MX:"Losi Promoto-MX",SM:"Losi Promoto-SM",PISTA_1_5:"RG Evolution",RALLY:"Rally RC",
        TT_1_8:"Mugen MBX8/MBX8R",TT_1_10:"Team Associated B6/B7 (2WD)",TOURING_1_10:"Xray T4/T5/T6",
        CRAWLER_1_10:"Axial SCX10 III",GT_1_8:"Mugen MRX",DRIFT_1_10:"Yokomo RD2.0"};
      var moto={modelo:modelosDemo[discDemo]||"Losi Promoto-MX",dorsal:"99",disc:discDemo,colores:[],fotos:["","","",""],vtas:8,setup:a};
      if(tipoDemo==="sm") {
        ficha.terreno="Asfalto Liso";
        ficha.modo="On-Road / Street (2 parpadeos)";
        fichaB=Object.assign({},ficha,{notas:"Ejemplo de ajuste para comparar."});
        b={version:2,ficha:fichaB};
        moto={modelo:"Losi Promoto-SM",dorsal:"99",disc:"SM",colores:[],fotos:["","","",""],vtas:8,setup:a};
      }
      if(modoPistaDemo) {
        a={version:2,ficha:{terreno:"Asfalto",chasis:"RG Evolution"}};
        b={version:2,ficha:{terreno:"Asfalto",chasis:"RG Evolution",notas:"Ejemplo de ajuste para comparar."}};
        moto={modelo:"RG Evolution",dorsal:"99",disc:"PISTA_1_5",colores:[],fotos:["","","",""],vtas:8,setup:a};
      }
      if(modoRally) {
        a={version:2,ficha:{terreno:"Tierra",diferencialDel:"5000 cSt",diferencialCentral:"7000 cSt",diferencialTras:"3000 cSt",amortiguadorDel:"350 cSt",amortiguadorTras:"300 cSt",camberDel:"-1°",camberTras:"-2°",toeDel:"0°",toeTras:"2°",alturaSuelo:"25 mm",neumaticos:"Tierra"}};
        b={version:2,ficha:{terreno:"Asfalto",diferencialDel:"7000 cSt",diferencialCentral:"10000 cSt",diferencialTras:"5000 cSt",amortiguadorDel:"450 cSt",amortiguadorTras:"400 cSt",camberDel:"-2°",camberTras:"-1.5°",toeDel:"0°",toeTras:"1°",alturaSuelo:"15 mm",neumaticos:"Asfalto"}};
        moto={modelo:"Rally RC",dorsal:"07",disc:"RALLY",colores:[],fotos:["","","",""],vtas:8,setup:a};
        mxDemo.setups={tierra:a,asfalto:b};
      }
      if(tipoDemo==="1_8tt" || tipoDemo==="1_10tt") {
        var disc=tipoDemo==="1_8tt"?"TT_1_8":"TT_1_10", chasis=disc==="TT_1_8"?"Mugen MBX8/MBX8R":"Team Associated B6/B7 (2WD)";
        a={version:2,ficha:{chasis:chasis,propulsion:"ELECTRICO",terreno:"Tierra compacta"}};
        b={version:2,ficha:{chasis:chasis,propulsion:"ELECTRICO",terreno:"Tierra compacta",notas:"Ejemplo de ajuste para comparar."}};
        moto={modelo:chasis,dorsal:"99",disc:disc,colores:[],fotos:["","","",""],vtas:8,setup:a};
      }
      if(tipoDemo==="1_10touring" || tipoDemo==="1_10crawler" || tipoDemo==="1_8gt" || tipoDemo==="1_10drift") {
        var configDemo={
          "1_10touring":{disc:"TOURING_1_10",terreno:"Moqueta",chasis:"Xray T4/T5/T6",propulsion:"ELECTRICO"},
          "1_10crawler":{disc:"CRAWLER_1_10",terreno:"Tierra",chasis:"Axial SCX10 III",propulsion:"ELECTRICO"},
          "1_8gt":{disc:"GT_1_8",terreno:"Asfalto",chasis:"Mugen MRX",propulsion:"ELECTRICO"},
          "1_10drift":{disc:"DRIFT_1_10",terreno:"Asfalto",chasis:"Yokomo RD2.0",propulsion:"ELECTRICO"}
        }[tipoDemo];
        var fichaCategoria=Object.assign({},ficha,{disc:configDemo.disc,terreno:configDemo.terreno,chasis:configDemo.chasis,propulsion:configDemo.propulsion});
        a={version:2,ficha:fichaCategoria};
        b={version:2,ficha:Object.assign({},fichaCategoria,{notas:"Ejemplo de ajuste para comparar."})};
        moto={modelo:configDemo.chasis,dorsal:"99",disc:configDemo.disc,colores:[],fotos:["","","",""],vtas:8,setup:a};
      }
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
      memoriaDemo.setItem("mxp_uid",uid);memoriaDemo.setItem("mxp_nom",modoRally?"PILOTO RALLY DEMO":"PILOTO INVITADO");
      memoriaDemo.setItem("mxp_circ_id","METROPOLITANO");memoriaDemo.setItem("mxp_circ_nom","METROPOLITANO CIRCUIT (MADRID)");
      memoriaDemo.setItem("mxp_modo_offline_METROPOLITANO_"+uid,"1");
      memoriaDemo.setItem("mxp_gar_"+uid,JSON.stringify([moto]));
      memoriaDemo.setItem("mxp_hist_"+uid,JSON.stringify([{fecha:fecha,vtas:vueltas,tandas:tandas}]));
      memoriaDemo.setItem("mxp_baterias_"+uid,JSON.stringify({version:1,activa:"1",packs:[pack("1","LiPo #1",vueltas.slice(0,4),"demo-a"),pack("2","LiPo #2",vueltas.slice(4),"demo-b")],sesiones:{}}));
    },aplicarSetup:function(tipo){
      var elegido=mxDemo.setups && mxDemo.setups[tipo], moto=mxGar._s.motos[mxGar._s.idx];
      if(!elegido || !moto)throw new Error("Setup de Rally no disponible.");
      mxFichaPintar(Object.assign({},moto,{setup:JSON.parse(JSON.stringify(elegido))}));
      mxGar.actualizarFichaCarrusel();
      document.getElementById("gEstadoSetup").textContent="Setup de ejemplo cargado. Pulsa GUARDAR MOTO para conservarlo en esta demo.";
    }};
  } catch(error) {
    console.error("No se pudo aislar la demo:",error);
    window.mxDemoError=error;
  }
  })();
}
