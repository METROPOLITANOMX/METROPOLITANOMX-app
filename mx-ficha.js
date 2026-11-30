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
  function terminar() {
    var h=Math.ceil(y+55);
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
    var p=mxPosterNuevo(), f=moto.setup.ficha, color=mxColorTv(moto);
    mxPosterCabecera(p,imagenes[0],"OFFICIAL SETUP SHEET · LOSI PROMOTO",opciones.nombre || moto.piloto,moto,
      (moto.disc || "MX")+" · MEJOR DEL PILOTO: "+(Number(opciones.mejorMs || moto.mejorMs)>0 ? mxTiempoPoster(Number(opciones.mejorMs || moto.mejorMs)) : "No registrada"));
    p.parrafo("VALORES DE REFERENCIA · COMPRUEBA TU MOTO Y ESC",28,"#d4ff00",true);
    var top=p.getY(); p.panel(40,top,1000,480); var escenaTop=top;
    p.ops.push(function(){ var cx=p.ctx; cx.strokeStyle=color.fondo; cx.lineWidth=5; cx.beginPath(); cx.ellipse(540,escenaTop+418,390,36,0,0,Math.PI*2); cx.stroke(); cx.beginPath(); cx.ellipse(540,escenaTop+418,350,25,0,0,Math.PI*2); cx.stroke(); });
    p.imagen(imagenes[1],50,top+10,980,460);
    (Array.isArray(moto.colores) ? moto.colores.slice(0,6) : []).forEach(function(c,i){ p.ops.push(function(){ var cx=p.ctx; cx.fillStyle=mxColorTv({colores:[c]}).fondo; cx.beginPath(); cx.arc(1000,escenaTop+45+i*42,15,0,Math.PI*2); cx.fill(); }); });
    p.setY(top+500);
    if(imagenes.length>2){ top=p.getY(); imagenes.slice(2).forEach(function(img,i){ p.panel(40+i*250,top,230,150); p.imagen(img,45+i*250,top+5,220,140); }); p.setY(top+168); }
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
    mxFichaBloques(moto).forEach(function(g) {
      var campos=g.campos.filter(function(c){return c.valor && c.valor!=="Sin especificar" && c.valor!=="No especificado";}).map(function(c){return c.label+": "+c.valor;});
      if(campos.length) p.tarjeta(g.titulo,campos);
    });
    p.tarjeta("Uso orientativo",[moto.vtas == null ? "Sin datos de vueltas" : "CADENA "+moto.vtas+"/40v · MS6X "+moto.vtas+"/100v"]);
    mxPosterPie(p,"METROPOLITANO MX · RED OFICIAL MXPRO");
    return p.terminar();
  });
}
function mxTiempoPoster(ms) {
  var n=Math.max(0,Math.round(Number(ms) || 0)), min=Math.floor(n/60000), seg=Math.floor(n/1000)%60;
  return String(min).padStart(2,"0")+":"+String(seg).padStart(2,"0")+"."+String(n%1000).padStart(3,"0");
}
function mxEstadisticasTanda(valores) {
  var laps=(valores || []).map(function(v){ return typeof v==="object" && v ? (v.manual || v.invalidada ? NaN : Number(v.ms)) : Number(v); }).filter(function(v){return Number.isFinite(v) && v>0;});
  if(!laps.length) throw new Error("No hay vueltas válidas para compartir.");
  var total=laps.reduce(function(a,b){return a+b;},0), media=total/laps.length, mejor=Math.min.apply(null,laps);
  var desviacion=Math.sqrt(laps.reduce(function(a,v){return a+Math.pow(v-media,2);},0)/laps.length);
  var top=laps.slice().sort(function(a,b){return a-b;}).slice(0,3);
  return {vueltas:laps,total:total,media:media,mejor:mejor,mejorIndice:laps.indexOf(mejor),top:top.reduce(function(a,b){return a+b;},0)/top.length,topCantidad:top.length,regularidad:Math.max(0,100-desviacion/media*100)};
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
    if(caida>500) mensajes.push("Caída de "+(caida/1000).toFixed(3)+" s al final: revisa temperatura de motor y LiPo; prueba a reducir Brake Force o Punch.");
  }
  if(!setup || !Object.keys(setup).length) mensajes.push("Setup de esta tanda no registrado: comprueba los ajustes antes de cambiarlos.");
  if(anterior && anterior.stats) {
    var delta=(stats.media-anterior.stats.media)/1000, cambio=anterior.cambios;
    var contexto=cambio===null?"Sin snapshots completos para comparar los reglajes.":cambio.length?"Reglajes cambiados: "+cambio.slice(0,5).map(function(c){return c.campo+" ("+c.antes+" → "+c.despues+")";}).join(", ")+(cambio.length>5?" y otros.":"."):"No se detectaron cambios de reglaje.";
    mensajes.push(contexto+" Ritmo medio "+(delta<0?"más rápido":delta>0?"más lento":"igual")+(delta ? " por "+Math.abs(delta).toFixed(3)+" s" : "")+"; también pueden influir pista y batería.");
  }
  if(!mensajes.length) mensajes.push("Sin patrón concluyente: mantén el setup y compara otra tanda.");
  return mensajes;
}
function mxGenerarTandaCanvas(datos) {
  var stats=mxEstadisticasTanda(datos.vueltas), moto=datos.moto || {}, foto=mxFotosFicha(moto).principal;
  return Promise.all([mxImagenFicha("logo.png"),mxImagenFicha(foto || "logo.png")]).then(function(imgs) {
    var p=mxPosterNuevo(), fecha=datos.fecha || "Fecha no registrada";
    mxPosterCabecera(p,imgs[0],"LAP TIMES TELEMETRY · METROPOLITANO MX",datos.nombre,moto,
      (datos.disc || "Superficie no registrada")+" · "+(Number(datos.metros)>0 ? datos.metros+" m" : "Longitud no registrada"));
    var hi=datos.hora_inicio, hf=datos.hora_fin, duracion=hi&&hf?Math.max(0,Number(hf.timestamp)-Number(hi.timestamp)):0;
    var franja=fecha+" · "+(hi&&hi.hhmm||"Inicio no registrado")+" → "+(hf&&hf.hhmm||"Fin no registrado")+(duracion?" · "+Math.floor(duracion/60000)+" min":"");
    p.tarjeta("FRANJA HORARIA · "+(datos.circuito||"Circuito no registrado"),[franja]);
    if(datos.avisoMoto) p.parrafo(datos.avisoMoto,28,"#d4ff00",true);
    var top=p.getY(); p.panel(40,top,1000,340); p.imagen(imgs[1],50,top+10,980,320); p.setY(top+358);
    p.parrafo("ESTADÍSTICAS DE LA TANDA",34,"#00e5ff",true);
    var tarjetas=[
      ["MEJOR VUELTA",mxTiempoPoster(stats.mejor)+" · V"+(stats.mejorIndice+1),"#d500f9"],
      ["VUELTA MEDIA",mxTiempoPoster(stats.media),"#00e5ff"],
      ["TOP "+stats.topCantidad+" ABSOLUTAS",mxTiempoPoster(stats.top),"#d4ff00"],
      ["REGULARIDAD",stats.regularidad.toFixed(1)+" %","#00e676"],
      ["TIEMPO ACUMULADO",mxTiempoPoster(stats.total),"#fff"],
      ["VUELTAS VÁLIDAS",String(stats.vueltas.length)+(Number(datos.radar)>0 ? " · "+Number(datos.radar).toFixed(1)+" km/h" : ""),"#fff"]
    ];
    top=p.getY();
    for (var fila=0;fila<3;fila++) {
      var preparadas=tarjetas.slice(fila*2,fila*2+2).map(function(t,i){var tam=fila===0 && i===0 ? 42 : 32;return {t:t,tam:tam,lineas:p.lineas(t[1],450,tam,true)};});
      var alto=Math.max.apply(null,preparadas.map(function(v){return 85+v.lineas.length*52;}));
      preparadas.forEach(function(v,i){var x=40+i*510;p.panel(x,top,490,alto);p.texto(v.t[0],x+18,top+40,28,"#a8edf4",true);v.lineas.forEach(function(l,n){p.texto(l,x+18,top+96+n*52,v.tam,v.t[2],true);});});
      top+=alto+16;
    }
    p.setY(top);
    var fatiga=mxFatigaTanda(stats),diagnostico=stats.regularidad>=95?"Tanda muy regular.":stats.regularidad>=85?"Ritmo con variación moderada.":"Conviene revisar tráfico, agarre o reglajes.";
    var evolucion=Array.isArray(datos.evolucionDia)?datos.evolucionDia:[];
    if(evolucion.length>1){
      var indiceActual=evolucion.findIndex(function(x){return x.id&&x.id===datos.tandaId;}),anterior=indiceActual>0?evolucion[indiceActual-1]:null;
      if(anterior)diagnostico+=" "+(anterior.mejor>=stats.mejor?"Mejoraste ":"La mejor vuelta fue más lenta por ")+(Math.abs(anterior.mejor-stats.mejor)/1000).toFixed(3)+" s frente a otra tanda del día.";
    }
    p.parrafo("TELEMETRÍA AVANZADA · BOXES",34,"#00e5ff",true);
    top=p.getY();p.panel(40,top,1000,88);var fatigaTop=top;
    p.ops.push(function(){var cx=p.ctx;cx.fillStyle=fatiga.color;cx.beginPath();cx.arc(82,fatigaTop+44,16,0,Math.PI*2);cx.fill();});
    p.texto("ÍNDICE DE FATIGA · "+fatiga.texto+" · "+(fatiga.cambio>0?"+":"")+fatiga.cambio.toFixed(1)+"%",115,top+54,30,fatiga.color,true);
    p.setY(top+104);
    p.tarjeta("DIAGNÓSTICO RÁPIDO DE BOXES",[
      "Ritmo potencial Top 3: "+mxTiempoPoster(stats.top)+" · "+Math.max(0,(stats.top-stats.mejor)/1000).toFixed(3)+" s sobre el récord",
      diagnostico
    ]);
    p.tarjeta("INFORME DEL INGENIERO DE PISTA",mxInformeIngeniero(datos.vueltas,datos.setup_snapshot,datos.informeAnterior));
    if(evolucion.length>1){
      p.parrafo("EVOLUCIÓN DEL DÍA · MEJOR VUELTA Y MEDIA",32,"#00e5ff",true);
      p.parrafo("MORADO: MEJOR · CIAN: MEDIA · LIMA: TANDA ACTUAL",26,"#d4ff00",true);
      top=p.getY();p.panel(40,top,1000,300);var evolTop=top;
      p.ops.push(function(){
        var cx=p.ctx,min=Infinity,max=-Infinity;
        evolucion.forEach(function(r){min=Math.min(min,Number(r.mejor),Number(r.media));max=Math.max(max,Number(r.mejor),Number(r.media));});
        var rango=max-min||1000;
        function px(i){return evolucion.length===1?540:70+i*940/(evolucion.length-1);}
        function py(n){return evolTop+45+(max-n)*190/rango;}
        [["mejor","#d500f9"],["media","#00e5ff"]].forEach(function(prop){
          cx.beginPath();cx.strokeStyle=prop[1];cx.lineWidth=4;
          evolucion.forEach(function(r,i){var v=Number(r[prop[0]]);if(i)cx.lineTo(px(i),py(v));else cx.moveTo(px(i),py(v));});cx.stroke();
          evolucion.forEach(function(r,i){cx.beginPath();cx.fillStyle=r.id===datos.tandaId?"#d4ff00":prop[1];cx.arc(px(i),py(Number(r[prop[0]])),r.id===datos.tandaId?10:6,0,Math.PI*2);cx.fill();});
        });
        cx.font="bold 26px Arial";cx.fillStyle="#edf8fa";
        evolucion.forEach(function(r,i){var label=(r.label||"—")+" · "+Number(r.regularidad||0).toFixed(0)+"%",x=Math.max(50,px(i)-55);x=Math.min(x,1060-cx.measureText(label).width);cx.fillText(label,x,evolTop+276);});
      });
      p.setY(top+320);
      p.tarjeta("TANDAS DEL DÍA · MEJOR / MEDIA / REGULARIDAD",evolucion.map(function(r){
        return (r.label||"Hora no registrada")+" · "+mxTiempoPoster(r.mejor)+" / "+mxTiempoPoster(r.media)+" · "+Number(r.regularidad||0).toFixed(1)+"%";
      }));
    }
    p.parrafo("EVOLUCIÓN DE TIEMPOS · LÍNEA = MEDIA",32,"#00e5ff",true);
    top=p.getY(); p.panel(40,top,1000,260);
    var graficoTop=top;
    p.ops.push(function(){
      var cx=p.ctx, laps=stats.vueltas, min=Math.min.apply(null,laps), max=Math.max.apply(null,laps), rango=max-min || 1;
      function px(i){return 60+(laps.length===1 ? 480 : i*960/(laps.length-1));}
      function py(v){return graficoTop+220-(v-min)*180/rango;}
      cx.strokeStyle="#d4ff00";cx.lineWidth=2;cx.setLineDash([12,10]);cx.beginPath();cx.moveTo(60,py(stats.media));cx.lineTo(1020,py(stats.media));cx.stroke();cx.setLineDash([]);
      cx.strokeStyle="#00e5ff";cx.lineWidth=4;cx.beginPath();laps.forEach(function(v,i){if(i)cx.lineTo(px(i),py(v));else cx.moveTo(px(i),py(v));});cx.stroke();
      laps.forEach(function(v,i){cx.beginPath();cx.fillStyle=i===stats.mejorIndice?"#d500f9":"#00e5ff";cx.arc(px(i),py(v),i===stats.mejorIndice?9:5,0,Math.PI*2);cx.fill();});
    });
    p.setY(top+280); p.parrafo("MAPA DE CALOR · CONSISTENCIA",34,"#00e5ff",true);
    top=p.getY();p.panel(40,top,1000,66);var leyendaTop=top;
    var leyenda=[["RÉCORD","#d500f9"],["ÓPTIMO <0.30s","#00e676"],["MEDIO 0.30–0.80s","#ffd43b"],["FALLO >0.80s","#ff4d5e"]];
    leyenda.forEach(function(item,i){var x=54+i*245;p.ops.push(function(){p.ctx.fillStyle=item[1];p.ctx.beginPath();p.ctx.arc(x+8,leyendaTop+33,9,0,Math.PI*2);p.ctx.fill();});p.texto(item[0],x+25,leyendaTop+42,26,item[1],true);});
    p.setY(leyendaTop+78);p.parrafo("VUELTA POR VUELTA · SOLO PASOS POR META",34,"#00e5ff",true);
    top=p.getY(); p.panel(40,top,1000,58);
    [["VUELTA",52],["TIEMPO",175],["DIF. ANT.",380],["DIF. RÉC.",585],["ACUMULADO",790]].forEach(function(t){p.texto(t[0],t[1],top+39,26,"#d4ff00",true);});
    p.setY(top+64); var acumulado=0;
    stats.vueltas.forEach(function(v,i){
      var row=p.getY(), dif=i ? v-stats.vueltas[i-1] : null, record=v-stats.mejor; acumulado+=v;
      var alto=i===stats.mejorIndice ? 96 : 58;
      var delta=(v-stats.mejor)/1000,heat=i===stats.mejorIndice?"#d500f9":delta<.3?"#00e676":delta<=.8?"#ffd43b":"#ff4d5e";
      p.ops.push(function(){p.ctx.fillStyle=i%2?"#12313d":"#102531";p.ctx.fillRect(40,row,1000,alto);});
      p.texto("V"+String(i+1).padStart(2,"0"),52,row+39,27,"#fff",true,true);
      p.ops.push(function(){p.ctx.fillStyle=heat;p.ctx.beginPath();p.ctx.arc(145,row+31,8,0,Math.PI*2);p.ctx.fill();});
      p.texto(mxTiempoPoster(v),175,row+39,27,i===stats.mejorIndice?"#d500f9":"#fff",true,true);
      p.texto(dif===null?"—":(dif<0?"-":"+")+(Math.abs(dif)/1000).toFixed(3)+"s",380,row+39,26,dif<0?"#00e676":"#ffba61",true,true);
      p.texto("+"+(record/1000).toFixed(3)+"s",585,row+39,26,i===stats.mejorIndice?"#d500f9":"#fff",true,true);
      p.texto(mxTiempoPoster(acumulado),790,row+39,26,"#fff",true,true);
      if(i===stats.mejorIndice) p.texto("⚡ BEST",175,row+78,26,"#d500f9",true);
      p.setY(row+alto);
    });
    p.setY(p.getY()+22);
    mxPosterPie(p,"METROPOLITANO MX · CRONOMETRAJE Y TELEMETRÍA RC · RED MXPRO");
    return p.terminar();
  });
}
function mxCompartirPoster(generacion,nombre,etiqueta,permitir) {
  var modal=document.getElementById("mxFichaShare");
  if(!modal) {
    modal=document.createElement("div");modal.id="mxFichaShare";modal.className="modal";
    modal.innerHTML='<div class="modal-box setup-share-modal"><b>📲 INFOGRAFÍA MXPRO</b><div class="setup-notice">Elige WhatsApp en el menú de compartir.</div><img alt="Vista previa de la infografía"><div class="setup-share-status" role="status"></div><button type="button" class="setup-share-button">📲 ENVIAR IMAGEN POR WHATSAPP</button><button type="button" class="setup-share-close">CERRAR</button></div>';
    document.body.appendChild(modal);
  }
  var img=modal.querySelector("img"),estado=modal.querySelector(".setup-share-status"),enviar=modal.querySelector(".setup-share-button"),cerrar=modal.querySelector(".setup-share-close");
  var version=modal.mxFichaVersion=(modal.mxFichaVersion || 0)+1;
  modal.mxPermitir=permitir || null; modal.mxPreparada=false;
  modal.style.display="flex";img.removeAttribute("src");estado.textContent="Preparando "+etiqueta+"…";enviar.disabled=true;
  cerrar.onclick=function(){modal.mxFichaVersion++;modal.style.display="none";};
  Promise.resolve().then(generacion).then(function(canvas){
    if(modal.mxFichaVersion!==version)return null;
    var vista=canvas.toDataURL("image/png");
    if (!/^data:image\/png;base64,/i.test(vista)) throw new Error("El navegador no pudo exportar la infografía; la imagen puede ser demasiado alta.");
    img.src=vista;
    return new Promise(function(resolve,reject){canvas.toBlob(function(blob){if(blob)resolve(blob);else reject(new Error("No se pudo crear el archivo PNG."));},"image/png");});
  }).then(function(blob){
    if(!blob || modal.mxFichaVersion!==version)return;
    var archivo=typeof File==="undefined" ? null : new File([blob],nombre,{type:"image/png"});
    var compartir=!!(archivo && navigator.share && (!navigator.canShare || navigator.canShare({files:[archivo]})));
    var movil=navigator.userAgentData ? navigator.userAgentData.mobile : /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    if(!compartir && movil) throw new Error("Este navegador no permite compartir imágenes como archivo. Usa un navegador móvil compatible mediante HTTPS.");
    estado.textContent=compartir ? "" : "Este navegador no comparte archivos: pulsa para descargar la imagen.";
    modal.mxAvisoLista=estado.textContent;
    enviar.textContent=compartir ? "📲 ENVIAR IMAGEN POR WHATSAPP" : "⬇️ DESCARGAR IMAGEN";
    modal.mxPreparada=true;
    enviar.disabled=!!(modal.mxPermitir && !modal.mxPermitir());
    if(enviar.disabled) estado.textContent="Espera a que se detenga la vuelta actual.";
    enviar.onclick=function(){
      if(modal.mxPermitir && !modal.mxPermitir()){estado.textContent="Espera a que se detenga la vuelta actual.";return;}
      if(compartir) navigator.share({files:[archivo],title:"Metropolitano MX"}).catch(function(err){if(err.name!=="AbortError"){console.error("No se pudo compartir:",err);estado.textContent="No se pudo compartir: "+err.message;}});
      else {var url=URL.createObjectURL(blob), a=document.createElement("a");a.href=url;a.download=nombre;a.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);}
    };
  }).catch(function(err){console.error("No se pudo preparar la infografía:",err);if(modal.mxFichaVersion===version)estado.textContent=err.message;});
}
function mxCompartirFichaVisual(moto,opciones) {
  mxCompartirPoster(function(){return mxGenerarFichaCanvas(moto,opciones);},"ficha-losi.png","la ficha");
}
