var _monitorFinPendiente = false, _monitorFinReintento = 0, _monitorUltimasVoces = {}, _monitorSesionVoz = "", _monitorFinVoz = "";
var _monitorTablaSig = "", _monitorHistSig = "", _monitorInicioPendiente = false, _monitorInicioReintento = 0;
var _monitorAvisoMax = "";
var _relojAnclaDir = null, _relojFrameDir = 0;
var _pasoArchivoDir = "";
var _historialAutoFirma = "", _historialAutoReintento = 0, _estadoGuardadoAutoId = "";
var _esperaCierreReintentoDir = 0;

function guardarResultadosAutomaticosDir() {
  var sala = rootCache.sala || {}, m = sala.monitor;
  if (!m || m.estado !== "FINALIZADO" || m.descartado) return;
  if (_estadoGuardadoAutoId !== m.id) {
    _estadoGuardadoAutoId = m.id;
    var mensaje = document.getElementById("estadoGuardadoAutoDir");
    if (mensaje) mensaje.textContent = m.modo === "ENTRENAMIENTO" ?
      "Entrenamiento sin puntos de campeonato; copia local automática." : "⏳ Guardado automático en curso.";
  }
  if (typeof mxMonitor.guardarClasificacionAutomatica === "function") {
    mxMonitor.guardarClasificacionAutomatica(FB, m, function(err) {
      errorMonitorDir(err);
      var estado = document.getElementById("estadoGuardadoAutoDir");
      if (estado) estado.textContent = "❌ No se pudo guardar la clasificación; reintentando: " + err.message;
    }, function(res) {
      var estado = document.getElementById("estadoGuardadoAutoDir");
      if (estado) estado.textContent = !res || res.vacia ? "Sin participantes que guardar." : res.provisional ?
        "⏳ Clasificación provisional guardada; resuelve pasos y Holeshot antes de puntuar." : "✅ Clasificación guardada en el campeonato.";
    });
  }
  var firma = JSON.stringify(m);
  if (firma === _historialAutoFirma || Date.now() < _historialAutoReintento) return;
  try {
    var h = historialMonitor().filter(function(x) { return x.id !== m.id; });
    h.push(JSON.parse(firma));
    localStorage.setItem("mxp_historial_direccion", JSON.stringify(h));
    _historialAutoFirma = firma;
    pintarHistorialMonitor();
  } catch (err) {
    _historialAutoReintento = Date.now() + 5000;
    errorMonitorDir(new Error("No se pudo guardar automáticamente el historial local: " + err.message));
  }
}

function ahoraMonotonoDir() {
  if (!_relojAnclaDir || _relojAnclaDir.offset !== _offSrv) {
    _relojAnclaDir = { epoch:Date.now()+_offSrv, mono:performance.now(), offset:_offSrv };
  }
  return _relojAnclaDir.epoch + performance.now() - _relojAnclaDir.mono;
}
function actualizarRelojMonitorDir() {
  var s=rootCache.sala || {}, warmup=s.estado==="WARMUP" && Number(s.tsInicio)>0;
  var m=warmup && s.warmupMonitor ? s.warmupMonitor : s.monitor, ah=ahoraMonotonoDir();
  var libre=m && m.modo==="ENTRENAMIENTO", salaReloj=warmup ? Object.assign({}, s, {monitor:m}) : s;
  var inicio=m ? mxMonitor.inicioCrono(m) : 0, fin=m && mxMonitor.limite(m);
  var referencia=m && m.estado==="FINALIZADO" ? Number(m.fin) : (fin ? Math.min(ah,fin) : ah);
  var restante=fin ? fin-referencia : 0;
  var ms=!m || !inicio || ah<inicio ? 0 : (libre || !Number(m.duracionMin) ? Math.max(0,referencia-inicio) : Math.max(0,restante));
  if(warmup) { restante=Number(s.tsInicio)-Math.max(ah,Number(s.salidaAt)||0);ms=Math.max(0,restante); }
  var reloj=document.getElementById("monitorReloj");
  reloj.textContent=formatearMinutosSegundos(ms);
  reloj.style.color=m && (m.estado==="FINALIZADO" || (inicio && Number(m.duracionMin) && restante<=10000 && ah>=inicio)) ? "#ff4d5e" :
    (m && inicio && Number(m.duracionMin) && restante<=60000 && ah>=inicio ? "#ffc107" : "#20c997");
  if(warmup) reloj.style.color=restante<=10000 ? "#ff4d5e" : (restante<=60000 ? "#ffc107" : "#20c997");
  var estado=!m ? "Resultados provisionales" : (m.estado==="FINALIZADO" ? "🏁 FIN DE SESIÓN · resultados provisionales" : (fin && ah>=fin ? "⏳ SESIÓN DETENIDA · sincronizando pasos" : (ah<Number(m.inicio) ? "Esperando caída de valla" : (!inicio ? "Esperando primer paso" : (libre || !Number(m.duracionMin) ? "Tiempo transcurrido" : "Tiempo restante")))));
  if(libre && inicio && Number(m.duracionMin) && ah>=inicio) estado+=" · Restante "+formatearMinutosSegundos(Math.max(0,restante));
  document.getElementById("monitorEstado").textContent=warmup ? (Number(s.salidaAt)>ah ? "Warm-Up pendiente de salida" : "Tiempo restante de Warm-Up") : estado;
  document.querySelectorAll("#tablaCarreraDir .monitor-vuelta").forEach(function(celda) {
    var p=m && (m.participantes || {})[celda.dataset.id];
    var base=p && Number(p.tsUltimoPaso || (!m.esperarPrimerPaso && inicio) || 0);
    var anulada=p && (p.vueltaInvalidada || mxMonitor.caducada(salaReloj,p,ah));
    celda.textContent=anulada ? "00:00.000 · ANULADA / ESPERA META" :
      (m && m.estado==="ACTIVO" && (!fin || ah<fin) && p && p.situacion==="ACTIVO" && !p.detencionTs && base && ah>=base ? formatearMinutosSegundos(ah-base) : "—");
  });
}
function iniciarRelojMonitorDir() {
  var sala=rootCache.sala || {}, activo=sala.estado==="WARMUP" || !!(sala.monitor && sala.monitor.estado==="ACTIVO");
  if (!activo || document.visibilityState!=="visible") {
    if (_relojFrameDir) { cancelAnimationFrame(_relojFrameDir); _relojFrameDir=0; }
    if(document.visibilityState==="visible")actualizarRelojMonitorDir();
    return;
  }
  if (_relojFrameDir) return;
  function fotograma() { actualizarRelojMonitorDir(); _relojFrameDir=requestAnimationFrame(fotograma); }
  _relojFrameDir=requestAnimationFrame(fotograma);
}
document.addEventListener("visibilitychange",function(){
  if(document.visibilityState==="visible")_relojAnclaDir=null;
  if(_dirIniciado)iniciarRelojMonitorDir();
});

