var mxMonitor = (function() {
  function copiar(valor) { return JSON.parse(JSON.stringify(valor)); }

  function transaccion(url, modificar, intento) {
    intento = intento || 0;
    if (intento >= 15) return Promise.reject(new Error("Demasiados cambios simultáneos; inténtalo de nuevo"));
    return fetch(url, { headers: { "X-Firebase-ETag": "true" }, cache: "no-store" }).then(function(res) {
      if (!res.ok) throw new Error("Lectura Firebase: HTTP " + res.status);
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag");
      return res.json().then(function(sala) {
        sala = sala || {};
        var resultado = modificar(sala);
        if (!resultado) return { cambiado: false, sala: sala };
        return fetch(url, {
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

  function nuevoPiloto(p) {
    return {
      nombre: p.nombre || "Piloto", dorsal: p.dorsal || "1", vueltas: 0,
      ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, tiempos: [],
      sancionMs: 0, sancionVueltas: 0, situacion: "ACTIVO", revision: 0
    };
  }

  function crear(inicio, duracion, modo, pilotos, excluidos) {
    var participantes = {};
    Object.keys(pilotos || {}).forEach(function(id) {
      var p = pilotos[id];
      if (!(excluidos && excluidos[id]) && p && p.nombre && esPilotoActivo(p, true)) participantes[id] = nuevoPiloto(p);
    });
    return { id: String(inicio) + "_" + Math.random().toString(36).slice(2, 8),
      inicio: inicio, duracionMin: duracion, modo: modo, estado: "ACTIVO",
      esperarPrimerPaso: modo !== "ENTRENAMIENTO", inicioCrono: modo === "ENTRENAMIENTO" ? inicio : 0,
      holeshotAsignado: false, participantes: participantes, creado: ahoraSrv() };
  }

  function vigente(s, id) { return s.monitor && s.monitor.id === id && s.monitor.estado === "ACTIVO"; }
  function inicioCrono(m) { return m.esperarPrimerPaso ? Number(m.inicioCrono) || 0 : Number(m.inicioCrono || m.inicio) || 0; }
  function limite(m) { var inicio = inicioCrono(m); return inicio && Number(m.duracionMin) > 0 ? inicio + Number(m.duracionMin) * 60000 : 0; }

  function asignarHoleshot(s, pilotoId, p, ts) {
    var m = s.monitor;
    m.holeshotAsignado = true; m.holeshot = { id: pilotoId, nombre: p.nombre, dorsal: p.dorsal, ts: ts };
    m.holeshotPendienteManual = false;
    s.megafonia = { id: "hs_" + m.id, ts: ahoraSrv(), texto: "¡Holeshot para el dorsal " + p.dorsal + ", " + p.nombre + "!", beep: true, urgente: true };
  }

  function registrar(base, id, pilotoId, piloto, ts, minMs, esManual, identificable) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id) || (s.excluidos && s.excluidos[pilotoId]) || !esPilotoActivo(piloto, true)) return null;
      var m = s.monitor, fin = limite(m), ah = ahoraSrv();
      if (ts < Number(m.inicio) || (fin && (ts >= fin || ah >= fin))) return null;
      if (!m.participantes) m.participantes = {};
      var p = m.participantes[pilotoId] || nuevoPiloto(piloto);
      if (p.situacion !== "ACTIVO") return null;
      if (m.esperarPrimerPaso && !m.inicioCrono) {
        if (esManual) return null;
        m.inicioCrono = ts;
        if (m.modo !== "ENTRENAMIENTO" && !m.holeshotAsignado) {
          if (identificable === false) m.holeshotPendienteManual = true;
          else asignarHoleshot(s, pilotoId, p, ts);
        }
      }
      if (m.esperarPrimerPaso && !p.tsUltimoPaso) {
        if (esManual) return null;
        p.tsUltimoPaso = ts; p.revision = (Number(p.revision) || 0) + 1;
        m.participantes[pilotoId] = p;
        s.ultPasoTs = ts; s.ultPasoTxt = p.nombre + " #" + p.dorsal + " (crono iniciado)";
        return { piloto: copiar(p), inicio: true };
      }
      var anterior = Number(p.tsUltimoPaso) || Number(m.inicio);
      if (ts <= anterior || ts - anterior < minMs) return null;
      var lap = ts - anterior, manual = !!p.baseManual, mejorAnterior = Number(p.mejorMs) || 0;
      p.vueltas = (Number(p.vueltas) || 0) + 1;
      p.tsUltimoPaso = ts; p.tsClasificacion = ts;
      p.ultimaMs = lap; p.ultimaTs = ts;
      p.ultimaManual = manual;
      p.baseManual = false;
      if (!manual && (!mejorAnterior || lap < mejorAnterior)) p.mejorMs = lap;
      if (!Array.isArray(p.tiempos)) p.tiempos = [];
      p.tiempos.push({ ms: lap, ts: ts, manual: manual });
      p.revision = (Number(p.revision) || 0) + 1;
      m.participantes[pilotoId] = p;
      s.ultPasoTs = ts;
      s.ultPasoTxt = p.nombre + " #" + p.dorsal + " (" + (manual ? "tiempo manual" : fmt(lap)) + ")";
      if (!manual && (!Number(s.hotlapMs) || lap < Number(s.hotlapMs))) {
        s.hotlapMs = lap; s.hotlapTxt = p.nombre + " — " + fmt(lap);
      }
      return { piloto: copiar(p), lap: lap, manual: manual, mejorAnterior: mejorAnterior };
    });
  }

  function holeshotManual(base, id, pilotoId) {
    return transaccion(base + "/sala.json", function(s) {
      var m = s.monitor, p = m && m.participantes && m.participantes[pilotoId];
      if (!m || m.id !== id || m.modo === "ENTRENAMIENTO" || m.holeshotAsignado || !m.holeshotPendienteManual || !p || (s.excluidos && s.excluidos[pilotoId])) throw new Error("No hay un Holeshot pendiente para este piloto");
      asignarHoleshot(s, pilotoId, p, ahoraSrv());
      return true;
    });
  }

  function finalizar(base, id, forzar) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id)) return null;
      var m = s.monitor, fin = limite(m), ah = ahoraSrv();
      if (!forzar && (!fin || ah < fin)) return null;
      m.estado = "FINALIZADO";
      m.fin = forzar ? ah : fin;
      s.estado = "FINISHED";
      s.bandera = "CUADROS"; s.banderaTs = ah;
      s.megafonia = { id: "fin_" + id, ts: ah, texto: "Fin de sesión, bandera a cuadros", beep: true, urgente: true };
      return { fin: m.fin };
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

  function unirse(base, id, pilotoId, piloto) {
    return transaccion(base + "/sala.json", function(s) {
      if (!vigente(s, id) || (s.excluidos && s.excluidos[pilotoId]) || !piloto || !piloto.nombre || !esPilotoActivo(piloto, true) || (limite(s.monitor) && ahoraSrv() >= limite(s.monitor))) return null;
      if (!s.monitor.participantes) s.monitor.participantes = {};
      if (s.monitor.participantes[pilotoId]) return null;
      s.monitor.participantes[pilotoId] = nuevoPiloto(piloto);
      return true;
    });
  }

  function ajustar(base, id, pilotoId, tipo, cantidad, piloto) {
    return transaccion(base + "/sala.json", function(s) {
      var m = s.monitor, p = m && m.participantes && m.participantes[pilotoId], ah = ahoraSrv();
      if (m && m.id === id && !p && m.estado === "ACTIVO" && piloto && piloto.nombre) {
        if (!m.participantes) m.participantes = {};
        p = m.participantes[pilotoId] = nuevoPiloto(piloto);
      }
      if (!m || m.id !== id || !p) throw new Error("La sesión o el piloto ya no están disponibles");
      if (tipo === "mas" || tipo === "menos") {
        if (m.estado !== "ACTIVO" || ah < Number(m.inicio) || (limite(m) && ah >= limite(m))) throw new Error("La manga no está en curso");
        if (m.esperarPrimerPaso && !m.inicioCrono) throw new Error("Espera al primer paso detectado");
        if (tipo === "menos" && Number(p.vueltas) <= 0) throw new Error("El piloto no tiene vueltas que corregir");
        p.vueltas = Number(p.vueltas || 0) + (tipo === "mas" ? 1 : -1);
        p.correccionTs = ah; p.correccion = tipo; p.tsClasificacion = ah;
        if (tipo === "mas") { p.tsUltimoPaso = ah; p.baseManual = true; }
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
      p.eliminado = valor.situacion !== "ACTIVO";
      return true;
    });
  }

  function limpiarPiloto(base, pilotoId, monitor) {
    return transaccion(base + "/pilotos/" + encodeURIComponent(pilotoId) + ".json", function(p) {
      if (!p.nombre) return null;
      if (monitor && Number(p.monitorInicio || 0) > Number(monitor.inicio)) return null;
      Object.assign(p, { vueltas: 0, ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, sensorOk: false, eliminado: false });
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
      if (!(sala.excluidos && sala.excluidos[id]) && !participantes[id] && pilotos[id] && pilotos[id].nombre && esPilotoActivo(pilotos[id], true)) participantes[id] = nuevoPiloto(pilotos[id]);
    });
    var lista = Object.keys(participantes).filter(function(id) { return !(sala.excluidos && sala.excluidos[id]); }).map(function(id) {
      var vivo = (pilotos || {})[id] || {}, p = participantes[id];
      return Object.assign({}, vivo, p, { id: id, activo: !!esPilotoActivo(vivo, true),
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
      var ta = Number(a.tsClasificacion || a.tsUltimoPaso), tb = Number(b.tsClasificacion || b.tsUltimoPaso);
      return b.vueltasClasificacion - a.vueltasClasificacion ||
        (ta ? ta + Number(a.sancionMs || 0) : Infinity) -
        (tb ? tb + Number(b.sancionMs || 0) : Infinity);
    });
    return lista;
  }

  return { crear: crear, registrar: registrar, holeshotManual: holeshotManual, finalizar: finalizar, marcarInicio: marcarInicio, unirse: unirse, ajustar: ajustar, descartar: descartar, lista: lista, inicioCrono: inicioCrono, limite: limite, proyectar: proyectar, limpiarPiloto: limpiarPiloto };
})();
