(function() {
  var _s = mxGar._s;
  var _histPendienteGuardado = false;
  function guardarHistorialLocal(historial, clave) {
    if(typeof mxGar.guardarHistorialLocal==="function")return mxGar.guardarHistorialLocal(historial,clave);
    localStorage.setItem(clave||mxGar.claveHistorial(),JSON.stringify(historial));
  }

  function agruparVueltasDia(d) {
    var vueltas = Array.isArray(d.vtas) ? d.vtas : [], cursor = 0, grupos = [];
    var tandas = Array.isArray(d.tandas) ? d.tandas.slice().sort(function(a,b){ return Number(a && a.desde) - Number(b && b.desde) || Number(a && a.hasta) - Number(b && b.hasta); }) : [];
    tandas.forEach(function(t) {
      if (!t || typeof t !== "object") return;
      var desde = Number(t && t.desde), hasta = Number(t && t.hasta);
      if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < cursor || hasta < desde || hasta > vueltas.length || (hasta === desde && !t.fin && !t.telemetriaBLE && !(t.notasVoz && t.notasVoz.length))) return;
      if (desde > cursor) grupos.push({ desde:cursor, hasta:desde });
      grupos.push(Object.assign({},t,{ desde:desde, hasta:hasta }));
      cursor = hasta;
    });
    if (cursor < vueltas.length) grupos.push({ desde:cursor, hasta:vueltas.length });
    return grupos;
  }
  function marcaHora(ts) {
    var valor=Number(ts);
    if(!Number.isFinite(valor)||valor<=0)return null;
    return {hhmm:new Date(valor).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}),timestamp:valor};
  }
  function ordenarHistorialPorFecha(historial) {
    function clave(d) {
      var inicios=(d.tandas||[]).map(function(t){return Number(t&&t.inicio)||0;}).filter(function(n){return n>0;});
      if(inicios.length)return Math.min.apply(null,inicios);
      var m=String(d.fecha||"").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      return m?new Date(Number(m[3]),Number(m[2])-1,Number(m[1])).getTime():0;
    }
    (historial || _s.hist).sort(function(a,b){return clave(a)-clave(b);});
  }
  function lapsValidas(valores) {
    return (Array.isArray(valores)?valores:[]).map(function(v){return v&&typeof v==="object"?(v.manual||v.invalidada?NaN:Number(v.ms)):Number(v);}).filter(function(n){return Number.isFinite(n)&&n>0;});
  }
  function agruparTandasCoincidentes(datos) {
    var sesiones=[];
    Object.keys(datos||{}).forEach(function(uid) {
      var piloto=datos[uid]||{};
      Object.keys(piloto).forEach(function(id) {
        var tanda=piloto[id]||{}, inicio=Number(tanda.inicio||tanda.hora_inicio&&tanda.hora_inicio.timestamp)||0;
        var fin=Number(tanda.fin||tanda.hora_fin&&tanda.hora_fin.timestamp)||0, vueltas=lapsValidas(tanda.tiempos);
        if(!inicio||!fin||fin<=inicio||!vueltas.length||new Date(inicio).toDateString()!==new Date(fin).toDateString())return;
        sesiones.push({
          uid:uid,id:String(tanda.sessionId||id),nombre:String(tanda.nombre||"Piloto "+uid),
          dorsal:String(tanda.moto_snapshot&&tanda.moto_snapshot.dorsal||""),inicio:inicio,fin:fin,
          fecha:new Date(inicio).toLocaleDateString("es-ES"),vueltas:vueltas.length,
          mejor:Math.min.apply(null,vueltas),total:vueltas.reduce(function(a,b){return a+b;},0)
        });
      });
    });
    sesiones.sort(function(a,b){return a.inicio-b.inicio||a.fin-b.fin||a.uid.localeCompare(b.uid);});
    var grupos=[],grupo=[],finGrupo=0,fechaGrupo="";
    function cerrarGrupo() {
      if(grupo.length>1) {
        grupo.sort(function(a,b){return b.vueltas-a.vueltas||a.mejor-b.mejor||a.total-b.total||a.uid.localeCompare(b.uid);});
        grupos.push(grupo);
      }
      grupo=[];finGrupo=0;fechaGrupo="";
    }
    sesiones.forEach(function(s) {
      if(grupo.length && (s.fecha!==fechaGrupo||s.inicio>=finGrupo))cerrarGrupo();
      if(!grupo.length)fechaGrupo=s.fecha;
      grupo.push(s);finGrupo=Math.max(finGrupo,s.fin);
    });
    cerrarGrupo();
    return grupos;
  }
  function htmlTandasCoincidentes(grupos) {
    return grupos.map(function(grupo,indice) {
      var fecha=grupo[0].fecha,filas=grupo.map(function(t,i) {
        var nombre=t.nombre+(t.dorsal?" (#"+t.dorsal+")":"");
        return "<tr><td>"+(i+1)+"º</td><td>"+esc(nombre)+"</td><td>"+t.vueltas+"</td><td>"+fmt(t.mejor)+"</td><td>"+fmt(t.total)+"</td></tr>";
      }).join("");
      return "<section class='tiempos-section'><h4>Coincidencia "+(indice+1)+" · "+esc(fecha)+"</h4><div style='overflow-x:auto'><table style='width:100%;border-collapse:collapse'><thead><tr><th>Pos.</th><th>Piloto</th><th>Vueltas</th><th>Mejor</th><th>Tiempo total</th></tr></thead><tbody>"+filas+"</tbody></table></div></section>";
    }).join("")+"<div class='hist-nota'>Clasificación comparativa por tandas con horario solapado; los registros individuales no se modifican.</div>";
  }
  function marcarIncidentesHistorial(valores,t) {
    return valores.map(function(v,i){
      var marca=t.incidentes&&t.incidentes[i], opciones=t.marcasVuelta&&t.marcasVuelta[i];
      return marca || opciones ? Object.assign({ms:Number(v),incidente:marca || ""}, opciones || {}) : v;
    });
  }
  function vueltasValidasDia(d) {
    return agruparVueltasDia(d).reduce(function(resultado,t) {
      return resultado.concat(lapsValidas(marcarIncidentesHistorial((d.vtas||[]).slice(t.desde,t.hasta),t)));
    },[]);
  }
  function estadisticas(valores) {
    var laps=lapsValidas(valores);
    if(!laps.length)return null;
    var media=laps.reduce(function(a,b){return a+b;},0)/laps.length, mejor=Math.min.apply(null,laps);
    var sd=Math.sqrt(laps.reduce(function(a,v){return a+Math.pow(v-media,2);},0)/laps.length);
    var top=laps.slice().sort(function(a,b){return a-b;}).slice(0,3);
    return {vueltas:laps,mejor:mejor,media:media,regularidad:Math.max(0,100-sd/media*100),top3:top.reduce(function(a,b){return a+b;},0)/top.length};
  }
  function analizarTanda(valores) {
    var laps=(Array.isArray(valores)?valores:[]).map(function(v,i){
      var n=v&&typeof v==="object"?(v.manual||v.invalidada?NaN:Number(v.ms)):Number(v);
      var marca=v&&typeof v==="object"?v.incidente:"";
      return {ms:n,indice:i+1,caida:/ca[ií]da/i.test(typeof marca==="string"?marca:JSON.stringify(marca||""))};
    }).filter(function(v){return Number.isFinite(v.ms)&&v.ms>0;});
    if(!laps.length)return "No hay vueltas válidas para analizar. No hay datos históricos de consumo LiPo.";
    var mejor=Math.min.apply(null,laps.map(function(v){return v.ms;})), texto="Analizadas "+laps.length+" vueltas válidas; mejor "+fmt(mejor)+".";
    if(laps.length>=6){
      var n=Math.floor(laps.length/3), inicio=laps.slice(0,n), final=laps.slice(-n);
      var media=function(a){return a.reduce(function(s,v){return s+v.ms;},0)/a.length;};
      var cambio=(media(final)/media(inicio)-1)*100;
      texto+=" En el último tercio el tiempo medio "+(cambio>3?"aumentó":"cambió")+" "+Math.abs(cambio).toFixed(1)+" % respecto al primero"+(cambio < -3?" (más rápido)":"")+".";
      var tramos=[inicio,laps.slice(n,laps.length-n),final];
      var variacion=function(a){var m=media(a);return Math.sqrt(a.reduce(function(s,v){return s+Math.pow(v.ms-m,2);},0)/a.length)/m;};
      var mas=tramos.reduce(function(a,b,i){return variacion(b)<variacion(tramos[a])?i:a;},0);
      texto+=" El tramo más constante fue el "+["inicial","central","final"][mas]+".";
    } else texto+=" Se necesitan al menos seis vueltas para comparar tramos.";
    var caidas=laps.filter(function(v){return v.caida;});
    texto+=caidas.length?" Caídas registradas en "+caidas.map(function(v){return "vuelta "+v.indice;}).join(", ")+".":" No hay caídas anotadas en las vueltas válidas.";
    if(caidas.length)texto+=caidas.some(function(v){return v.ms<=mejor*1.05;})?" Alguna ocurrió en una vuelta a menos del 5 % de la mejor; no demuestra que se estuviera forzando.":" Ninguna ocurrió a menos del 5 % de la mejor vuelta.";
    return texto+" No hay medición histórica de carga LiPo: una pérdida de ritmo puede tener varias causas.";
  }
  function tarjetaAnalisis(valores, accion, analizar) {
    return '<div class="ingeniero-informe"><b>📊 Análisis de tanda</b><p class="analisis-texto">'+esc(analizarTanda(valores))+'</p><button class="setup-share-button" onclick="'+analizar+'">📊 ANALIZAR TANDA</button><button class="setup-share-button" onclick="'+accion+'">🔊 ESCUCHAR ANÁLISIS</button></div>';
  }
  function resumenTanda(t,d) {
    var valores=marcarIncidentesHistorial((d.vtas||[]).slice(Number(t.desde)||0,Number(t.hasta)||0),t).filter(function(v){return !v || !v.incidente;}), stats=estadisticas(valores);
    if(!stats)return null;
    var inicio=t.hora_inicio&&Number(t.hora_inicio.timestamp)||Number(t.inicio)||0;
    return {tanda:t,stats:stats,inicio:inicio,label:t.hora_inicio&&t.hora_inicio.hhmm|| (inicio?new Date(inicio).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}):"Hora no registrada")};
  }
  function instalarTandaLocal(meta, valores, desdeNube) {
    meta=meta||{};
    var inicio=Number(meta.inicio)||ahoraSrv(), fecha=new Date(inicio).toLocaleDateString("es-ES"), id=String(meta.id||"");
    if(!id)return null;
    var claveActiva=mxGar.claveHistorial(), clave=mxGar.claveHistorial(meta.moto && meta.moto.disc);
    var historial=clave===claveActiva ? _s.hist : JSON.parse(localStorage.getItem(clave)||"[]");
    if(!Array.isArray(historial))throw new Error("El historial de la categoría no es válido.");
    var dia=historial.filter(function(d){return d.fecha===fecha;})[0];
    if(!dia){dia={fecha:fecha,vtas:[],tandas:[]};historial.push(dia);}
    if(!Array.isArray(dia.vtas))dia.vtas=[];
    if(!Array.isArray(dia.tandas))dia.tandas=[];
    var t=dia.tandas.filter(function(x){return x&&x.id===id&&x.circId===_s.cfg.circId;})[0];
    if(!t){t={id:id,circId:_s.cfg.circId,circuito:meta.circuito||_s.cfg.circNom,desde:dia.vtas.length,hasta:dia.vtas.length,metros:Number(meta.metros)||null,moto:meta.moto||null};dia.tandas.push(t);}
    var antesInicio=Number(t.inicio)||0,antesFin=Number(t.fin)||0,antesSetup=JSON.stringify(t.setup_snapshot||null),antesMoto=JSON.stringify(t.moto||null),antesMetros=Number(t.metros)||0,antesIncidentes=JSON.stringify(t.incidentes||[]),antesMarcas=JSON.stringify(t.marcasVuelta||[]),antesComparativa=JSON.stringify(t.comparativa||null);
    if(meta.comparativa && !t.fin)t.comparativa=JSON.parse(JSON.stringify(meta.comparativa));
    t.inicio=inicio;t.hora_inicio=marcaHora(inicio);
    if(meta.fin){var fin=Number(meta.fin);t.fin=fin;t.hora_fin=marcaHora(fin);}
    if(meta.setup_snapshot&&!t.setup_snapshot)t.setup_snapshot=JSON.parse(JSON.stringify(meta.setup_snapshot));
    if(meta.moto&&!t.moto)t.moto=JSON.parse(JSON.stringify(meta.moto));
    if(meta.metros)t.metros=Number(meta.metros);
    if(meta.radar)t.radar=Number(meta.radar);
    var registradas=(Array.isArray(valores)?valores:[]).filter(function(v){var n=Number(v&&typeof v==="object"?v.ms:v);return Number.isFinite(n)&&n>0;});
    var laps=registradas.map(function(v){return Number(v&&typeof v==="object"?v.ms:v);}),anteriores=dia.vtas.slice(t.desde,t.hasta);
    t.incidentes=registradas.map(function(v){return v&&typeof v==="object"&&v.incidente?v.incidente:"";});
    t.marcasVuelta=registradas.map(function(v){return v&&typeof v==="object"?{manual:!!v.manual,fueraTiempo:!!v.fueraTiempo,invalidada:!!v.invalidada}:{};});
    var iguales=anteriores.length===laps.length&&anteriores.every(function(v,i){return Number(v)===laps[i];});
    if(!iguales){
      var finAnterior=t.hasta,delta=laps.length-(finAnterior-t.desde);
      Array.prototype.splice.apply(dia.vtas,[t.desde,finAnterior-t.desde].concat(laps));
      t.hasta=t.desde+laps.length;
      var indiceTanda=dia.tandas.indexOf(t);
      dia.tandas.forEach(function(otra, indice){
        if(otra!==t&&Number(otra.desde)>=finAnterior &&
          !(finAnterior===t.desde && Number(otra.desde)===finAnterior && Number(otra.hasta)===finAnterior && indice<indiceTanda)){
          otra.desde+=delta;otra.hasta+=delta;
        }
      });
    }
    t.vueltasRegistradas=Array.isArray(valores)?valores.length:laps.length;
    var metadataCambiada=antesInicio!==inicio||antesFin!==(Number(t.fin)||0)||antesSetup!==JSON.stringify(t.setup_snapshot||null)||antesMoto!==JSON.stringify(t.moto||null)||antesMetros!==(Number(t.metros)||0)||antesIncidentes!==JSON.stringify(t.incidentes||[])||antesMarcas!==JSON.stringify(t.marcasVuelta||[])||antesComparativa!==JSON.stringify(t.comparativa||null);
    if(iguales&&!metadataCambiada&&!_histPendienteGuardado)return t;
    ordenarHistorialPorFecha(historial);
    _histPendienteGuardado=true;
    guardarHistorialLocal(historial,clave);
    _histPendienteGuardado=false;
    if(!desdeNube && typeof mxGar.sincronizarTandaNube==="function")mxGar.sincronizarTandaNube(meta,valores);
    if(historial===_s.hist && _s.cfg.onStatsChange)_s.cfg.onStatsChange();
    return t;
  }
  function diferenciasSetup(a,b) {
    var left=a&&a.setup_snapshot,right=b&&b.setup_snapshot, cambios=[];
    function recorrer(x,y,prefijo) {
      var claves=Object.keys(Object.assign({},x&&typeof x==="object"?x:{},y&&typeof y==="object"?y:{})).sort();
      claves.forEach(function(k){
        var av=x&&x[k],bv=y&&y[k],path=prefijo?prefijo+" · "+k:k;
        if(av&&bv&&typeof av==="object"&&typeof bv==="object")recorrer(av,bv,path);
        else if(JSON.stringify(av)!==JSON.stringify(bv))cambios.push({campo:path,antes:av==null||av===""?"Sin dato":String(av),despues:bv==null||bv===""?"Sin dato":String(bv)});
      });
    }
    recorrer(left,right,"");
    return cambios;
  }
  function informeAnterior(t,dia) {
    var grupos=agruparVueltasDia(dia||{}).map(function(g){return resumenTanda(g,dia);}).filter(Boolean);
    grupos.sort(function(a,b){return a.inicio && b.inicio ? a.inicio-b.inicio : a.tanda.desde-b.tanda.desde;});
    var indice=grupos.findIndex(function(r){return t.id ? r.tanda.id===t.id : r.tanda.desde===t.desde;});
    var previo=indice>0?grupos[indice-1]:null;
    if(indice<0 && Number(t.inicio)>0)previo=grupos.filter(function(r){return r.inicio>0&&r.inicio<Number(t.inicio);}).pop()||null;
    if(!previo)return null;
    var cambios=t.setup_snapshot&&Object.keys(t.setup_snapshot).length&&previo.tanda.setup_snapshot&&Object.keys(previo.tanda.setup_snapshot).length ? diferenciasSetup(previo.tanda,t) : null;
    if(cambios && typeof MX_FICHA_GRUPOS!=="undefined") cambios.forEach(function(c){
      var clave=c.campo.split(" · ").pop();
      MX_FICHA_GRUPOS.forEach(function(grupo){grupo.campos.forEach(function(campo){if(campo.key===clave)c.campo=campo.label;});});
    });
    return {stats:previo.stats,cambios:cambios};
  }
  function pintarEvolucionDia() {
    var selector=document.getElementById("evolucionFecha"), panel=document.getElementById("evolucionDiaPanel");
    if(!selector||!panel)return;
    var dias=_s.hist.slice().reverse(),prev=selector.value;
    selector.innerHTML=dias.map(function(d,i){return '<option value="'+i+'">'+esc(d.fecha||"Fecha no registrada")+'</option>';}).join("")||'<option value="">Sin tandas</option>';
    selector.value=prev&&Number(prev)<dias.length?prev:"0";
    var dia=dias[Number(selector.value)]||{vtas:[],tandas:[]}, resumen=agruparVueltasDia(dia).map(function(t){return resumenTanda(t,dia);}).filter(Boolean);
    var aSel=document.getElementById("evolucionTandaA"),bSel=document.getElementById("evolucionTandaB"),cmp=document.getElementById("evolucionComparativa");
    var options=resumen.map(function(r,i){return '<option value="'+i+'">'+esc(r.label)+' · Mejor '+fmt(r.stats.mejor)+'</option>';}).join("");
    if(aSel){var av=aSel.value;aSel.innerHTML=options;aSel.value=av&&Number(av)<resumen.length?av:"0";}
    if(bSel){var bv=bSel.value;bSel.innerHTML=options;bSel.value=bv&&Number(bv)<resumen.length?bv:String(Math.max(0,resumen.length-1));}
    if(cmp){
      if(resumen.length<2)cmp.textContent="Guarda al menos dos tandas del mismo día para compararlas.";
      else {
        var ra=resumen[Number(aSel.value)]||resumen[0],rb=resumen[Number(bSel.value)]||resumen[1],df=formatearDiferenciaMS;
        var cambios=diferenciasSetup(ra.tanda,rb.tanda);
        cmp.innerHTML='<div class="evolucion-diffs"><span>MEJOR <b>'+df(rb.stats.mejor-ra.stats.mejor)+'</b></span><span>MEDIA <b>'+df(rb.stats.media-ra.stats.media)+'</b></span><span>REGULARIDAD <b>'+(rb.stats.regularidad-ra.stats.regularidad).toFixed(1)+' pp</b></span></div>'+
          '<div class="setup-diff-list"><b>Cambios de reglaje</b>'+(!ra.tanda.setup_snapshot||!rb.tanda.setup_snapshot?'<div>Falta un snapshot; no se puede comparar el setup de ambas tandas.</div>':(cambios.length?cambios.map(function(x){return '<div>'+esc(x.campo)+': '+esc(x.antes)+' → <b>'+esc(x.despues)+'</b></div>';}).join(""):'<div>No se detectaron cambios entre los snapshots.</div>'))+'</div>';
      }
    }
    var top3El=document.getElementById("evolucionTop3"),fatigaEl=document.getElementById("evolucionFatiga");
    var diag=document.getElementById("evolucionDiagnostico");
    if(diag){
    if(!resumen.length){diag.textContent="Aún no hay vueltas válidas para analizar.";if(top3El)top3El.textContent="Top 3: —";if(fatigaEl)fatigaEl.textContent="Fatiga: —";}
      else {
        var last=Number(document.getElementById("evolucionTandaB")&&document.getElementById("evolucionTandaB").value)||0,r=resumen[last]||resumen[0],laps=r.stats.vueltas,first=laps.slice(0,3),end=laps.slice(-3),avg=function(xs){return xs.reduce(function(s,n){return s+n;},0)/xs.length;},caida=first.length&&end.length?(avg(end)-avg(first))/avg(first)*100:0;
        var color=caida>8?"🔴":caida>2.5?"🟡":"🟢",fatiga=caida>8?"Caída fuerte al final":caida>2.5?"Ligera caída de batería o agarre":caida< -2.5?"Mejora de ritmo al final":"Ritmo constante";
      if(top3El)top3El.textContent="Ritmo potencial Top 3: "+fmt(r.stats.top3)+" · "+formatearDiferenciaMS(Math.max(0,r.stats.top3-r.stats.mejor))+" del récord";
      if(fatigaEl)fatigaEl.textContent=color+" "+fatiga+" · "+caida.toFixed(1)+"%";
      var mejora=last>0?r.stats.mejor-resumen[last-1].stats.mejor:0;
      var frente=last>0?(mejora<=0?"Mejoraste "+formatearDiferenciaMS(mejora)+" frente a la tanda anterior.":"La mejor vuelta fue "+formatearDiferenciaMS(mejora)+" más lenta que en la tanda anterior."):"";
      diag.textContent=(r.stats.regularidad>=95?"Tanda muy regular.":r.stats.regularidad>=85?"Tanda con variación moderada.":"Conviene revisar tráfico, agarre o reglajes.")+" "+frente;
      }
    }
    var canvas=document.getElementById("evolucionDiaCanvas");
    if(canvas){
      var cx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;cx.clearRect(0,0,w,h);cx.fillStyle="#09121a";cx.fillRect(0,0,w,h);
      if(resumen.length){
        var vals=[];resumen.forEach(function(r){vals.push(r.stats.mejor,r.stats.media);});var min=Math.min.apply(null,vals),max=Math.max.apply(null,vals),range=max-min||1000;
        function px(i){return resumen.length===1?w/2:45+i*(w-90)/(resumen.length-1);}
        function py(n){return 35+(max-n)*((h-80)/range);}
        [ ["mejor","#d500f9"],["media","#00e5ff"] ].forEach(function(linea){
          cx.beginPath();cx.strokeStyle=linea[1];cx.lineWidth=4;
          resumen.forEach(function(r,i){var v=r.stats[linea[0]];if(i)cx.lineTo(px(i),py(v));else cx.moveTo(px(i),py(v));});cx.stroke();
          resumen.forEach(function(r,i){cx.beginPath();cx.fillStyle=linea[1];cx.arc(px(i),py(r.stats[linea[0]]),7,0,Math.PI*2);cx.fill();});
        });
        cx.font="16px Arial";cx.fillStyle="#d4ff00";
        resumen.forEach(function(r,i){cx.fillText(r.label+" · "+r.stats.regularidad.toFixed(0)+"%",Math.max(8,px(i)-50),h-12);});
      }
    }
  }
  function renderHistorialDia(d, indice) {
    var vueltas = Array.isArray(d.vtas) ? d.vtas : [], validas = vueltasValidasDia(d);
    var mejor = validas.length ? Math.min.apply(null, validas) : 0;
    var html = '<div class="hist-dia"><details data-hist="dia-' + indice + '"><summary><b>' + esc(d.fecha) + '</b> · ' + vueltas.length + ' vueltas <span>Mejor: ' + fmt(mejor) + '</span></summary>';
    agruparVueltasDia(d).forEach(function(t, n) {
      var tiempos = vueltas.slice(t.desde, t.hasta), numeros = lapsValidas(marcarIncidentesHistorial(tiempos,t));
      var best = numeros.length ? Math.min.apply(null, numeros) : 0, metros = Number(t.metros);
      var disc=String(t.moto&&t.moto.disc||(_s.motos[_s.idx]||{}).disc||"MX").toUpperCase()==="SM"?"SM":"MX";
      var categoriaPublica=mxCategoriaId(t.moto&&t.moto.disc||(_s.motos[_s.idx]||{}).disc||"MX");
      var limiteOptimo=disc==="SM"?500:1000,limiteMedio=disc==="SM"?1000:2000;
      var titulo = t.circuito ? 'Tanda · ' + esc(t.circuito) : 'Vueltas anteriores · tanda no registrada';
      var horaInicio=t.hora_inicio&&t.hora_inicio.hhmm|| (Number(t.inicio)>0?new Date(Number(t.inicio)).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}):"");
      var horaFin=t.hora_fin&&t.hora_fin.hhmm||"";
      if(horaInicio||horaFin){
          var duracion=Number(t.hora_fin&&t.hora_fin.timestamp||t.fin)-Number(t.hora_inicio&&t.hora_inicio.timestamp||t.inicio);
        titulo+=" · "+(horaInicio||"—")+" → "+(horaFin||"en curso");
          if(horaFin&&duracion>=0)titulo+=" · "+formatearMinutosSegundos(duracion);
      }
      html += '<details class="hist-tanda" data-hist="tanda-' + indice + '-' + n + '"><summary>' + titulo + ' · ' + tiempos.length + ' vueltas · Mejor ' + fmt(best) + '</summary>';
      if(t.telemetriaBLE){
        var ble=t.telemetriaBLE;
        function valorBLE(v,unidad){return typeof v==="number"&&Number.isFinite(v)?esc(String(Math.round(v*100)/100))+" "+unidad:"--";}
        html+='<div class="hist-nota"><b>📡 TELEMETRÍA HARDWARE · resumen de tanda</b><div>GPS máxima: '+valorBLE(ble.velocidadMax,"km/h")+
          ' · Motor / ESC / LiPo máximo: '+valorBLE(ble.temperaturaMotorMax,"°C")+' / '+valorBLE(ble.temperaturaEscMax,"°C")+' / '+valorBLE(ble.temperaturaLipoMax,"°C")+' · Voltaje mínimo: '+valorBLE(ble.voltajeMin,"V")+
          ' · Inclinación máxima: '+valorBLE(ble.inclinacionMax,"°")+' · Freno delantero: '+valorBLE(ble.frenoDelMax,"%")+
          ' · Freno trasero: '+valorBLE(ble.frenoTrasMax,"%")+' · Gas medio: '+valorBLE(ble.muestrasGas?ble.sumaGas/ble.muestrasGas:null,"%")+
          ' · Frenos medio del. / tras.: '+valorBLE(ble.muestrasFrenoDel?ble.sumaFrenoDel/ble.muestrasFrenoDel:null,"%")+' / '+valorBLE(ble.muestrasGas?ble.sumaFrenoTras/ble.muestrasGas:null,"%")+
          '</div><canvas class="ble-hist-trazado" data-puntos="'+(Array.isArray(ble.trazada)?ble.trazada.length:0)+'" data-dia="'+indice+'" data-id="'+esc(t.id)+'" width="480" height="240" aria-label="Trazada GPS guardada"></canvas></div>';
      }
      if(Array.isArray(t.notasVoz) && t.notasVoz.length) {
        html+='<div class="hist-nota"><b>🎙️ Notas de voz</b>'+t.notasVoz.map(function(n){
          return '<div>🎙️ '+esc(n.hora||"")+(Number.isInteger(n.vuelta)?' · V'+n.vuelta:'')+' · '+esc(n.texto||"")+'</div>';
        }).join("")+'</div>';
      }
      if ((!t.inicio || t.fin) && numeros.length) html += '<div class="ingeniero-informe"><b>🎙️ Informe del ingeniero</b>'+mxInformeIngeniero(marcarIncidentesHistorial(tiempos,t),t.setup_snapshot,informeAnterior(t,d)).map(function(texto){return '<p>'+esc(texto)+'</p>';}).join("")+'</div>';
      if ((!t.inicio || t.fin) && numeros.length) html += tarjetaAnalisis(marcarIncidentesHistorial(tiempos,t),'mxGar.escucharAnalisisHistorial('+indice+','+n+')','mxGar.analizarHistorial(this,'+indice+','+n+')');
      if (!numeros.length) html += '<div class="hist-nota">Sin vueltas válidas.</div>';
      html += '<div class="hist-heat-legend"><span class="heat-legend-disc">Disciplina: '+disc+'</span><span class="heat-legend-optimo">🟢 Récord / óptimo ≤ '+fmt(limiteOptimo)+'</span><span class="heat-legend-medio">🟡 Medio ≤ '+fmt(limiteMedio)+'</span><span class="heat-legend-fallo">🔴 Fallo &gt; '+fmt(limiteMedio)+'</span></div>';
      if(typeof mxTelemetriaVueltas!=="undefined")html += '<button type="button" class="setup-share-button" onclick="mxTelemetriaVueltas.listar(\''+esc(escJs(categoriaPublica))+'\',\''+esc(escJs(t.circId||_s.cfg.circId))+'\')">📊 VER TELEMETRÍA Y TRAZADA DE OTROS PILOTOS</button>';
      html += '<div class="hist-columnas"><span>VUELTA</span><span>TIEMPO</span><span>DIF. MEJOR</span><span>MEDIA</span></div>';
      var conBLE=typeof mxTelemetriaBLE!=="undefined"?mxTelemetriaBLE.anotarVueltas(t.id,marcarIncidentesHistorial(tiempos,t),t.telemetriaBLE):tiempos;
      html += tiempos.map(function(ms, ix) {
        var lap = Number(ms), valido = Number.isFinite(lap) && lap > 0;
        var marca=(t.marcasVuelta||[])[ix]||{};
        var comparable=valido&&!marca.manual&&!marca.invalidada;
        var dif = comparable && best ? (lap === best ? 'MEJOR' : formatearDiferenciaMS(lap-best)) : '—';
        var heat=comparable&&best?mxColorVuelta(lap,best,disc).clase:"";
        var velocidad = valido && Number.isFinite(metros) && metros > 0 ? (metros * 3600 / lap).toFixed(1) + ' km/h' : '—';
        var datoBLE=conBLE[ix], avisoBLE=datoBLE&&datoBLE.incidentesBLE?' ⚠️ Incidente · Tiempo perdido observado: '+datoBLE.tiempoPerdidoIncidenteSeg.toFixed(1)+' s'+(datoBLE.incidenteBLEIncompleto?' (incompleto)':Number.isFinite(datoBLE.tiempoLimpioMs)?' · limpio estimado: '+fmt(datoBLE.tiempoLimpioMs):''):'';
        var vueltaBLE=t.telemetriaBLE && Array.isArray(t.telemetriaBLE.vueltasBLE)?t.telemetriaBLE.vueltasBLE[ix]:null;
        var botonTelemetria=vueltaBLE && Number.isFinite(Number(vueltaBLE.fin)) && typeof mxTelemetriaVueltas!=="undefined"?
          '<button type="button" onclick="mxTelemetriaVueltas.abrirVueltaPublica(\''+esc(escJs(_s.cfg.uid))+'\',\''+esc(escJs(categoriaPublica))+'\',\''+esc(escJs(t.circId||_s.cfg.circId))+'\',\''+esc(escJs(t.id))+'\','+Number(vueltaBLE.fin)+')">📊 VER TELEMETRÍA Y TRAZADA</button>':'';
        return '<div class="hist-vuelta '+heat+'"><span>'+(heat?'<i class="hist-heat-badge" aria-hidden="true"></i>':'')+'V'+String(ix+1).padStart(2,"0") + (marca.fueraTiempo?' · Fuera de tiempo':'')+(marca.manual?' · manual':'')+(marca.invalidada?' · No clasificada':'')+((t.incidentes||[])[ix] ? ' ⚠️ '+esc((t.incidentes||[])[ix]) : '') + avisoBLE + botonTelemetria + '</span><b>' + (valido ? fmt(lap) : '—') + '</b><span' + (dif === 'MEJOR' ? ' class="tv-vr"' : '') + '>' + dif + '</span><span>' + velocidad + '</span></div>';
      }).join("");
      if (!(Number.isFinite(metros) && metros > 0)) html += '<div class="hist-nota">Velocidad no disponible: distancia del circuito no registrada.</div>';
      html += '<button class="setup-share-button compartir-tanda-hist" onclick="mxGar.compartirTandaHistorial(' + indice + ',' + n + ')">📲 COMPARTIR TANDA EN WHATSAPP</button></details>';
    });
    return html + '</details></div>';
  }
  function estadoTandaActual() {
    if (_s.cfg.getTandaActual) return _s.cfg.getTandaActual();
    var root=_s.cfg.getRoot(), sala=root.sala || {}, monitor=sala.monitor, p=monitor && (monitor.participantes || {})[_s.cfg.uid];
    if (!monitor || !p) return null;
    var activo=monitor.estado==="ACTIVO" && p.situacion==="ACTIVO";
    var base=Number(p.tsUltimoPaso) || (!monitor.esperarPrimerPaso ? Number(monitor.inicioCrono || monitor.inicio) : 0);
    var caducada=activo && base && mxMonitor.maximoVuelta(sala)>0 && ahoraSrv()-base>mxMonitor.maximoVuelta(sala);
    var limite=mxMonitor.limite(monitor);
    return { vueltaActiva:!!(activo && base && !p.vueltaInvalidada && !caducada && (!limite || ahoraSrv()<limite)), vueltas:p.tiempos || [], inicio:monitor.inicio, circuito:_s.cfg.circNom };
  }
  function evolucionDelDia(dia) {
    return agruparVueltasDia(dia||{}).map(function(t){
      var r=resumenTanda(t,dia||{vtas:[]});
      return r?{id:t.id||"",inicio:r.inicio,label:r.label,mejor:r.stats.mejor,media:r.stats.media,regularidad:r.stats.regularidad}:null;
    }).filter(Boolean);
  }
  function datosTanda(t, vueltas, fecha, dia) {
    var actual=_s.motos[_s.idx] || _s.motos[0] || {}, guardada=t.moto, moto=guardada ? Object.assign({},guardada) : actual;
    if (guardada && guardada.modelo===actual.modelo && guardada.dorsal===actual.dorsal) { moto.fotos=actual.fotos; moto.fotosRecortadas=actual.fotosRecortadas; moto.fotoShowroomSlot=actual.fotoShowroomSlot; }
    if(t.incidentes || t.marcasVuelta)vueltas=marcarIncidentesHistorial(vueltas,t);
    return { vueltas:vueltas, fecha:t.inicio ? new Date(Number(t.inicio)).toLocaleDateString("es-ES") : (fecha || "Fecha no registrada"),
      circuito:t.circuito || "", metros:t.metros, nombre:_s.cfg.getNom(), moto:moto,
      disc:moto.disc==="SM" ? "Supermoto" : moto.disc==="MIXTO" ? "Mixto" : moto.disc==="MX" ? "MX Tierra" : "",
      avisoMoto:guardada ? (moto.fotos ? "FOTO ACTUAL DE LA MOTO" : "FOTO DE LA TANDA NO DISPONIBLE") : "MOTO ACTUAL · NO REGISTRADA EN LA TANDA",
      hora_inicio:t.hora_inicio||marcaHora(t.inicio),hora_fin:t.hora_fin||marcaHora(t.fin),
      evolucionDia:evolucionDelDia(dia),tandaId:t.id,setup_snapshot:t.setup_snapshot,radar:t.radar,informeAnterior:informeAnterior(t,dia),comparativa:t.comparativa||null };
  }

  Object.assign(mxGar, {
    procesarMiVuelta: function(lap, mej, pils, lblDeltaId, deltaBolId) {
      var salaActual = (_s.cfg.getRoot().sala || {});
      if (salaActual.monitor && salaActual.monitor.modo === "ENTRENAMIENTO") {
        var dato = (salaActual.monitor.participantes || {})[_s.cfg.uid] || {};
        var manual = !!dato.ultimaManual;
        var texto = "Última: " + fmt(lap) + (manual ? " (tiempo manual aproximado)" : "");
        var elEntreno = document.getElementById(lblDeltaId), bolEntreno = document.getElementById(deltaBolId);
        if (elEntreno) elEntreno.textContent = texto;
        if (bolEntreno) bolEntreno.textContent = fmt(lap);
        var vozEntreno = "Vuelta " + (Number(dato.vueltas) || 1) + ", " + fmtVoz(lap);
        if (manual) vozEntreno += ", tiempo manual aproximado";
        else if (Number(dato.mejorMs) === lap && (dato.tiempos || []).length > 1) vozEntreno += ", mejor vuelta personal de la sesión";
        if (_s.cfg.onSpeak && (!_s.cfg.isDirSilent || !_s.cfg.isDirSilent())) _s.cfg.onSpeak(vozEntreno,2);
        return;
      }
      var fmtDeltaVoz = fmtVoz;
      var todas = []; _s.hist.forEach(function(d){ todas = todas.concat(vueltasValidasDia(d)); });
      var mejorHist = todas.length ? Math.min.apply(null, todas) : 0, esRP = (!mejorHist || lap < mejorHist);
      var p1 = pils[0], root = _s.cfg.getRoot(), participante = salaActual.monitor && (salaActual.monitor.participantes || {})[_s.cfg.uid];
      var v = (participante || (root.pilotos || {})[_s.cfg.uid] || {}).vueltas || 1;
      var difH = "Ultima: " + fmt(lap), difB = fmt(lap), voz = "Vuelta " + v + ", " + fmtVoz(lap);
      if (esRP && v > 1 && mejorHist > 0) {
        voz += ", record personal, " + fmtDeltaVoz(mejorHist - lap) + " menos";
        difH = "Ultima: <span class='tv-rp'>" + fmt(lap) + " (" + formatearDiferenciaMS(lap-mejorHist) + " 🟢 RP)</span>";
        difB = formatearDiferenciaMS(lap-mejorHist) + " 🟢";
        mxBeep(1150, 140); flashRecord("RP");
      } else if (p1 && p1.mejorMs) {
        var dL = lap - Number(p1.mejorMs);
        if (dL <= 0) {
          voz += ", vuelta rapida de pista";
          difH = "Ultima: <span class='tv-vr'>" + fmt(lap) + " (VUELTA RAPIDA 👑)</span>";
          difB = "LIDER 👑"; mxBeep(1280, 180); flashRecord("VR");
        } else {
          voz += ", a " + fmtDeltaVoz(dL) + " del mejor";
          difH = "Ultima: <span class='tv-lag'>" + fmt(lap) + " (" + formatearDiferenciaMS(dL) + ")</span>";
          difB = formatearDiferenciaMS(dL);
        }
      }
      var elD = document.getElementById(lblDeltaId), elB = document.getElementById(deltaBolId);
      if (elD) elD.innerHTML = difH;
      if (elB) elB.textContent = difB;
      if (_s.cfg.onSpeak && (!_s.cfg.isDirSilent || !_s.cfg.isDirSilent())) _s.cfg.onSpeak(voz,2);

      var hoy = new Date().toLocaleDateString("es-ES"), monitorActual=salaActual.monitor, pilotoMonitor=monitorActual&&((monitorActual.participantes||{})[_s.cfg.uid]);
      var pilotoLegacy=(salaActual.pilotos||{})[_s.cfg.uid],snapshotPiloto=pilotoMonitor||pilotoLegacy;
      var inicioTanda = Number(monitorActual&&(monitorActual.inicioCrono||monitorActual.inicio)||salaActual.tsInicio||0);
      var fechaTanda=inicioTanda?new Date(inicioTanda).toLocaleDateString("es-ES"):hoy;
      var dia=_s.hist.filter(function(x){return x.fecha===fechaTanda;})[0];
      if(!dia){dia={fecha:fechaTanda,vtas:[],tandas:[]};_s.hist.push(dia);}
      var idTanda = salaActual.monitor && salaActual.monitor.id ? "monitor:" + salaActual.monitor.id : (inicioTanda > 0 ? "salida:" + inicioTanda : "");
      var infoCircuito = _s.cfg.getCircMeta ? _s.cfg.getCircMeta() : null;
      if (idTanda) {
        if (!Array.isArray(dia.tandas)) dia.tandas = [];
        var ultimaTanda = dia.tandas[dia.tandas.length - 1];
        if (!ultimaTanda || ultimaTanda.id !== idTanda || ultimaTanda.circId !== _s.cfg.circId || ultimaTanda.hasta !== dia.vtas.length) {
          var motoActual=snapshotPiloto&&snapshotPiloto.moto_snapshot?Object.assign({},snapshotPiloto.moto_snapshot):(_s.motos[_s.idx] || _s.motos[0] || {});
          ultimaTanda = { id:idTanda, circId:_s.cfg.circId, circuito:_s.cfg.circNom, inicio:inicioTanda, hora_inicio:marcaHora(inicioTanda), desde:dia.vtas.length, hasta:dia.vtas.length, metros:infoCircuito && infoCircuito.metrosConocidos ? Number(infoCircuito.metros) : null,
            moto:{modelo:motoActual.modelo || "",dorsal:motoActual.dorsal || "",disc:motoActual.disc || "",colores:motoActual.colores || []},
            setup_snapshot:JSON.parse(JSON.stringify(snapshotPiloto&&snapshotPiloto.setup_snapshot||motoActual.setup||{})) };
          dia.tandas.push(ultimaTanda);
        }
        if(!ultimaTanda.hora_inicio)ultimaTanda.hora_inicio=marcaHora(inicioTanda);
        if(!ultimaTanda.setup_snapshot)ultimaTanda.setup_snapshot=JSON.parse(JSON.stringify(snapshotPiloto&&snapshotPiloto.setup_snapshot||(_s.motos[_s.idx]||{}).setup||{}));
        if (!ultimaTanda.metros && infoCircuito && infoCircuito.metrosConocidos) ultimaTanda.metros = Number(infoCircuito.metros);
        ultimaTanda.hasta++;
      }
      dia.vtas.push(lap);
      ordenarHistorialPorFecha();
      guardarHistorialLocal(_s.hist,mxGar.claveHistorial());
      if(idTanda && ultimaTanda)mxGar.sincronizarTandaNube(ultimaTanda,marcarIncidentesHistorial(dia.vtas.slice(ultimaTanda.desde,ultimaTanda.hasta),ultimaTanda));
      _s.motos[_s.idx].vtas = (_s.motos[_s.idx].vtas || 0) + 1;
      localStorage.setItem("mxp_gar_" + _s.cfg.uid, JSON.stringify(_s.motos));
      this.actualizarRango();
      if(_s.cfg.onStatsChange)_s.cfg.onStatsChange();

      var mAct = _s.motos[_s.idx] || _s.motos[0], cm = _s.cfg.getCircMeta ? _s.cfg.getCircMeta() : { metros: 200, factor: 1 };
      var totM = _s.hist.reduce(function(s, d){ return s + (d.vtas ? d.vtas.length : 0); }, 0);
      var medM = totM ? (_s.hist.reduce(function(s, d){ return s + d.vtas.reduce(function(a, b){ return a + b; }, 0); }, 0) / totM) : lap;
      var regM = medM > 0 ? Math.max(50, Math.min(100, Math.round((mej / medM) * 100))) : 100;
      var registroMundial = {
          nombre: _s.cfg.getNom(), circuito: _s.cfg.circNom, disc: mAct.disc || "MX", dorsal:mAct.dorsal || "1", colores:mAct.colores || [],
          sup: (mAct.disc === "SM" ? "SM Asfalto" : (mAct.disc === "MIXTO" ? "Mixto" : "MX Tierra")),
          mejorMs: mej, teorico200Ms: Math.round(mej * (200 / (cm.metros || 200)) / (cm.factor || 1)),
          velKmh: Number((((cm.metros || 200) / (mej / 1000)) * 3.6).toFixed(1)),
          regPct: regM, setupTxt: mxGar._setupTxt(mAct), ts: ahoraSrv()
        };
      var disc=String(mAct.disc||"MX"), categoriaId=mxCategoriaId(disc), claveRegistro=_s.cfg.uid+"_"+_s.cfg.circId;
      var rutas=[
        FB_ROOT + "/rankingMundial/" + encodeURIComponent(disc) + "/" + claveRegistro + ".json",
        FB_ROOT + "/rankingMundial/" + encodeURIComponent(categoriaId) + "/" + claveRegistro + ".json",
        FB_ROOT + "/circuitos/" + encodeURIComponent(_s.cfg.circId) + "/records/" + encodeURIComponent(categoriaId) + "/" + encodeURIComponent(_s.cfg.uid) + ".json"
      ].filter(function(ruta,indice,array){return array.indexOf(ruta)===indice;});
      Promise.all(rutas.map(function(ruta){
        return mxTransaccionFirebase(ruta,function(actual){
          if(actual && Number(actual.mejorMs)>0 && Number(actual.mejorMs)<=Number(registroMundial.mejorMs))return;
          return registroMundial;
        });
      })).catch(function(err){ console.error("No se pudo actualizar el récord mundial por categoría:", err); });
    },
    sincronizarTandaLocal: function(meta, valores, desdeNube) {
      return instalarTandaLocal(meta,valores,desdeNube);
    },
    guardarTelemetriaTanda: function(meta, telemetria, categoria) {
      if(!meta || !meta.id || !meta.inicio || !telemetria)throw new Error("Falta la tanda activa para guardar la telemetría.");
      var activa=String((_s.motos[_s.idx]||{}).disc||"MX"), clave=mxGar.claveHistorial(categoria||activa);
      var hist=categoria && categoria!==activa ? JSON.parse(localStorage.getItem(clave)||"[]") : _s.hist;
      if(!Array.isArray(hist))throw new Error("El historial de la categoría no es válido.");
      var t=null;
      hist.forEach(function(d){(d.tandas||[]).forEach(function(x){if(x.id===meta.id && x.circId===_s.cfg.circId)t=x;});});
      if(!t && hist===_s.hist)t=instalarTandaLocal(meta,[],true);
      if(!t){
        var fecha=new Date(Number(meta.inicio)).toLocaleDateString("es-ES"), dia=hist.find(function(d){return d.fecha===fecha;});
        if(!dia){dia={fecha:fecha,vtas:[],tandas:[]};hist.push(dia);}
        if(!Array.isArray(dia.vtas) || !Array.isArray(dia.tandas))throw new Error("El día del historial no es válido.");
        t={id:meta.id,circId:_s.cfg.circId,circuito:meta.circuito||_s.cfg.circNom,inicio:Number(meta.inicio),hora_inicio:marcaHora(meta.inicio),
          desde:dia.vtas.length,hasta:dia.vtas.length,moto:meta.moto||null,setup_snapshot:meta.setup_snapshot||null};
        dia.tandas.push(t);
      }
      var anterior=t.telemetriaBLE, copia=JSON.parse(JSON.stringify(telemetria));
      t.telemetriaBLE=copia;
      var guardado=typeof mxGar.guardarTelemetriaHistorial==="function" ?
        mxGar.guardarTelemetriaHistorial(meta,copia,categoria) : Promise.resolve();
      return guardado.then(function(){
        guardarHistorialLocal(hist,clave);
      }).catch(function(err){t.telemetriaBLE=anterior;throw err;});
    },
    sincronizarHistorialNube: function() {
      _s.hist.forEach(function(d){
        (Array.isArray(d.tandas)?d.tandas:[]).forEach(function(t){
          if(!t || !t.id || !t.moto || t.moto.disc!==(_s.motos[_s.idx]||{}).disc)return;
          var desde=Number(t.desde),hasta=Number(t.hasta);
          if(!Number.isInteger(desde) || !Number.isInteger(hasta) || desde<0 || hasta<desde || hasta>(d.vtas||[]).length)return;
          mxGar.sincronizarTandaNube(t,marcarIncidentesHistorial(d.vtas.slice(desde,hasta),t),t.moto.disc);
        });
      });
    },
    unirTandasCoincidentes: function() {
      var salida=document.getElementById("resultadoTandasCoincidentes"),boton=document.getElementById("btnUnirTandasCoincidentes");
      if(!salida)return Promise.resolve(false);
      var base=String(_s.cfg.fbCirc||"").replace(/\/$/,"");
      if(!base){salida.textContent="No está configurada la ruta del circuito para consultar las tandas compartidas.";return Promise.resolve(false);}
      salida.textContent="Buscando tandas offline subidas con horario coincidente...";
      if(boton)boton.disabled=true;
      return fetch(base+"/salidas_offline.json",{cache:"no-store"}).then(function(resp) {
        if(!resp.ok)throw new Error("HTTP "+resp.status);
        return resp.json();
      }).then(function(datos) {
        var grupos=agruparTandasCoincidentes(datos);
        if(!grupos.length)salida.textContent="No hay tandas subidas con vueltas válidas y horarios coincidentes en la misma fecha.";
        else salida.innerHTML=htmlTandasCoincidentes(grupos);
        return grupos.length>0;
      }).catch(function(err) {
        console.error("No se pudieron consultar las tandas offline coincidentes:",err);
        salida.textContent="No se pudieron consultar las tandas compartidas: "+(err.message||err);
        return false;
      }).finally(function(){if(boton)boton.disabled=false;});
    },
    agregarNotaTanda: function(meta, nota) {
      if(!meta || !meta.id || !nota || !nota.id)throw new Error("Faltan datos para asociar la nota a la tanda.");
      var t=null;
      _s.hist.forEach(function(d){(d.tandas||[]).forEach(function(x){if(x.id===meta.id && x.circId===_s.cfg.circId)t=x;});});
      if(!t)t=instalarTandaLocal(meta,[]);
      if(!Array.isArray(t.notasVoz))t.notasVoz=[];
      if(t.notasVoz.some(function(n){return n.id===nota.id;}))return;
      t.notasVoz.push({id:nota.id,texto:nota.texto,fecha:nota.fecha,hora:nota.hora,vuelta:nota.vuelta});
      try { guardarHistorialLocal(_s.hist,mxGar.claveHistorial()); }
      catch(err) { t.notasVoz.pop(); throw err; }
    },
    finalizarTandaLocal: function(id, fin) {
      var actualizado=false;
      _s.hist.forEach(function(d){
        (d.tandas||[]).forEach(function(t){
          if(t&&t.id===id&&t.circId===_s.cfg.circId){
            var ts=Number(fin)||ahoraSrv();
            if(!Number(t.fin)){t.fin=ts;t.hora_fin=marcaHora(ts);actualizado=true;}
          }
        });
      });
      if(actualizado)guardarHistorialLocal(_s.hist,mxGar.claveHistorial());
      return actualizado;
    },
    pintarTiempos: function() {
      var stM = document.getElementById("stMejor"); if (!stM) return;
      var archivo=document.getElementById("historialSinClasificarP"), listaArchivo=document.getElementById("listaSinClasificarP");
      if(archivo && listaArchivo && !_s.cfg.demo){
        try {
          var sinClasificar=JSON.parse(localStorage.getItem(mxGar.claveHistorial("SIN_CLASIFICAR"))||"[]");
          if(!Array.isArray(sinClasificar))throw new Error("El archivo anterior no es válido.");
          archivo.hidden=!sinClasificar.length;
          listaArchivo.innerHTML=sinClasificar.map(function(d){
            return "<div><b>"+esc(d.fecha||"Fecha no registrada")+"</b> · "+(Array.isArray(d.vtas)?d.vtas.map(function(v){return esc(fmt(Number(v&&typeof v==="object"?v.ms:v)));}).join(" · "):"Sin vueltas")+"</div>";
          }).join("");
        } catch(err){archivo.hidden=false;listaArchivo.textContent="No se pudo leer el historial anterior: "+err.message;console.error(err);}
      }
      var monitorActual=(_s.cfg.getRoot().sala||{}).monitor;
      if(monitorActual&&monitorActual.estado!=="ACTIVO"&&monitorActual.fin)this.finalizarTandaLocal("monitor:"+monitorActual.id,monitorActual.fin);
      var infoR = this.actualizarRango(), todas = [];
      if(_s.cfg.onStatsChange)_s.cfg.onStatsChange(infoR);
      _s.hist.forEach(function(d){ todas = todas.concat(vueltasValidasDia(d)); });
      var mej = todas.length ? Math.min.apply(null, todas) : 0, med = todas.length ? (todas.reduce(function(a, b){ return a + b; }, 0) / todas.length) : 0;
      stM.textContent = fmt(mej);
      document.getElementById("stReg").textContent = med > 0 ? Math.max(50, Math.min(100, Math.round((mej / med) * 100))) + "%" : "--%";
      document.getElementById("stVtas").textContent = infoR.tot;
      document.getElementById("stRango").textContent = infoR.rng;

      var root = _s.cfg.getRoot(), categoriaActual=mxCategoriaParticipante(_s.motos[_s.idx]), cInfo = calcularCampeonato(root.campeonato || {},categoriaActual);
      document.getElementById("boxCampDia").innerHTML = cInfo.tabla.length
        ? (mxCabeceraTv(_s.cfg.circNom, "CAMPEONATO DEL DÍA") + "<div style='font-size:10px;color:#0dcaf0;margin-bottom:4px'>Mangas puntuadas: <b>" + cInfo.nMangas + "</b></div>" +
          cInfo.tabla.map(function(x, i){ return "<div class='fila'><span><b>" + (i + 1) + "º " + mxPlacaTv(x.dorsal, (root.garaje || {})[x.id]) + " " + esc(x.nombre) + "</b> (" + x.mangas + "m)</span><b style='color:#ffc107'>" + x.pts + " pts</b></div>"; }).join("") +
          Object.keys(root.campeonato || {}).sort().reverse().map(function(id) {
            var manga = root.campeonato[id];
            if (!manga || !Array.isArray(manga.res)) return "";
            var resultados=manga.res.filter(function(r){return mxCategoriaParticipante(r)===categoriaActual;});
            if(!resultados.length)return "";
            return "<details><summary>Manga " + esc(new Date(Number(manga.ts) || 0).toLocaleString("es-ES")) + "</summary>" + resultados.map(function(r) {
              var pasos=(Array.isArray(manga.pasos)?manga.pasos:[]).filter(function(paso){return paso && paso.pilotoId===r.id;});
              return "<div class='fila'><span>#" + esc(r.dorsal || "--") + " " + esc(r.nombre) + "</span><span>" + Number(r.puntos || 0) + " pts" + (Number(r.puntosHoleshot) ? " (⚡ +1 Holeshot)" : "") + "</span></div>" +
                (pasos.length ? "<details><summary>Pasos detectados ("+pasos.length+")</summary>" + pasos.map(function(paso){
                  return "<div class='fila'><span>"+esc(new Date(Number(paso.ts)||0).toLocaleTimeString("es-ES"))+" · "+esc(paso.estado||"NO_CONTADA")+
                    (paso.lapMs?" · "+fmt(paso.lapMs):"")+(paso.motivo?" · "+esc(paso.motivo):"")+"</span></div>";
                }).join("") + "</details>" : "");
            }).join("") + "</details>";
          }).join(""))
        : "Aún no hay resultados finales de mangas válidas hoy.";

      var pAll = root.pilotos || {}, sRiv = document.getElementById("selRivalDuelo");
      var seccionDuelo = sRiv.closest(".tiempos-section");
      if (seccionDuelo) seccionDuelo.style.display = !_s.cfg.getComparativa && root.sala && root.sala.monitor && root.sala.monitor.modo === "ENTRENAMIENTO" ? "none" : "";
      var rivs = Object.keys(pAll).filter(function(k){ return k !== _s.cfg.uid && pAll[k] && pAll[k].nombre; });
      var prevR = sRiv.value;
      sRiv.innerHTML = rivs.length ? rivs.map(function(k){ return '<option value="' + esc(k) + '">' + esc(pAll[k].nombre) + ' (#' + esc(pAll[k].dorsal || '--') + ')</option>'; }).join("") : '<option value="">Sin rivales en sala hoy</option>';
      if (prevR && rivs.indexOf(prevR) >= 0) sRiv.value = prevR;
      this.pintarDuelo();

      var listaHist = document.getElementById("listaDiasHist");
      var htmlHist = _s.hist.slice().reverse().map(function(d, ix) { return renderHistorialDia(d, _s.hist.length - 1 - ix); }).join("") || '<div style="color:#777;font-size:12px">Aun no tienes dias rodados guardados.</div>';
      if (listaHist._mxHistRender !== htmlHist) {
        var abiertos = Array.prototype.map.call(listaHist.querySelectorAll("details[open]"), function(el){ return el.getAttribute("data-hist"); });
        listaHist.innerHTML = htmlHist; listaHist._mxHistRender = htmlHist;
        Array.prototype.forEach.call(listaHist.querySelectorAll("details[data-hist]"), function(el){ if (abiertos.indexOf(el.getAttribute("data-hist")) >= 0) el.open = true; });
        Array.prototype.forEach.call(listaHist.querySelectorAll(".ble-hist-trazado"),function(canvas){
          var dia=_s.hist[Number(canvas.dataset.dia)], id=canvas.dataset.id;
          var tanda=dia && (dia.tandas||[]).find(function(t){return t.id===id;});
          if(tanda && tanda.telemetriaBLE && typeof mxTelemetriaBLE!=="undefined")mxTelemetriaBLE.dibujarTrazada(canvas,tanda.telemetriaBLE.trazadaCron||tanda.telemetriaBLE.trazada||[]);
        });
      }
      pintarEvolucionDia();
      var actual=estadoTandaActual(), informe=document.getElementById("informeIngenieroActual");
      if(informe) {
        var diaActual=actual&&_s.hist.filter(function(d){return d.fecha===new Date(Number(actual.inicio)||Date.now()).toLocaleDateString("es-ES");})[0];
        informe.innerHTML=actual&&actual.fin&&lapsValidas(actual.vueltas).length ? '<b>🎙️ Informe de la última tanda</b>'+mxInformeIngeniero(actual.vueltas,actual.setup_snapshot,informeAnterior(actual,diaActual)).map(function(texto){return '<p>'+esc(texto)+'</p>';}).join("")+tarjetaAnalisis(actual.vueltas,'mxGar.escucharAnalisisActual()','mxGar.analizarActual(this)') : "";
        informe.style.display=informe.innerHTML?"":"none";
      }
      this.actualizarCompartirTanda();
    },
    actualizarCompartirTanda: function() {
      var estado=estadoTandaActual(), boton=document.getElementById("compartirTandaActual");
      if(boton) boton.style.display=estado && !estado.vueltaActiva && (estado.fin || (estado.vueltas || []).some(function(v){var n=typeof v==="object" && v ? (!v.manual && !v.invalidada ? Number(v.ms) : NaN) : Number(v);return Number.isFinite(n) && n>0;})) ? "" : "none";
      var cronica=document.getElementById("copiarCronicaActual");
      if(cronica)cronica.style.display=_s.cfg.cronicaDisponible&&_s.cfg.cronicaDisponible()?"":"none";
      var lista=document.getElementById("listaDiasHist");
      if(lista && lista.querySelectorAll) Array.prototype.forEach.call(lista.querySelectorAll(".compartir-tanda-hist"),function(b){b.disabled=!!(estado && estado.vueltaActiva);});
      var modal=document.getElementById("mxFichaShare");
      if(modal && modal.style.display==="flex" && modal.mxPermitir && modal.mxPreparada) {
        var enviar=modal.querySelector(".setup-share-button"), aviso=modal.querySelector(".setup-share-status"), bloqueado=!modal.mxPermitir();
        enviar.disabled=bloqueado;
        if(bloqueado) aviso.textContent="Espera a que se detenga la vuelta actual.";
        else if(aviso.textContent==="Espera a que se detenga la vuelta actual.") aviso.textContent=modal.mxAvisoLista || "";
      }
    },
    pintarEvolucionDia: pintarEvolucionDia,
    analizarActual: function(boton) {
      var t=estadoTandaActual();
      if(!t||!t.fin){alert("No hay una tanda finalizada disponible.");return;}
      boton.parentNode.querySelector(".analisis-texto").textContent=analizarTanda(t.vueltas);
    },
    analizarHistorial: function(boton,ix,n) {
      var d=_s.hist[ix],t=d&&agruparVueltasDia(d)[n];
      if(!t){alert("La tanda ya no está disponible.");return;}
      boton.parentNode.querySelector(".analisis-texto").textContent=analizarTanda(marcarIncidentesHistorial(d.vtas.slice(t.desde,t.hasta),t));
    },
    escucharAnalisisActual: function() {
      var t=estadoTandaActual();
      if(!t||!t.fin){alert("No hay una tanda finalizada disponible.");return;}
      if(_s.cfg.onSpeak)_s.cfg.onSpeak(analizarTanda(t.vueltas),3);
    },
    escucharAnalisisHistorial: function(ix,n) {
      var d=_s.hist[ix],t=d&&agruparVueltasDia(d)[n];
      if(!t){alert("La tanda ya no está disponible.");return;}
      if(_s.cfg.onSpeak)_s.cfg.onSpeak(analizarTanda(marcarIncidentesHistorial(d.vtas.slice(t.desde,t.hasta),t)),3);
    },
    copiarCronica: function() {
      if(!_s.cfg.copiarCronica){alert("Crónica no disponible en esta vista.");return;}
      _s.cfg.copiarCronica();
    },
    compartirTandaHistorial: function(ix,grupo) {
      var estado=estadoTandaActual(); if(estado && estado.vueltaActiva){alert("Espera a que se detenga la vuelta actual.");return;}
      var dia=_s.hist[ix], tanda=dia && agruparVueltasDia(dia)[grupo];
      if(!tanda){alert("La tanda ya no está disponible.");return;}
      var datos=datosTanda(tanda,dia.vtas.slice(tanda.desde,tanda.hasta),dia.fecha,dia);
      mxCompartirPoster(function(){return mxGenerarTandaCanvas(datos);},"tanda-mx.png","la tanda",function(){var e=estadoTandaActual();return !e || !e.vueltaActiva;});
    },
    compartirTandaActual: function() {
      var t=estadoTandaActual();
      if(!t || t.vueltaActiva){alert("Espera a que se detenga la vuelta actual.");return;}
      var hoy=new Date().toLocaleDateString("es-ES"),diaHoy=_s.hist.filter(function(d){return d.fecha===hoy;})[0]||{vtas:[],tandas:[]};
      var datos=datosTanda(t,t.vueltas,t.fecha,diaHoy);
      if(!datos.metros && _s.cfg.getCircMeta){var meta=_s.cfg.getCircMeta();if(meta && meta.metrosConocidos)datos.metros=meta.metros;}
      mxCompartirPoster(function(){return mxGenerarTandaCanvas(datos);},"tanda-mx.png","la tanda",function(){var e=estadoTandaActual();return !e || !e.vueltaActiva;});
    },
    pintarDuelo: function() {
      var root = _s.cfg.getRoot(), pAll = root.pilotos || {}, gAll = root.garaje || {};
      var rk = document.getElementById("selRivalDuelo").value, bx = document.getElementById("boxDuelo");
      var cmp=_s.cfg.getComparativa&&_s.cfg.getComparativa();
      var tabla="";
      if(cmp){
        var lider=cmp.filas[1]||{};
        tabla="<b>Comparativa frente a rivales de sala</b><div>"+esc(cmp.criterio)+"</div><div style='overflow-x:auto'><table style='width:100%;border-collapse:collapse;font-size:12px'><thead><tr><th>Piloto</th><th>Pos. / dorsal</th><th>Mejor</th><th>Dif. líder</th><th>Media</th><th>Dif. ritmo líder</th><th>Regularidad</th><th>Vueltas válidas</th><th>Récord</th></tr></thead><tbody>"+
          cmp.filas.map(function(r){return "<tr><td>"+esc(r.rol+": "+r.nombre)+"</td><td>"+esc(r.posicion?r.posicion+"º / #"+r.dorsal:"—")+"</td><td>"+(r.mejor!=null?mxTiempoPoster(r.mejor):"—")+"</td><td>"+mxDiferenciaPoster(r.mejor,lider.mejor)+"</td><td>"+(r.media!=null?mxTiempoPoster(r.media):"—")+"</td><td>"+mxDiferenciaPoster(r.media,lider.media)+"</td><td>"+(r.regularidad!=null?r.regularidad.toFixed(1)+" %":"—")+"</td><td>"+(r.vueltas!=null?r.vueltas:"—")+"</td><td>"+(r.record!=null?"V"+r.record:"—")+"</td></tr>";}).join("")+
          "</tbody></table></div><p>"+esc(cmp.resumen)+"</p>";
      }
      if (!rk || !pAll[rk]) { bx.innerHTML=tabla || "Entra en Sala Pista con amigos para comparar tiempos y setups."; return; }
      var rv = pAll[rk], gR = gAll[rk] || {}, yo = pAll[_s.cfg.uid] || {}, difHtml = "";
      function detallesMoto(moto) {
        var ficha = moto && moto.setup && moto.setup.ficha || {};
        var campos = ["pesoMoto","alturaLean","grosorLean","chasisAftermarket","tijasAftermarket","basculanteAftermarket","frenoAftermarket","pesoFlywheel","notasPiezas"];
        return MX_FICHA_GRUPOS.reduce(function(lista, grupo) {
          grupo.campos.forEach(function(c) {
            var valor = ficha[c.key];
            if (campos.indexOf(c.key) >= 0 && valor && valor !== "Sin especificar") lista.push(esc(c.label) + ": " + esc(valor));
          });
          return lista;
        }, []).join(" · ");
      }
      var detallesPropios = detallesMoto(_s.motos[_s.idx]), detallesRival = detallesMoto(gR);
      if (yo.mejorMs && rv.mejorMs) {
        var df = yo.mejorMs - rv.mejorMs;
        difHtml = df <= 0 ? "<span class='tv-rp'> (" + formatearDiferenciaMS(df) + " por delante)</span>" : "<span style='color:#ff4d5e'> (" + formatearDiferenciaMS(df) + " detras)</span>";
      }
      bx.innerHTML = tabla + "<div style='background:#101218;padding:9px;border-radius:8px;margin-top:6px'><b>" + esc(_s.cfg.getNom()) + ":</b> " + fmt(yo.mejorMs) + " vs <b>" + esc(rv.nombre) + ":</b> " + fmt(rv.mejorMs) + difHtml +
        "<br><span style='color:#0dcaf0;font-size:11px'>Moto rival (" + esc(gR.disc || "MX") + "): " + esc(gR.modelo || "Losi Promoto-MX") + "<br>Setup: " + esc(gR.setupTxt || "Serie") +
        (detallesPropios ? "<br>Tu moto: " + detallesPropios : "") + (detallesRival ? "<br>Piezas rival: " + detallesRival : "") + "</span></div>";
    },
    podioPng: function() {
      descargarPodioPngCore("cnvPng", _s.cfg.circNom, _s.cfg.circId, (_s.cfg.getRoot().campeonato || {}),mxCategoriaParticipante(_s.motos[_s.idx]));
    },
    podioManga: function() {
      mostrarPodiosManga(_s.cfg.getRoot(), _s.cfg.circNom, "podioMangaTiempos",mxCategoriaParticipante(_s.motos[_s.idx]));
    },
    abrirBackup: function(modo) {
      document.getElementById("modalBackup").style.display = "flex";
      document.getElementById("msgBackup").textContent = "";
      var ta = document.getElementById("txtBackupJson");
      if (modo === "EXPORT") {
        var categorias={};
        document.getElementById("subBackup").textContent = "Copia este texto o descarga el archivo .JSON:";
        var exportar=function(){
          var tareas=[];
          if(!_s.cfg.demo)["MX","SM","PISTA_1_5","RALLY","TT_1_8","TT_1_10","TOURING_1_10","CRAWLER_1_10","GT_1_8","DRIFT_1_10","SIN_CLASIFICAR"].forEach(function(disc){
            var texto=localStorage.getItem(mxGar.claveHistorial(disc));
            if(!texto)return;
            var historial=JSON.parse(texto);
            categorias[disc]=historial;
            if(mxGar.hidratarTelemetriaHistorial)tareas.push(mxGar.hidratarTelemetriaHistorial(historial,disc));
          });
          if(mxGar.hidratarTelemetriaHistorial)tareas.push(mxGar.hidratarTelemetriaHistorial(_s.hist,(_s.motos[_s.idx]||{}).disc));
          return Promise.all(tareas).then(function(){
            ta.value=JSON.stringify({v:2,uid:_s.cfg.uid,nombre:_s.cfg.getNom(),fecha:new Date().toISOString(),motosGar:_s.motos,histDias:_s.hist,histCategorias:categorias});
          });
        };
        var ready=mxGar.esperarHistorialTelemetria?mxGar.esperarHistorialTelemetria():Promise.resolve();
        ready.then(exportar).catch(function(err){
          console.error("No se pudo preparar la copia completa del historial:",err);
          document.getElementById("msgBackup").style.color="#ff4d5e";
          document.getElementById("msgBackup").textContent="No se pudo preparar la copia completa: "+err.message;
        });
      } else { ta.value = ""; document.getElementById("subBackup").textContent = "Pega aqui el texto JSON de tu backup y pulsa RESTAURAR:"; }
    },
    copiarBackup: function() {
      var ta = document.getElementById("txtBackupJson"); if (!ta.value.trim()) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ta.value).then(function(){ document.getElementById("msgBackup").style.color = "#20c997"; document.getElementById("msgBackup").textContent = "✓ Copiado al portapapeles"; }).catch(function(){ ta.select(); document.execCommand("copy"); });
      } else { ta.select(); document.execCommand("copy"); }
    },
    descargarBackup: function() {
      var txt = document.getElementById("txtBackupJson").value.trim(); if (!txt) return;
      var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = "Backup_MX_" + _s.cfg.uid + ".json"; a.click();
    },
    restaurarBackup: function() {
      var txt = document.getElementById("txtBackupJson").value.trim(), msg = document.getElementById("msgBackup");
      if (!txt) { msg.style.color = "#ff4d5e"; msg.textContent = "Pega el JSON primero"; return; }
      if(_s.cfg.puedeCambiarCategoria && !_s.cfg.puedeCambiarCategoria()){msg.style.color="#ff4d5e";msg.textContent="Detén la sesión antes de restaurar una copia.";return;}
      try {
        var obj = JSON.parse(txt);
        if (!Array.isArray(obj.motosGar) && !Array.isArray(obj.histDias)) throw new Error("Formato invalido");
        var categorias=obj.histCategorias && typeof obj.histCategorias==="object" ? obj.histCategorias : mxGar.separarHistorialCategorias(obj.histDias||[]);
        Object.keys(categorias).forEach(function(disc){
          if((disc!=="SIN_CLASIFICAR"&&!mxCategoriaMeta(disc)) || !Array.isArray(categorias[disc]))throw new Error("Historial de categoría no válido: "+disc);
        });
        if(!confirm("La copia sustituirá el garaje y los historiales incluidos en este dispositivo. ¿Continuar?"))return;
        var motosPrevias=_s.motos, idxPrevio=_s.idx, histPrevio=_s.hist, claves={};
        function guardarClave(clave,valor){
          if(!Object.prototype.hasOwnProperty.call(claves,clave))claves[clave]=localStorage.getItem(clave);
          localStorage.setItem(clave,valor);
        }
        function restaurarPrevio(err) {
          _s.motos=motosPrevias;_s.idx=idxPrevio;_s.hist=histPrevio;
          Object.keys(claves).forEach(function(clave){
            try {if(claves[clave]===null)localStorage.removeItem(clave);else localStorage.setItem(clave,claves[clave]);}
            catch(errorRestauracion){console.error("No se pudo restaurar la clave local "+clave,errorRestauracion);}
          });
          console.error("No se pudo restaurar la copia:",err);
          msg.style.color="#ff4d5e";msg.textContent="No se pudo restaurar la copia: "+err.message;
        }
        var guardarHistoriales=Promise.resolve();
        try {
          if (Array.isArray(obj.motosGar) && obj.motosGar.length) {
            _s.motos=obj.motosGar.map(migrarReglajesLosi);_s.idx=0;
            _s.motos.forEach(function(m){if(!m.mxVehiculoId)m.mxVehiculoId="v_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,12);});
            guardarClave("mxp_gar_"+_s.cfg.uid,JSON.stringify(_s.motos));
          }
          if(_s.cfg.demo){if(Array.isArray(obj.histDias)){_s.hist=obj.histDias;guardarClave(mxGar.claveHistorial(),JSON.stringify(_s.hist));}}
          else {
            Object.keys(categorias).forEach(function(disc){
              var clave=mxGar.claveHistorial(disc==="SIN_CLASIFICAR"?disc:mxCategoriaDisc(disc)), historial=categorias[disc];
              if(!Object.prototype.hasOwnProperty.call(claves,clave))claves[clave]=localStorage.getItem(clave);
              guardarHistoriales=guardarHistoriales.then(function(){
                return mxGar.guardarTelemetriasHistorial ? mxGar.guardarTelemetriasHistorial(historial,disc) : Promise.resolve();
              }).then(function(){
                if(mxGar.guardarHistorialLocal)mxGar.guardarHistorialLocal(historial,clave);
                else localStorage.setItem(clave,JSON.stringify(historial));
              });
            });
            guardarClave("mxp_categoria_"+_s.cfg.uid,mxCategoriaId((_s.motos[_s.idx]||{}).disc||"MX"));
          }
        } catch(errorAlGuardar) {
          restaurarPrevio(errorAlGuardar);return;
        }
        var self=this;
        guardarHistoriales.then(function(){
          if(!_s.cfg.demo)_s.hist=JSON.parse(localStorage.getItem(mxGar.claveHistorial())||"[]");
          if(!_s.cfg.demo && mxGar.hidratarTelemetriaHistorial)
            return mxGar.hidratarTelemetriaHistorial(_s.hist,(_s.motos[_s.idx]||{}).disc);
        }).then(function(){
          if(typeof modoRally!=="undefined")modoRally=(_s.motos[_s.idx]||{}).disc==="RALLY";
          if(typeof modoPistaDemo!=="undefined")modoPistaDemo=(_s.motos[_s.idx]||{}).disc==="PISTA_1_5";
          self.subirNube();
          if(!_s.cfg.demo)self.cargarCategoriasNube();
          self.pintarGaraje();self.pintarTiempos();
          msg.style.color="#20c997";msg.textContent="✅ Copia restaurada en este dispositivo; revisa el estado de sincronización.";
        }).catch(restaurarPrevio);
      } catch (e) { console.error("No se pudo restaurar la copia:",e);msg.style.color = "#ff4d5e"; msg.textContent = "No se pudo restaurar la copia: " + e.message; }
    }
  });
})();