function errorMonitorDir(err) {
  console.error("Puesto de mando:", err);
  var el = document.getElementById("monitorError");
  if (el) el.textContent = "❌ " + ((err && err.message) || "Error de sincronización");
}

function finalizarMonitorDir(forzar) {
  var m = (rootCache.sala || {}).monitor;
  if (!m || m.estado !== "ACTIVO" || _monitorFinPendiente || (!forzar && Date.now() < _monitorFinReintento)) return;
  var fin = mxMonitor.limite(m);
  if(m.requiereConfirmacionDireccion && !forzar) {
    if(fin && ahoraSrv()>=fin)document.getElementById("confirmarFinMangaDir").hidden=false;
    return;
  }
  if(m.requiereConfirmacionDireccion && forzar && m.cierreTs) {
    document.getElementById("confirmarFinMangaDir").hidden=false;
    return;
  }
  if (!forzar && (!fin || ahoraSrv() < fin + 60000)) return;
  _monitorFinPendiente = true;
  var recuperar = forzar ? Promise.resolve() : mxRecuperarPasosAntesDeCerrar(FB, m.id, function(){ return rootCache; }, manejarEventoAntena);
  recuperar.then(function() { return forzar ? mxMonitor.solicitarCierreDireccion(FB, m.id) : mxMonitor.finalizar(FB, m.id, false); }).then(function(res) {
    if (res.cambiado) {
      rootCache.sala = res.sala;
      pintarDirUI();
      if(res.sala.monitor.requiereConfirmacionDireccion && res.resultado && res.resultado.cierrePendiente)
        document.getElementById("confirmarFinMangaDir").hidden=false;
      if (res.resultado && res.resultado.cierrePendiente) document.getElementById("monitorError").textContent =
        res.sala.monitor.requiereConfirmacionDireccion ? "⏳ Esperando los últimos pasos y la confirmación de Dirección." : "⏳ Sesión detenida; esperando 60 segundos para sincronizar los pasos.";
    }
  }).catch(function(err) {
    _monitorFinReintento = Date.now() + 5000;
    errorMonitorDir(err);
    if (forzar) alert("No se pudo finalizar la sesión: " + err.message);
  }).finally(function() { _monitorFinPendiente = false; });
}

function esperarCierreMonitorDir() {
  var s = rootCache.sala || {}, m = s.monitor;
  if (!m || m.estado !== "ACTIVO" || _monitorFinPendiente) return;
  _monitorFinPendiente = true;
  mxRecuperarPasosAntesDeCerrar(FB, m.id, function(){return rootCache;}, manejarEventoAntena).then(function() {
    return mxMonitor.esperarCola(FB, m.id);
  }).then(function() {
    var actual = rootCache.sala || {}, monitor = actual.monitor;
    var candidatos = Object.keys(monitor.participantes || {}).filter(function(id) {
      var p = monitor.participantes[id];
      return !(typeof radioEnBoxesVista === "function" && radioEnBoxesVista(Object.assign({id:id}, p)));
    });
    return mxMonitor.esperarCierre(FB, m.id, candidatos);
  }).then(function(res) {
    rootCache.sala = res.sala;
    pintarDirUI();
  }).catch(function(err) { errorMonitorDir(err); alert("No se pudo iniciar la espera: " + err.message); })
    .finally(function() { _monitorFinPendiente = false; });
}
function vigilarEsperaCierreDir() {
  var s = rootCache.sala || {}, m = s.monitor, espera = m && m.esperaFinal;
  if (!m || m.estado !== "ACTIVO" || !espera || _monitorFinPendiente || Date.now() < _esperaCierreReintentoDir) return;
  var pendientes = Object.keys(espera.pilotos || {}).filter(function(id) {
    var p = (m.participantes || {})[id];
    return p && p.situacion === "ACTIVO" && !p.detencionTs && !(s.excluidos || {})[id] &&
      !p.pasoFinalTs &&
      !(typeof radioEnBoxesVista === "function" && radioEnBoxesVista(Object.assign({id:id}, p)));
  });
  document.getElementById("textoFinMangaDir").textContent = pendientes.length ?
    "Esperando el último paso de " + pendientes.length + " piloto(s). Puedes cerrar la espera manualmente." :
    "Todos han terminado. Publicando resultados.";
  document.getElementById("btnEsperarFinDir").hidden = true;
  document.getElementById("btnConfirmarFinDir").textContent = "CERRAR ESPERA Y PUBLICAR";
  document.getElementById("confirmarFinMangaDir").hidden = false;
  if (!pendientes.length) confirmarCierreMonitorDir(true);
}
function confirmarCierreMonitorDir(automatico) {
  var m=(rootCache.sala||{}).monitor;
  if(!m || m.estado!=="ACTIVO" || _monitorFinPendiente)return;
  _monitorFinPendiente=true;
  mxRecuperarPasosAntesDeCerrar(FB,m.id,function(){return rootCache;},manejarEventoAntena)
    .then(function(){return mxMonitor.esperarCola(FB,m.id);})
    .then(function(){return mxMonitor.confirmarCierre(FB,m.id);})
    .then(function(res){
      if(!res.cambiado)throw new Error("No se pudo confirmar el cierre.");
      rootCache.sala=res.sala;
      document.getElementById("confirmarFinMangaDir").hidden=true;
      pintarDirUI();
      guardarResultadosAutomaticosDir();
    }).catch(function(err){_esperaCierreReintentoDir=Date.now()+5000;errorMonitorDir(err);if(!automatico)alert("No se pudo publicar el resultado: "+err.message);})
    .finally(function(){_monitorFinPendiente=false;});
}

