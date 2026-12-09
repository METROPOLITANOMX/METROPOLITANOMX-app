function mxImagenFicha(src) {
  return new Promise(function(resolve, reject) {
    var img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = function(){ resolve(img); };
    img.onerror = function(){ reject(new Error("No se pudo cargar una imagen de la infografía.")); };
    img.src = src;
  });
}
function mxFotosFicha(moto) {
  var fotos = Array.isArray(moto.fotos) ? moto.fotos : [], recortes = Array.isArray(moto.fotosRecortadas) ? moto.fotosRecortadas : [];
  var principal = mxFotoHangar(moto), lista = fotos.filter(mxFotoDataValida);
  if (!mxFotoDataValida(principal)) principal = lista[0] || "";
  var indice = fotos.findIndex(function(f,i){ return mxFotoDataValida(f) && (f === principal || recortes[i] === principal); });
  if (indice < 0) indice = fotos.findIndex(mxFotoDataValida);
  return { principal:principal, restantes:fotos.filter(function(f,i){ return i !== indice && mxFotoDataValida(f); }) };
}
function mxPosterNuevo() {
  var cv = document.createElement("canvas"), cx = cv.getContext("2d");
  if (!cx) throw new Error("El navegador no permite dibujar la infografía.");
  cv.width = 1080;
  var operaciones = [], y = 40;
  function texto(t,x,base,size,color,bold,mono) {
    operaciones.push(function(){ cx.fillStyle=color || "#edf8fa"; cx.font=(bold ? "bold " : "")+size+"px "+(mono ? "monospace" : "Arial"); cx.fillText(String(t),x,base); });
  }
  function lineas(str,ancho,size,bold,mono) {
    cx.font=(bold ? "bold " : "")+size+"px "+(mono ? "monospace" : "Arial");
    var res=[];
    String(str).split(/\r?\n/).forEach(function(parrafo) {
      var linea="";
      parrafo.split(/\s+/).forEach(function(palabra) {
        while (palabra && cx.measureText(palabra).width > ancho) {
          var corte=1;
          while(corte<palabra.length && cx.measureText(palabra.slice(0,corte+1)).width<=ancho) corte++;
          if(linea){ res.push(linea); linea=""; }
          res.push(palabra.slice(0,corte)); palabra=palabra.slice(corte);
        }
        if (!palabra) return;
        var proxima=linea ? linea+" "+palabra : palabra;
        if (cx.measureText(proxima).width>ancho && linea){ res.push(linea); linea=palabra; } else linea=proxima;
      });
      if(linea) res.push(linea); else if (!parrafo) res.push("");
    });
    return res;
  }
  function panel(x,top,w,h) {
    operaciones.push(function(){ cx.fillStyle="#0f1923"; cx.fillRect(x,top,w,h); cx.strokeStyle="#2a6070"; cx.lineWidth=2; cx.strokeRect(x,top,w,h); });
  }
  function imagen(img,x,top,w,h) {
    operaciones.push(function(){ var s=Math.min(w/img.width,h/img.height); cx.drawImage(img,x+(w-img.width*s)/2,top+(h-img.height*s)/2,img.width*s,img.height*s); });
  }
  function parrafo(t,size,color,bold) {
    var ls=lineas(t,1000,size,bold), paso=size+18;
    ls.forEach(function(l){ texto(l,40,y+size,size,color,bold); y+=paso; });
  }
  function tarjeta(titulo,campos) {
    var titulos=lineas(titulo.toUpperCase(),960,32,true);
    var filas=[];
    campos.forEach(function(c){ filas=filas.concat(lineas(c,960,28,false)); });
    var alto=30+titulos.length*48+filas.length*48+20, top=y;
    panel(40,top,1000,alto); var pos=top+40;
    titulos.forEach(function(l){ texto(l,60,pos,32,"#00e5ff",true); pos+=48; });
    filas.forEach(function(l){ texto(l,60,pos,28,"#edf8fa"); pos+=48; });
    y+=alto+18;
  }
  function terminar(altoFijo) {
    var h=altoFijo || Math.ceil(y+55);
    if(altoFijo && y>altoFijo-50)throw new Error("El contenido no cabe en la página de la infografía.");
    if (h>32767 || h*1080>268000000) throw new Error("La infografía supera el tamaño máximo del navegador.");
    cv.height=h;
    cx.fillStyle="#090c10"; cx.fillRect(0,0,1080,h);
    cx.strokeStyle="rgba(0,229,255,.07)"; cx.lineWidth=1;
    for(var x=0;x<1080;x+=36){ cx.beginPath(); cx.moveTo(x,0); cx.lineTo(x,h); cx.stroke(); }
    for(var yy=0;yy<h;yy+=36){ cx.beginPath(); cx.moveTo(0,yy); cx.lineTo(1080,yy); cx.stroke(); }
    operaciones.forEach(function(op){ op(); });
    return cv;
  }
  return {canvas:cv,ctx:cx,ops:operaciones,texto:texto,lineas:lineas,panel:panel,imagen:imagen,parrafo:parrafo,tarjeta:tarjeta,
    getY:function(){return y;},setY:function(v){y=v;},terminar:terminar};
}
function mxFinalizarPaginas(paginas) {
  return paginas.map(function(p,i){
    p.texto("PÁGINA "+(i+1)+" / "+paginas.length,770,1320,26,"#a8edf4",true);
    return p.terminar(1350);
  });
}
function mxColorVuelta(v, mejor, disc) {
  var delta=Number(v)-Number(mejor);
  var supermoto=String(disc||"").toUpperCase()==="SM", limiteOptimo=supermoto?500:1000, limiteMedio=supermoto?1000:2000;
  if(delta<=limiteOptimo)return {clase:delta<=0?"heat-record":"heat-optimo",color:"#6d9d7a",fondo:"rgba(109,157,122,0.16)"};
  if(delta<=limiteMedio)return {clase:"heat-medio",color:"#b99148",fondo:"rgba(185,145,72,0.16)"};
  return {clase:"heat-fallo",color:"#b86d72",fondo:"rgba(184,109,114,0.16)"};
}
function mxPosterCabecera(p,logo,titulo,nombre,moto,detalle) {
  p.imagen(logo,40,p.getY(),120,90);
  var y=p.getY(), ls=p.lineas(titulo,850,42,true);
  ls.forEach(function(l,i){ p.texto(l,180,y+42+i*58,42,"#fff",true); });
  p.setY(y+Math.max(100,ls.length*58)+12);
  p.parrafo(String(nombre || "PILOTO").toUpperCase(),42,"#d4ff00",true);
  p.parrafo((moto.modelo || "Modelo no registrado")+" · "+detalle,28,"#b8d7e0",true);
  var color=mxColorTv(moto), top=p.getY(), dorsal=p.lineas("#"+(moto.dorsal || "--"),900,34,true);
  p.ctx.font="bold 34px Arial";
  var placaAncho=Math.max(150,Math.ceil(Math.max.apply(null,dorsal.map(function(l){return p.ctx.measureText(l).width;}))+40));
  var placaAlto=62+(dorsal.length-1)*50;
  p.ops.push(function(){ var cx=p.ctx; cx.save(); cx.translate(70,top); cx.transform(1,0,-.18,1,0,0); cx.fillStyle=color.fondo; cx.fillRect(0,0,placaAncho,placaAlto); cx.restore(); });
  dorsal.forEach(function(l,i){p.texto(l,65,top+44+i*50,34,color.texto,true);});
  p.setY(top+placaAlto+20);
}
function mxPosterPie(p, texto) {
  p.parrafo(texto,28,"#d4ff00",true);
}
function mxGenerarFichaCanvas(moto, opciones) {
  moto=migrarReglajesLosi(JSON.parse(JSON.stringify(moto))); opciones=opciones || {};
  var fotos=mxFotosFicha(moto), fuentes=[fotos.principal || "logo.png"].concat(fotos.restantes);
  return Promise.all([mxImagenFicha("logo.png")].concat(fuentes.map(mxImagenFicha))).then(function(imagenes) {
    var p=mxPosterNuevo(), paginas=[p], f=moto.setup.ficha, color=mxColorTv(moto);
    mxPosterCabecera(p,imagenes[0],moto.disc==="PISTA_1_5"?"FICHA SETUP · 1/5 PISTA":moto.disc==="RALLY"?"FICHA SETUP · RALLY":"FICHA SETUP · LOSI PROMOTO",opciones.nombre || moto.piloto,moto,moto.disc || "MX");
    var top=p.getY(), escenaTop=top;
    p.panel(40,top,1000,400); p.imagen(imagenes[1],50,top+10,980,380);
    (Array.isArray(moto.colores) ? moto.colores.slice(0,6) : []).forEach(function(c,i){ p.ops.push(function(){ var cx=p.ctx; cx.fillStyle=mxColorTv({colores:[c]}).fondo; cx.beginPath(); cx.arc(1000,escenaTop+45+i*42,15,0,Math.PI*2); cx.fill(); }); });
    p.setY(top+415);
    if(imagenes.length>2){ top=p.getY(); imagenes.slice(2).forEach(function(img,i){ p.panel(40+i*250,top,230,130); p.imagen(img,45+i*250,top+5,220,120); }); p.setY(top+145); }
    if(moto.disc!=="PISTA_1_5" && moto.disc!=="RALLY") {
    top=p.getY(); p.panel(40,top,1000,260);
    var dialesTop=top;
    p.texto("TELEMETRÍA ELECTRÓNICA",60,top+42,32,"#00e5ff",true);
    [["MS6X",f.ganancia],["FRENO DEL.",f.freno],["FRENO ESC",f.escFreno]].forEach(function(d,i) {
      var x=180+i*250,n=parseFloat(d[1]);
      p.ops.push(function(){ var cx=p.ctx; cx.strokeStyle="#20404d"; cx.lineWidth=12; cx.beginPath(); cx.arc(x,dialesTop+130,50,0,Math.PI*2); cx.stroke(); if(Number.isFinite(n)){cx.strokeStyle="#00e5ff";cx.beginPath();cx.arc(x,dialesTop+130,50,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(0,Math.min(100,n))/100);cx.stroke();} });
      p.texto(Number.isFinite(n) ? n+"%" : "—",x-40,top+140,28,"#fff",true);
      p.texto(d[0],x-75,top+215,26,"#b8d7e0",true);
    });
    var nivel=/[1-5]/.exec(String(f.escPunch || "")); p.texto("PUNCH",835,top+100,28,"#d4ff00",true);
    p.ops.push(function(){ var cx=p.ctx; for(var i=0;i<5;i++){cx.fillStyle=nivel && i<Number(nivel[0]) ? "#00e676" : "#29414b";cx.fillRect(810+i*36,dialesTop+125,28,30);} });
    p.setY(top+278);
    }
    var hoja;
    function nuevaHoja() {
      hoja=mxPosterNuevo();paginas.push(hoja);
      hoja.texto("REGLAJES · "+String(opciones.nombre || moto.piloto || "PILOTO").slice(0,40),40,70,30,"#00e5ff",true);
      hoja.setY(100);
    }
    nuevaHoja();
    mxFichaBloques(moto).forEach(function(g) {
      var campos=g.campos.filter(function(c){return c.valor && c.valor!=="Sin especificar" && c.valor!=="No especificado";});
      if(!campos.length)return;
      var titulo=g.titulo.toUpperCase(), lineas=[];
      campos.forEach(function(c){lineas=lineas.concat(hoja.lineas(c.label+": "+c.valor,960,28,false));});
      while(lineas.length) {
        if(hoja.getY()+92>1290)nuevaHoja();
        var inicio=hoja.getY(), disponibles=Math.floor((1290-inicio-60)/38);
        var trozo=lineas.splice(0,disponibles);
        hoja.panel(40,inicio,1000,50+trozo.length*38);
        hoja.texto(titulo,60,inicio+34,28,"#00e5ff",true);
        trozo.forEach(function(l,i){hoja.texto(l,60,inicio+70+i*38,28,"#edf8fa");});
        hoja.setY(inicio+60+trozo.length*38);
        if(lineas.length)nuevaHoja();
      }
    });
    return mxFinalizarPaginas(paginas);
  });
}
function mxTiempoPoster(ms) {
  return formatearMinutosSegundos(ms);
}
function mxEstadisticasTanda(valores) {
  var laps=(valores || []).map(function(v){ return typeof v==="object" && v ? (v.manual || v.invalidada ? NaN : Number(v.ms)) : Number(v); }).filter(function(v){return Number.isFinite(v) && v>0;});
  if(!laps.length) throw new Error("No hay vueltas válidas para compartir.");
  var total=laps.reduce(function(a,b){return a+b;},0), media=total/laps.length, mejor=Math.min.apply(null,laps);
  var desviacion=Math.sqrt(laps.reduce(function(a,v){return a+Math.pow(v-media,2);},0)/laps.length);
  var top=laps.slice().sort(function(a,b){return a-b;}).slice(0,3);
  return {vueltas:laps,total:total,media:media,mejor:mejor,mejorIndice:laps.indexOf(mejor),top:top.reduce(function(a,b){return a+b;},0)/top.length,topCantidad:top.length,regularidad:Math.max(0,100-desviacion/media*100)};
}
function mxComparativaSala(pilotos,sala,uid) {
  sala=sala||{};pilotos=pilotos||{};
  var lista=ordenarPilotos(pilotos,sala,false).slice(), entrenamiento=(sala.monitor&&sala.monitor.modo==="ENTRENAMIENTO") || sala.modoJuego==="ENTRENAMIENTO";
  if(entrenamiento)lista.sort(function(a,b){return (Number(a.mejorMs)||Infinity)-(Number(b.mejorMs)||Infinity);});
  var indice=lista.findIndex(function(p){return p.id===uid;});
  if(indice<0)return null;
  var yo=lista[indice],frente=lista[indice-1],detras=lista[indice+1];
  function distancia(a,b){
    if(!a || !b || Number(a.vueltas)!==Number(b.vueltas))return Infinity;
    var ta=Number(a.tsClasificacion||a.tsUltimoPaso),tb=Number(b.tsClasificacion||b.tsUltimoPaso);
    return ta&&tb?Math.abs(ta-tb):Infinity;
  }
  var rival=frente&&detras?(distancia(yo,detras)<distancia(yo,frente)?detras:frente):(frente||detras);
  function datos(p,rol){
    if(!p)return {rol:rol,nombre:"No disponible"};
    var originales=Array.isArray(p.tiempos)?p.tiempos:[], validas=[];
    originales.forEach(function(v,i){
      var n=v&&typeof v==="object"?(v.manual||v.invalidada?NaN:Number(v.ms)):Number(v);
      if(Number.isFinite(n)&&n>0)validas.push({ms:n,vuelta:i+1});
    });
    var estadistica=validas.length?mxEstadisticasTanda(validas.map(function(v){return v.ms;})):null;
    return {rol:rol,nombre:p.nombre||"Piloto",dorsal:p.dorsal||"—",posicion:lista.indexOf(p)+1,
      mejor:estadistica?estadistica.mejor:(Number(p.mejorMs)>0?Number(p.mejorMs):null),
      media:estadistica?estadistica.media:null,regularidad:estadistica?estadistica.regularidad:null,
      vueltas:estadistica?estadistica.vueltas.length:null,record:estadistica?validas[estadistica.mejorIndice].vuelta:null};
  }
  var filas=[datos(yo,"Piloto"),datos(lista[0],"Líder"),datos(rival,"Rival cercano")];
  var a=filas[0],r=filas[2],d=a.media!=null&&r.media!=null?a.media-r.media:null;
  var resumen=d===null?"No hay suficientes vueltas válidas para comparar el ritmo.":
    d===0?"El ritmo medio por vuelta es igual al del rival.":(d<0?"Ganas ":"Pierdes ")+mxTiempoPoster(Math.abs(d))+" por vuelta de media frente al rival.";
  return {filas:filas,resumen:resumen,criterio:entrenamiento?"Posición por mejor vuelta en entrenamiento":"Posición de la clasificación de sala"};
}
function mxDiferenciaPoster(valor,referencia) {
  if(valor==null || referencia==null)return "—";
  return formatearDiferenciaMS(valor-referencia);
}
function mxFatigaTanda(stats) {
  var primeras=stats.vueltas.slice(0,3),ultimas=stats.vueltas.slice(-3);
  var media=function(xs){return xs.reduce(function(a,b){return a+b;},0)/xs.length;};
  var cambio=primeras.length&&ultimas.length?(media(ultimas)-media(primeras))/media(primeras)*100:0;
  return {cambio:cambio,color:cambio>8?"#ff4d5e":cambio>2.5?"#ffd43b":"#00e676",
    texto:cambio>8?"Caída fuerte al final":cambio>2.5?"Ligera caída de batería o agarre":cambio< -2.5?"Mejora de ritmo al final":"Ritmo constante"};
}
function mxConsejoEnPista(valores) {
  var v=(valores||[]).map(function(x){return x&&typeof x==="object"?(x.manual||x.invalidada||x.incidente?NaN:Number(x.ms)):Number(x);}).filter(function(x){return Number.isFinite(x)&&x>0;});
  var n=v.length, media=function(a){return a.reduce(function(s,x){return s+x;},0)/a.length;};
  if(n>=6 && media(v.slice(-3))-media(v.slice(0,3))>450) return "Ritmo cayendo, gestiona gatillo y batería.";
  if(n>=3 && v[n-2]-v[n-3]>600 && v[n-1]-v[n-3]>600) return "Frena antes, busca mayor regularidad.";
  if(n>=3 && v[n-3]>v[n-2] && v[n-2]>v[n-1]) return "Buena progresión, mantén trazada limpia.";
  if(n>=4 && Math.max.apply(null,v.slice(-4))-Math.min.apply(null,v.slice(-4))<180) return "Ritmo muy constante, buen trabajo.";
  return "";
}
function mxInformeIngeniero(valores, setup, anterior) {
  var stats;
  try { stats=mxEstadisticasTanda((valores||[]).filter(function(v){return !v || typeof v!=="object" || !v.incidente;})); } catch (e) { return ["Sin vueltas válidas para analizar."]; }
  var laps=stats.vueltas, f=setup&&setup.ficha||{}, mensajes=[], gain=Number(f.ganancia);
  if(stats.regularidad<85) {
    mensajes.push("Regularidad baja: prueba a subir el MS6X Gain hasta 10 puntos porcentuales o suavizar el Punch, de uno en uno.");
    if(f.ganancia!==undefined && f.ganancia!=="" && Number.isFinite(gain)) mensajes.push("MS6X registrado: "+gain+" %; prueba "+Math.min(100,gain+10)+" %.");
  }
  if(stats.regularidad>95 && laps.length>=6 && Math.min.apply(null,laps.slice(0,3))-Math.min.apply(null,laps.slice(-3))<150) {
    mensajes.push("Ritmo regular con poca mejora: prueba a bajar un punto el MS6X Gain o un piñón +1T en rectas largas.");
    if(f.ganancia!==undefined && f.ganancia!=="" && Number.isFinite(gain)) mensajes.push("MS6X registrado: "+gain+" %; prueba "+Math.max(0,gain-1)+" %.");
  }
  if(laps.length>=6) {
    var avg=function(a){return a.reduce(function(s,x){return s+x;},0)/a.length;}, caida=avg(laps.slice(-3))-avg(laps.slice(0,3));
    if(caida>500) mensajes.push("Caída de "+formatearDiferenciaMS(caida)+" al final: revisa temperatura de motor y LiPo; prueba a reducir Brake Force o Punch.");
  }
  if(!setup || !Object.keys(setup).length) mensajes.push("Setup de esta tanda no registrado: comprueba los ajustes antes de cambiarlos.");
  if(anterior && anterior.stats) {
    var delta=stats.media-anterior.stats.media, cambio=anterior.cambios;
    var contexto=cambio===null?"Sin snapshots completos para comparar los reglajes.":cambio.length?"Reglajes cambiados: "+cambio.slice(0,5).map(function(c){return c.campo+" ("+c.antes+" → "+c.despues+")";}).join(", ")+(cambio.length>5?" y otros.":"."):"No se detectaron cambios de reglaje.";
    mensajes.push(contexto+" Ritmo medio "+(delta<0?"más rápido":delta>0?"más lento":"igual")+(delta ? " por "+formatearDiferenciaMS(delta) : "")+"; también pueden influir pista y batería.");
  }
  if(!mensajes.length) mensajes.push("Sin patrón concluyente: mantén el setup y compara otra tanda.");
  return mensajes;
}
function mxGenerarTandaCanvas(datos) {
  var validas=(Array.isArray(datos.vueltas)?datos.vueltas:[]).filter(function(v){var n=v&&typeof v==="object"?(v.manual||v.invalidada?NaN:Number(v.ms)):Number(v);return Number.isFinite(n)&&n>0;});
  var stats=validas.length?mxEstadisticasTanda(validas):{vueltas:[],total:0,media:0,mejor:0,mejorIndice:-1,top:0,topCantidad:0,regularidad:0};
  var moto=datos.moto || {}, foto=mxFotosFicha(moto).principal;
  return Promise.all([mxImagenFicha("logo.png"),mxImagenFicha(foto || "logo.png")]).then(function(imgs) {
    var p=mxPosterNuevo(), paginas=[p];
    p.imagen(imgs[0],40,25,100,75);
    p.texto("TELEMETRÍA · METROPOLITANO MX",160,62,34,"#fff",true);
    var hi=datos.hora_inicio,hf=datos.hora_fin,duracion=hi&&hf?Math.max(0,Number(hf.timestamp)-Number(hi.timestamp)):0;
    var cabecera=[datos.nombre || "PILOTO",moto.modelo,datos.disc || moto.disc,datos.circuito || "ENTRENAMIENTO LIBRE",Number(datos.metros)>0?datos.metros+" m":"",datos.fecha || "",hi&&hi.hhmm || "",hf&&hf.hhmm || "",duracion?formatearMinutosSegundos(duracion):""].filter(Boolean).join(" · ");
    var lineasCabecera=p.lineas(cabecera,850,28,true);
    lineasCabecera.forEach(function(l,i){p.texto(l,160,103+i*34,28,"#d4ff00",true);});
    var top=Math.max(150,115+lineasCabecera.length*34);
    p.panel(40,top,1000,180);p.imagen(imgs[1],50,top+5,980,170);top+=195;
    var tarjetas=[
      ["MEJOR VUELTA",validas.length?mxTiempoPoster(stats.mejor)+" · V"+(stats.mejorIndice+1):"—","#d500f9"],
      ["VUELTA MEDIA",validas.length?mxTiempoPoster(stats.media):"—","#00e5ff"],
      ["TOP "+stats.topCantidad+" ABSOLUTAS",validas.length?mxTiempoPoster(stats.top):"—","#d4ff00"],
      ["REGULARIDAD",validas.length?stats.regularidad.toFixed(1)+" %":"—","#00e676"],
      ["TIEMPO ACUMULADO",mxTiempoPoster(stats.total),"#fff"],
      ["VUELTAS VÁLIDAS",String(stats.vueltas.length)+(Number(datos.radar)>0 ? " · "+Number(datos.radar).toFixed(1)+" km/h" : ""),"#fff"]
    ];
    tarjetas.forEach(function(t,i){var x=40+(i%2)*510,y=top+Math.floor(i/2)*87;p.panel(x,y,490,80);p.texto(t[0],x+15,y+30,26,"#a8edf4",true);p.texto(t[1],x+15,y+65,30,t[2],true);});
    top+=275;
    var diagnostico=!validas.length?"Sin vueltas válidas para analizar.":stats.regularidad>=95?"Tanda muy regular.":stats.regularidad>=85?"Ritmo con variación moderada.":"Conviene revisar tráfico, agarre o reglajes.";
    var evolucion=Array.isArray(datos.evolucionDia)?datos.evolucionDia:[];
    if(evolucion.length>1){
      var indiceActual=evolucion.findIndex(function(x){return x.id&&x.id===datos.tandaId;}),anterior=indiceActual>0?evolucion[indiceActual-1]:null;
      if(anterior && validas.length)diagnostico+=" "+(anterior.mejor>=stats.mejor?"Mejoraste ":"La mejor vuelta fue más lenta por ")+formatearDiferenciaMS(stats.mejor-anterior.mejor)+" frente a otra tanda del día.";
    }
    p.texto("EVOLUCIÓN DE TIEMPOS · LÍNEA = MEDIA",40,top+30,28,"#00e5ff",true);
    top+=42;p.panel(40,top,1000,180);var graficoTop=top;
    p.ops.push(function(){
      var cx=p.ctx, laps=stats.vueltas, min=Math.min.apply(null,laps), max=Math.max.apply(null,laps), rango=max-min || 1;
      if(!laps.length){cx.fillStyle="#edf8fa";cx.font="28px Arial";cx.fillText("Sin vueltas válidas",60,graficoTop+95);return;}
      function px(i){return 60+(laps.length===1 ? 480 : i*960/(laps.length-1));}
      function py(v){return graficoTop+155-(v-min)*130/rango;}
      cx.strokeStyle="#d4ff00";cx.lineWidth=2;cx.setLineDash([12,10]);cx.beginPath();cx.moveTo(60,py(stats.media));cx.lineTo(1020,py(stats.media));cx.stroke();cx.setLineDash([]);
      cx.strokeStyle="#00e5ff";cx.lineWidth=4;cx.beginPath();laps.forEach(function(v,i){if(i)cx.lineTo(px(i),py(v));else cx.moveTo(px(i),py(v));});cx.stroke();
      laps.forEach(function(v,i){cx.beginPath();cx.fillStyle=i===stats.mejorIndice?"#6d9d7a":"#00e5ff";cx.arc(px(i),py(v),i===stats.mejorIndice?9:5,0,Math.PI*2);cx.fill();});
    });
    top+=195;p.texto("DIAGNÓSTICO · INFORME DEL INGENIERO",40,top+30,28,"#00e5ff",true);top+=43;
    var fatiga=mxFatigaTanda(stats);
    var informe=[diagnostico].concat(validas.length?["Fatiga: "+fatiga.texto+" ("+(fatiga.cambio>0?"+":"")+fatiga.cambio.toFixed(1)+" %)."]:[],datos.avisoMoto?[datos.avisoMoto]:[],mxInformeIngeniero(datos.vueltas,datos.setup_snapshot,datos.informeAnterior));
    var lineas=[];informe.forEach(function(s){lineas=lineas.concat(p.lineas(s,960,28,false));});
    var cantidad=Math.max(0,Math.floor((1280-top)/36)), primeras=lineas.splice(0,cantidad);
    primeras.forEach(function(l,i){p.texto(l,60,top+30+i*36,28,"#edf8fa");});
    p.setY(top+primeras.length*36);
    var acumulado=0;
    for(var inicio=0;inicio<stats.vueltas.length;inicio+=20){
      let hoja=mxPosterNuevo();paginas.push(hoja);
      hoja.lineas("HOJA DE VUELTAS · "+String(datos.nombre || "PILOTO"),1000,30,true).forEach(function(l,i){hoja.texto(l,40,52+i*33,30,"#fff",true);});
      hoja.texto("MAPA DE CALOR",40,108,28,"#00e5ff",true);
      var disc=datos.moto&&String(datos.moto.disc||"").toUpperCase()==="SM"?"SM":"MX";
      var limiteOptimo=disc==="SM"?500:1000,limiteMedio=disc==="SM"?1000:2000;
      [["RÉCORD / ÓPTIMO ≤"+mxTiempoPoster(limiteOptimo),"#6d9d7a"],["MEDIO ≤"+mxTiempoPoster(limiteMedio),"#b99148"],["FALLO >"+mxTiempoPoster(limiteMedio),"#b86d72"]].forEach(function(item,i){
        var x=50+(i%2)*500,y=145+Math.floor(i/2)*38;
        hoja.ops.push(function(){hoja.ctx.fillStyle=item[1];hoja.ctx.fillRect(x,y-16,16,16);});
        hoja.texto(item[0],x+26,y,28,item[1],true);
      });
      [["VUELTA",52],["TIEMPO",190],["DIF. ANT.",395],["DIF. RÉC.",600],["ACUMULADO",800]].forEach(function(t){hoja.texto(t[0],t[1],232,26,"#d4ff00",true);});
      stats.vueltas.slice(inicio,inicio+20).forEach(function(v,n){
        var i=inicio+n,row=250+n*50,dif=i?v-stats.vueltas[i-1]:null,record=v-stats.mejor,heat=mxColorVuelta(v,stats.mejor,datos.moto&&datos.moto.disc);acumulado+=v;
        hoja.ops.push(function(){var cx=hoja.ctx;cx.fillStyle="#102531";cx.fillRect(40,row,1000,46);cx.fillStyle=heat.fondo;cx.fillRect(40,row,1000,46);cx.fillStyle=heat.color;cx.fillRect(40,row,8,46);cx.fillRect(60,row+15,16,16);});
        hoja.texto("V"+String(i+1).padStart(2,"0"),84,row+32,27,"#fff",true,true);
        hoja.texto(mxTiempoPoster(v),190,row+32,27,heat.color,true,true);
        hoja.texto(dif===null?"—":formatearDiferenciaMS(dif),395,row+32,26,"#fff",true,true);
        hoja.texto(formatearDiferenciaMS(record),600,row+32,26,"#fff",true,true);
        hoja.texto(mxTiempoPoster(acumulado),800,row+32,26,"#fff",true,true);
      });
      hoja.setY(1260);
    }
    if(datos.comparativa && Array.isArray(datos.comparativa.filas)){
      var cmp=datos.comparativa,cp=mxPosterNuevo(),lider=cmp.filas[1]||{};paginas.push(cp);
      cp.texto("COMPARATIVA FRENTE A RIVALES",40,65,30,"#00e5ff",true);
      cp.lineas(cmp.criterio||"",1000,26,false).forEach(function(l,i){cp.texto(l,40,105+i*32,26,"#b8d7e0");});
      cmp.filas.slice(0,3).forEach(function(r,i){
        var y=145+i*285;cp.panel(40,y,1000,270);
        cp.lineas(r.rol+" · "+(r.posicion?r.posicion+"º · #"+r.dorsal+" · ":"")+r.nombre,950,28,true).forEach(function(l,j){cp.texto(l,60,y+35+j*33,28,"#d4ff00",true);});
        cp.texto("MEJOR: "+(r.mejor!=null?mxTiempoPoster(r.mejor):"—"),60,y+115,28,"#fff",true);
        cp.texto("DIF. LÍDER: "+mxDiferenciaPoster(r.mejor,lider.mejor),500,y+115,28,"#fff");
        cp.texto("MEDIA: "+(r.media!=null?mxTiempoPoster(r.media):"—"),60,y+160,28,"#fff");
        cp.texto("DIF. RITMO: "+mxDiferenciaPoster(r.media,lider.media),500,y+160,28,"#fff");
        cp.texto("REGULARIDAD: "+(r.regularidad!=null?r.regularidad.toFixed(1)+" %":"—"),60,y+205,28,"#fff");
        cp.texto("VUELTAS: "+(r.vueltas!=null?r.vueltas:"—")+" · RÉCORD: "+(r.record!=null?"V"+r.record:"—"),500,y+205,28,"#fff");
      });
      cp.texto("RESUMEN FRENTE AL RIVAL",40,1050,28,"#00e5ff",true);
      cp.lineas(cmp.resumen||"",960,28,false).forEach(function(l,i){cp.texto(l,40,1090+i*38,28,"#fff");});
      cp.setY(1240);
    }
    if(evolucion.length>1){
      var dia=mxPosterNuevo();paginas.push(dia);
      dia.texto("EVOLUCIÓN DEL DÍA · MEJOR Y MEDIA",40,70,30,"#00e5ff",true);
      dia.texto("MORADO: MEJOR · CIAN: MEDIA · LIMA: TANDA ACTUAL",40,110,26,"#d4ff00",true);
      dia.panel(40,130,1000,250);var grafDia=dia;
      dia.ops.push(function(){
        var cx=grafDia.ctx,min=Infinity,max=-Infinity;
        evolucion.forEach(function(r){min=Math.min(min,Number(r.mejor),Number(r.media));max=Math.max(max,Number(r.mejor),Number(r.media));});
        var rango=max-min||1000;
        function px(i){return 70+i*940/(evolucion.length-1);}
        function py(n){return 350-(n-min)*190/rango;}
        [["mejor","#d500f9"],["media","#00e5ff"]].forEach(function(prop){
          cx.beginPath();cx.strokeStyle=prop[1];cx.lineWidth=4;
          evolucion.forEach(function(r,i){var v=Number(r[prop[0]]);if(i)cx.lineTo(px(i),py(v));else cx.moveTo(px(i),py(v));});cx.stroke();
          evolucion.forEach(function(r,i){cx.beginPath();cx.fillStyle=r.id===datos.tandaId?"#d4ff00":prop[1];cx.arc(px(i),py(Number(r[prop[0]])),r.id===datos.tandaId?10:6,0,Math.PI*2);cx.fill();});
        });
      });
      var detalleDia=[];
      evolucion.forEach(function(r){detalleDia=detalleDia.concat(dia.lineas((r.label || "—")+" · Mejor "+mxTiempoPoster(r.mejor)+" · Media "+mxTiempoPoster(r.media)+" · Regularidad "+Number(r.regularidad||0).toFixed(1)+" %",960,28,false));});
      var espacio=22,yDia=420;
      while(detalleDia.length){
        var parte=detalleDia.splice(0,espacio);
        parte.forEach(function(l,i){dia.texto(l,40,yDia+i*38,28,"#edf8fa");});
        dia.setY(yDia+parte.length*38);
        if(detalleDia.length){dia=mxPosterNuevo();paginas.push(dia);dia.texto("EVOLUCIÓN DEL DÍA · CONTINUACIÓN",40,70,30,"#00e5ff",true);yDia=120;espacio=30;}
      }
    }
    while(lineas.length){
      var extra=mxPosterNuevo();paginas.push(extra);
      extra.texto("INFORME DEL INGENIERO · CONTINUACIÓN",40,70,30,"#00e5ff",true);
      var bloque=lineas.splice(0,32);bloque.forEach(function(l,i){extra.texto(l,40,120+i*36,28,"#edf8fa");});
      extra.setY(120+bloque.length*36);
    }
    return mxFinalizarPaginas(paginas);
  });
}
function mxCompartirPoster(generacion,nombre,etiqueta,permitir) {
  var modal=document.getElementById("mxFichaShare");
  if(!modal) {
    modal=document.createElement("div");modal.id="mxFichaShare";modal.className="modal";
    modal.innerHTML='<div class="modal-box setup-share-modal"><b>📲 INFOGRAFÍA MXPRO</b><div class="setup-notice">Desliza para revisar todas las hojas. Elige WhatsApp al compartir.</div><div class="setup-share-pages" tabindex="0" aria-label="Hojas de la infografía"></div><div class="setup-share-status" role="status"></div><button type="button" class="setup-share-button">📲 ENVIAR POR WHATSAPP</button><button type="button" class="setup-share-close">CERRAR</button></div>';
    document.body.appendChild(modal);
  }
  var vistas=modal.querySelector(".setup-share-pages"),estado=modal.querySelector(".setup-share-status"),enviar=modal.querySelector(".setup-share-button"),cerrar=modal.querySelector(".setup-share-close");
  var version=modal.mxFichaVersion=(modal.mxFichaVersion || 0)+1;
  modal.mxPermitir=permitir || null; modal.mxPreparada=false;
  modal.style.display="flex";vistas.textContent="";estado.textContent="Preparando "+etiqueta+"…";enviar.disabled=true;
  cerrar.onclick=function(){modal.mxFichaVersion++;modal.style.display="none";};
  Promise.resolve().then(generacion).then(function(canvases){
    if(modal.mxFichaVersion!==version)return null;
    if(!Array.isArray(canvases) || !canvases.length)throw new Error("No se generaron hojas para compartir.");
    return Promise.all(canvases.map(function(canvas,i){
      var vista=canvas.toDataURL("image/png");
      if (!/^data:image\/png;base64,/i.test(vista)) throw new Error("El navegador no pudo exportar la hoja "+(i+1)+".");
      var hoja=document.createElement("figure"),titulo=document.createElement("figcaption"),img=document.createElement("img");
      titulo.textContent="Hoja "+(i+1);img.alt="Vista previa de la hoja "+(i+1);img.src=vista;
      hoja.appendChild(titulo);hoja.appendChild(img);vistas.appendChild(hoja);
      return new Promise(function(resolve,reject){canvas.toBlob(function(blob){if(blob)resolve(blob);else reject(new Error("No se pudo crear el PNG de la hoja "+(i+1)+"."));},"image/png");});
    }));
  }).then(function(blobs){
    if(!blobs || modal.mxFichaVersion!==version)return;
    var archivos=typeof File==="undefined" ? [] : blobs.map(function(blob,i){return new File([blob],"hoja-"+(i+1)+".png",{type:"image/png"});});
    var compartir=!!(archivos.length && navigator.share && navigator.canShare && navigator.canShare({files:archivos}));
    var movil=navigator.userAgentData ? navigator.userAgentData.mobile : /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    if(!compartir && movil) throw new Error("Este navegador no permite compartir imágenes como archivo. Usa un navegador móvil compatible mediante HTTPS.");
    estado.textContent=compartir ? "" : "Este navegador no comparte archivos: pulsa para descargar todas las hojas. Permite varias descargas si el navegador lo solicita.";
    modal.mxAvisoLista=estado.textContent;
    enviar.textContent=compartir ? "📲 ENVIAR POR WHATSAPP" : "⬇️ DESCARGAR HOJAS";
    modal.mxPreparada=true;
    enviar.disabled=!!(modal.mxPermitir && !modal.mxPermitir());
    if(enviar.disabled) estado.textContent="Espera a que se detenga la vuelta actual.";
    function descargar() {
      blobs.forEach(function(blob,i){var url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="hoja-"+(i+1)+".png";a.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);});
    }
    enviar.onclick=function(){
      if(modal.mxPermitir && !modal.mxPermitir()){estado.textContent="Espera a que se detenga la vuelta actual.";return;}
      if(compartir) navigator.share({files:archivos,title:"Metropolitano MX"}).catch(function(err){if(err.name!=="AbortError"){console.error("No se pudo compartir:",err);estado.textContent="No se pudo compartir: "+err.message+(movil?"":" Se intentará descargar las hojas.");if(!movil)descargar();}});
      else descargar();
    };
  }).catch(function(err){console.error("No se pudo preparar la infografía:",err);if(modal.mxFichaVersion===version)estado.textContent=err.message;});
}
function mxCompartirFichaVisual(moto,opciones) {
  mxCompartirPoster(function(){return mxGenerarFichaCanvas(moto,opciones);},"ficha-losi.png","la ficha");
}
