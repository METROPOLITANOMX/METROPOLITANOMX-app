var mxMonitor = (function() {
  function copiar(valor) { return JSON.parse(JSON.stringify(valor)); }
  function fetchMonitor(url, opciones) {
    opciones = opciones || {};
    if (typeof mxDemoDireccionSolicitada !== "undefined" && mxDemoDireccionSolicitada)
      return fetch(url, opciones);
    var auth = typeof adminAuth !== "undefined" ? adminAuth :
      (typeof _radioAuth !== "undefined" && (typeof _radioAutenticado === "undefined" || _radioAutenticado) ? _radioAuth : null);
    if (auth) return auth.fetch(url, opciones);
    if ((typeof adminAuth !== "undefined" || typeof _radioAuth !== "undefined") &&
        String(opciones.method || "GET").toUpperCase() !== "GET" &&
        String(opciones.method || "GET").toUpperCase() !== "HEAD")
      return Promise.reject(new Error("Inicia sesión con la cuenta Firebase administradora antes de modificar la sala."));
    return fetch(url, opciones);
  }

  function transaccion(url, modificar, intento) {
    intento = intento || 0;
    if (intento >= 15) return Promise.reject(new Error("Demasiados cambios simultáneos; inténtalo de nuevo"));
    return fetchMonitor(url, { headers: { "X-Firebase-ETag": "true" }, cache: "no-store" }).then(function(res) {
      if (!res.ok) throw new Error("Lectura Firebase: HTTP " + res.status);
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag");
      return res.json().then(function(sala) {
        sala = sala || {};
        var anteriores = {};
        if (sala.monitor && sala.monitor.id) anteriores[sala.monitor.id] = copiar(sala.monitor);
        Object.keys(sala.monitorHistorial || {}).forEach(function(id) { anteriores[id] = copiar(sala.monitorHistorial[id]); });
        var resultado = modificar(sala);
        if (!resultado) return { cambiado: false, sala: sala };
        var monitores = Object.assign({}, sala.monitorHistorial || {});
        if (sala.monitor && sala.monitor.id) monitores[sala.monitor.id] = sala.monitor;
        Object.keys(monitores).forEach(function(id) {
          var actual = monitores[id], previo = anteriores[id];
          if (actual && actual.estado === "FINALIZADO" &&
              JSON.stringify(actual) !== JSON.stringify(previo)) {
            if (!actual.descartado) actual.cronica = cronicaClasificacion(lista({}, Object.assign({}, sala, {monitor:actual})), actual);
            actual.revisionClasificacion = (Number(previo && previo.revisionClasificacion) || 0) + 1;
          }
        });
        return fetchMonitor(url, {
          method: "PUT", headers: { "if-match": etag },
          body: JSON.stringify(sala)
        }).then(function(r) {
          if (r.status === 412) return transaccion(url, modificar, intento + 1);
          if (!r.ok) throw new Error("Escritura Firebase: HTTP " + r.status);
          return { cambiado: true, sala: sala, resultado: resultado };
        });
      });
    });
  }

  function nuevoPiloto(p, modo) {
    var piloto = {
      nombre: p.nombre || "Piloto", dorsal: p.dorsal || "1", motoId: p.motoId || "", vueltas: 0,
      ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, tiempos: [],
      sancionMs: 0, sancionVueltas: 0, caidas:0, caidaTs:0, rachaLimpia:0,
      puntosRacha:0, multiplicadorRacha:1, situacion: "ACTIVO", eliminado:false, revision: 0
    };
    if (modo === "VIDAS3") piloto.vidas = 3;
    return piloto;
  }
  function ajustarVueltaModo(sala, piloto, lap, manual) {
    var modo = sala && (sala.modoJuego || sala.modo) || "NORMAL";
    if (modo === "RACHA" && !manual) {
      piloto.rachaLimpia = (Number(piloto.rachaLimpia) || 0) + 1;
      var multiplicador = piloto.rachaLimpia >= 5 ? 3 : piloto.rachaLimpia >= 3 ? 2 : 1;
      piloto.puntosRacha = (Number(piloto.puntosRacha) || 0) + multiplicador;
      piloto.multiplicadorRacha = multiplicador;
    }
  }
  function aplicarCaidaModo(piloto, modo, timestamp) {
    var ahora = Number(timestamp) || ahoraSrv();
    if (Number(piloto.caidaTs) > ahora - 10000) return null;
    piloto.caidaTs = ahora;
    piloto.caidas = (Number(piloto.caidas) || 0) + 1;
    if (modo === "VIDAS3") {
      piloto.vidas = Math.max(0, (Number.isInteger(piloto.vidas) ? piloto.vidas : 3) - 1);
      if (!piloto.vidas) {
        piloto.eliminado = true;
        piloto.situacion = "DESCALIFICADO";
        piloto.detencionTs = ahora;
      }
    } else if (modo === "CAIDA10") {
      piloto.sancionMs = (Number(piloto.sancionMs) || 0) + 10000;
    } else if (modo === "RACHA") {
      piloto.rachaLimpia = 0;
      piloto.multiplicadorRacha = 1;
    }
    piloto.revision = (Number(piloto.revision) || 0) + 1;
    return {caidas:piloto.caidas, vidas:modo === "VIDAS3" ? piloto.vidas : null,
      eliminado:!!piloto.eliminado, sancionMs:Number(piloto.sancionMs) || 0,
      rachaLimpia:Number(piloto.rachaLimpia) || 0};
  }

  function crear(inicio, duracion, modo, pilotos, excluidos, garaje, salidaSincronizada, configuracionVuelta) {
    configuracionVuelta = configuracionVuelta || {};
    var minLapSec = Number(configuracionVuelta.minLapSec);
    if (!Number.isFinite(minLapSec) || minLapSec <= 0) minLapSec = 0;
    var maxLapSec = configuracionVuelta.maxLapSec == null ? 60 : Number(configuracionVuelta.maxLapSec);
    maximoVuelta({maxLapSec:maxLapSec});
    var participantes = {};
    Object.keys(pilotos || {}).forEach(function(id) {
      var p = pilotos[id];
      if (!(excluidos && excluidos[id]) && p && p.nombre && esPilotoActivo(p, true)) {
        var moto=garaje && garaje[id];
        var participante=nuevoPiloto(Object.assign({}, p, { motoId: moto && moto.motoId || "" }), modo);
        if(moto && moto.disc)participante.moto_snapshot={modelo:moto.modelo||"",dorsal:moto.dorsal||"",disc:moto.disc,colores:Array.isArray(moto.colores)?copiar(moto.colores):[]};
        participantes[id]=participante;
      }
    });
    return { id: String(inicio) + "_" + Math.random().toString(36).slice(2, 8),
      inicio: inicio, duracionMin: duracion, modo: modo, estado: "ACTIVO",
      minLapSec: minLapSec, maxLapSec: maxLapSec,
      esperarPrimerPaso: true, inicioCrono: 0,
      salidaSincronizada: !!salidaSincronizada,
      holeshotAsignado: false, participantes: participantes, creado: ahoraSrv() };
  }

  function vigente(s, id) { return s.monitor && s.monitor.id === id && s.monitor.estado === "ACTIVO"; }
  function inicioCrono(m) { return m.esperarPrimerPaso ? Number(m.inicioCrono) || 0 : Number(m.inicioCrono || m.inicio) || 0; }
  function limite(m) {
    var inicio = inicioCrono(m), natural = inicio && Number(m.duracionMin) > 0 ? inicio + Number(m.duracionMin) * 60000 : 0;
    var solicitado = Number(m.cierreTs) || 0;
    return natural && solicitado ? Math.min(natural, solicitado) : (natural || solicitado);
  }
  function maximoVuelta(s) {
    var valor = s.maxLapSec == null ? 60 : Number(s.maxLapSec);
    if (!Number.isFinite(valor) || valor < 0) throw new Error("Tiempo máximo de vuelta inválido");
    return valor * 1000;
  }
  function minimoVuelta(s, minMs, esManual) {
    var valor = Number(s && s.minLapSec), solicitado = Number(minMs);
    var configurado = Number.isFinite(valor) && valor > 0 ? valor * 1000 : 0;
    var pedido = Number.isFinite(solicitado) && solicitado > 0 ? solicitado : 0;
    var minimo = Math.max(configurado, pedido);
    if (!minimo) minimo = esManual ? 4000 : 5000;
    return Math.max(900, minimo);
  }
  function actualizarLimitesMonitor(s, m) {
    if (!s || !m || !s.monitor || s.monitor.id !== m.id) return;
    if (Number.isFinite(Number(s.minLapSec)) && Number(s.minLapSec) > 0) m.minLapSec = Number(s.minLapSec);
    if (s.maxLapSec != null) m.maxLapSec = Number(s.maxLapSec);
  }
  function minimoMonitor(s, m, minMs, esManual) {
    var usarMonitor = m && Number.isFinite(Number(m.minLapSec)) && Number(m.minLapSec) > 0;
    return minimoVuelta(usarMonitor ? m : {}, minMs, esManual);
  }
  function maximoMonitor(s, m) {
    return maximoVuelta(m && m.maxLapSec != null ? m : s);
  }
  function baseVuelta(m, p) {
    return Number(p.tsUltimoPaso) || 0;
  }
  function caducada(s, p, ahora) {
    var m = s.monitor, base = m && baseVuelta(m, p), maximo = maximoMonitor(s, m);
    return !!(m && m.estado === "ACTIVO" && p.situacion === "ACTIVO" && !p.detencionTs && base && maximo && ahora > base + maximo && (!limite(m) || ahora < limite(m)));
  }
  function invalidarCaducadas(base, id) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id)) return null;
      var m = s.monitor, ahora = ahoraSrv(), cambios = [];
      actualizarLimitesMonitor(s,m);
      Object.keys(m.participantes || {}).forEach(function(pid) {
        var p = m.participantes[pid];
        if (p && !p.vueltaInvalidada && !(s.excluidos && s.excluidos[pid]) && caducada(s, p, ahora)) {
          p.vueltaInvalidada = true;
          p.invalidacionTs = baseVuelta(m, p) + maximoMonitor(s, m);
          p.revision = (Number(p.revision) || 0) + 1;
          cambios.push(pid);
        }
      });
      return cambios.length ? cambios : null;
    });
  }
  var vigilanciaPendiente = false, proximaVigilancia = 0;
  function vigilar(base, sala, onError) {
    var m = sala && sala.monitor, ahora = ahoraSrv();
    if (!m || m.estado !== "ACTIVO" || vigilanciaPendiente || Date.now() < proximaVigilancia) return;
    try {
      if (!Object.keys(m.participantes || {}).some(function(id) {
        var p = m.participantes[id];
        return p && !p.vueltaInvalidada && !(sala.excluidos && sala.excluidos[id]) && caducada(sala, p, ahora);
      })) return;
    } catch (err) { proximaVigilancia = Date.now() + 5000; onError(err); return; }
    vigilanciaPendiente = true;
    invalidarCaducadas(base, m.id).then(function(res) {
      if (res.cambiado) return Promise.all(res.resultado.map(function(id) { return proyectar(base, res.sala.monitor, id); }));
    }).catch(function(err) { proximaVigilancia = Date.now() + 5000; onError(err); })
      .finally(function() { vigilanciaPendiente = false; });
  }
  var vigilanciaAmistosa = {}, proximaValidacionAmistosa = 0;
  function vigilarAmistosa(base, sala, pilotos, onError) {
    if (!sala || sala.estado !== "EN_CURSO" || Date.now() < proximaValidacionAmistosa) return;
    var ahora = ahoraSrv(), maximo;
    try { maximo = maximoVuelta(sala); } catch (err) { proximaValidacionAmistosa = Date.now() + 5000; onError(err); return; }
    if (!maximo) return;
    Object.keys(pilotos || {}).forEach(function(id) {
      var piloto = pilotos[id], anterior = Number(piloto && piloto.tsUltimoPaso) || 0;
      if (!anterior || piloto.eliminado || piloto.vueltaInvalidada || ahora <= anterior + maximo || Date.now() < (vigilanciaAmistosa[id] || 0)) return;
      vigilanciaAmistosa[id] = Infinity;
      transaccion(base + "/pilotos/" + encodeURIComponent(id) + ".json", function(p) {
        if (Number(p.tsUltimoPaso) !== anterior || p.eliminado || p.vueltaInvalidada || ahoraSrv() <= anterior + maximo) return null;
        p.vueltaInvalidada = true; p.invalidacionTs = anterior + maximo;
        return { dorsal:p.dorsal || "", ts:p.invalidacionTs };
      }).then(function(res) {
        if (!res.cambiado) return;
        return fetchMonitor(base + "/sala/avisosMaximos/" + encodeURIComponent(id) + ".json", {
          method:"PUT", body:JSON.stringify({ dorsal:res.resultado.dorsal, ts:res.resultado.ts })
        }).then(function(r) { if (!r.ok) throw new Error("Aviso de tiempo máximo: HTTP " + r.status); });
      }).catch(function(err) { vigilanciaAmistosa[id] = Date.now() + 5000; onError(err); })
        .finally(function() { if (vigilanciaAmistosa[id] === Infinity) vigilanciaAmistosa[id] = Date.now() + 1000; });
    });
  }

  function asignarHoleshot(s, pilotoId, p, ts, provisional, monitor) {
    var m = monitor || s.monitor;
    m.holeshotAsignado = true; m.holeshot = { id: pilotoId, nombre: p.nombre, dorsal: p.dorsal, ts: ts, provisional: !!provisional };
    m.holeshotPendienteManual = false;
    s.megafonia = { id: "hs_" + m.id, ts: ahoraSrv(), texto: "¡Holeshot para el dorsal " + p.dorsal + ", " + p.nombre + "!", beep: true, urgente: true };
  }

  function insertarPasoHistorico(s, p, ts, minMs, m) {
    var tiempos=Array.isArray(p.tiempos)?p.tiempos.slice():[], indice=tiempos.findIndex(function(t){return t&&Number(t.ts)>ts;});
    if(indice<0||!tiempos.length||tiempos.some(function(t){return t&&Number(t.ts)===ts;}))return null;
    var siguiente=tiempos[indice], anterior=indice?tiempos[indice-1]:null;
    if(siguiente.manual||siguiente.invalidada||siguiente.incidente)return null;
    var base=anterior?Number(anterior.ts):(Number(siguiente.ts)-Number(siguiente.ms));
    if(!base||ts<=base||ts>=Number(siguiente.ts))return null;
    var primera=ts-base,segunda=Number(siguiente.ts)-ts;
    var minimo=minimoMonitor(s,m,minMs,false), maximo=maximoMonitor(s,m);
    if(primera<minimo||segunda<minimo||(maximo&&(primera>maximo||segunda>maximo)))return null;
    var siguientes=Object.assign({},siguiente,{ms:segunda,revisionTardia:true});
    tiempos.splice(indice,1,{ms:primera,ts:ts,revisionTardia:true},siguientes);
    p.tiempos=tiempos;p.vueltas=(Number(p.vueltas)||0)+1;
    p.tsUltimoPaso=Number(p.tsUltimoPaso)||Number(siguiente.ts);
    p.ultimaMs=Number(tiempos[tiempos.length-1].ms)||0;p.ultimaTs=p.tsUltimoPaso;
    var validos=tiempos.filter(function(t){return t&&!t.manual&&!t.invalidada&&!t.incidente&&Number(t.ms)>0;}).map(function(t){return Number(t.ms);});
    p.mejorMs=validos.length?Math.min.apply(null,validos):0;
    p.revision=(Number(p.revision)||0)+1;
    return {piloto:copiar(p),lap:primera,revisionTardia:true};
  }
  function pasoHistoricoValido(s, m, p, ts) {
    var fin = limite(m);
    return p.situacion === "ACTIVO" && ts >= Number(m.inicio) && (!m.fin || ts <= Number(m.fin)) &&
      (!fin || ts < fin) &&
      (!p.detencionTs || ts <= Number(p.detencionTs));
  }
  function motivoPasoNoContado(m, p, ts) {
    if (ts < Number(m.inicio)) return "Antes del inicio de la manga.";
    var fin = limite(m);
    if (fin && ts >= fin) return "Fuera de tiempo.";
    if (m.fin && ts > Number(m.fin)) return "Fuera de tiempo.";
    if (p && p.detencionTs && ts > Number(p.detencionTs)) return "Piloto detenido.";
    if (p && p.situacion !== "ACTIVO") return "Piloto retirado o descalificado.";
    return "Paso detectado; no suma vuelta.";
  }
  function registrarPasoPublicado(m, clave, ev, pilotoId, piloto, resultado, motivo, estadoForzado) {
    m.eventosPaso = m.eventosPaso || {};
    var estado = estadoForzado || (resultado && resultado.lap ? "CONTADA" :
      resultado && resultado.inicio ? "INICIO_CRONO" :
      resultado && resultado.reinicio ? "NO_CONTADA" : "NO_CONTADA");
    var paso = {
      id:clave, ts:Number(ev.ts), antId:String(ev.antId || ""),
      pilotoId:pilotoId || ev.pilotoUid || "",
      nombre:piloto && piloto.nombre || "", dorsal:piloto && piloto.dorsal || "",
      estado:estado,
      motivo:motivo || (resultado && resultado.reinicio ? "Superó el tiempo máximo de vuelta; se reinició el crono." : ""),
      lapMs:resultado && Number(resultado.lap) || 0
    };
    m.eventosPaso[clave] = paso;
    m.pasosResueltos = m.pasosResueltos || {};
    m.pasosResueltos[clave] = {
      ts:paso.ts, pilotoId:paso.pilotoId, estado:paso.estado,
      descartado:paso.estado === "NO_CONTADA"
    };
    return paso;
  }

  function aplicarPaso(s, id, pilotoId, piloto, ts, minMs, esManual, identificable, historico, monitorArchivo) {
      var m = monitorArchivo || s.monitor;
      actualizarLimitesMonitor(s,m);
      if ((!historico && !vigente(s, id)) || (historico && (!m || m.id !== id)) || (!historico && s.excluidos && s.excluidos[pilotoId]) || (!historico && !(m.participantes || {})[pilotoId] && !esPilotoActivo(piloto, true))) return null;
      var fin = limite(m);
      if (ts < Number(m.inicio) || (historico && m.fin && ts > Number(m.fin)) || (fin && ts >= fin)) return null;
      if (!m.participantes) m.participantes = {};
      var p = m.participantes[pilotoId] || nuevoPiloto(piloto, m.modo);
      if (p.situacion !== "ACTIVO" || (p.detencionTs && (!historico || ts > Number(p.detencionTs)))) return null;
      if (m.holeshotAutomatico && !historico && !p.tsUltimoPaso && !esManual && identificable !== false &&
          (!m.holeshot || ts < Number(m.holeshot.ts))) {
        asignarHoleshot(s, pilotoId, p, ts, false, m);
      } else if (!m.pasosIdentificados && m.salidaSincronizada && m.modo !== "ENTRENAMIENTO" && !m.holeshotAsignado && !m.holeshotPendienteManual && !esManual) {
        if (historico || identificable === false) m.holeshotPendienteManual = true;
        else asignarHoleshot(s, pilotoId, p, ts, false, m);
      }
      if (m.esperarPrimerPaso && !m.inicioCrono) {
        if (esManual) return null;
        m.inicioCrono = ts;
        if (!m.pasosIdentificados && m.modo !== "ENTRENAMIENTO" && !m.holeshotAsignado) {
          if (historico) m.holeshotPendienteManual = true;
          else if (identificable === false) m.holeshotPendienteManual = true;
          else asignarHoleshot(s, pilotoId, p, ts, false, m);
        }
      }
      if (!p.tsUltimoPaso) {
        if (esManual) return null;
        p.tsUltimoPaso = ts; p.revision = (Number(p.revision) || 0) + 1;
        m.participantes[pilotoId] = p;
        if (!historico) { s.ultPasoTs = ts; s.ultPasoTxt = p.nombre + " #" + p.dorsal + " (crono iniciado)"; }
        return { piloto: copiar(p), inicio: true };
      }
      var anterior = Number(p.tsUltimoPaso) || Number(m.inicio);
      if (ts <= anterior) return null;
      var minimo = minimoMonitor(s,m,minMs,esManual), maximo = maximoMonitor(s,m), vencida = maximo && ts - anterior > maximo;
      if (vencida) {
        if (esManual) return null;
        if (!p.vueltaInvalidada) p.invalidacionTs = anterior + maximo;
        p.vueltaInvalidada = false; p.tsUltimoPaso = ts; p.baseManual = false;
        p.revision = (Number(p.revision) || 0) + 1;
        m.participantes[pilotoId] = p;
        if (!historico) { s.ultPasoTs = ts; s.ultPasoTxt = p.nombre + " #" + p.dorsal + " (vuelta reiniciada)"; }
        return { piloto: copiar(p), reinicio: true };
      }
      if (ts - anterior < minimo) return null;
      p.vueltaInvalidada = false;
      var lap = ts - anterior, manual = !!esManual || !!p.baseManual, mejorAnterior = Number(p.mejorMs) || 0;
      p.vueltas = (Number(p.vueltas) || 0) + 1;
      p.tsUltimoPaso = ts; p.tsClasificacion = ts;
      p.ultimaMs = lap; p.ultimaTs = ts;
      p.ultimaManual = manual;
      p.baseManual = !!esManual;
      if (!manual && (!mejorAnterior || lap < mejorAnterior)) p.mejorMs = lap;
      if (!Array.isArray(p.tiempos)) p.tiempos = [];
      p.tiempos.push({ ms: lap, ts: ts, manual: manual, fueraTiempo:!!(fin && ts >= fin && !m.requiereConfirmacionDireccion), vueltaFinal:!!(fin && ts >= fin && m.requiereConfirmacionDireccion) });
      ajustarVueltaModo(m, p, lap, manual);
      p.revision = (Number(p.revision) || 0) + 1;
      m.participantes[pilotoId] = p;
      if (!historico) {
        s.ultPasoTs = ts;
        s.ultPasoTxt = p.nombre + " #" + p.dorsal + " (" + (manual ? "tiempo manual" : fmt(lap)) + ")";
      }
      if (!historico && !manual && (!Number(s.hotlapMs) || lap < Number(s.hotlapMs))) {
        s.hotlapMs = lap; s.hotlapTxt = p.nombre + " — " + fmt(lap);
      }
      return { piloto: copiar(p), lap: lap, manual: manual, mejorAnterior: mejorAnterior };
  }
  function registrar(base, id, pilotoId, piloto, ts, minMs, esManual, identificable) {
    return transaccion(base + "/sala.json", function(s) {
      return aplicarPaso(s, id, pilotoId, piloto, ts, minMs, esManual, identificable, false);
    });
  }
  function marcarIncidente(base, id, pilotoId, paso, tipo) {
    if (tipo !== "caida" && tipo !== "trafico") return Promise.reject(new Error("Tipo de incidente inválido"));
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s,id)) throw new Error("La sesión ya no está activa");
      var m=s.monitor, p=(m.participantes||{})[pilotoId];
      if (!p || p.situacion!=="ACTIVO" || p.detencionTs || p.vueltaInvalidada || ahoraSrv()<paso || caducada(s,p,ahoraSrv()) || (limite(m)&&ahoraSrv()>=limite(m)) || baseVuelta(m,p)!==paso) throw new Error("La vuelta ha cambiado o está anulada; vuelve a intentarlo");
      p.incidentesRadio=p.incidentesRadio||{};
      p.incidentesRadio[String(paso)]=tipo;
      return true;
    });
  }
  function marcarIncidenteAmistoso(base, pilotoId, paso, tipo) {
    if (tipo !== "caida" && tipo !== "trafico") return Promise.reject(new Error("Tipo de incidente inválido"));
    return transaccion(base + "/pilotos/" + encodeURIComponent(pilotoId) + ".json", function(p) {
      if (!p.nombre || p.eliminado || p.vueltaInvalidada || Number(p.tsUltimoPaso)!==paso) throw new Error("La vuelta ha cambiado o está anulada; vuelve a intentarlo");
      p.incidentesRadio=p.incidentesRadio||{};
      p.incidentesRadio[String(paso)]=tipo;
      return true;
    });
  }
  function marcarCaida(base, id, pilotoId, timestamp) {
    return transaccion(base + "/sala.json", function(s) {
      var m=s.monitor, ahora=Number(timestamp)||ahoraSrv(), fin=m&&limite(m), p=m && m.id===id && m.estado==="ACTIVO" &&
        ahora>=Number(m.inicio) && (!fin || ahora<fin) && (m.participantes||{})[pilotoId];
      if (!p || p.situacion!=="ACTIVO" || p.detencionTs) return null;
      return aplicarCaidaModo(p, m.modo || s.modoJuego, timestamp);
    }).then(function(resultado) {
      if (resultado.cambiado && resultado.sala && resultado.sala.monitor)
        return proyectar(base, resultado.sala.monitor, pilotoId).then(function(){ return resultado; });
      return resultado;
    });
  }
  function marcarCaidaPiloto(base, pilotoId, modo, timestamp) {
    return transaccion(base + "/pilotos/" + encodeURIComponent(pilotoId) + ".json", function(p) {
      if (!p || !p.nombre || p.eliminado || p.enPista === false) return null;
      return aplicarCaidaModo(p, modo, timestamp);
    });
  }

  function solicitarCierreAmistoso(base, heatId) {
    return transaccion(base + "/sala.json", function(s) {
      if (s.estado !== "EN_CURSO" || String(s.heatId || s.tsInicio || "") !== heatId) throw new Error("La manga amistosa ya no está activa");
      if (s.cierreTs) return null;
      var inicio = Number(s.esperarPrimerPaso ? s.inicioCrono : s.tsInicio) || 0;
      var natural = inicio && Number(s.duracionMin) > 0 ? inicio + Number(s.duracionMin) * 60000 : 0;
      s.cierreTs = natural && natural < ahoraSrv() ? natural : ahoraSrv();
      return { fin: s.cierreTs };
    });
  }

  function encolarPasoAmistoso(base, heatId, ev) {
    var clave=String(ev.antId||"")+"_"+Number(ev.ts);
    return transaccion(base+"/resultados/"+encodeURIComponent(heatId)+".json",function(r){
      if(!r||String(r.heatId||"")!==String(heatId))return null;
      var corte=Number(r.corte||r.final)||0, inicio=Number(r.inicio)||0, ts=Number(ev.ts);
      if(!Number.isSafeInteger(ts)||!inicio||ts<inicio||!corte||ts>=corte)return null;
      if(!r.pasosRevision)r.pasosRevision={};
      var anterior=r.pasosRevision[clave];
      if(anterior)return null;
      r.pasosRevision[clave]={id:clave,ts:ts,antId:String(ev.antId||""),pilotoId:ev.pilotoUid||"",estado:"PENDIENTE"};
      return {id:clave};
    });
  }
  function resolverPasoAmistoso(base, heatId, clave, pilotoId, descartar, minMs, diaUrl) {
    return transaccion(base+"/resultados/"+encodeURIComponent(heatId)+".json",function(r){
      var paso=r.pasosRevision&&r.pasosRevision[clave];
      if(!paso||paso.estado!=="PENDIENTE")throw new Error("El paso tardío ya fue revisado");
      if(!descartar){
        var p=r.pilotos&&r.pilotos[pilotoId];
        if(!p)throw new Error("Selecciona un participante de esa manga");
        if(paso.pilotoId&&paso.pilotoId!==pilotoId)throw new Error("El paso está identificado para otro piloto");
        var ts=Number(paso.ts), anterior=Number(p.tsUltimoPaso)||0, minimo=minimoVuelta(r,minMs,false), maximo=maximoVuelta(r);
        if(anterior&&ts<=anterior) {
          var corregido=insertarPasoHistorico(r,p,ts,minimo);
          if(!corregido)throw new Error("El paso antiguo no puede insertarse sin producir tiempos inválidos; conserva la revisión para corregirla manualmente");
        }
        else if(!anterior){p.tsUltimoPaso=ts;}
        else {
          anterior=anterior||Number(r.inicio)||0;
          if(!anterior||ts<=anterior)throw new Error("El paso es anterior al último tiempo guardado; requiere corrección manual");
          var lap=ts-anterior;
          if(lap<minimo)throw new Error("El paso está dentro del antirrebote y no suma una vuelta");
          if(maximo&&lap>maximo)throw new Error("El paso supera el tiempo máximo de vuelta y no suma una vuelta");
          p.vueltas=(Number(p.vueltas)||0)+1;p.ultimaMs=lap;p.tsUltimoPaso=ts;
          p.mejorMs=!p.mejorMs||lap<Number(p.mejorMs)?lap:Number(p.mejorMs);
          p.tiempos=(Array.isArray(p.tiempos)?p.tiempos:[]).concat([{ms:lap,ts:ts,revisionTardia:true}]);
        }
        var filas=Object.keys(r.pilotos).map(function(id){var x=r.pilotos[id];return {id:id,nombre:x.nombre||"Piloto",dorsal:x.dorsal||"1",vueltas:Number(x.vueltas)||0,ultimaMs:Number(x.ultimaMs)||0,mejorMs:Number(x.mejorMs)||0,eliminado:!!x.eliminado};});
        filas.sort(function(a,b){
          if(r.modo==="REY"||r.modo==="SUPERPOLE")return (a.mejorMs||Infinity)-(b.mejorMs||Infinity);
          return b.vueltas-a.vueltas||(a.mejorMs||Infinity)-(b.mejorMs||Infinity);
        });
        r.res=filas.map(function(x,i){x.posicion=i+1;return x;});
      }
      paso.estado=descartar?"DESCARTADO":"ASIGNADO";
      paso.pilotoResuelto=descartar?"":pilotoId;
      paso.revisado=ahoraSrv();
      return {resultado:r,pilotoId:paso.pilotoResuelto};
    }).then(function(res){
      if(!res.cambiado||!diaUrl)return res;
      return fetchMonitor(diaUrl,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(res.sala)}).then(function(r){
        if(!r.ok)throw new Error("No se pudo actualizar la copia diaria del resultado amistoso: HTTP "+r.status);
        return res;
      });
    });
  }

  function registrarEvento(base, id, ev, pilotoId, piloto, minMs, ambiguo) {
    return transaccion(base + "/sala.json", function(s) {
      if (!Number.isSafeInteger(Number(ev.ts)) || Number(ev.ts) <= 0 || !/^[a-zA-Z0-9_-]+$/.test(String(ev.antId || ""))) throw new Error("Paso de antena inválido");
      if (ev.sesionMonitor && ev.sesionMonitor !== id) return null;
      var archivo=s.monitor&&s.monitor.id===id?null:(s.monitorHistorial||{})[id];
      var monitor=archivo||s.monitor;
      if (!monitor || monitor.id !== id || (monitor.estado !== "ACTIVO" && monitor.estado !== "FINALIZADO")) return null;
      actualizarLimitesMonitor(s,monitor);
      if (monitor.descartado) return null;
      var clave = String(ev.antId || "") + "_" + Number(ev.ts);
      if (monitor.pasosResueltos && monitor.pasosResueltos[clave]) {
        var previo = monitor.pasosResueltos[clave];
        if (!(monitor.eventosPaso || {})[clave]) {
          var pilotoPrevio = (monitor.participantes || {})[previo.pilotoId || ev.pilotoUid];
          registrarPasoPublicado(monitor, clave, ev, previo.pilotoId || ev.pilotoUid || "",
            pilotoPrevio, null, "Paso previamente registrado.",
            previo.estado || (previo.descartado ? "NO_CONTADA" : "CONTADA"));
          return {ignorado:true, archivo:!!archivo};
        }
        return null;
      }
      var depuracion = depurarPasosMonitor(s, monitor, !!archivo);
      if (monitor.pasosResueltos && monitor.pasosResueltos[clave])
        return {ignorado:true, archivo:!!archivo, pilotosDepurados:depuracion};
      function ignorarPaso(motivo) {
        var p = ev.pilotoUid && (monitor.participantes || {})[ev.pilotoUid];
        var paso = registrarPasoPublicado(monitor, clave, ev, pilotoId, p, null,
          motivo || motivoPasoNoContado(monitor, p, Number(ev.ts)));
        return {ignorado:true, paso:paso, archivo:!!archivo, pilotosDepurados:depuracion};
      }
      if (!ev.pilotoUid || pilotoId !== ev.pilotoUid) return ignorarPaso("Paso sin piloto identificado.");
      var pilotoYaTerminado = ev.pilotoUid && (monitor.participantes || {})[ev.pilotoUid];
      if (monitor.pasosIdentificados && pilotoYaTerminado && pilotoYaTerminado.pasoFinalTs &&
          Number(ev.ts) >= Number(pilotoYaTerminado.pasoFinalTs)) {
        return ignorarPaso("Paso posterior al último paso clasificado.");
      }
      if (archivo || monitor.estado === "FINALIZADO") {
        if (ev.sesionMonitor && ev.sesionMonitor !== id) return ignorarPaso("El paso pertenece a otra manga.");
        var pilotoFinal = ev.pilotoUid && (monitor.participantes || {})[ev.pilotoUid];
        if (pilotoFinal && pasoHistoricoValido(s, monitor, pilotoFinal, Number(ev.ts))) {
          var vueltaFinal = Number(pilotoFinal.tsUltimoPaso) >= Number(ev.ts) ?
            (monitor.modo === "RACHA" ? null : insertarPasoHistorico(s,pilotoFinal,Number(ev.ts),minMs,monitor)) :
            aplicarPaso(s,id,ev.pilotoUid,pilotoFinal,Number(ev.ts),minMs,false,true,true,monitor);
          if (vueltaFinal) {
            registrarPasoPublicado(monitor, clave, ev, ev.pilotoUid, pilotoFinal, vueltaFinal);
            vueltaFinal.pilotoId = ev.pilotoUid;
            vueltaFinal.archivo = !!archivo;
            vueltaFinal.pilotosDepurados = depuracion;
            return vueltaFinal;
          }
        }
        return ignorarPaso(motivoPasoNoContado(monitor, pilotoFinal, Number(ev.ts)));
      }
      if (!pilotoId || (!piloto && !(monitor.participantes || {})[pilotoId])) return ignorarPaso("Paso sin piloto registrado.");
      var registrado = (monitor.participantes || {})[pilotoId];
      var res = monitor.modo !== "RACHA" && ev.sesionMonitor === id && registrado && !(s.excluidos && s.excluidos[pilotoId]) && Number(registrado.tsUltimoPaso) > Number(ev.ts) && pasoHistoricoValido(s, monitor, registrado, Number(ev.ts)) ?
        insertarPasoHistorico(s,registrado,Number(ev.ts),minMs,monitor) :
        aplicarPaso(s, id, pilotoId, piloto, Number(ev.ts), minMs, false, true, false);
      if (res) {
        registrarPasoPublicado(monitor, clave, ev, pilotoId, registrado || piloto, res);
        res.pilotoId = pilotoId;
        res.pilotosDepurados = depuracion;
      } else {
        var anterior = Number(registrado && registrado.tsUltimoPaso) || 0;
        var motivo = motivoPasoNoContado(monitor, registrado || piloto, Number(ev.ts));
        if (anterior && Number(ev.ts) > anterior && Number(ev.ts) - anterior < minimoMonitor(s,monitor,minMs,false))
          motivo = "Paso dentro del antirrebote; no suma vuelta.";
        var pasoNoContado = registrarPasoPublicado(monitor, clave, ev, pilotoId, registrado || piloto, null, motivo);
        res = {ignorado:true, paso:pasoNoContado, pilotosDepurados:depuracion};
      }
      return res;
    });
  }
  var colaEventos = [], eventosEnCola = {}, procesandoEventos = false;
  function registrarEventoConReintento(base, id, ev, pilotoId, piloto, minMs, ambiguo, onError) {
    if (!ev || !Number.isSafeInteger(Number(ev.ts)) || Number(ev.ts) <= 0 || !/^[a-zA-Z0-9_-]+$/.test(String(ev.antId || ""))) {
      return Promise.reject(new Error("Paso de antena inválido"));
    }
    var clave = base + "|" + id + "|" + ev.antId + "|" + ev.ts;
    if (eventosEnCola[clave]) return eventosEnCola[clave];
    var promesa = new Promise(function(resolve, reject) {
      colaEventos.push({ clave:clave, base:base, id:id, ev:ev, pilotoId:pilotoId, piloto:piloto,
        minMs:minMs, ambiguo:ambiguo, onError:onError, resolve:resolve, reject:reject });
    });
    eventosEnCola[clave] = promesa;
    procesarColaEventos();
    return promesa;
  }
  function procesarColaEventos() {
    if (procesandoEventos || !colaEventos.length) return;
    procesandoEventos = true;
    var item = colaEventos[0];
    registrarEvento(item.base, item.id, item.ev, item.pilotoId, item.piloto, item.minMs, item.ambiguo).then(function(res) {
      var monitor = res.sala.monitor&&res.sala.monitor.id===item.id?res.sala.monitor:(res.sala.monitorHistorial||{})[item.id], paso = item.ev.antId + "_" + Number(item.ev.ts);
      if (!res.cambiado && (!monitor || monitor.id !== item.id || monitor.estado !== "ACTIVO") &&
          !(monitor && monitor.id === item.id && ((monitor.pasosResueltos || {})[paso] || (monitor.pasosPendientes || {})[paso]))) {
        colaEventos.shift(); delete eventosEnCola[item.clave]; procesandoEventos = false;
        item.reject(new Error("La sesión terminó antes de poder registrar el paso de " + item.ev.antId + " (" + item.ev.ts + ")"));
        procesarColaEventos(); return;
      }
      colaEventos.shift(); delete eventosEnCola[item.clave]; procesandoEventos = false;
      item.resolve(res); procesarColaEventos();
    }).catch(function(err) {
      if (item.onError) item.onError(err);
      procesandoEventos = false;
      setTimeout(procesarColaEventos, 2000);
    });
  }
  function pendientes(m) {
    return Object.keys(m && m.pasosPendientes || {}).map(function(id) {
      return Object.assign({ id: id }, m.pasosPendientes[id]);
    }).sort(function(a, b) { return Number(a.ts) - Number(b.ts) || a.id.localeCompare(b.id); });
  }
  function depurarPasosMonitor(s, m, archivo) {
    var lista = pendientes(m), afectados = {};
    if (!lista.length) return [];
    var inicioPendiente = lista.some(function(ev){ return Number(ev.ts) === Number(m.inicioCrono); });
    if (inicioPendiente) m.inicioCrono = 0;
    lista.forEach(function(ev) {
      var id = ev.pilotoId, p = id && (m.participantes || {})[id], ts = Number(ev.ts), resultado = null;
      if (!(m.pasosResueltos || {})[ev.id] && p && (archivo || m.estado === "FINALIZADO" || !(s.excluidos && s.excluidos[id])) && Number.isSafeInteger(ts) && ts > 0 && pasoHistoricoValido(s, m, p, ts)) {
        var minimo = minimoMonitor(s,m,0,false);
        if (Number(p.tsUltimoPaso) >= ts) resultado = m.modo === "RACHA" ? null : insertarPasoHistorico(s, p, ts, minimo,m);
        else resultado = aplicarPaso(s, m.id, id, p, ts, minimo, false, true, !!archivo || m.estado === "FINALIZADO", m);
      }
      if (resultado) afectados[id] = true;
      if (!(m.eventosPaso || {})[ev.id]) {
        var evPublicado = {ts:ts, antId:ev.antId || "", pilotoUid:id || ""};
        var previo = (m.pasosResueltos || {})[ev.id];
        registrarPasoPublicado(m, ev.id, evPublicado, previo && previo.pilotoId || (resultado ? id : ""),
          p, resultado, previo ? "Paso previamente registrado." : (resultado ? "" : motivoPasoNoContado(m, p, ts)),
          previo && (previo.estado || (previo.descartado ? "NO_CONTADA" : "CONTADA")));
      }
      delete m.pasosPendientes[ev.id];
    });
    if (inicioPendiente) {
      var inicios = Object.keys(m.participantes || {}).map(function(id) {
        var p = m.participantes[id], primera = Array.isArray(p.tiempos) && p.tiempos[0];
        return primera && Number(primera.ts) && Number(primera.ms) ? Number(primera.ts) - Number(primera.ms) : Number(p.tsUltimoPaso) || 0;
      }).filter(function(ts){ return ts >= Number(m.inicio) && ts > 0; });
      m.inicioCrono = inicios.length ? Math.min.apply(null, inicios) : 0;
    }
    if (m.holeshotPendienteManual && !m.holeshot) m.holeshotPendienteManual = false;
    return Object.keys(afectados);
  }
  function depurarPasosAntiguos(base) {
    return transaccion(base + "/sala.json", function(s) {
      var monitores = Object.assign({}, s.monitorHistorial || {});
      if (s.monitor && s.monitor.id) monitores[s.monitor.id] = s.monitor;
      var cambios = {};
      Object.keys(monitores).forEach(function(id) {
        var m = monitores[id];
        if (pendientes(m).length) cambios[id] = depurarPasosMonitor(s, m, !s.monitor || s.monitor.id !== id);
      });
      return Object.keys(cambios).length ? {monitores:cambios} : null;
    });
  }
  function prepararReloj(base) {
    return transaccion(base + "/sala.json", function(s) {
      if ((s.monitor && s.monitor.estado === "ACTIVO") ||
          ["WARMUP","VALLA_MX","SALIDA_30","EN_CURSO"].indexOf(s.estado) >= 0)
        throw new Error("Finaliza la sesión activa antes de poner el cronómetro a cero.");
      s.relojPreparado = true;
      return true;
    });
  }
  function esperarCola(base, id) {
    return Promise.all(colaEventos.filter(function(item) { return item.base === base && item.id === id; })
      .map(function(item) { return eventosEnCola[item.clave]; }));
  }
  function reemplazarManga(base, datos) {
    var mangaAnterior = null;
    return transaccion(base + "/sala.json", function(s) {
      var anterior=s.monitor;
      if(anterior&&anterior.estado==="ACTIVO")throw new Error("La manga oficial anterior sigue activa; detenla antes de iniciar otra");
      if (anterior && anterior.estado === "FINALIZADO") {
        mangaAnterior = anterior.id;
        if (!anterior.descartado) depurarPasosMonitor(s, anterior, false);
      }
      Object.keys(s.monitorHistorial || {}).forEach(function(id) {
        var m = s.monitorHistorial[id];
        if (m && pendientes(m).length) depurarPasosMonitor(s, m, true);
      });
      if(anterior&&anterior.estado==="FINALIZADO") {
        if(!s.monitorHistorial)s.monitorHistorial={};
        s.monitorHistorial[anterior.id]=copiar(anterior);
      }
      Object.keys(datos||{}).forEach(function(k){s[k]=datos[k];});
      return {monitorId:datos&&datos.monitor&&datos.monitor.id||""};
    }).then(function(res) {
      if (mangaAnterior && res.cambiado) {
        guardarClasificacion(base, mangaAnterior).catch(function(err) {
          console.error("No se pudo publicar la clasificación de la manga anterior:", err);
        });
      }
      return res;
    });
  }

  function holeshotManual(base, id, pilotoId) {
    return transaccion(base + "/sala.json", function(s) {
      var m = s.monitor, p = m && m.participantes && m.participantes[pilotoId];
      if (!m || m.id !== id || m.modo === "ENTRENAMIENTO" || (!m.holeshotPendienteManual && !(m.holeshot && m.holeshot.provisional)) || !p || (s.excluidos && s.excluidos[pilotoId])) throw new Error("No hay un Holeshot pendiente para este piloto");
      asignarHoleshot(s, pilotoId, p, m.holeshot ? m.holeshot.ts : (inicioCrono(m) || ahoraSrv()), false);
      return true;
    });
  }

  function finalizar(base, id, forzar) {
    if (colaEventos.some(function(item) { return item.base === base && item.id === id; }))
      return Promise.reject(new Error("Hay pasos pendientes de sincronizar antes de finalizar la sesión"));
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id)) return null;
      var m = s.monitor, fin = limite(m), ah = ahoraSrv();
      if (forzar && !m.cierreTs) {
        m.cierreTs = fin && fin < ah ? fin : ah;
        return { cierrePendiente: true, fin: m.cierreTs };
      }
      if (m.requiereConfirmacionDireccion) return null;
      if (!fin || ah < fin + 60000) return null;
      if (pendientes(m).length) throw new Error("Espera al procesamiento automático de los pasos antiguos.");
      if (colaEventos.some(function(item) { return item.base === base && item.id === id; }))
        throw new Error("Hay pasos pendientes de sincronizar antes de finalizar la sesión");
      m.estado = "FINALIZADO";
      m.fin = fin;
      m.excluidosClasificacion = Object.assign({_capturada:true}, s.excluidos || {});
      s.estado = "FINISHED";
      s.bandera = "CUADROS"; s.banderaTs = ah;
      s.megafonia = { id: "fin_" + id, ts: ah, texto: "Fin de sesión, bandera a cuadros", beep: true, urgente: true };
      return { fin: m.fin };
    });
  }

  function confirmarCierre(base,id) {
    if (colaEventos.some(function(item){return item.base===base && item.id===id;}))
      return Promise.reject(new Error("Hay pasos pendientes de sincronizar; espera y vuelve a confirmar."));
    return transaccion(base+"/sala.json",function(s){
      if(!vigente(s,id))throw new Error("La sesión ya no está activa.");
      var m=s.monitor, corte=limite(m), ahora=ahoraSrv();
      if(!corte || ahora<corte)throw new Error("La sesión todavía no ha llegado al límite.");
      if(pendientes(m).length)throw new Error("Espera al procesamiento automático de los pasos antiguos.");
      if(colaEventos.some(function(item){return item.base===base && item.id===id;}))
        throw new Error("Hay pasos pendientes de sincronizar; espera y vuelve a confirmar.");
      m.estado="FINALIZADO";m.fin=ahora;m.corteTiempo=corte;
      Object.keys(m.participantes||{}).forEach(function(pid){
        var p=m.participantes[pid];
        if(p && p.situacion==="ACTIVO" && !p.detencionTs && Number(p.tsUltimoPaso)>0 && Number(p.tsUltimoPaso)<corte)
          p.vueltaIncompleta=true;
      });
      m.excluidosClasificacion=Object.assign({_capturada:true},s.excluidos||{});
      m.cronica = cronicaClasificacion(lista({}, s), m);
      s.estado="FINISHED";s.bandera="CUADROS";s.banderaTs=ahora;
      s.megafonia={id:"fin_"+id,ts:ahora,texto:"Fin de sesión, bandera a cuadros",beep:true,urgente:true};
      return {fin:ahora};
    });
  }

  function esperarCierre(base, id, candidatos) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id)) throw new Error("La sesión ya no está activa.");
      var m = s.monitor, corte = limite(m);
      if (!corte || ahoraSrv() < corte) throw new Error("La sesión todavía no ha llegado al límite.");
      m.esperaFinal = { iniciada: ahoraSrv(), pilotos: {} };
      candidatos.forEach(function(pid) {
        var p = (m.participantes || {})[pid];
        if (p && p.situacion === "ACTIVO" && !p.detencionTs && !(s.excluidos || {})[pid] &&
            Number(p.tsUltimoPaso) > 0 && Number(p.tsUltimoPaso) < corte && !p.pasoFinalTs)
          m.esperaFinal.pilotos[pid] = true;
      });
      return true;
    });
  }

  function solicitarCierreDireccion(base, id) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id)) throw new Error("La sesión ya no está activa.");
      var m = s.monitor, corte = limite(m), ahora = ahoraSrv();
      m.requiereConfirmacionDireccion = true;
      if (!m.cierreTs) m.cierreTs = corte && corte < ahora ? corte : ahora;
      return {cierrePendiente:true, fin:m.cierreTs};
    });
  }

  function anularSalida(base, id) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id)) throw new Error("La salida ya no está activa.");
      var m = s.monitor, participantes = Object.keys(m.participantes || {});
      m.estado = "FINALIZADO"; m.fin = ahoraSrv(); m.descartado = true;
      m.participantes = null; m.pasosPendientes = null; m.holeshotPendienteManual = false;
      s.estado = "ESPERA"; s.tsInicio = 0; s.tsCuenta = 0; s.salidaAt = null;
      s.ultPasoTs = 0; s.ultPasoTxt = ""; s.hotlapMs = null; s.hotlapTxt = null; s.ruleta = null;
      s.megafonia = {id:"nula_" + id, ts:ahoraSrv(), texto:"Salida nula. Todos a parrilla.", beep:true, urgente:true};
      return {participantes:participantes};
    });
  }

  function configurarAutoManga(base) {
    return transaccion(base + "/sala.json", function(s) {
      s.autoManga = !s.autoManga;
      return {activo:s.autoManga};
    });
  }

  function avisarAutoManga(base, id, aviso) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id) || !s.autoManga) return null;
      var m = s.monitor, inicio = inicioCrono(m), fin = limite(m), restante = fin - ahoraSrv();
      if (!inicio || !fin || restante <= 0 ||
          (aviso === "dos" && (Number(m.duracionMin) < 2 || restante > 120000 || restante <= 60000)) ||
          (aviso === "una" && restante > 60000)) return null;
      m.avisosAuto = m.avisosAuto || {};
      if (m.avisosAuto[aviso]) return null;
      m.avisosAuto[aviso] = ahoraSrv();
      var texto = aviso === "dos" ? "Quedan dos minutos" : "Última vuelta";
      s.megafonia = {id:"auto_" + id + "_" + aviso, ts:ahoraSrv(), texto:texto, beep:true, urgente:true};
      return {texto:texto};
    });
  }

  function registrarWarmup(base, ev, piloto, minMs) {
    return transaccion(base + "/sala.json", function(s) {
      var m = s.warmupMonitor, ts = Number(ev.ts), id = ev.pilotoUid;
      if (!m || ev.sesionWarmup !== m.id || !id || !piloto ||
          (!(m.participantes || {})[id] && !esPilotoActivo(piloto, true)) ||
          ts < Number(m.inicio) || ts >= Number(m.inicio) + 180000) return null;
      var clave = String(ev.antId || "") + "_" + ts;
      if (!Number.isSafeInteger(ts) || !/^[a-zA-Z0-9_-]+$/.test(String(ev.antId || ""))) throw new Error("Paso de Warm-Up inválido.");
      if ((m.pasosResueltos || {})[clave]) return null;
      var copiaSala = Object.assign({}, s, {monitor:m});
      var resultado = aplicarPaso(copiaSala, m.id, id, piloto, ts, minMs, false, true, false);
      if (!resultado) return null;
      m.pasosResueltos = m.pasosResueltos || {};
      m.pasosResueltos[clave] = {ts:ts, pilotoId:id};
      return resultado;
    });
  }

  function marcarInicio(base, id) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id) || ahoraSrv() < Number(s.monitor.inicio) ||
          (limite(s.monitor) && ahoraSrv() >= limite(s.monitor)) ||
          (s.estado !== "VALLA_MX" && s.estado !== "SALIDA_30")) return null;
      s.estado = "EN_CURSO";
      return true;
    });
  }

  function unirse(base, id, pilotoId, piloto, moto) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id) || (s.excluidos && s.excluidos[pilotoId]) || !piloto || !piloto.nombre || !esPilotoActivo(piloto, true) || (limite(s.monitor) && ahoraSrv() >= limite(s.monitor))) return null;
      if (!s.monitor.participantes) s.monitor.participantes = {};
      if (s.monitor.participantes[pilotoId]) return null;
      s.monitor.participantes[pilotoId] = nuevoPiloto(piloto, s.monitor.modo);
      if (moto) {
        s.monitor.participantes[pilotoId].setup_snapshot = copiar(moto.setup || {});
        s.monitor.participantes[pilotoId].moto_snapshot = {
          modelo:moto.modelo || "", dorsal:moto.dorsal || "", disc:moto.disc || "",
          colores:Array.isArray(moto.colores) ? copiar(moto.colores) : []
        };
      }
      return true;
    });
  }

  function fijarSetup(base,id,pilotoId,moto) {
    return transaccion(base+"/sala.json",function(s){
      if(!vigente(s,id)||!moto||!moto.setup)return null;
      var p=s.monitor.participantes&&s.monitor.participantes[pilotoId];
      if(!p||p.setup_snapshot)return null;
      p.setup_snapshot=copiar(moto.setup);
      if(!p.moto_snapshot)p.moto_snapshot={modelo:moto.modelo||"",dorsal:moto.dorsal||"",disc:moto.disc||"",colores:Array.isArray(moto.colores)?copiar(moto.colores):[]};
      return true;
    });
  }

  function ajustar(base, id, pilotoId, tipo, cantidad, piloto) {
    return transaccion(base + "/sala.json", function(s) {
      var m = s.monitor, p = m && m.participantes && m.participantes[pilotoId], ah = ahoraSrv();
      if (m && m.id === id && !p && m.estado === "ACTIVO" && piloto && piloto.nombre) {
        if (!m.participantes) m.participantes = {};
        p = m.participantes[pilotoId] = nuevoPiloto(piloto, m.modo);
      }
      if (!m || m.id !== id || !p) throw new Error("La sesión o el piloto ya no están disponibles");
      if (tipo === "mas" || tipo === "menos") {
        if(m.modo==="ENTRENAMIENTO" && p.detencionTs)throw new Error("La tanda de este piloto ya está detenida");
        if (m.estado !== "ACTIVO" || ah < Number(m.inicio) || (limite(m) && ah >= limite(m))) throw new Error("La manga no está en curso");
        if (m.esperarPrimerPaso && !m.inicioCrono) throw new Error("Espera al primer paso detectado");
        if (tipo === "menos" && Number(p.vueltas) <= 0) throw new Error("El piloto no tiene vueltas que corregir");
        p.vueltas = Number(p.vueltas || 0) + (tipo === "mas" ? 1 : -1);
        p.correccionTs = ah; p.correccion = tipo; p.tsClasificacion = ah;
        if (tipo === "mas" && !p.vueltaInvalidada && !caducada(s, p, ah)) { p.tsUltimoPaso = ah; p.baseManual = true; }
      } else {
        if (m.modo === "ENTRENAMIENTO") throw new Error("No se aplican sanciones en entrenamiento");
        if (ah < Number(m.inicio)) throw new Error("La sesión todavía no ha comenzado");
        if ((tipo === "segundos" || tipo === "vueltas") &&
            (!Number.isFinite(cantidad) || cantidad <= 0 || (tipo === "vueltas" && !Number.isInteger(cantidad)))) throw new Error("Cantidad de sanción inválida");
        if (tipo === "segundos") p.sancionMs = (Number(p.sancionMs) || 0) + cantidad * 1000;
        else if (tipo === "vueltas") p.sancionVueltas = (Number(p.sancionVueltas) || 0) + cantidad;
        else if (tipo === "retirar") { if (p.situacion === "RETIRADO") return null; p.situacion = "RETIRADO"; }
        else if (tipo === "descalificar") { if (p.situacion === "DESCALIFICADO") return null; p.situacion = "DESCALIFICADO"; }
        else throw new Error("Sanción desconocida");
      }
      p.revision = (Number(p.revision) || 0) + 1;
      return { piloto: copiar(p) };
    });
  }

  function excluirPiloto(base, id, pilotoId) {
    return transaccion(base + "/sala.json", function(s) {
      if (!s.monitor || s.monitor.id !== id) throw new Error("La sesión ha cambiado; actualiza la lista de pilotos");
      if (!s.excluidos) s.excluidos = {};
      if (s.excluidos[pilotoId]) return null;
      s.excluidos[pilotoId] = true;
      return true;
    });
  }

  function detenerEntrenamiento(base,id,pilotoId,moto) {
    return transaccion(base + "/sala.json",function(s){
      var m=s.monitor,p=m&&(m.participantes||{})[pilotoId];
      if(!vigente(s,id) || m.modo!=="ENTRENAMIENTO" || !p || p.situacion!=="ACTIVO" || ahoraSrv()<Number(m.inicio))
        throw new Error("No hay una tanda de entrenamiento activa para este piloto");
      if(p.detencionTs)return null;
      p.detencionTs=ahoraSrv();
      if(!p.setup_snapshot && moto && moto.setup)p.setup_snapshot=copiar(moto.setup);
      if(!p.moto_snapshot && moto)p.moto_snapshot={modelo:moto.modelo||"",dorsal:moto.dorsal||"",disc:moto.disc||"",colores:copiar(moto.colores||[])};
      p.revision=(Number(p.revision)||0)+1;
      return {piloto:copiar(p)};
    });
  }
  function descartar(base, id) {
    return transaccion(base + "/sala.json", function(s) {
      if (!s.monitor || s.monitor.id !== id || s.monitor.estado !== "FINALIZADO") throw new Error("La sesión ya no está disponible");
      s.monitor.participantes = null; s.monitor.descartado = true;
      return true;
    });
  }

  function proyectar(base, monitor, pilotoId) {
    var valor = monitor.participantes && monitor.participantes[pilotoId];
    if (!valor) return Promise.resolve();
    return transaccion(base + "/pilotos/" + encodeURIComponent(pilotoId) + ".json", function(p) {
      if (!p.nombre) return null;
      var inicioAnterior = Number(p.monitorInicio) || 0;
      if (inicioAnterior > Number(monitor.inicio)) return null;
      if (inicioAnterior === Number(monitor.inicio) && Number(p.monitorRevision || 0) >= Number(valor.revision || 0)) return null;
      p.monitorInicio = Number(monitor.inicio); p.monitorRevision = Number(valor.revision || 0);
      p.monitorLegacyTs = null;
      p.vueltas = Number(valor.vueltas) || 0; p.ultimaMs = Number(valor.ultimaMs) || 0;
      p.ultimaTs = Number(valor.ultimaTs) || 0; p.ultimaManual = !!valor.ultimaManual;
      p.mejorMs = Number(valor.mejorMs) || 0; p.tsUltimoPaso = Number(valor.tsUltimoPaso) || 0;
      p.vueltaInvalidada = !!valor.vueltaInvalidada; p.invalidacionTs = Number(valor.invalidacionTs) || 0;
      p.caidas = Number(valor.caidas) || 0; p.vidas = Number.isInteger(valor.vidas) ? valor.vidas : p.vidas;
      p.sancionMs = Number(valor.sancionMs) || 0; p.rachaLimpia = Number(valor.rachaLimpia) || 0;
      p.multiplicadorRacha = Number(valor.multiplicadorRacha) || 1; p.puntosRacha = Number(valor.puntosRacha) || 0;
      p.eliminado = valor.situacion !== "ACTIVO";
      return true;
    });
  }

  function limpiarPiloto(base, pilotoId, monitor) {
    return transaccion(base + "/pilotos/" + encodeURIComponent(pilotoId) + ".json", function(p) {
      if (!p.nombre) return null;
      if (monitor && Number(p.monitorInicio || 0) > Number(monitor.inicio)) return null;
      Object.assign(p, { vueltas: 0, ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, vueltaInvalidada: false, invalidacionTs: 0, sensorOk: false, eliminado: false });
      p.monitorLegacyTs = null;
      if (monitor) { p.monitorInicio = Number(monitor.inicio); p.monitorRevision = Number.MAX_SAFE_INTEGER; }
      return true;
    });
  }

  function lista(pilotos, sala) {
    var m = sala && sala.monitor;
    if (!m || !m.id) return null;
    var participantes = Object.assign({}, m.participantes || {});
    if (m.estado === "ACTIVO") Object.keys(pilotos || {}).forEach(function(id) {
    if (!(sala.excluidos && sala.excluidos[id]) && !participantes[id] && pilotos[id] && pilotos[id].nombre && esPilotoActivo(pilotos[id], true)) participantes[id] = nuevoPiloto(pilotos[id], m.modo);
    });
    var excluidos = m.estado === "FINALIZADO" && m.excluidosClasificacion ? m.excluidosClasificacion : sala.excluidos;
    var lista = Object.keys(participantes).filter(function(id) { return !(excluidos && excluidos[id]); }).map(function(id) {
      var vivo = (pilotos || {})[id] || {}, p = participantes[id];
      var valores=Array.isArray(p.tiempos)?p.tiempos:[], validos=valores.map(function(v){return v&&typeof v==="object"?(v.manual||v.invalidada||v.incidente?NaN:Number(v.ms)):Number(v);}).filter(function(v){return Number.isFinite(v)&&v>0;});
      var consistencia=validos.length<2?Infinity:Math.max.apply(null,validos)-Math.min.apply(null,validos)+(Number(p.caidas)||0)*15000;
      return Object.assign({}, vivo, p, { id: id, enPista:vivo.enPista, tsActivo:vivo.tsActivo, indiceConsistenciaMs:consistencia,
        activo: !!esPilotoActivo(vivo, true) && !p.detencionTs,
        eliminado: p.situacion !== "ACTIVO",
        vueltasClasificacion: Math.max(0, Number(p.vueltas || 0) - Number(p.sancionVueltas || 0)) });
    });
    if (m.modo === "ENTRENAMIENTO") return lista.sort(function(a,b){ return a.nombre.localeCompare(b.nombre); });
    lista.sort(function(a, b) {
      var situacion = (a.eliminado ? 1 : 0) - (b.eliminado ? 1 : 0);
      if (situacion) return situacion;
      if (m.modo === "REY" || m.modo === "SUPERPOLE") {
        return (a.mejorMs ? a.mejorMs + Number(a.sancionMs || 0) : Infinity) - (b.mejorMs ? b.mejorMs + Number(b.sancionMs || 0) : Infinity);
      }
      if (m.modo === "RACHA") return (Number(b.puntosRacha)||0)-(Number(a.puntosRacha)||0) || (Number(b.vueltas)||0)-(Number(a.vueltas)||0);
      if (m.modo === "CONSISTENCIA") return a.indiceConsistenciaMs-b.indiceConsistenciaMs || (Number(b.vueltas)||0)-(Number(a.vueltas)||0);
      if (m.modo === "CAIDA10") return b.vueltasClasificacion-a.vueltasClasificacion ||
        (Number(a.tsClasificacion||a.tsUltimoPaso)+Number(a.sancionMs||0))-(Number(b.tsClasificacion||b.tsUltimoPaso)+Number(b.sancionMs||0));
      var ta = Number(a.tsClasificacion || a.tsUltimoPaso), tb = Number(b.tsClasificacion || b.tsUltimoPaso);
      return b.vueltasClasificacion - a.vueltasClasificacion ||
        (ta ? ta + Number(a.sancionMs || 0) : Infinity) -
        (tb ? tb + Number(b.sancionMs || 0) : Infinity);
    });
    return lista;
  }

  function cronicaClasificacion(pilotos, m) {
    var grupos={};
    pilotos.forEach(function(p){
      var disc=mxCategoriaParticipante(p);
      (grupos[disc] || (grupos[disc]=[])).push(p);
    });
    return Object.keys(grupos).map(function(disc){
      return "Clasificación " + disc + ": " + grupos[disc].map(function(p,i){
        return (i+1) + ". #" + p.dorsal + " " + p.nombre + ", " + p.vueltasClasificacion + " vueltas" +
          (p.mejorMs ? ", mejor " + fmt(p.mejorMs) : "");
      }).join("; ");
    }).join(". ") + (m.holeshot ? ". Holeshot: #" + m.holeshot.dorsal + " " + m.holeshot.nombre : "");
  }

  function guardarClasificacion(base, id) {
    return fetchMonitor(base + "/sala.json", {cache:"no-store"}).then(function(r) {
      if (!r.ok) throw new Error("No se pudo leer la manga: HTTP " + r.status);
      return r.json();
    }).then(function(sala) {
      var m = sala && sala.monitor && sala.monitor.id === id ? sala.monitor : (sala && sala.monitorHistorial || {})[id];
      if (!m || m.estado !== "FINALIZADO" || m.descartado || m.modo === "ENTRENAMIENTO") return false;
      depurarPasosMonitor(sala, m, !sala.monitor || sala.monitor.id !== id);
      var pilotos = lista({}, Object.assign({}, sala, {monitor:m})), puntos = [25,22,20,18,16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1];
      var pasos = Object.keys(m.eventosPaso || {}).map(function(clave) { return m.eventosPaso[clave]; })
        .sort(function(a,b) { return Number(a.ts) - Number(b.ts) || String(a.id).localeCompare(String(b.id)); });
      var posiciones={};
      var data = {ts:Number(m.fin) || ahoraSrv(), revision:Number(m.revisionClasificacion) || 0, cronica:cronicaClasificacion(pilotos, m),
        pasos:pasos,
        res:pilotos.map(function(p) {
          var disc=mxCategoriaParticipante(p), posicion=posiciones[disc] || 0;
          posiciones[disc]=posicion+1;
          var basePuntos = p.situacion === "DESCALIFICADO" ? 0 : (puntos[posicion] || 1);
          var extra = basePuntos && m.holeshot && m.holeshot.id === p.id && !m.holeshot.provisional ? 1 : 0;
          return {id:p.id, nombre:p.nombre, dorsal:p.dorsal || "1", disc:disc, puntos:basePuntos + extra,
            puntosPosicion:basePuntos, puntosHoleshot:extra, vtas:p.vueltasClasificacion, mejorMs:Number(p.mejorMs) || 0,
            tiempos:Array.isArray(p.tiempos)?p.tiempos:[], vueltaIncompleta:!!p.vueltaIncompleta};
        })};
      var url = base + "/campeonato/m_" + encodeURIComponent(id) + ".json";
      function escribir(intento) {
        if (intento >= 15) throw new Error("Demasiados cambios simultáneos en la clasificación.");
        return fetchMonitor(url, {headers:{"X-Firebase-ETag":"true"}, cache:"no-store"}).then(function(r) {
          if (!r.ok) throw new Error("No se pudo consultar la clasificación: HTTP " + r.status);
          var etag = r.headers.get("ETag");
          if (!etag) throw new Error("Firebase no devolvió ETag para la clasificación.");
          return r.json().then(function(anterior) {
            if (anterior && Number(anterior.revision) > data.revision) throw new Error("La clasificación tiene una revisión más reciente; vuelve a intentarlo.");
            if (anterior && JSON.stringify(anterior) === JSON.stringify(data)) return {id:id, revision:data.revision};
            return fetchMonitor(url, {method:"PUT", headers:{"if-match":etag, "Content-Type":"application/json"}, body:JSON.stringify(data)}).then(function(res) {
              if (res.status === 412) return escribir(intento + 1);
              if (!res.ok) throw new Error("No se pudo guardar la clasificación: HTTP " + res.status);
              return {id:id, revision:data.revision};
            });
          });
        });
      }
      return escribir(0);
    });
  }
  var guardadosAutomaticos = {};
  function guardarClasificacionAutomatica(base, m, onError, onSuccess) {
    if (!m || !m.id || m.estado !== "FINALIZADO" || m.descartado || m.modo === "ENTRENAMIENTO") return;
    var clave = base + "|" + m.id, firma = JSON.stringify(m), estado = guardadosAutomaticos[clave] || {};
    if (estado.pendiente || estado.firma === firma || Date.now() < (estado.reintento || 0)) return;
    estado.pendiente = true; guardadosAutomaticos[clave] = estado;
    guardarClasificacion(base, m.id).then(function(resultado) {
      estado.firma = firma;
      if (onSuccess) onSuccess(resultado);
    }).catch(function(err) {
      estado.reintento = Date.now() + 5000;
      if (onError) onError(err);
      else console.error("No se pudo guardar la clasificación:", err);
    }).finally(function() { estado.pendiente = false; });
  }

  return { crear: crear, registrar: registrar, registrarWarmup:registrarWarmup, esperarCierre:esperarCierre, solicitarCierreDireccion:solicitarCierreDireccion, esperarCola:esperarCola, anularSalida:anularSalida, configurarAutoManga:configurarAutoManga, avisarAutoManga:avisarAutoManga, detenerEntrenamiento:detenerEntrenamiento, marcarIncidente:marcarIncidente, marcarIncidenteAmistoso:marcarIncidenteAmistoso, marcarCaida:marcarCaida, marcarCaidaPiloto:marcarCaidaPiloto, ajustarVueltaModo:ajustarVueltaModo, solicitarCierreAmistoso:solicitarCierreAmistoso, encolarPasoAmistoso:encolarPasoAmistoso, resolverPasoAmistoso:resolverPasoAmistoso, registrarEvento: registrarEvento, registrarEventoConReintento:registrarEventoConReintento, pendientes: pendientes, depurarPasosAntiguos:depurarPasosAntiguos, prepararReloj:prepararReloj, reemplazarManga:reemplazarManga, invalidarCaducadas: invalidarCaducadas, vigilar: vigilar, vigilarAmistosa: vigilarAmistosa, caducada: caducada, minimoVuelta:minimoVuelta, maximoVuelta: maximoVuelta, holeshotManual: holeshotManual, finalizar: finalizar, confirmarCierre:confirmarCierre, marcarInicio: marcarInicio, unirse: unirse, fijarSetup:fijarSetup, ajustar: ajustar, excluirPiloto: excluirPiloto, descartar: descartar, lista: lista, inicioCrono: inicioCrono, limite: limite, proyectar: proyectar, limpiarPiloto: limpiarPiloto, guardarClasificacion:guardarClasificacion, guardarClasificacionAutomatica:guardarClasificacionAutomatica };
})();