function marcarInicioMonitorDir(id) {
  if (_monitorInicioPendiente || Date.now() < _monitorInicioReintento) return;
  _monitorInicioPendiente = true;
  mxMonitor.marcarInicio(FB, id).catch(function(err) {
    _monitorInicioReintento = Date.now() + 5000;
    errorMonitorDir(err);
  }).finally(function() { _monitorInicioPendiente = false; });
}

function vocesMonitorDir(s) {
  var m = s.monitor;
  if (!m || !m.id) return;
  var pilotoIntegrado = document.getElementById("pilotoIntegradoDir");
  pilotoIntegrado = !!(pilotoIntegrado && pilotoIntegrado.getAttribute("src"));
  if (_monitorSesionVoz !== m.id) { _monitorSesionVoz = m.id; _monitorUltimasVoces = {}; _monitorFinVoz = ""; }
  Object.keys(m.participantes || {}).forEach(function(id) {
    var p = m.participantes[id], ts = Number(p.ultimaTs) || 0;
    if (dirPilotoOn && id === uid && p.invalidacionTs && !pilotoIntegrado) {
      var clave = m.id + "_" + p.invalidacionTs;
      if (_monitorAvisoMax !== clave) {
        _monitorAvisoMax = clave;
        if (Math.abs(ahoraSrv() - Number(p.invalidacionTs)) < 12000) mxHablar("Vuelta anulada por tiempo máximo, pasa por meta para reiniciar");
      }
    }
    if (!ts || ts === _monitorUltimasVoces[id]) return;
    _monitorUltimasVoces[id] = ts;
    if (Math.abs(ahoraSrv() - ts) > 10000 || m.estado !== "ACTIVO") return;
    var tiempos = Array.isArray(p.tiempos) ? p.tiempos : [];
    var record = !p.ultimaManual && Number(p.mejorMs) === Number(p.ultimaMs) && tiempos.length > 1;
    var texto = p.nombre + ", " + fmtVoz(p.ultimaMs) +
      (p.ultimaManual ? ", tiempo manual aproximado" : (record ? ", mejor vuelta personal de la sesión" : ""));
    if (m.modo !== "ENTRENAMIENTO") {
      var orden = mxMonitor.lista(rootCache.pilotos, s), posicion = orden.findIndex(function(x){ return x.id === id; });
      if (posicion >= 0) {
        texto += ", posición " + (posicion + 1);
        var referencia = posicion ? orden[posicion - 1] : orden[1];
        if (referencia) {
          var vueltasDiferencia = Number(orden[posicion].vueltasClasificacion) - Number(referencia.vueltasClasificacion);
          var diferencia;
          if (m.modo === "REY" || m.modo === "SUPERPOLE") {
            if (p.mejorMs && referencia.mejorMs) diferencia = Math.abs(Number(p.mejorMs) + Number(p.sancionMs || 0) - Number(referencia.mejorMs) - Number(referencia.sancionMs || 0));
          } else if (vueltasDiferencia === 0 && p.tsClasificacion && referencia.tsClasificacion) {
            diferencia = Math.abs(Number(p.tsClasificacion) + Number(p.sancionMs || 0) - Number(referencia.tsClasificacion) - Number(referencia.sancionMs || 0));
          } else if (vueltasDiferencia) texto += ", " + Math.abs(vueltasDiferencia) + " vuelta" + (Math.abs(vueltasDiferencia) === 1 ? "" : "s") + (posicion ? " detrás de " : " de ventaja sobre ") + referencia.nombre;
          if (diferencia > 0) texto += (posicion ? ", a " : ", ventaja de ") + fmtVoz(diferencia) + (posicion ? " de " : " sobre ") + referencia.nombre;
        }
      }
    }
    if (m.modo !== "ENTRENAMIENTO") hablarYAntenas(texto, record, true, record, "VUELTA", id);
    else if (dirPilotoOn && id === uid && !pilotoIntegrado) mxHablar(texto);
    if (dirPilotoOn && id === uid && _ultLapSinc !== ts && !p.ultimaManual && !pilotoIntegrado) {
      _ultLapSinc = ts; _ultVtasSinc = Number(p.vueltas); _bombaExplotada = false;
      mxGar.procesarMiVuelta(p.ultimaMs, p.mejorMs, ordenarPilotos(rootCache.pilotos, s), "lblDeltaVivoP", "deltaBol");
    }
  });
  if (m.estado === "FINALIZADO" && _monitorFinVoz !== m.id) {
    _monitorFinVoz = m.id;
    if (Math.abs(ahoraSrv() - Number(s.banderaTs || 0)) < 10000) mxHablar("Fin de sesión, bandera a cuadros");
  }
}

