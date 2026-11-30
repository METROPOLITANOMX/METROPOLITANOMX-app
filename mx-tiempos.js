(function() {
  var _s = mxGar._s;

  function drawCheckered(cx, y, h) {
    var sz = 16;
    for (var x = 0; x < 720; x += sz) {
      cx.fillStyle = ((x / sz) % 2 === 0) ? "#ffc107" : "#181a20";
      cx.fillRect(x, y, sz, h);
    }
  }

  function agruparVueltasDia(d) {
    var vueltas = Array.isArray(d.vtas) ? d.vtas : [], cursor = 0, grupos = [];
    var tandas = Array.isArray(d.tandas) ? d.tandas.slice().sort(function(a,b){ return Number(a && a.desde) - Number(b && b.desde); }) : [];
    tandas.forEach(function(t) {
      if (!t || typeof t !== "object") return;
      var desde = Number(t && t.desde), hasta = Number(t && t.hasta);
      if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < cursor || hasta <= desde || hasta > vueltas.length) return;
      if (desde > cursor) grupos.push({ desde:cursor, hasta:desde });
      grupos.push({ desde:desde, hasta:hasta, circuito:t.circuito, metros:t.metros, inicio:t.inicio });
      cursor = hasta;
    });
    if (cursor < vueltas.length) grupos.push({ desde:cursor, hasta:vueltas.length });
    return grupos;
  }
  function renderHistorialDia(d, indice) {
    var vueltas = Array.isArray(d.vtas) ? d.vtas : [], validas = vueltas.filter(function(v){ return Number.isFinite(Number(v)) && Number(v) > 0; }).map(Number);
    var mejor = validas.length ? Math.min.apply(null, validas) : 0;
    var html = '<div class="hist-dia"><details data-hist="dia-' + indice + '"><summary><b>' + esc(d.fecha) + '</b> · ' + vueltas.length + ' vueltas <span>Mejor: ' + fmt(mejor) + '</span></summary>';
    agruparVueltasDia(d).forEach(function(t, n) {
      var tiempos = vueltas.slice(t.desde, t.hasta), numeros = tiempos.map(Number).filter(function(v){ return Number.isFinite(v) && v > 0; });
      var best = numeros.length ? Math.min.apply(null, numeros) : 0, metros = Number(t.metros);
      var titulo = t.circuito ? 'Tanda · ' + esc(t.circuito) : 'Vueltas anteriores · tanda no registrada';
      if (Number(t.inicio) > 0) titulo += ' · ' + esc(new Date(Number(t.inicio)).toLocaleTimeString("es-ES", {hour:"2-digit", minute:"2-digit"}));
      html += '<details class="hist-tanda" data-hist="tanda-' + indice + '-' + n + '"><summary>' + titulo + ' · ' + tiempos.length + ' vueltas · Mejor ' + fmt(best) + '</summary>';
      html += '<div class="hist-columnas"><span>VUELTA</span><span>TIEMPO</span><span>DIF. MEJOR</span><span>MEDIA</span></div>';
      html += tiempos.map(function(ms, ix) {
        var lap = Number(ms), valido = Number.isFinite(lap) && lap > 0;
        var dif = valido && best ? (lap === best ? 'MEJOR' : '+' + ((lap - best) / 1000).toFixed(2) + ' s') : '—';
        var velocidad = valido && Number.isFinite(metros) && metros > 0 ? (metros * 3600 / lap).toFixed(1) + ' km/h' : '—';
        return '<div class="hist-vuelta"><span>' + (ix + 1) + '</span><b>' + (valido ? fmt(lap) : '—') + '</b><span' + (dif === 'MEJOR' ? ' class="tv-vr"' : '') + '>' + dif + '</span><span>' + velocidad + '</span></div>';
      }).join("");
      if (!(Number.isFinite(metros) && metros > 0)) html += '<div class="hist-nota">Velocidad no disponible: distancia del circuito no registrada.</div>';
      html += '</details>';
    });
    return html + '</details><button onclick="vibrar();mxGar.pngDia(' + indice + ')" style="background:#ffc107;color:#000;padding:5px 8px;font-size:10px">PNG</button></div>';
  }

  Object.assign(mxGar, {
    actualizarRango: function() {
      var tot = _s.hist.reduce(function(s, d){ return s + (d.vtas ? d.vtas.length : 0); }, 0);
      var rng = tot >= 400 ? "LEYENDA MX" : (tot >= 150 ? "PRO RIDER" : (tot >= 50 ? "AMATEUR" : "ROOKIE"));
      ["badgeRango", "badgeRangoDir"].forEach(function(id){ var el = document.getElementById(id); if (el) el.textContent = rng; });
      return { tot: tot, rng: rng };
    },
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
        if (_s.cfg.onSpeak && (!_s.cfg.isDirSilent || !_s.cfg.isDirSilent())) _s.cfg.onSpeak(vozEntreno);
        return;
      }
      var fmtDeltaVoz = function(ms) {
        var dTot = Math.max(1, Math.round(ms / 100));
        if (dTot < 10) return dTot + (dTot === 1 ? " decima" : " decimas");
        var sg = Math.floor(dTot / 10), dc = dTot % 10;
        return sg + (sg === 1 ? " segundo" : " segundos") + (dc > 0 ? (" y " + dc + (dc === 1 ? " decima" : " decimas")) : "");
      };
      var todas = []; _s.hist.forEach(function(d){ if (Array.isArray(d.vtas)) todas = todas.concat(d.vtas); });
      var mejorHist = todas.length ? Math.min.apply(null, todas) : 0, esRP = (!mejorHist || lap < mejorHist);
      var p1 = pils[0], root = _s.cfg.getRoot(), v = ((root.pilotos || {})[_s.cfg.uid] || {}).vueltas || 1;
      var difH = "Ultima: " + fmt(lap), difB = fmt(lap), voz = "Vuelta " + v + ", " + fmtVoz(lap);
      if (esRP && v > 1 && mejorHist > 0) {
        voz += ", record personal, " + fmtDeltaVoz(mejorHist - lap) + " menos";
        difH = "Ultima: <span class='tv-rp'>" + fmt(lap) + " (-" + ((mejorHist - lap) / 1000).toFixed(2) + "s 🟢 RP)</span>";
        difB = "-" + ((mejorHist - lap) / 1000).toFixed(2) + "s 🟢";
        mxBeep(1150, 140); flashRecord("RP");
      } else if (p1 && p1.mejorMs) {
        var dL = lap - Number(p1.mejorMs);
        if (dL <= 0) {
          voz += ", vuelta rapida de pista";
          difH = "Ultima: <span class='tv-vr'>" + fmt(lap) + " (VUELTA RAPIDA 👑)</span>";
          difB = "LIDER 👑"; mxBeep(1280, 180); flashRecord("VR");
        } else {
          voz += ", a " + fmtDeltaVoz(dL) + " del mejor";
          difH = "Ultima: <span class='tv-lag'>" + fmt(lap) + " (+" + (dL / 1000).toFixed(2) + "s)</span>";
          difB = "+" + (dL / 1000).toFixed(2) + "s";
        }
      }
      var elD = document.getElementById(lblDeltaId), elB = document.getElementById(deltaBolId);
      if (elD) elD.innerHTML = difH;
      if (elB) elB.textContent = difB;
      if (_s.cfg.onSpeak && (!_s.cfg.isDirSilent || !_s.cfg.isDirSilent())) _s.cfg.onSpeak(voz);

      var hoy = new Date().toLocaleDateString("es-ES");
      if (!_s.hist.length || _s.hist[_s.hist.length - 1].fecha !== hoy) _s.hist.push({ fecha: hoy, vtas: [] });
      var dia = _s.hist[_s.hist.length - 1], inicioTanda = Number(salaActual.monitor && salaActual.monitor.inicio || salaActual.tsInicio || 0);
      var idTanda = salaActual.monitor && salaActual.monitor.id ? "monitor:" + salaActual.monitor.id : (inicioTanda > 0 ? "salida:" + inicioTanda : "");
      var infoCircuito = _s.cfg.getCircMeta ? _s.cfg.getCircMeta() : null;
      if (idTanda) {
        if (!Array.isArray(dia.tandas)) dia.tandas = [];
        var ultimaTanda = dia.tandas[dia.tandas.length - 1];
        if (!ultimaTanda || ultimaTanda.id !== idTanda || ultimaTanda.circId !== _s.cfg.circId || ultimaTanda.hasta !== dia.vtas.length) {
          ultimaTanda = { id:idTanda, circId:_s.cfg.circId, circuito:_s.cfg.circNom, inicio:inicioTanda, desde:dia.vtas.length, hasta:dia.vtas.length, metros:infoCircuito && infoCircuito.metrosConocidos ? Number(infoCircuito.metros) : null };
          dia.tandas.push(ultimaTanda);
        }
        if (!ultimaTanda.metros && infoCircuito && infoCircuito.metrosConocidos) ultimaTanda.metros = Number(infoCircuito.metros);
        ultimaTanda.hasta++;
      }
      dia.vtas.push(lap);
      localStorage.setItem("mxp_hist_" + _s.cfg.uid, JSON.stringify(_s.hist));
      _s.motos[_s.idx].vtas = (_s.motos[_s.idx].vtas || 0) + 1;
      localStorage.setItem("mxp_gar_" + _s.cfg.uid, JSON.stringify(_s.motos));
      this.actualizarRango();

      var mAct = _s.motos[_s.idx] || _s.motos[0], cm = _s.cfg.getCircMeta ? _s.cfg.getCircMeta() : { metros: 200, factor: 1 };
      var totM = _s.hist.reduce(function(s, d){ return s + (d.vtas ? d.vtas.length : 0); }, 0);
      var medM = totM ? (_s.hist.reduce(function(s, d){ return s + d.vtas.reduce(function(a, b){ return a + b; }, 0); }, 0) / totM) : lap;
      var regM = medM > 0 ? Math.max(50, Math.min(100, Math.round((mej / medM) * 100))) : 100;
      fetch(FB_ROOT + "/mundial/" + _s.cfg.uid + "_" + _s.cfg.circId + ".json", {
        method: "PUT",
        body: JSON.stringify({
          nombre: _s.cfg.getNom(), circuito: _s.cfg.circNom, disc: mAct.disc || "MX", dorsal:mAct.dorsal || "1", colores:mAct.colores || [],
          sup: (mAct.disc === "SM" ? "SM Asfalto" : (mAct.disc === "MIXTO" ? "Mixto" : "MX Tierra")),
          mejorMs: mej, teorico200Ms: Math.round(mej * (200 / (cm.metros || 200)) / (cm.factor || 1)),
          velKmh: Number((((cm.metros || 200) / (mej / 1000)) * 3.6).toFixed(1)),
          regPct: regM, setupTxt: mxGar._setupTxt(mAct), ts: ahoraSrv()
        })
      }).catch(function(){});
    },
    pintarTiempos: function() {
      var stM = document.getElementById("stMejor"); if (!stM) return;
      var infoR = this.actualizarRango(), todas = [];
      _s.hist.forEach(function(d){ if (Array.isArray(d.vtas)) todas = todas.concat(d.vtas); });
      var mej = todas.length ? Math.min.apply(null, todas) : 0, med = todas.length ? (todas.reduce(function(a, b){ return a + b; }, 0) / todas.length) : 0;
      var pilotoActual = (_s.cfg.getRoot().pilotos || {})[_s.cfg.uid] || {}, datosSectores = pilotoActual.sectores || {};
      var parciales = Array.isArray(datosSectores.parciales) && datosSectores.parciales.length ? datosSectores.parciales : [];
      if (!parciales.length && Array.isArray(datosSectores.historial) && datosSectores.historial.length) {
        var ultimoHistorialSector = datosSectores.historial[datosSectores.historial.length - 1];
        if (ultimoHistorialSector && Array.isArray(ultimoHistorialSector.parciales)) parciales = ultimoHistorialSector.parciales;
      }
      stM.textContent = fmt(mej);
      var listaParciales = document.getElementById("listaParcialesPiloto");
      if (listaParciales) listaParciales.innerHTML = parciales.length
        ? parciales.map(function(x){ return '<div class="fila"><span>' + esc(x.desde || "META") + ' → SECTOR ' + esc(x.sector) + '</span><b style="color:#b197fc">' + (Number(x.ms) / 1000).toFixed(2) + ' s</b></div>'; }).join("")
        : '<div style="color:#777;font-size:12px">Sin parciales identificados todavía. En modo «Cualquier paso» los cruces no se asignan a pilotos.</div>';
      document.getElementById("stReg").textContent = med > 0 ? Math.max(50, Math.min(100, Math.round((mej / med) * 100))) + "%" : "--%";
      document.getElementById("stVtas").textContent = infoR.tot;
      document.getElementById("stRango").textContent = infoR.rng;

      var root = _s.cfg.getRoot(), cInfo = calcularCampeonato(root.campeonato || {});
      document.getElementById("boxCampDia").innerHTML = cInfo.tabla.length
        ? (mxCabeceraTv(_s.cfg.circNom, "CAMPEONATO DEL DÍA") + "<div style='font-size:10px;color:#0dcaf0;margin-bottom:4px'>Mangas puntuadas: <b>" + cInfo.nMangas + "</b></div>" +
          cInfo.tabla.map(function(x, i){ return "<div class='fila'><span><b>" + (i + 1) + "º " + mxPlacaTv(x.dorsal, (root.garaje || {})[x.id]) + " " + esc(x.nombre) + "</b> (" + x.mangas + "m)</span><b style='color:#ffc107'>" + x.pts + " pts</b></div>"; }).join("") +
          Object.keys(root.campeonato || {}).sort().reverse().map(function(id) {
            var manga = root.campeonato[id];
            if (!manga || !Array.isArray(manga.res)) return "";
            return "<details><summary>Manga " + esc(new Date(Number(manga.ts) || 0).toLocaleString("es-ES")) + "</summary>" + manga.res.map(function(r) {
              return "<div class='fila'><span>#" + esc(r.dorsal || "--") + " " + esc(r.nombre) + "</span><span>" + Number(r.puntos || 0) + " pts" + (Number(r.puntosHoleshot) ? " (⚡ +1 Holeshot)" : "") + "</span></div>";
            }).join("") + "</details>";
          }).join(""))
        : "Aun no hay mangas guardadas hoy.";

      var pAll = root.pilotos || {}, sRiv = document.getElementById("selRivalDuelo");
      var seccionDuelo = sRiv.closest(".tiempos-section");
      if (seccionDuelo) seccionDuelo.style.display = root.sala && root.sala.monitor && root.sala.monitor.modo === "ENTRENAMIENTO" ? "none" : "";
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
      }
    },
    pintarDuelo: function() {
      var root = _s.cfg.getRoot(), pAll = root.pilotos || {}, gAll = root.garaje || {};
      var rk = document.getElementById("selRivalDuelo").value, bx = document.getElementById("boxDuelo");
      if (root.sala && root.sala.monitor && root.sala.monitor.modo === "ENTRENAMIENTO") { bx.textContent = ""; return; }
      if (!rk || !pAll[rk]) { bx.textContent = "Entra en Sala Pista con amigos para comparar tiempos y setups."; return; }
      var rv = pAll[rk], gR = gAll[rk] || {}, yo = pAll[_s.cfg.uid] || {}, difHtml = "";
      if (yo.mejorMs && rv.mejorMs) {
        var df = (yo.mejorMs - rv.mejorMs) / 1000;
        difHtml = df <= 0 ? "<span class='tv-rp'> (" + df.toFixed(2) + "s por delante)</span>" : "<span style='color:#ff4d5e'> (+" + df.toFixed(2) + "s detras)</span>";
      }
      bx.innerHTML = "<div style='background:#101218;padding:9px;border-radius:8px;margin-top:6px'><b>" + esc(_s.cfg.getNom()) + ":</b> " + fmt(yo.mejorMs) + " vs <b>" + esc(rv.nombre) + ":</b> " + fmt(rv.mejorMs) + difHtml +
        "<br><span style='color:#0dcaf0;font-size:11px'>Moto rival (" + esc(gR.disc || "MX") + "): " + esc(gR.modelo || "Losi Promoto-MX") + "<br>Setup: " + esc(gR.setupTxt || "Serie") + "</span></div>";
    },
    podioPng: function() {
      descargarPodioPngCore("cnvPng", _s.cfg.circNom, _s.cfg.circId, (_s.cfg.getRoot().campeonato || {}));
    },
    podioManga: function() {
      mostrarPodiosManga(_s.cfg.getRoot(), _s.cfg.circNom, "podioMangaTiempos");
    },
    pngDia: function(ix) {
      var d = _s.hist[ix]; if (!d || !d.vtas.length) return;
      var m = _s.motos[_s.idx] || _s.motos[0], foto = (Array.isArray(m.fotos) ? m.fotos.find(Boolean) : "") || "";
      var best = Math.min.apply(null, d.vtas), med = d.vtas.reduce(function(a, b){ return a + b; }, 0) / d.vtas.length;
      var reg = Math.max(50, Math.min(100, Math.round((best / med) * 100))), rng = this.actualizarRango().rng;

      var render = function(imgObj) {
        var cv = document.getElementById("cnvPng"), cx = cv.getContext("2d");
        cx.fillStyle = "#0b0c10"; cx.fillRect(0, 0, 720, 720);
        drawCheckered(cx, 0, 18); drawCheckered(cx, 702, 18);
        cx.textAlign = "center";
        cx.fillStyle = "#ffc107"; cx.font = "bold 30px Arial"; cx.fillText(_s.cfg.circNom.toUpperCase(), 360, 68);
        cx.fillStyle = "#0dcaf0"; cx.font = "bold 19px Arial"; cx.fillText((m.disc === "SM" ? "SUPERMOTO" : (m.disc === "MIXTO" ? "MIXTO" : "MOTOCROSS 1/4 RC")) + " • " + rng, 360, 100);
        cx.fillStyle = "#fff"; cx.font = "bold 34px Arial"; cx.fillText(_s.cfg.getNom().toUpperCase() + " (#" + (m.dorsal || "1") + ")", 360, 148);

        if (imgObj) {
          cx.fillStyle = "#161922"; cx.fillRect(150, 168, 420, 220);
          cx.strokeStyle = "#ffc107"; cx.lineWidth = 3; cx.strokeRect(150, 168, 420, 220);
          cx.drawImage(imgObj, 154, 172, 412, 212);
        }
        var yBox = imgObj ? 410 : 210;
        cx.fillStyle = "#151821"; cx.fillRect(60, yBox, 600, 155);
        cx.strokeStyle = "#20c997"; cx.lineWidth = 3; cx.strokeRect(60, yBox, 600, 155);
        cx.fillStyle = "#20c997"; cx.font = "bold 50px Arial"; cx.fillText("MEJOR: " + fmt(best), 360, yBox + 72);
        cx.fillStyle = "#ddd"; cx.font = "bold 22px Arial"; cx.fillText("Vueltas: " + d.vtas.length + "   |   Regularidad: " + reg + "%", 360, yBox + 124);
        cx.fillStyle = "#aaa"; cx.font = "19px Arial"; cx.fillText("Moto: " + m.modelo + "   •   " + d.fecha, 360, yBox + 195);
        cx.fillStyle = "#0dcaf0"; cx.font = "17px Arial"; cx.fillText("Setup: " + mxGar._setupTxt(m).slice(0, 56), 360, yBox + 232);
        cx.fillStyle = "#666"; cx.font = "bold 17px Arial"; cx.fillText("METROPOLITANO MX PRO", 360, 680);
        var a = document.createElement("a"); a.download = "MetroMX_" + d.fecha.replace(/\//g, "-") + ".png"; a.href = cv.toDataURL("image/png"); a.click();
      };
      if (foto) { var im = new Image(); im.onload = function(){ render(im); }; im.onerror = function(){ render(null); }; im.src = foto; }
      else render(null);
    },
    abrirBackup: function(modo) {
      document.getElementById("modalBackup").style.display = "flex";
      document.getElementById("msgBackup").textContent = "";
      var ta = document.getElementById("txtBackupJson");
      if (modo === "EXPORT") {
        ta.value = JSON.stringify({ v: 1, uid: _s.cfg.uid, nombre: _s.cfg.getNom(), fecha: new Date().toISOString(), motosGar: _s.motos, histDias: _s.hist });
        document.getElementById("subBackup").textContent = "Copia este texto o descarga el archivo .JSON:";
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
      try {
        var obj = JSON.parse(txt);
        if (!Array.isArray(obj.motosGar) && !Array.isArray(obj.histDias)) throw new Error("Formato invalido");
        if (Array.isArray(obj.motosGar) && obj.motosGar.length) { _s.motos = obj.motosGar.map(migrarReglajesLosi); _s.idx = 0; localStorage.setItem("mxp_gar_" + _s.cfg.uid, JSON.stringify(_s.motos)); this.subirNube(); }
        if (Array.isArray(obj.histDias)) { _s.hist = obj.histDias; localStorage.setItem("mxp_hist_" + _s.cfg.uid, JSON.stringify(_s.hist)); }
        this.pintarGaraje(); this.pintarTiempos();
        msg.style.color = "#20c997"; msg.textContent = "✅ ¡Backup restaurado!";
      } catch (e) { msg.style.color = "#ff4d5e"; msg.textContent = "JSON no valido: " + e.message; }
    }
  });
})();