function coloresMonitor(g, modo) {
  var colores = Array.isArray(g.colores) && (modo === "GAR" || modo === "CAR" || modo === "HIBRIDO" || modo === "TODO") ? g.colores.slice() : [];
  var campos = modo === "WARMUP" ? ["firmasWarmup"] : (modo === "HIBRIDO" || modo === "TODO" ? ["firmasWarmup", "firmasVivo"] : []);
  campos.forEach(function(campo) {
    Object.keys(g[campo] || {}).forEach(function(a) {
      var firmas = g[campo][a];
      if (Array.isArray(firmas)) firmas.forEach(function(f) { if (f && Array.isArray(f.colores)) colores = colores.concat(f.colores); });
    });
  });
  return colores.slice(0, 3).map(function(c) {
    var hex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.hex || "") || /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(c.hex || "") ? c.hex : "#fff";
    return '<span class="mx-sw" title="' + esc(c.nom || "Color asignado") + '" style="background:' + hex + '"></span>';
  }).join("") || '<span style="color:#aaa">Sin firma</span>';
}

function diferenciaMonitor(p, ref, m) {
  if (!ref || p.id === ref.id) return "—";
  if (m.modo === "REY" || m.modo === "SUPERPOLE") {
    if (!p.mejorMs || !ref.mejorMs) return "—";
    var diferenciaMejor = Math.max(0, Number(p.mejorMs) + Number(p.sancionMs || 0) - Number(ref.mejorMs) - Number(ref.sancionMs || 0));
    return formatearDiferenciaMS(diferenciaMejor);
  }
  var diferencia = Number(ref.vueltasClasificacion || 0) - Number(p.vueltasClasificacion || 0);
  if (diferencia > 0) return "+" + diferencia + " v";
  var tp = Number(p.tsClasificacion || p.tsUltimoPaso), tr = Number(ref.tsClasificacion || ref.tsUltimoPaso);
  if (!tp || !tr) return "—";
  var diferenciaTiempo = Math.max(0, tp + Number(p.sancionMs || 0) - tr - Number(ref.sancionMs || 0));
  return formatearDiferenciaMS(diferenciaTiempo);
}

function pintarMonitorDir() {
  var s = rootCache.sala || {};
  if (s.estado === "WARMUP" && s.warmupMonitor) s = Object.assign({}, s, {monitor:s.warmupMonitor});
  var m = s.monitor, libre = m && m.modo === "ENTRENAMIENTO";
  var disponibles = rootCache.pilotos || {};
  var listaConexion = Object.keys(disponibles).filter(function(id) { return disponibles[id] && disponibles[id].nombre; }).map(function(id) {
    var p = disponibles[id], excluido = !!(s.excluidos && s.excluidos[id]), conectado = !!esPilotoActivo(p);
    return '<div class="fila"><span>#' + esc(p.dorsal || "--") + ' ' + esc(p.nombre) + ' · ' + (conectado ? '🟢 Online' : '🟡 Sin señal / 2º plano') + '<br>' + coloresMonitor((rootCache.garaje || {})[id] || {}, "TODO") + '</span><button data-id="' + esc(id) + '" data-excluido="' + (excluido ? "1" : "0") + '" onclick="cambiarPilotoLista(this)">' + (excluido ? "AÑADIR" : "QUITAR") + '</button></div>';
  }).join("");
  var rodandoSolo=Object.keys(rootCache.solo_pilotos||{}).filter(function(id){
    var p=rootCache.solo_pilotos[id];return p&&p.activo&&Math.abs(ahoraSrv()-Number(p.ts||0))<15000;
  }).map(function(id){
    var p=rootCache.solo_pilotos[id];return '<div class="fila" style="color:#ffc107"><span>🟠 '+esc(p.nombre||"Piloto")+' · Rodando en Modo Solo</span><span>SOLO</span></div>';
  }).join("");
  var listaEl = document.getElementById("listaPilotosConexion");
  listaConexion+=rodandoSolo;
  if (listaEl.innerHTML !== listaConexion) listaEl.innerHTML = listaConexion || "No hay pilotos registrados en este circuito. Abre Sala Pista en el mismo circuito para inscribirte.";
  var pilotos = ordenarPilotos(rootCache.pilotos, s), activos = pilotos.filter(function(p){ return p.activo; }).length;
  if (!m) {
    var presentes = {};
    pilotos.forEach(function(p){ presentes[p.id] = true; });
    Object.keys(rootCache.pilotos || {}).forEach(function(id) {
      var p = rootCache.pilotos[id];
      if (!presentes[id] && !(s.excluidos && s.excluidos[id]) && p && p.nombre) pilotos.push(Object.assign({}, p, { id:id, activo:false }));
    });
  }
  var modo = document.getElementById("monitorModo"), warmup = s.estado === "WARMUP" && Number(s.tsInicio) > 0;
  var titulo = { NORMAL:"CARRERA NORMAL", BOMBA:"BOMBA RELOJ", ELIM:"ELIMINACIÓN", REY:"REY DE LA PISTA", SUPERPOLE:"SUPERPOLE", RULETA:"RULETA LOCA MX", ENTRENAMIENTO:"ENTRENAMIENTO LIBRE" };
  modo.textContent = warmup ? "WARM-UP" : (m ? (titulo[m.modo] || m.modo) : "ESPERANDO MANGA");
  if(!m || m.estado!=="ACTIVO" || !m.requiereConfirmacionDireccion)
    document.getElementById("confirmarFinMangaDir").hidden=true;
  if (!m || !m.esperaFinal) {
    document.getElementById("btnEsperarFinDir").hidden = false;
    document.getElementById("btnConfirmarFinDir").textContent = "SÍ · PUBLICAR";
    document.getElementById("textoFinMangaDir").textContent = "Los pilotos que siguen en pista pueden completar su última vuelta.";
  }
  var hs = !warmup && m && m.holeshot;
  document.getElementById("monitorHoleshot").textContent = hs ? "⚡ HOLESHOT: #" + hs.dorsal + " " + hs.nombre + (hs.provisional ? " · PROVISIONAL" : "") :
    (warmup ? "⚡ HOLESHOT: después de la salida" : !m ? "⚡ HOLESHOT: esperando manga" : m.modo==="ENTRENAMIENTO" ? "⚡ HOLESHOT: no se disputa en entrenamiento" : "⚡ HOLESHOT: pendiente");
  var hsManual = document.getElementById("holeshotManual"), hsSel = document.getElementById("selHoleshot");
  hsManual.style.display = m && (m.holeshotPendienteManual || (hs && hs.provisional)) ? "block" : "none";
  if (hsManual.style.display === "block" && document.activeElement !== hsSel) {
    var valorHs = hsSel.value;
    hsSel.innerHTML = '<option value="">Selecciona piloto</option>' + Object.keys(m.participantes || {}).filter(function(id){ return !(s.excluidos && s.excluidos[id]); }).map(function(id){ var p = m.participantes[id]; return '<option value="' + esc(id) + '">#' + esc(p.dorsal) + ' ' + esc(p.nombre) + '</option>'; }).join("");
    hsSel.value = valorHs || (hs && hs.id) || "";
  }
  var pendientes = mxMonitor.pendientes(m), monitorPendiente=m, archivoPendiente="";
  if(!pendientes.length) {
    Object.keys(s.monitorHistorial||{}).some(function(id){
      var listaArchivo=mxMonitor.pendientes(s.monitorHistorial[id]);
      if(!listaArchivo.length)return false;
      pendientes=listaArchivo;monitorPendiente=s.monitorHistorial[id];archivoPendiente=id;return true;
    });
  }
  _pasoArchivoDir=archivoPendiente;
  var panelPasos = document.getElementById("pasosPendientesDir");
  panelPasos.style.display = pendientes.length ? "block" : "none";
  if (pendientes.length) {
    var paso = pendientes[0], selector = document.getElementById("selPasoPendiente");
    document.getElementById("pasoPendienteInfo").textContent = pendientes.length + " paso(s) pendientes" + (archivoPendiente ? " · manga archivada " + archivoPendiente : (monitorPendiente.estado === "FINALIZADO" ? " · revisión tras el cierre" : "")) + " · " + paso.antId + " · " + new Date(Number(paso.ts)).toLocaleTimeString("es-ES") + (paso.pilotoId ? " · identificado" : " · anónimo");
    if (document.activeElement !== selector) {
      var anterior = selector.value;
      selector.innerHTML = '<option value="">Selecciona piloto</option>' + Object.keys(monitorPendiente.participantes || {}).filter(function(id){ return (archivoPendiente || !(s.excluidos && s.excluidos[id])) && (!paso.pilotoId || paso.pilotoId === id); }).map(function(id){ var p = monitorPendiente.participantes[id]; return '<option value="' + esc(id) + '">#' + esc(p.dorsal) + ' ' + esc(p.nombre) + '</option>'; }).join("");
      selector.value = paso.pilotoId || anterior;
    }
  }
  document.getElementById("resumenCarreraDir").textContent = pilotos.length + " pilotos · " + activos + " con señal";
  document.getElementById("cabeceraTvDir").innerHTML = mxCabeceraTv(circNom, m ? (titulo[m.modo] || m.modo) : "ESPERANDO MANGA");
  document.getElementById("monitorCabecera").innerHTML = '<tr><th>POS</th><th>PILOTO / DORSAL</th><th>VUELTAS</th><th>ÚLTIMA</th><th>MEJOR</th><th>GAP</th><th>ESTADO</th><th>EN CURSO</th>' + (libre ? "" : '<th>INT.</th>') + '<th>MEDIA</th><th>CONTROLES</th></tr>';
  var gar = rootCache.garaje || {};
  var gruposMonitor={};
  pilotos.forEach(function(p){
    var disc=mxCategoriaParticipante(p,gar[p.id]);
    (gruposMonitor[disc] || (gruposMonitor[disc]=[])).push(p);
  });
  pilotos=Object.keys(gruposMonitor).sort().reduce(function(total,disc){return total.concat(gruposMonitor[disc]);},[]);
  var html = pilotos.map(function(p, ix) {
    var disc=mxCategoriaParticipante(p,gar[p.id]), grupo=gruposMonitor[disc], posicion=grupo.indexOf(p);
    var best=grupo.reduce(function(b,x){return x.mejorMs>0 && (!b || x.mejorMs<b)?x.mejorMs:b;},0);
    var tiempos = (Array.isArray(p.tiempos) ? p.tiempos : []).filter(function(t){ return t && !t.manual && Number(t.ms) > 0; });
    var media = tiempos.length ? tiempos.reduce(function(a,t){ return a + Number(t.ms); }, 0) / tiempos.length : 0;
    var estado = p.situacion && p.situacion !== "ACTIVO" ? esc(p.situacion) + " · " : "";
    var conectado = !!esPilotoActivo(p);
    var pista = p.activo ? "En lista" : "Sin conexión";
    var ajuste = p.sancionMs || p.sancionVueltas ? '<div style="color:#ffa94d">Sanción: ' + formatearDiferenciaMS(Number(p.sancionMs || 0)) + ' · −' + Number(p.sancionVueltas || 0) + 'v</div>' : "";
    var manual = p.correccionTs ? '<div style="color:#ffa94d">Corrección manual ' + new Date(Number(p.correccionTs)).toLocaleTimeString("es-ES") + '</div>' : "";
    var detalle=(Array.isArray(p.tiempos)?p.tiempos:[]).map(function(v,i){
      var ms=Number(v && typeof v==="object"?v.ms:v);
      return "V"+(i+1)+": "+fmt(ms)+(v&&v.manual?" · manual":"")+(v&&v.fueraTiempo?" · Fuera de tiempo":"");
    }).join("<br>");
    if(p.vueltaIncompleta)detalle+=(detalle?"<br>":"")+"Sin paso posterior al corte · vuelta no clasificada";
    if(detalle)manual+='<details><summary>Tiempos vuelta a vuelta</summary>'+detalle+'</details>';
    var acciones = !warmup && m && !m.descartado ? '<div class="monitor-acciones">' + (m.estado === "ACTIVO" ? '<button data-id="' + esc(p.id) + '" data-tipo="mas" onclick="accionMonitor(this)">+1 VUELTA</button><button data-id="' + esc(p.id) + '" data-tipo="menos" onclick="accionMonitor(this)">−1 VUELTA</button>' : '') + (!libre ? '<button data-id="' + esc(p.id) + '" data-tipo="sancion" onclick="accionMonitor(this)">SANCIÓN / RETIRAR</button>' : '') + '</div>' : '—';
    return (posicion===0?'<tr><th colspan="11">CATEGORÍA: '+esc(disc)+'</th></tr>':'') + '<tr><td data-label="Pos.">' + (libre ? '—' : (posicion + 1) + 'º') + '</td><td data-label="Piloto / dorsal">' + mxPlacaTv(p.dorsal, gar[p.id]) + '<b>' + esc(p.nombre) + (hs && hs.id === p.id ? ' ⚡ HS' : '') + '</b><div>' + coloresMonitor(gar[p.id] || {}, s.modoDet || "TODO") + '</div>' + ajuste + manual + '</td>' +
      '<td data-label="Vueltas">' + (m ? p.vueltasClasificacion : Number(p.vueltas || 0)) + '</td><td data-label="Última">' + fmt(p.ultimaMs) + (p.ultimaManual ? ' <small>manual</small>' : '') + '</td><td data-label="Mejor" class="' + (p.mejorMs && p.mejorMs === best ? 'tv-vr' : 'tv-rp') + '">' + fmt(p.mejorMs) + '</td>' +
      '<td data-label="Gap">' + (!libre && m ? diferenciaMonitor(p,grupo[0],m) : '—') + '</td><td data-label="Estado">' + estado + (conectado ? '🟢 Online' : '🟡 Sin señal / 2º plano') + '<br>' + pista + '</td>' +
      '<td data-label="En curso" class="monitor-vuelta" data-id="' + esc(p.id) + '">—</td>' + (libre ? '' : '<td data-label="Int.">' + (m && posicion ? diferenciaMonitor(p,grupo[posicion-1],m) : '—') + '</td>') +
      '<td data-label="Media">' + fmt(media) + '</td><td data-label="Controles">' + acciones + '</td></tr>';
  }).join("");
  html = html || '<tr><td colspan="10">Todavía no hay pilotos en la sesión.</td></tr>';
  var tabla = document.getElementById("tablaCarreraDir");
  if (_monitorTablaSig !== html) { _monitorTablaSig = html; tabla.innerHTML = html; }
  actualizarRelojMonitorDir();
  document.getElementById("avisoCarreraDir").style.display = (s.modoDet || "TODO") === "TODO" ? "block" : "none";
  document.getElementById("monitorFinal").style.display = m && m.estado === "FINALIZADO" && !m.descartado ? "block" : "none";
  var selJuego = document.getElementById("selJuego"), selDur = document.getElementById("selDur");
  if (!warmup && m && m.estado === "ACTIVO") { selJuego.value = m.modo; selDur.value = String(m.duracionMin); }
  selJuego.disabled = !!(!warmup && m && m.estado === "ACTIVO"); selDur.disabled = selJuego.disabled;
  document.getElementById("btnIniciarEntrenamiento").style.display = !selJuego.disabled && selJuego.value === "ENTRENAMIENTO" ? "block" : "none";
  pintarHistorialMonitor();
  vocesMonitorDir(s);
}

function resolverPasoDir(descartar) {
  var sala=rootCache.sala||{},idMonitor=_pasoArchivoDir||sala.monitor&&sala.monitor.id;
  var m=_pasoArchivoDir?(sala.monitorHistorial||{})[_pasoArchivoDir]:sala.monitor, pasos = mxMonitor.pendientes(m), id = document.getElementById("selPasoPendiente").value;
  if (!pasos.length || (!descartar && !id)) { alert("Selecciona un piloto para el paso pendiente."); return; }
  if (!confirm(descartar ? "¿Descartar este paso sin asignarlo?" : "¿Asignar este paso al piloto seleccionado?")) return;
  mxMonitor.resolverPaso(FB, m.id, pasos[0].id, id, descartar).then(function(res) {
    rootCache.sala = res.sala;
    if (res.resultado.archivo && typeof mxMonitor.guardarClasificacionAutomatica === "function")
      mxMonitor.guardarClasificacionAutomatica(FB, (res.sala.monitorHistorial || {})[m.id], errorMonitorDir);
    pintarDirUI();
    if (res.resultado.pilotoId && !res.resultado.archivo) return mxMonitor.proyectar(FB, res.sala.monitor, res.resultado.pilotoId);
  }).catch(function(err) { errorMonitorDir(err); alert("No se pudo resolver el paso: " + err.message); });
}

function asignarHoleshotManual() {
  var m = (rootCache.sala || {}).monitor, id = document.getElementById("selHoleshot").value;
  if (!m || !id) { alert("Selecciona el piloto ganador."); return; }
  var p = (m.participantes || {})[id];
  if (!p || !confirm("¿Confirmar el Holeshot para #" + p.dorsal + " " + p.nombre + "?")) return;
  mxMonitor.holeshotManual(FB, m.id, id).then(function(res) { if (res.cambiado) { rootCache.sala = res.sala; pintarDirUI(); } })
    .catch(function(err) { errorMonitorDir(err); alert("No se pudo asignar el Holeshot: " + err.message); });
}

function cambiarPilotoLista(boton) {
  var id = boton.dataset.id, quitar = boton.dataset.excluido !== "1";
  var p = (rootCache.pilotos || {})[id];
  if (!p || !p.nombre) { alert("El piloto ya no está registrado en este circuito."); return; }
  if (!confirm("¿" + (quitar ? "Quitar a " : "Añadir a ") + p.nombre + (quitar ? " de la lista? Sus tiempos anteriores se conservan." : " a la lista?"))) return;
  boton.disabled = true;
  fetch(FB + "/sala/excluidos/" + encodeURIComponent(id) + ".json", {
    method: quitar ? "PUT" : "DELETE", body: quitar ? "true" : undefined
  }).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    if (!rootCache.sala.excluidos) rootCache.sala.excluidos = {};
    if (quitar) rootCache.sala.excluidos[id] = true; else delete rootCache.sala.excluidos[id];
    pintarMonitorDir();
  }).catch(function(err) { errorMonitorDir(err); alert("No se pudo actualizar la lista: " + err.message); })
    .finally(function() { boton.disabled = false; });
}

function accionMonitor(boton) {
  var m = (rootCache.sala || {}).monitor, id = boton.dataset.id, tipo = boton.dataset.tipo, cantidad = 0;
  if (!m) return;
  if (tipo === "sancion") {
    var op = prompt("Sanción: escribe 1 para añadir segundos, 2 para restar vueltas, 3 para retirar o 4 para descalificar.", "1");
    tipo = ({ "1":"segundos", "2":"vueltas", "3":"retirar", "4":"descalificar" })[op];
    if (!tipo) { if (op !== null) alert("Opción de sanción no válida."); return; }
    if (tipo === "segundos" || tipo === "vueltas") {
      var valor = prompt(tipo === "segundos" ? "Segundos a añadir:" : "Vueltas a restar:");
      if (valor === null) return;
      cantidad = Number(valor);
      if (!Number.isFinite(cantidad) || cantidad <= 0 || (tipo === "vueltas" && !Number.isInteger(cantidad))) { alert("Introduce una cantidad válida mayor que cero."); return; }
    }
  }
  var fuente = (rootCache.pilotos || {})[id] || {};
  var nombre = ((m.participantes || {})[id] || fuente).nombre || "piloto";
  if (!confirm("¿Confirmar " + tipo + (cantidad ? " (" + cantidad + ")" : "") + " para " + nombre + "?")) return;
  boton.disabled = true;
  mxMonitor.ajustar(FB, m.id, id, tipo, cantidad, fuente).then(function(res) {
    if (res.cambiado) return mxMonitor.proyectar(FB, res.sala.monitor, id);
  }).catch(function(err){ errorMonitorDir(err); alert("No se pudo aplicar la corrección: " + err.message); }).finally(function(){ boton.disabled = false; });
}

function historialMonitor() {
  var datos = JSON.parse(localStorage.getItem("mxp_historial_direccion") || "[]");
  if (!Array.isArray(datos)) throw new Error("Historial local inválido");
  return datos;
}
function pintarHistorialMonitor() {
  var el = document.getElementById("historialMonitor");
  try {
    var h = historialMonitor();
    var html = h.length ? h.slice().reverse().map(function(m) {
      var filas = Object.keys(m.participantes || {}).map(function(id) {
        var p = m.participantes[id], tiempos = Array.isArray(p.tiempos) ? p.tiempos : [];
        return '<div style="padding:4px">#' + esc(p.dorsal) + ' ' + esc(p.nombre) + ' · ' + Number(p.vueltas || 0) + 'v · Mejor ' + fmt(p.mejorMs) +
          '<div style="color:#aaa">' + (tiempos.map(function(t){ return fmt(t.ms) + (t.manual ? " (manual)" : ""); }).join(" · ") || "Sin tiempos medidos") + '</div></div>';
      }).join("");
      return '<details style="padding:5px;border-bottom:1px solid #444"><summary>' + esc(new Date(m.fin).toLocaleString("es-ES")) + ' · ' + esc(m.modo) + ' · ' + Object.keys(m.participantes || {}).length + ' pilotos</summary>' + filas + '</details>';
    }).join("") : "Sin sesiones guardadas.";
    if (_monitorHistSig !== html) { _monitorHistSig = html; el.innerHTML = html; }
  } catch (err) { el.textContent = "No se pudo leer el historial local: " + err.message; }
}
function guardarSesionMonitor() {
  var m = (rootCache.sala || {}).monitor;
  if (!m || m.estado !== "FINALIZADO" || m.descartado) return;
  if (mxMonitor.pendientes(m).length) { alert("Resuelve primero los pasos pendientes."); return; }
  try {
    var h = historialMonitor().filter(function(x){ return x.id !== m.id; });
    h.push(JSON.parse(JSON.stringify(m)));
    localStorage.setItem("mxp_historial_direccion", JSON.stringify(h));
    pintarHistorialMonitor(); alert("Sesión guardada en este dispositivo.");
  } catch (err) { errorMonitorDir(err); alert("No se pudo guardar el historial local: " + err.message); }
}
function descartarSesionMonitor() {
  var m = (rootCache.sala || {}).monitor;
  if (!m || !confirm("¿Descartar los resultados de esta sesión de la sala? El historial local guardado anteriormente no se borra.")) return;
  mxMonitor.descartar(FB, m.id).then(function() {
    return Promise.all(Object.keys(m.participantes || {}).map(function(id){ return mxMonitor.limpiarPiloto(FB, id, m); }));
  }).catch(function(err){ errorMonitorDir(err); alert("No se pudo completar el descarte: " + err.message); });
}

function subirSesionMonitor() {
  var m = (rootCache.sala || {}).monitor;
  if (!m || m.estado !== "FINALIZADO" || m.descartado) return;
  if (mxMonitor.pendientes(m).length) { alert("Resuelve primero los pasos pendientes."); return; }
  var pilotos = mxMonitor.lista(rootCache.pilotos, rootCache.sala).filter(function(p){ return Number(p.mejorMs) > 0 && p.situacion !== "DESCALIFICADO"; });
  if (!pilotos.length) { alert("No hay vueltas medidas que subir."); return; }
  var registros = pilotos.map(function(p) {
    var g=(rootCache.garaje||{})[p.id]||{}, disc=String(p.moto_snapshot && p.moto_snapshot.disc || g.disc || "").toUpperCase();
    if(["MX","SM","PISTA_1_5","RALLY","TT_1_8","TT_1_10"].indexOf(disc)<0)return Promise.reject(new Error("No se conoce la categoría de "+p.nombre+"."));
    var url = FB_ROOT + "/rankingMundial/" + encodeURIComponent(disc) + "/" + encodeURIComponent(p.id + "_" + circId) + ".json";
    return fetch(url, { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store" }).then(function(r) {
      if (!r.ok) throw new Error("Consulta de " + p.nombre + ": HTTP " + r.status);
      var etag = r.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag para " + p.nombre);
      return r.json().then(function(actual){ return { piloto:p, url:url, etag:etag, actual:actual, disc:disc }; });
    });
  });
  Promise.all(registros).then(function(items) {
    var resumen = items.map(function(x){ return "• " + x.piloto.nombre + ": " + fmt(x.piloto.mejorMs) + (x.actual ? " (sustituye " + fmt(x.actual.mejorMs) + ")" : " (nueva ficha)"); }).join("\n");
    if (!confirm("Se publicarán estas mejores vueltas medidas (no se publican descalificados) y se sustituirán las fichas indicadas:\n\n" + resumen + "\n\n¿Continuar?")) return;
    return Promise.all(items.map(function(x) {
      var p = x.piloto, g = (rootCache.garaje || {})[p.id] || {}, cm = circMeta || {}, vueltas = (p.tiempos || []).filter(function(t){ return t && !t.manual && t.ms > 0; });
      var media = vueltas.length ? vueltas.reduce(function(a,t){ return a + Number(t.ms); }, 0) / vueltas.length : p.mejorMs;
      var metros = Number(cm.metros) || 200, factor = Number(cm.factor) || 1, disc = x.disc;
      var data = { nombre:p.nombre, circuito:circNom, dorsal:p.dorsal || "1", colores:g.colores || [], disc:disc, sup:disc === "SM" ? "SM Asfalto" : (disc === "MIXTO" ? "Mixto" : "MX Tierra"), mejorMs:p.mejorMs,
        teorico200Ms:Math.round(p.mejorMs * (200 / metros) / factor), velKmh:Number((metros / (p.mejorMs / 1000) * 3.6).toFixed(1)),
        regPct:Math.max(50, Math.min(100, Math.round(p.mejorMs / media * 100))), setupTxt:g.setupTxt || "Setup de serie", ts:ahoraSrv() };
      return fetch(x.url, { method:"PUT", headers:{ "if-match":x.etag }, body:JSON.stringify(data) }).then(function(r){
        if (!r.ok) throw new Error(p.nombre + ": HTTP " + r.status);
        return { nombre:p.nombre, ok:true };
      }).catch(function(err){ return { nombre:p.nombre, error:err.message }; });
    })).then(function(resultados) {
      var errores = resultados.filter(function(r){ return r.error; });
      alert("Publicadas: " + (resultados.length - errores.length) + "/" + resultados.length + (errores.length ? "\nNo publicadas:\n" + errores.map(function(r){ return r.error; }).join("\n") : ""));
    });
  }).catch(function(err){ errorMonitorDir(err); alert("No se pudo preparar la publicación: " + err.message); });
}
