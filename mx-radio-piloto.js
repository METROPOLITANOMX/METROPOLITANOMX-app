var _radioDatosP = {}, _radioSesionP = "", _radioObjetivoP = null, _radioAtaqueP = null, _radioGestionP = null, _radioAvisoTimerP = null;
var _radioCaidasP = {}, _radioBanderasPropiasP = {};
var _salidaVozLipoPendienteP = false, _salidaVozLipoTimerP = null;
var _mapaGpsCompartidoP = null, _mapaGpsTelemetriaParentP = null, _mapaGpsTelemetriaNextP = null;
var mxTelemetriaBLE = (function() {
  var UART="6e400001-b5a3-f393-e0a9-e50e24dcca9e", UART_TX="6e400003-b5a3-f393-e0a9-e50e24dcca9e",
    UART_RX="6e400002-b5a3-f393-e0a9-e50e24dcca9e";
  var FFE0="0000ffe0-0000-1000-8000-00805f9b34fb", FFE1="0000ffe1-0000-1000-8000-00805f9b34fb";
  var WIFI_TELEMETRIA_FRESCA_MS=5000,WIFI_TELEMETRIA_GRACIA_MS=30000;
  var dispositivo=null, caracteristica=null, caracteristicaRx=null, colaEscrituraBLE=Promise.resolve(),
    reconectar=false, timerReconexion=null, conectando=false, seleccionando=false, generacion=0;
  var decoder=new TextDecoder(), buffer="", sesiones={}, timerGuardado=null, ultimaAlerta={motor:0,voltaje:0}, ultimoTrazo=0, ultimaSesionTrazo="";
  var vehiculoConectado="", ultimaMuestra=null, ultimaCruda=null, ultimaMuestraTs=0, ultimaMedicion=null, maximaEnVivo=null;
  var muestrasFrescas=false, timerVigencia=null, conexionDesde=0, rodadaLibre=null,
    ultimoMovimientoLibre=0, paradaDesdeLibre=0, rodadaLibrePuntoInicio=null,
    rodadaLibreVelocidadDesde=0, rodadaLibreUltimaVelocidadTs=0, vozPicosAnunciados={};
  var vmaxRecord=null,vmaxSesion=null,vmaxSesionId="",vmaxLocalLeido=false,vmaxRemotoListo=false,vmaxRemotoCargando=false,vmaxRemotoMax=null,vmaxReintento=0,vmaxUltimoEnvio=0;
  var claveTaraLeida="", historialTara=[], timerTara=null, ultimoVehiculoHUD="";
  var publicar=false, ocultarUbicacion=true, publicacionCola=Promise.resolve(), revisionPublicacion=0, remotoPosible=false, retiradaPendiente=false;
  var wifiDispositivo=false,wifiFirebase=false,firebaseSyncError="",firebaseLiveHttpStatusBle=null,
    firebaseVinculacionAckResolve=null,firebaseVinculacionAckTimer=null,
    firebaseEnvioToken=null,firebaseCloudCola=Promise.resolve(),
    firebaseTokenEnviadoAt=0,timerSesionWifi=null;
  var escuchaFirebaseWifi=null,estadoFirebaseWifi={},eventosFirebaseWifiProcesados={},
    revisionEscuchaFirebaseWifi=0,reintentoEscuchaFirebaseWifi=null,renovacionEscuchaFirebaseWifi=null,
    ultimaMuestraFirebaseWifi="",ultimaMuestraWifiAt=0,firebaseOwnerUid="",firebaseDeviceToken="",
    firebaseVinculoPromise=null,firebaseVinculoClave="",diagnosticoFirebaseWifiTimer=null,
    diagnosticoFirebaseWifiPromise=null;
  var cajaNegraProcesando={},cajaNegraAckPendiente={},cajaNegraImportadas={},cajaNegraBLE={},
    cajaNegraTransferenciaActiva=false;
  var relojesBLE={}, esperaBLE=[], ultimaTandaBLE="", publicadasBLE={}, publicadasSesionesBLE={}, timerEmision=0, paginaSuspendida=false;
  var deteccionBLE={id:"",item:null,evento:null,candidatos:{},ultimo:0,indice:0,bloqueado:false};
  var contextoAudio=null, colaVozPista=[], gpsOptimoAnunciado=false, eventosGpsLocal=[], eventosGpsLeidos=false,
    eventosGpsClaveLeida="", ackGpsPendientes={}, ackGpsAvisos={}, ultimoPasoGpsCarrera=0,
    ultimaLapGpsSeq=0, ultimaActualizacionMapa=0, vmaxVozAt=0;
  var trackGpsSincronizado=false, trackReintentoAt=0;
  var metaGpsBorrador=null,metaGpsBrujulaHandler=null,metaGpsBrujulaTimeout=0,metaGpsBrujulaGeneracion=0;
  var rangos={t1:[-55,300],t2:[-55,300],t3:[-55,300],v:[0,100],s:[-100,100],g:[-100,100],fb:[0,100],
    roll:[-180,180],pitch:[-180,180],yaw:[-2000,2000],gx:[-20,20],gy:[-20,20],gz:[-20,20],rx:[-2000,2000],ry:[-2000,2000],spd:[0,400],lat:[-90,90],lon:[-180,180],hdg:[0,360],hdop:[0,100]};
  function vehiculo(){return mxGar._s.motos[mxGar._s.idx]||{};}
  function estadoPublicacion(texto){var el=document.getElementById("blePublicacionEstado");if(el)el.textContent=texto;}
  function pintarAlias(){var el=document.getElementById("bleAlias");if(el)el.textContent=vehiculo().bleAlias||"Sin etiqueta";}
  function rutaPublica(){return FB_ROOT+"/telemetriaEnVivo/"+encodeURIComponent(uid)+".json";}
  function claveDeviceToken() {
    return "mxp_esp32_device_token_"+encodeURIComponent(uid)+"_"+
      encodeURIComponent(vehiculo().mxVehiculoId||"vehiculo");
  }
  function obtenerDeviceToken() {
    var clave=claveDeviceToken(),guardado=localStorage.getItem(clave);
    if(guardado&&/^[0-9a-f]{64}$/.test(guardado))return guardado;
    if(!window.crypto||typeof window.crypto.getRandomValues!=="function")
      throw new Error("Este navegador no permite generar un token de dispositivo seguro.");
    var bytes=new Uint8Array(32);window.crypto.getRandomValues(bytes);
    var token=Array.prototype.map.call(bytes,function(byte){return byte.toString(16).padStart(2,"0");}).join("");
    localStorage.setItem(clave,token);
    return token;
  }
  function rutaTelemetriaHardware(deviceToken,ruta) {
    return FB_ROOT+"/telemetria_esp/devices/"+
      encodeURIComponent(deviceToken)+(ruta?"/"+ruta:"")+".json";
  }
  function marcarWifiEnVivo() {
    if(diagnosticoFirebaseWifiTimer)clearTimeout(diagnosticoFirebaseWifiTimer);
    diagnosticoFirebaseWifiTimer=null;
    firebaseSyncError="";
    firebaseLiveHttpStatusBle=200;
    mostrarBotonSincronizarBle(false);
    estado("📡 WI-FI EN VIVO",true);
    document.querySelectorAll(".ble-acceso-estado").forEach(function(el){el.textContent="📡 WI-FI EN VIVO";});
    actualizarBotonWifi("📡 WI-FI EN VIVO");
    estadoWifi("📡 WI-FI EN VIVO · Firebase ESP32 conectado");
  }
  function prepararVinculoFirebase() {
    var clave=claveDeviceToken();
    if(firebaseVinculoPromise&&firebaseVinculoClave===clave)return firebaseVinculoPromise;
    firebaseVinculoClave=clave;
    firebaseVinculoPromise=mxAuthAnonimo.token().then(function(){
      var authUid=String(mxAuthAnonimo.uid()||""),deviceToken=obtenerDeviceToken();
      if(!authUid||/[.#$\[\]\/]/.test(authUid))
        throw new Error("No se obtuvo un UID Firebase válido para vincular el ESP32.");
      var registro=FB_ROOT+"/telemetria_esp_tokens/devices/"+
        encodeURIComponent(deviceToken)+".json";
      return fbJson(registro,{method:"PUT",body:"true"}).then(function(){
        firebaseOwnerUid=authUid;firebaseDeviceToken=deviceToken;
        return {uid:authUid,deviceToken:deviceToken};
      });
    }).catch(function(err){
      firebaseVinculoPromise=null;
      throw err;
    });
    return firebaseVinculoPromise;
  }
  function aplicarParcheFirebaseWifi(path,valor,reemplazar) {
    var partes=String(path||"/").split("/").filter(Boolean);
    if(!partes.length) {
      if(reemplazar)estadoFirebaseWifi=valor&&typeof valor==="object"?valor:{};
      else if(valor&&typeof valor==="object")Object.keys(valor).forEach(function(k){estadoFirebaseWifi[k]=valor[k];});
      return;
    }
    var destino=estadoFirebaseWifi;
    partes.slice(0,-1).forEach(function(parte){
      if(!destino[parte]||typeof destino[parte]!=="object")destino[parte]={};
      destino=destino[parte];
    });
    var ultima=partes[partes.length-1];
    if(reemplazar)destino[ultima]=valor;
    else if(valor&&typeof valor==="object") {
      if(!destino[ultima]||typeof destino[ultima]!=="object")destino[ultima]={};
      Object.keys(valor).forEach(function(k){destino[ultima][k]=valor[k];});
    } else destino[ultima]=valor;
  }
  function procesarMuestraFirebaseWifi() {
    var raiz=estadoFirebaseWifi,live=raiz&&raiz.live,muestra=live&&live.muestra,
      fechaServidor=Number(live&&live.ts);
    if(!muestra||typeof muestra!=="object"||Array.isArray(muestra)||live.wifi!==true||
      !Number.isFinite(fechaServidor)||Math.abs(ahoraSrv()-fechaServidor)>=WIFI_TELEMETRIA_FRESCA_MS)return;
    var clave=String(fechaServidor)+":"+JSON.stringify(muestra);
    if(clave===ultimaMuestraFirebaseWifi)return;
    ultimaMuestraFirebaseWifi=clave;
    ultimaMuestraWifiAt=Date.now();
    firebaseSyncError="";
    wifiDispositivo=true;wifiFirebase=true;pintarEstadoWifi();
    marcarWifiEnVivo();
    if(dispositivo&&dispositivo.gatt.connected&&caracteristica&&ultimaMuestra&&
      Date.now()-ultimaMuestraTs<=3000)return;
    var paquete=Object.assign({},muestra,{wifi:true,firebase:true});
    delete paquete.ts;
    ["lat","lon","vel","roll","pitch","g","gas","freno","sats","hdop","gpsTs"].forEach(function(k){
      if(paquete[k]===undefined)paquete[k]=live[k];
    });
    if(paquete.spd===undefined&&Number.isFinite(Number(paquete.vel)))paquete.spd=Number(paquete.vel);
    try {
      var tanda=contextoTanda(),procesada=procesarObjeto(paquete,tanda);
      if(!procesada)return;
      procesarMuestraEnPista(procesada,tanda);
      var recuperada=!muestrasFrescas;
      ultimaMuestra=procesada.muestra;ultimaCruda=procesada.cruda;ultimaMedicion=procesada.datos;
      ultimaMuestraTs=Date.now();muestrasFrescas=true;
      if(ultimaMuestra.roll!==null)
        maximaEnVivo=maximaEnVivo===null?Math.abs(ultimaMuestra.roll):Math.max(maximaEnVivo,Math.abs(ultimaMuestra.roll));
      aviso("📡 WI-FI EN VIVO");
      pintarAlias();pintar(ultimaMuestra,ultimaMedicion);alertar(ultimaMuestra);
      if(recuperada)hablarEstadoTelemetria("Telemetría Wi-Fi conectada");
    } catch(err) {
      console.error("No se pudo procesar una muestra Wi-Fi de Firebase:",err);
    }
  }
  function procesarEventosFirebaseWifi() {
    var eventos=estadoFirebaseWifi&&estadoFirebaseWifi.events;
    if(!eventos||typeof eventos!=="object"||Array.isArray(eventos))return;
    Object.keys(eventos).forEach(function(id){
      var evento=eventos[id];
      if(!evento||typeof evento!=="object"||Array.isArray(evento))return;
      var firma=JSON.stringify(evento);
      if(eventosFirebaseWifiProcesados[id]===firma)return;
      eventosFirebaseWifiProcesados[id]=firma;
      var claves=Object.keys(eventosFirebaseWifiProcesados);
      if(claves.length>200)delete eventosFirebaseWifiProcesados[claves[0]];
      var fecha=Number(evento.timestampGpsMs);
      var antiguo=!Number.isFinite(fecha)||fecha<=0||Math.abs(ahoraSrv()-fecha)>3000;
      try {eventoEnDatos(evento,ultimaMuestra,ultimaMedicion,antiguo,false);}
      catch(err) {
        console.error("No se pudo integrar un evento GPS de Firebase:",err);
      }
    });
  }
  function estadoCajaNegra(texto) {
    var el=document.getElementById("bleBlackboxEstado");
    if(el)el.textContent=texto;
  }
  function decodificarBase64(texto) {
    var binario=atob(texto),bytes=new Uint8Array(binario.length);
    for(var i=0;i<binario.length;i++)bytes[i]=binario.charCodeAt(i);
    return bytes;
  }
  function cajaNegraFecha(ts) {
    return new Date(ts).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
  }
  function confirmarCajaNegra(id) {
    if(cajaNegraAckPendiente[id])return cajaNegraAckPendiente[id];
    var trabajo=enviarComandoDispositivo({cmd:"blackbox_ack",id:id}).then(function(){
      cajaNegraImportadas[id]=true;
      estadoCajaNegra("✅ Caja Negra sincronizada y confirmada · "+id);
      return true;
    }).catch(function(err){
      console.error("No se pudo confirmar la descarga de la Caja Negra:",err);
      estadoCajaNegra("Tanda guardada; esperando enlace para liberar la memoria del ESP32.");
      setTimeout(function(){
        delete cajaNegraAckPendiente[id];
        confirmarCajaNegra(id).catch(function(){});
      },5000);
      throw err;
    }).finally(function(){delete cajaNegraAckPendiente[id];});
    cajaNegraAckPendiente[id]=trabajo;
    return trabajo;
  }
  function importarCajaNegra(meta,chunks) {
    if(!meta||meta.format!=="mxbb1"||!meta.complete||!meta.id)return Promise.resolve(false);
    var id=String(meta.id),cantidad=Number(meta.sampleCount),chunkCount=Number(meta.chunkCount),
      inicio=Number(meta.startMs),fin=Number(meta.endMs);
    if(!/^bb_[a-zA-Z0-9_]{1,36}$/.test(id)||!Number.isSafeInteger(cantidad)||cantidad<1||
      !Number.isSafeInteger(chunkCount)||chunkCount<1||!Number.isFinite(inicio)||!Number.isFinite(fin)||fin<=inicio)
      throw new Error("Los metadatos de la Caja Negra no son válidos.");
    if(cajaNegraProcesando[id])return cajaNegraProcesando[id];
    estadoCajaNegra("📥 Recibiendo Caja Negra · "+id+"…");
    var bytes=[];
    for(var i=0;i<chunkCount;i++){
      var parte=chunks&&chunks[String(i)];
      if(!parte||typeof parte.data!=="string")return Promise.resolve(false);
      bytes.push(decodificarBase64(parte.data));
    }
    var totalBytes=bytes.reduce(function(total,parte){return total+parte.length;},0);
    if(totalBytes!==cantidad*33)throw new Error("La Caja Negra está incompleta o tiene un tamaño inválido.");
    var combinado=new Uint8Array(totalBytes),desplazamiento=0;
    bytes.forEach(function(parte){combinado.set(parte,desplazamiento);desplazamiento+=parte.length;});
    var vista=new DataView(combinado.buffer),muestras=[],velocidadMax=0,inclinacionMax=0,
      inclinacionIzqMax=null,inclinacionDerMax=null,fuerzaMax=0,gasSuma=0,frenoTrasSuma=0,
      frenoDelSuma=0,cuentaGas=0,cuentaDel=0;
    for(var n=0;n<cantidad;n++){
      var o=n*33,ts=Number(vista.getUint32(o+4,true))*4294967296+vista.getUint32(o,true),
        latRaw=vista.getInt32(o+8,true),lonRaw=vista.getInt32(o+12,true),
        velocidad=vista.getUint16(o+16,true),rollRaw=vista.getInt16(o+18,true),
        pitchRaw=vista.getInt16(o+20,true),gxRaw=vista.getInt16(o+22,true),
        gyRaw=vista.getInt16(o+24,true),gzRaw=vista.getInt16(o+26,true),
        gasRaw=vista.getUint8(o+28),trasRaw=vista.getUint8(o+29),delRaw=vista.getUint8(o+30),
        dirRaw=vista.getInt8(o+31),eventos=vista.getUint8(o+32),
        spd=velocidad===65535?null:velocidad/100,roll=rollRaw===-32768?null:rollRaw/100,
        pitch=pitchRaw===-32768?null:pitchRaw/100,gx=gxRaw===-32768?null:gxRaw/1000,
        gy=gyRaw===-32768?null:gyRaw/1000,gz=gzRaw===-32768?null:gzRaw/1000,
        gas=gasRaw===255?null:gasRaw,tras=trasRaw===255?null:trasRaw,
        del=delRaw===255?null:delRaw,dir=dirRaw===-128?null:dirRaw,
        lat=latRaw===-2147483648?null:latRaw/10000000,
        lon=lonRaw===-2147483648?null:lonRaw/10000000;
      var mando=gas===null&&tras===null?null:(gas||0)>0?gas:- (tras||0);
      muestras.push([Math.max(0,ts-inicio),spd,mando,del,dir,roll,pitch,lat,lon,
        gx,gy,gz,null,null,null,0,eventos]);
      if(spd!==null)velocidadMax=Math.max(velocidadMax,spd);
      if(roll!==null){
        inclinacionMax=Math.max(inclinacionMax,Math.abs(roll));
        if(roll<0)inclinacionIzqMax=Math.max(inclinacionIzqMax||0,Math.abs(roll));
        else inclinacionDerMax=Math.max(inclinacionDerMax||0,roll);
      }
      if(gx!==null&&gy!==null)fuerzaMax=Math.max(fuerzaMax,Math.hypot(gx,gy));
      if(gas!==null&&tras!==null){gasSuma+=gas;frenoTrasSuma+=tras;cuentaGas++;}
      if(del!==null){frenoDelSuma+=del;cuentaDel++;}
    }
    var duracion=fin-inicio,disc=String(vehiculo().disc||"MX"),telemetria={
      vehiculoId:vehiculo().mxVehiculoId||"",intervalosBLE:[{inicio:0,fin:duracion}],
      muestrasCron:muestras.map(function(m){return m.slice(0,16);}),
      trazada:muestras.filter(function(m){return Number.isFinite(m[7])&&Number.isFinite(m[8]);})
        .map(function(m){return {lat:m[7],lon:m[8]};}),
      vueltasBLE:[{tipo:"cajaNegra",inicio:inicio,fin:fin,ms:duracion,velocidadMax:velocidadMax,
        inclinacionMax:inclinacionMax,inclinacionIzqMax:inclinacionIzqMax,
        inclinacionDerMax:inclinacionDerMax,frenadaAceleracionMaxG:fuerzaMax,
        gasMedio:cuentaGas?gasSuma/cuentaGas:null,frenoTrasMedio:cuentaGas?frenoTrasSuma/cuentaGas:null,
        frenoDelMedio:cuentaDel?frenoDelSuma/cuentaDel:null,muestras:muestras}],
      cajaNegra:{id:id,formato:"mxbb1",inicio:inicio,fin:fin,muestras:cantidad}
    },metaLocal={id:id,inicio:inicio,fin:fin,circuito:circNom||"Circuito activo",
      moto:JSON.parse(JSON.stringify(vehiculo())),setup_snapshot:null};
    cajaNegraProcesando[id]=Promise.resolve(mxGar.guardarTelemetriaTanda(metaLocal,telemetria,disc))
      .then(function(){
        var duracionS=Math.floor(duracion/1000),duracionTexto=Math.floor(duracionS/60)+"m "+String(duracionS%60).padStart(2,"0")+"s";
        estadoCajaNegra("✅ "+cajaNegraFecha(inicio)+" · Caja Negra ("+duracionTexto+") guardada en el Estudio.");
        if(document.getElementById("bleVistaEstudio")&&!document.getElementById("bleVistaEstudio").hidden)
          mxTelemetriaVueltas.estudioActualizar(false);
        return confirmarCajaNegra(id);
      }).finally(function(){delete cajaNegraProcesando[id];});
    return cajaNegraProcesando[id];
  }
  function procesarFrameCajaNegra(frame) {
    if(!frame||typeof frame!=="object")return Promise.resolve(false);
    if(frame.kind==="empty"){cajaNegraTransferenciaActiva=false;estadoCajaNegra("📦 No hay tandas pendientes en la Caja Negra.");return Promise.resolve(true);}
    if(frame.kind==="meta"){
      if(typeof frame.id==="string")cajaNegraBLE[frame.id]={meta:frame,chunks:{}};
      cajaNegraTransferenciaActiva=true;
      estadoCajaNegra("📥 Descargando Caja Negra · "+cajaNegraFecha(Number(frame.startMs))+"…");
      return Promise.resolve(true);
    }
    if(frame.kind==="chunk"&&typeof frame.id==="string"&&Number.isSafeInteger(Number(frame.index))&&
      typeof frame.data==="string") {
      var transferencia=cajaNegraBLE[frame.id]||(cajaNegraBLE[frame.id]={meta:null,chunks:{}});
      transferencia.chunks[String(Number(frame.index))]={data:frame.data};
      cajaNegraTransferenciaActiva=true;
      estadoCajaNegra("📥 Descargando Caja Negra · bloque "+(Number(frame.index)+1)+"…");
      return Promise.resolve(true);
    }
    if(frame.kind==="complete"&&frame.id) {
      var id=String(frame.id),transfer=cajaNegraBLE[id]||
        (estadoFirebaseWifi.status&&estadoFirebaseWifi.status.blackbox&&estadoFirebaseWifi.status.blackbox[id]);
      if(!transfer)return Promise.resolve(false);
      if(transfer.meta)transfer.meta.complete=true;
      cajaNegraTransferenciaActiva=true;
      return importarCajaNegra(transfer.meta,transfer.chunks).finally(function(){
        cajaNegraTransferenciaActiva=false;
        if(cajaNegraBLE[id])delete cajaNegraBLE[id];
      });
    }
    return Promise.resolve(false);
  }
  function procesarCajaNegraFirebase() {
    var registros=estadoFirebaseWifi.status&&estadoFirebaseWifi.status.blackbox;
    if(!registros||typeof registros!=="object")return;
    var estadoRemoto=registros._state;
    if(estadoRemoto&&!cajaNegraTransferenciaActiva) {
      estadoCajaNegra(estadoRemoto.recording?"🔴 Grabando tanda en LittleFS · 10 Hz":
        estadoRemoto.pending?"📦 Caja Negra lista · tandas pendientes de descarga":
          "✅ Caja Negra lista · sin tandas pendientes.");
    }
    if(registros._sync&&Number(registros._sync.pending)===0) {
      if(!estadoRemoto||!estadoRemoto.recording)estadoCajaNegra("📦 No hay tandas pendientes en la Caja Negra.");
      return;
    }
    Object.keys(registros).forEach(function(id){
      if(id==="_sync")return;
      var registro=registros[id];
      if(registro&&registro.meta&&registro.meta.complete===true)try {
        cajaNegraTransferenciaActiva=true;
        importarCajaNegra(registro.meta,registro.chunks).catch(function(err){
          console.error("No se pudo importar la Caja Negra:",err);
          estadoCajaNegra("No se pudo guardar la Caja Negra: "+err.message);
        }).finally(function(){cajaNegraTransferenciaActiva=false;});
      } catch(err) {
        console.error("Metadatos de Caja Negra rechazados:",err);
        estadoCajaNegra("Caja Negra inválida: "+err.message);
      }
    });
  }
  function sincronizarCajaNegra() {
    estadoCajaNegra("Solicitando descarga de tandas pendientes…");
    return enviarComandoDispositivo({cmd:"blackbox_sync"}).then(function(){
      estadoCajaNegra("Solicitud enviada; se importarán las tandas cuando termine la descarga.");
      return true;
    }).catch(function(err){
      estadoCajaNegra("No se pudo solicitar la descarga: "+err.message);
      console.error("No se pudo solicitar la sincronización de Caja Negra:",err);
      return false;
    });
  }
  function cerrarEscuchaFirebaseWifi() {
    revisionEscuchaFirebaseWifi++;
    if(reintentoEscuchaFirebaseWifi)clearTimeout(reintentoEscuchaFirebaseWifi);
    if(renovacionEscuchaFirebaseWifi)clearTimeout(renovacionEscuchaFirebaseWifi);
    if(diagnosticoFirebaseWifiTimer)clearTimeout(diagnosticoFirebaseWifiTimer);
    reintentoEscuchaFirebaseWifi=renovacionEscuchaFirebaseWifi=null;
    diagnosticoFirebaseWifiTimer=null;
    diagnosticoFirebaseWifiPromise=null;
    if(escuchaFirebaseWifi)escuchaFirebaseWifi.close();
    escuchaFirebaseWifi=null;
  }
  function diagnosticarRutaFirebaseWifi(revision) {
    if(revision!==revisionEscuchaFirebaseWifi||wifiEnVivo())return Promise.resolve(wifiEnVivo());
    if(!firebaseOwnerUid||!firebaseDeviceToken) {
      firebaseSyncError="La sesión Firebase todavía no entrega UID/deviceToken; se reintentará automáticamente.";
      estadoWifi(firebaseSyncError);
      actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
      mostrarBotonSincronizarBle(true);
      return Promise.resolve(false);
    }
    if(diagnosticoFirebaseWifiPromise)return diagnosticoFirebaseWifiPromise;
    var consulta=fbJson(rutaTelemetriaHardware(firebaseDeviceToken,"live"),
      {cache:"no-store"}).then(function(live) {
      if(revision!==revisionEscuchaFirebaseWifi||wifiEnVivo())return wifiEnVivo();
      estadoFirebaseWifi.live=live&&typeof live==="object"?live:{};
      var fecha=Number(live&&live.ts),
        edad=Number.isFinite(fecha)?Math.abs(ahoraSrv()-fecha):Infinity;
      if(live&&live.wifi===true&&Number.isFinite(fecha)&&edad<WIFI_TELEMETRIA_FRESCA_MS) {
        procesarMuestraFirebaseWifi();
        return wifiEnVivo();
      }
      var edadTexto=Number.isFinite(edad)?Math.max(0,Math.round(edad/1000))+" s":"sin timestamp válido",
        motivo=live?"La ruta tiene datos; el último paquete es de hace "+edadTexto+".":"La ruta aún no tiene paquetes del ESP32.";
      actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
      estadoWifi(motivo+" Firebase sigue escuchando; esperando una muestra nueva por Wi-Fi.");
      aviso("Sigo esperando telemetría Wi-Fi; un paquete antiguo no abrirá BLE.");
      return false;
    }).catch(function(err) {
      if(revision!==revisionEscuchaFirebaseWifi)return false;
      var mensaje=String(err&&err.message||err);
      if(/HTTP 401|HTTP 403/.test(mensaje)) {
        firebaseSyncError="Firebase rechazó el acceso al canal. Comprueba el vínculo UID/deviceToken; puedes sincronizarlo una vez por BLE.";
        actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
        mostrarBotonSincronizarBle(true);
        estadoWifi(firebaseSyncError);
      } else {
        firebaseSyncError="No se pudo comprobar la ruta de telemetría Firebase: "+mensaje;
        estadoWifi("No se pudo comprobar la ruta de telemetría Firebase: "+mensaje);
        actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
      }
      return false;
    });
    var diagnostico=consulta.finally(function() {
      if(diagnosticoFirebaseWifiPromise===diagnostico)diagnosticoFirebaseWifiPromise=null;
    });
    diagnosticoFirebaseWifiPromise=diagnostico;
    return diagnostico;
  }
  function programarDiagnosticoFirebaseWifi(revision) {
    if(diagnosticoFirebaseWifiTimer)clearTimeout(diagnosticoFirebaseWifiTimer);
    diagnosticoFirebaseWifiTimer=setTimeout(function() {
      diagnosticoFirebaseWifiTimer=null;
      diagnosticarRutaFirebaseWifi(revision);
    },WIFI_TELEMETRIA_GRACIA_MS);
  }
  function reintentarEscuchaFirebaseWifi(revision,err) {
    if(revision!==revisionEscuchaFirebaseWifi||reintentoEscuchaFirebaseWifi)return;
    if(err) {
      console.error("Se perdió la suscripción Wi-Fi autenticada de telemetría:",err);
      firebaseSyncError="No se pudo escuchar telemetría Wi-Fi: "+err.message;
      estadoWifi(firebaseSyncError);
    }
    reintentoEscuchaFirebaseWifi=setTimeout(function(){
      reintentoEscuchaFirebaseWifi=null;
      if(revision===revisionEscuchaFirebaseWifi)conectarEscuchaFirebaseWifi();
    },3000);
  }
  function conectarEscuchaFirebaseWifi() {
    if(!uid||typeof modoDemo!=="undefined"&&modoDemo||
      typeof EventSource==="undefined"||typeof mxAuthAnonimo==="undefined")return;
    if(reintentoEscuchaFirebaseWifi)clearTimeout(reintentoEscuchaFirebaseWifi);
    reintentoEscuchaFirebaseWifi=null;
    if(escuchaFirebaseWifi)escuchaFirebaseWifi.close();
    if(renovacionEscuchaFirebaseWifi)clearTimeout(renovacionEscuchaFirebaseWifi);
    if(diagnosticoFirebaseWifiTimer)clearTimeout(diagnosticoFirebaseWifiTimer);
    diagnosticoFirebaseWifiTimer=null;
    diagnosticoFirebaseWifiPromise=null;
    var revision=++revisionEscuchaFirebaseWifi;
    estadoWifi("Iniciando escucha Firebase de telemetría Wi-Fi...");
    prepararVinculoFirebase().then(function(vinculo){
      return mxAuthAnonimo.token().then(function(token){return {vinculo:vinculo,token:token};});
    }).then(function(datos){
      if(revision!==revisionEscuchaFirebaseWifi)return;
      firebaseOwnerUid=datos.vinculo.uid;firebaseDeviceToken=datos.vinculo.deviceToken;
      estadoFirebaseWifi={};eventosFirebaseWifiProcesados={};ultimaMuestraFirebaseWifi="";
      var fuente=new EventSource(mxFirebaseUrlConToken(
        rutaTelemetriaHardware(firebaseDeviceToken,""),datos.token));
      escuchaFirebaseWifi=fuente;
      fuente.onopen=function() {
        if(escuchaFirebaseWifi!==fuente)return;
        if(!wifiEnVivo())estadoWifi("Firebase escuchando; esperando muestra reciente del ESP32...");
      };
      function recibirActualizacion(evento) {
        if(escuchaFirebaseWifi!==fuente)return;
        try {
          var mensaje=JSON.parse(evento.data),path=String(mensaje.path||"/");
          if(!mensaje||!Object.prototype.hasOwnProperty.call(mensaje,"data"))return;
          aplicarParcheFirebaseWifi(path,mensaje.data,evento.type==="put");
          if(path==="/"||path==="/live"||path.indexOf("/live/")===0)
            procesarMuestraFirebaseWifi();
          if(path==="/"||path==="/events"||path.indexOf("/events/")===0)
            procesarEventosFirebaseWifi();
          if(path==="/"||path==="/status/blackbox"||path.indexOf("/status/blackbox/")===0)
            procesarCajaNegraFirebase();
        } catch(err) {
          console.error("No se pudo aplicar la actualización Wi-Fi de Firebase:",err);
        }
      }
      fuente.addEventListener("put",recibirActualizacion);
      fuente.addEventListener("patch",recibirActualizacion);
      ["cancel","auth_revoked"].forEach(function(tipo){
        fuente.addEventListener(tipo,function(){
          if(escuchaFirebaseWifi!==fuente)return;
          fuente.close();escuchaFirebaseWifi=null;
          reintentarEscuchaFirebaseWifi(revision,new Error("Firebase cerró el listener ("+tipo+")."));
        });
      });
      fuente.onerror=function(){
        if(escuchaFirebaseWifi!==fuente||fuente.readyState!==2)return;
        fuente.close();escuchaFirebaseWifi=null;
        reintentarEscuchaFirebaseWifi(revision,new Error("La conexión SSE de Firebase terminó."));
      };
      programarDiagnosticoFirebaseWifi(revision);
      renovacionEscuchaFirebaseWifi=setTimeout(function(){
        if(revision===revisionEscuchaFirebaseWifi)conectarEscuchaFirebaseWifi();
      },45*60*1000);
    }).catch(function(err){
      reintentarEscuchaFirebaseWifi(revision,err);
    });
  }
  function estadoWifi(texto) {
    var el=document.getElementById("bleWifiEstado");
    if(el)el.textContent=texto;
  }
  function actualizarBotonWifi(texto) {
    var boton=document.getElementById("btnTelemetriaWifiP");
    if(boton)boton.textContent=texto;
  }
  function mostrarBotonSincronizarBle(mostrar) {
    var boton=document.getElementById("bleWifiVincular");
    if(boton)boton.hidden=!mostrar;
    var ayuda=document.getElementById("bleWifiVincularAyuda");
    if(ayuda)ayuda.hidden=!mostrar;
  }
  function pintarEstadoWifi() {
    if(firebaseSyncError) {
      estadoWifi(firebaseSyncError);
      return;
    }
    if(wifiDispositivo&&!wifiFirebase&&Number.isInteger(firebaseLiveHttpStatusBle)&&firebaseLiveHttpStatusBle!==0) {
      estadoWifi(firebaseLiveHttpStatusBle<0?
        "Wi-Fi del ESP32 activo; último intento Firebase falló en transporte ("+firebaseLiveHttpStatusBle+").":
        "Wi-Fi del ESP32 activo; última respuesta de Firebase: HTTP "+firebaseLiveHttpStatusBle+".");
      return;
    }
    estadoWifi(!wifiDispositivo?"Wi-Fi ESP32: desconectado":
      !wifiFirebase?"Wi-Fi conectado; Firebase aún no verificado":
      "📡 WI-FI EN VIVO · Firebase ESP32 conectado");
  }
  function payloadSesionWifi(compartir) {
    return {cmd:"fb_session",share:compartir===undefined?!!publicar:!!compartir,hideGps:false,
      name:String(miNom||"Piloto").slice(0,40),disc:String(vehiculo().disc||"MX").slice(0,40),
      circuit:String(circId||"").slice(0,40)};
  }
  function enviarSesionWifi() {
    if(!caracteristicaRx||!dispositivo||!dispositivo.gatt.connected)return Promise.resolve(false);
    return enviarComandoBLE(payloadSesionWifi()).then(function(){return true;});
  }
  function esperarAckVinculacionFirebase() {
    return new Promise(function(resolve,reject){
      if(firebaseVinculacionAckTimer)clearTimeout(firebaseVinculacionAckTimer);
      firebaseVinculacionAckResolve=resolve;
      firebaseVinculacionAckTimer=setTimeout(function(){
        firebaseVinculacionAckTimer=null;
        firebaseVinculacionAckResolve=null;
        reject(new Error("El ESP32 no confirmó por BLE que guardó el UID/deviceToken."));
      },10000);
    });
  }
  function confirmarAckVinculacionFirebase() {
    if(!firebaseVinculacionAckResolve)return;
    if(firebaseVinculacionAckTimer)clearTimeout(firebaseVinculacionAckTimer);
    firebaseVinculacionAckTimer=null;
    var resolver=firebaseVinculacionAckResolve;
    firebaseVinculacionAckResolve=null;
    resolver(true);
  }
  function cancelarAckVinculacionFirebase() {
    if(firebaseVinculacionAckTimer)clearTimeout(firebaseVinculacionAckTimer);
    firebaseVinculacionAckTimer=null;
    firebaseVinculacionAckResolve=null;
  }
  function sincronizarFirebaseConESP32() {
    if(firebaseEnvioToken)return firebaseEnvioToken;
    if(!caracteristicaRx||!dispositivo||!dispositivo.gatt.connected)
      return Promise.reject(new Error("Conecta el ESP32 por BLE antes de sincronizar Firebase."));
    firebaseSyncError="";
    estadoWifi("Vinculando acceso Firebase seguro del ESP32...");
    firebaseEnvioToken=prepararVinculoFirebase().then(function(vinculo){
      var ack=esperarAckVinculacionFirebase();
      return enviarComandoBleSeguro({cmd:"firebase_device_config",uid:vinculo.uid,deviceToken:vinculo.deviceToken})
        .then(function(){return ack;},function(err){cancelarAckVinculacionFirebase();throw err;});
    }).then(function(){
      firebaseTokenEnviadoAt=Date.now();
      return enviarSesionWifi();
    }).then(function(sesionEnviada){
      if(!sesionEnviada)throw new Error("No se pudo enviar la sesión al ESP32 por BLE.");
      estadoWifi("Acceso Firebase del ESP32 guardado; esperando telemetría Wi-Fi...");
      return esperarWifiEnVivo(WIFI_TELEMETRIA_GRACIA_MS);
    }).then(function(verificado){
      if(!verificado) {
        var status=firebaseLiveHttpStatusBle;
        if(status===401||status===403)
          throw new Error("El ESP32 guardó el vínculo, pero Firebase rechazó la escritura (HTTP "+status+").");
        if(Number.isInteger(status)&&status<0)
          throw new Error("El ESP32 guardó el vínculo, pero falló el transporte hacia Firebase ("+status+").");
        if(status===200)
          throw new Error("El ESP32 informa HTTP 200, pero la app no recibió una muestra reciente en Firebase; revisar la escucha y la ruta de telemetría.");
        throw new Error("El ESP32 guardó el vínculo, pero no llegó una muestra reciente confirmada por Firebase.");
      }
      return true;
    }).catch(function(err){
      cancelarAckVinculacionFirebase();
      firebaseSyncError="No se pudo sincronizar Firebase con el ESP32: "+err.message;
      estadoWifi(firebaseSyncError);
      throw err;
    }).finally(function(){firebaseEnvioToken=null;});
    return firebaseEnvioToken;
  }
  function esperarAckFirebase(id,inicio) {
    return fbJson(rutaTelemetriaHardware(firebaseDeviceToken,"status/ack")).then(function(ack){
      if(String(ack||"")===id)return true;
      if(Date.now()-inicio>=8000)throw new Error("El ESP32 no confirmó el comando Firebase en 8 segundos.");
      return new Promise(function(resolve){setTimeout(resolve,400);}).then(function(){
        return esperarAckFirebase(id,inicio);
      });
    });
  }
  function enviarComandoFirebase(comando) {
    var id=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10),
      mensaje=Object.assign({},comando,{id:id});
    firebaseCloudCola=firebaseCloudCola.catch(function(){}).then(function(){
      if(!wifiFirebase)throw new Error("Firebase por Wi-Fi no está listo.");
      if(!firebaseOwnerUid||!firebaseDeviceToken)throw new Error("El ESP32 aún no está vinculado a esta sesión Firebase.");
      return fbJson(rutaTelemetriaHardware(firebaseDeviceToken,"commands"),
        {method:"PATCH",body:JSON.stringify({command:mensaje})});
    }).then(function(){return esperarAckFirebase(id,Date.now());});
    return firebaseCloudCola;
  }
  function enviarComandoDispositivo(comando) {
    return wifiFirebase?enviarComandoFirebase(comando):enviarComandoBleSeguro(comando);
  }
  function encolarPublicacion(datos,revision,fechaMuestra,idTanda) {
    publicacionCola=publicacionCola.catch(function(){}).then(function(){
      if(revision!==revisionPublicacion)return;
      var tanda=datos && sesionActiva();
      if(datos && (!publicar || !dispositivo || !dispositivo.gatt.connected || !caracteristica || !tanda || tanda.id!==idTanda || Date.now()-fechaMuestra>3000))return;
      if(datos)remotoPosible=true;
      if(datos&&wifiFirebase)return;
      var body=datos?JSON.stringify(datos):JSON.stringify({nombre:null,disc:null,circuito:null,
        muestra:null,inclinacionMax:null,ts:null,lat:null,lon:null,vel:null,roll:null,pitch:null,
        g:null,gas:null,freno:null,sats:null,hdop:null,gpsTs:null,wifi:null});
      return fbJson(rutaPublica(),{method:"PATCH",body:body,keepalive:!datos}).then(function(){
        if(revision!==revisionPublicacion)return;
        remotoPosible=!!datos;
        if(!datos)retiradaPendiente=false;
        estadoPublicacion(datos?"Telemetría pública en vivo.":"Telemetría pública detenida.");
      });
    }).catch(function(err){
      remotoPosible=true;if(!datos)retiradaPendiente=false;
      console.error("No se pudo actualizar la telemetría pública:",err);
      estadoPublicacion("Error al actualizar o retirar los datos públicos: "+err.message+". Comprueba la conexión; los datos anteriores pueden seguir visibles.");
      aviso("Error al actualizar o retirar telemetría pública: "+err.message+". Los datos anteriores pueden seguir visibles.");
    });
  }
  function retirarPublicacion() {
    revisionPublicacion++;
    retiradaPendiente=false;
    if(remotoPosible){retiradaPendiente=true;encolarPublicacion(null,revisionPublicacion);}
  }
  function emitir() {
    var tanda;
    try {tanda=dispositivo?contextoTanda():null;}
    catch(err){console.error("No se pudo actualizar la tanda BLE:",err);aviso("No se pudo actualizar la tanda BLE: "+err.message);if(remotoPosible && !retiradaPendiente)retirarPublicacion();return;}
    if(deteccionBLE.evento && (!tanda || tanda.id!==deteccionBLE.id || Date.now()-ultimaMuestraTs>1500))interrumpirIncidente("Sesión o señal BLE interrumpida");
    if(paginaSuspendida || document.visibilityState!=="visible" || !publicar || typeof modoDemo!=="undefined" && modoDemo || !dispositivo || !dispositivo.gatt.connected || !caracteristica || !ultimaMuestra || Date.now()-ultimaMuestraTs>3000 || !tanda) {
      if(remotoPosible && !retiradaPendiente)retirarPublicacion();
      return;
    }
    var m=Object.assign({},ultimaMuestra);
    if(ocultarUbicacion){delete m.lat;delete m.lon;}
    encolarPublicacion({nombre:String(miNom||"Piloto").slice(0,40),disc:String(vehiculo().disc||"MX"),circuito:String(circId),ts:{".sv":"timestamp"},
      muestra:m,inclinacionMax:ultimaMedicion && typeof ultimaMedicion.inclinacionMax==="number" ? ultimaMedicion.inclinacionMax : null},revisionPublicacion,ultimaMuestraTs,tanda.id);
  }
  function cambiarPrivacidad(origen){
    publicar=document.getElementById("bleCompartir").checked;
    ocultarUbicacion=document.getElementById("blePrivacidad").checked;
    try {localStorage.setItem("mxp_ble_publicar_"+uid,publicar?"1":"0");localStorage.setItem("mxp_ble_privacidad_"+uid,ocultarUbicacion?"1":"0");}
    catch(err){console.error("No se pudieron guardar las preferencias BLE:",err);estadoPublicacion("No se pudieron guardar las preferencias: "+err.message);}
    retirarPublicacion();
    enviarSesionWifi().catch(function(err){
      console.error("No se pudo actualizar la privacidad Wi-Fi del ESP32:",err);
      estadoWifi("No se pudo actualizar la privacidad del ESP32: "+err.message);
    });
    publicadasBLE={};publicadasSesionesBLE={};
    if(origen==="ubicacion"){
      try {if(ocultarUbicacion)localStorage.setItem("mxp_ble_retirar_gps_"+uid,"1");else localStorage.removeItem("mxp_ble_retirar_gps_"+uid);}
      catch(err){console.error("No se pudo guardar la retirada de GPS:",err);aviso("No se pudo guardar la retirada de GPS: "+err.message);}
      if(ocultarUbicacion && !(typeof modoDemo!=="undefined" && modoDemo))retirarGpsPublico();
    }
    if(publicar)estadoPublicacion("Compartir activado: se publicará solo con sesión activa y datos recientes.");
    else estadoPublicacion(remotoPosible?"Retirando telemetría pública...":"Telemetría pública detenida.");
  }
  function retirarGpsPublico(){
    publicacionCola=publicacionCola.catch(function(){}).then(function(){
      if(!ocultarUbicacion)return;
      return mxTelemetriaVueltas.eliminarGps(uid).then(function(){
        try {localStorage.removeItem("mxp_ble_retirar_gps_"+uid);}
        catch(err){console.error("No se pudo guardar la confirmación de retirada GPS:",err);aviso("Se retiró la ubicación pública, pero no se pudo guardar la confirmación: "+err.message);}
        document.getElementById("blePrivacidadEstado").textContent="Ubicación retirada de las vueltas públicas.";
      });
    }).catch(function(err){
      console.error("No se pudo retirar el GPS público:",err);
      document.getElementById("blePrivacidadEstado").textContent="No se pudo retirar la ubicación pública: "+err.message+". Los datos anteriores pueden seguir visibles.";
      estadoPublicacion("No se pudo retirar el GPS de las vueltas públicas: "+err.message+". Los datos anteriores pueden seguir visibles.");
      aviso("No se pudo retirar el GPS de las vueltas públicas: "+err.message);
    });
  }
  function aviso(texto) {
    ["bleAvisoP","bleAvisoGar"].forEach(function(id){var el=document.getElementById(id);if(el)el.textContent=texto;});
  }
  function estado(texto,activo) {
    document.querySelectorAll(".ble-estado").forEach(function(el){el.textContent=texto;});
    document.querySelectorAll(".ble-acceso-estado").forEach(function(el){el.hidden=!activo;});
    document.getElementById("blePanelP").hidden=!activo;
    document.getElementById("bleMiniHUD").hidden=!activo;
    var badge=document.getElementById("bleHardwarePiloto");if(badge)badge.hidden=!activo;
  }
  function wifiEnVivo() {
    return wifiFirebase&&ultimaMuestraWifiAt>0&&Date.now()-ultimaMuestraWifiAt<WIFI_TELEMETRIA_FRESCA_MS;
  }
  function estadoHardwareEnVivo() {
    var ahora=Date.now(),wifiActivo=wifiEnVivo()&&ultimaMuestra&&ultimaMuestraTs>0&&
      ahora-ultimaMuestraTs<WIFI_TELEMETRIA_FRESCA_MS;
    var bleEnVivo=!!(dispositivo&&dispositivo.gatt&&dispositivo.gatt.connected&&
      caracteristica&&ultimaMuestra&&ultimaMuestraTs>0&&ahora-ultimaMuestraTs<=3000&&
      vehiculoConectado===vehiculo().mxVehiculoId);
    if(!ultimaMuestra||!ultimaMuestraTs||(!bleEnVivo&&!wifiActivo))return null;
    var wifi=ultimaMuestra.wifiFirebase===true||wifiActivo,
      ble=ultimaMuestra.ble===true||bleEnVivo;
    return {
      hwOk:typeof ultimaMuestra.hwOk==="boolean"?ultimaMuestra.hwOk:null,
      hwStatus:typeof ultimaMuestra.hwStatus==="string"?ultimaMuestra.hwStatus:"",
      sats:Number.isFinite(ultimaMuestra.sats)?ultimaMuestra.sats:null,
      hdop:Number.isFinite(ultimaMuestra.hdop)?ultimaMuestra.hdop:null,
      hasTrack:typeof ultimaMuestra.hasTrack==="boolean"?ultimaMuestra.hasTrack:null,
      wifi:wifi,firebase:ultimaMuestra.firebase===true||wifi,ble:ble,
      linkActive:ultimaMuestra.linkActive===true||wifi||ble,
      bateriaLiPo:{voltajeV:Number.isFinite(ultimaMuestra.v)?ultimaMuestra.v:null,
        temperaturaC:Number.isFinite(ultimaMuestra.t3)?ultimaMuestra.t3:null},
      fuente:bleEnVivo?"BLE":"Wi-Fi",edadMs:ahora-ultimaMuestraTs
    };
  }
  function esperarWifiEnVivo(timeoutMs) {
    if(wifiEnVivo())return Promise.resolve(true);
    return new Promise(function(resolve){
      var iniciado=Date.now(),intervalo=setInterval(function(){
        if(wifiEnVivo()) {
          clearInterval(intervalo);
          resolve(true);
        } else if(Date.now()-iniciado>=timeoutMs) {
          clearInterval(intervalo);
          resolve(false);
        }
      },100);
    });
  }
  function solicitarWifi() {
    if(typeof modoDemo!=="undefined"&&modoDemo) {
      aviso("La telemetría Wi-Fi real no está disponible en modo demo.");
      return Promise.resolve(false);
    }
    if(wifiEnVivo()) {
      marcarWifiEnVivo();
      return Promise.resolve(true);
    }
    actualizarBotonWifi("⏳ COMPROBANDO WI-FI...");
    estadoWifi("Comprobando paquetes recientes de Firebase; Bluetooth no se abrirá durante esta comprobación.");
    aviso("Comprobando la telemetría Wi-Fi; la escucha ya funciona en segundo plano.");
    if(!escuchaFirebaseWifi&&!reintentoEscuchaFirebaseWifi&&!firebaseVinculoPromise)
      conectarEscuchaFirebaseWifi();
    var revision=revisionEscuchaFirebaseWifi;
    return esperarWifiEnVivo(WIFI_TELEMETRIA_GRACIA_MS).then(function(conectada) {
      if(conectada) {
        marcarWifiEnVivo();
        aviso("📡 Conectado por Wi-Fi; Bluetooth no fue necesario.");
        return true;
      }
      return diagnosticarRutaFirebaseWifi(revision).then(function(enVivo) {
        if(enVivo) {
          aviso("📡 Conectado por Wi-Fi; Bluetooth no fue necesario.");
          return true;
        }
        actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
        mostrarBotonSincronizarBle(true);
        estadoWifi("Sin muestra Wi-Fi reciente. Si Firebase rechaza el canal, sincroniza UID/deviceToken una vez por BLE; la red guardada no cambia.");
        return false;
      });
    });
  }
  function estadoSinMuestras(texto) {
    document.querySelectorAll(".ble-estado").forEach(function(el){el.textContent=texto;});
    document.querySelectorAll(".ble-acceso-estado").forEach(function(el){el.hidden=true;});
    document.getElementById("blePanelP").hidden=false;
    document.getElementById("bleMiniHUD").hidden=true;
    var badge=document.getElementById("bleHardwarePiloto");if(badge)badge.hidden=true;
  }
  function hablarEstadoTelemetria(texto) {
    if(typeof radioResponderP==="function")radioResponderP(texto);
    else if(typeof mxIngeniero!=="undefined" && mxIngeniero.mostrarRespuesta)mxIngeniero.mostrarRespuesta(texto,"📡 BLE",true);
  }
  function desbloquearAudio() {
    var AudioContexto=window.AudioContext||window.webkitAudioContext;
    if(!AudioContexto){aviso("Web Audio no está disponible en este navegador.");return Promise.resolve(false);}
    if(!contextoAudio)contextoAudio=new AudioContexto();
    return contextoAudio.resume().then(function(){return true;}).catch(function(err){
      console.error("No se pudo activar el audio de vueltas:",err);
      aviso("Activa el audio con el botón de voz antes de entrar a pista.");
      return false;
    });
  }
  function pitido(frecuencia,duracion,retardo) {
    if(!contextoAudio||contextoAudio.state!=="running")return;
    var inicio=contextoAudio.currentTime+(Number(retardo)||0), oscilador=contextoAudio.createOscillator(),
      volumen=contextoAudio.createGain();
    oscilador.type="sine";oscilador.frequency.setValueAtTime(frecuencia,inicio);
    volumen.gain.setValueAtTime(0.0001,inicio);
    volumen.gain.exponentialRampToValueAtTime(0.24,inicio+0.008);
    volumen.gain.setValueAtTime(0.24,inicio+duracion/1000-0.012);
    volumen.gain.exponentialRampToValueAtTime(0.0001,inicio+duracion/1000);
    oscilador.connect(volumen);volumen.connect(contextoAudio.destination);
    oscilador.start(inicio);oscilador.stop(inicio+duracion/1000+0.01);
  }
  function pitidoMeta(record) {
    if(record){pitido(1800,120,0);pitido(2400,120,0.14);}
    else pitido(1800,120,0);
  }
  function numeroVozGps(numero) {
    var numeros=["cero","uno","dos","tres","cuatro","cinco","seis","siete","ocho","nueve","diez",
      "once","doce","trece","catorce","quince","dieciséis","diecisiete","dieciocho","diecinueve","veinte",
      "veintiuno","veintidós","veintitrés","veinticuatro","veinticinco","veintiséis","veintisiete","veintiocho","veintinueve"];
    if(numero<30)return numeros[numero]||String(numero);
    var decenas={30:"treinta",40:"cuarenta",50:"cincuenta",60:"sesenta",70:"setenta",80:"ochenta",90:"noventa"};
    var base=Math.floor(numero/10)*10;
    return (decenas[base]||String(numero))+(decenas[base]&&numero%10?" y "+numeroVozGps(numero%10):"");
  }
  function textoVueltaGps(ms) {
    var total=Math.max(0,Math.round(Number(ms)/100)/10), minutos=Math.floor(total/60),
      segundos=Number((total-minutos*60).toFixed(1)), entero=Math.floor(segundos), decima=Math.round((segundos-entero)*10);
    var tiempo=numeroVozGps(entero)+" coma "+numeroVozGps(decima)+" segundos";
    return minutos?numeroVozGps(minutos)+(minutos===1?" minuto y ":" minutos y ")+tiempo:tiempo;
  }
  function vozEnRecta(texto,muestra) {
    var roll=muestra&&muestra.roll;
    if(Number.isFinite(roll)&&Math.abs(roll)<15) {
      if(typeof radioResponderP==="function")radioResponderP(texto,1);
      return;
    }
    if(colaVozPista.length>=8)colaVozPista.shift();
    colaVozPista.push(texto);
  }
  function vaciarVozRecta(muestra) {
    if(!muestra||!Number.isFinite(muestra.roll)||Math.abs(muestra.roll)>=15||!colaVozPista.length)return;
    var texto=colaVozPista.shift();
    if(typeof radioResponderP==="function")radioResponderP(texto,1);
  }
  function enviarComandoBLE(comando) {
    return enviarComandoBleSeguro(comando);
  }
  function enviarComandoBleSeguro(objJson) {
    if(!caracteristicaRx||!dispositivo||!dispositivo.gatt.connected)
      return Promise.reject(new Error("El canal BLE de escritura del ESP32 no está conectado."));
    var texto;
    try {texto=JSON.stringify(objJson);}
    catch(err) {return Promise.reject(new Error("No se pudo serializar el comando BLE: "+err.message));}
    if(typeof texto!=="string"||!texto.length)
      return Promise.reject(new Error("El comando BLE está vacío o no es serializable."));
    texto=texto.replace(/[\r\n]+$/,"")+"\n";
    var bytes=new TextEncoder().encode(texto);
    if(bytes.length>512)return Promise.reject(new Error("El comando BLE supera el tamaño permitido."));
    var fragmentos=[];
    for(var offset=0;offset<bytes.length;offset+=18)fragmentos.push(bytes.slice(offset,offset+18));
    var tarea=colaEscrituraBLE.catch(function(){}).then(function(){
      if(!caracteristicaRx||!dispositivo||!dispositivo.gatt.connected)
        throw new Error("Se perdió la conexión BLE antes de enviar el comando.");
      var cadena=Promise.resolve();
      fragmentos.forEach(function(fragmento,indice){
        cadena=cadena.then(function(){
          if(!caracteristicaRx||!dispositivo||!dispositivo.gatt.connected)
            throw new Error("Se perdió la conexión BLE durante el envío.");
          var properties=caracteristicaRx.properties||{}, escritura;
          if(properties.write&&typeof caracteristicaRx.writeValueWithResponse==="function") {
            escritura=caracteristicaRx.writeValueWithResponse(fragmento).catch(function(err){
              if(properties.writeWithoutResponse&&
                typeof caracteristicaRx.writeValueWithoutResponse==="function")
                return caracteristicaRx.writeValueWithoutResponse(fragmento);
              throw err;
            });
          } else if(properties.writeWithoutResponse&&
            typeof caracteristicaRx.writeValueWithoutResponse==="function") {
            escritura=caracteristicaRx.writeValueWithoutResponse(fragmento);
          } else if(typeof caracteristicaRx.writeValue==="function") {
            escritura=caracteristicaRx.writeValue(fragmento);
          } else {
            throw new Error("La característica BLE RX no permite escritura.");
          }
          return escritura.catch(function(err){
            throw new Error("Falló el fragmento BLE "+(indice+1)+"/"+fragmentos.length+": "+err.message);
          });
        }).then(function(){
          if(indice<fragmentos.length-1)
            return new Promise(function(resolve){setTimeout(resolve,45);});
        });
      });
      return cadena;
    });
    colaEscrituraBLE=tarea;
    return tarea;
  }
  function claveEventosGps() {
    return "mxp_ble_gps_events_"+encodeURIComponent(uid)+"_"+encodeURIComponent(vehiculo().mxVehiculoId||"vehiculo");
  }
  function leerEventosGps() {
    var clave=claveEventosGps();
    if(eventosGpsLeidos&&eventosGpsClaveLeida===clave)return;
    eventosGpsLeidos=true;eventosGpsClaveLeida=clave;
    try {
      var lista=JSON.parse(localStorage.getItem(claveEventosGps())||"[]");
      eventosGpsLocal=Array.isArray(lista)?lista.filter(function(e){
        return e&&Number.isSafeInteger(Number(e.lapSeq))&&["lap","sector","fall"].indexOf(e.kind)>=0;
      }).slice(-500):[];
    } catch(err) {
      console.error("No se pudo leer la caja negra local de eventos GPS:",err);
      aviso("No se pudo leer el respaldo local de eventos GPS: "+err.message);
      eventosGpsLocal=[];
    }
  }
  function claveEventoGps(evento) {
    return [Number(evento.lapSeq),evento.kind,Number(evento.sector)||0,Number(evento.timestampGpsMs)||0].join(":");
  }
  function confirmarEventoGps(evento) {
    var secuencia=Number(evento.lapSeq);
    if(!caracteristicaRx) {
      var avisoPrevio=Number(ackGpsAvisos[secuencia]||0);
      if(Date.now()-avisoPrevio>10000) {
        ackGpsAvisos[secuencia]=Date.now();
        aviso("Evento GPS persistido; el canal RX BLE no está disponible para confirmar.");
      }
      return;
    }
    if(ackGpsPendientes[secuencia])return;
    ackGpsPendientes[secuencia]=true;
    enviarComandoBLE({cmd:"ack",lapSeq:secuencia}).then(function(){
      delete ackGpsPendientes[secuencia];
      delete ackGpsAvisos[secuencia];
    }).catch(function(err){
      delete ackGpsPendientes[secuencia];
      var avisoPrevio=Number(ackGpsAvisos[secuencia]||0);
      if(Date.now()-avisoPrevio>10000) {
        ackGpsAvisos[secuencia]=Date.now();
        aviso("Evento GPS guardado; ACK pendiente: "+err.message);
      }
      console.error("No se pudo confirmar el evento GPS al ESP32:",err);
    });
  }
  function persistirEventoGps(evento) {
    leerEventosGps();
    var anterior=eventosGpsLocal.slice(), clave=claveEventoGps(evento),
      indiceExistente=eventosGpsLocal.findIndex(function(e){return claveEventoGps(e)===clave;}),
      existente=indiceExistente>=0;
    if(!existente)eventosGpsLocal.push(Object.assign({},evento,{persistidoEn:Date.now()}));
    else if(evento.sesionGps&&!eventosGpsLocal[indiceExistente].sesionGps)
      eventosGpsLocal[indiceExistente]=Object.assign({},eventosGpsLocal[indiceExistente],{sesionGps:evento.sesionGps});
    if(eventosGpsLocal.length>500)eventosGpsLocal=eventosGpsLocal.slice(-500);
    try {
      localStorage.setItem(claveEventosGps(),JSON.stringify(eventosGpsLocal));
      return {clave:clave,nuevo:!existente};
    } catch(err) {
      eventosGpsLocal=anterior;
      throw new Error("No se guardó localmente el evento GPS; no se enviará ACK: "+err.message);
    }
  }
  function eventoEnDatos(evento, muestra, datos, buffered, confirmar) {
    if(!evento||["lap","sector","fall"].indexOf(evento.kind)<0||
      !Number.isSafeInteger(Number(evento.lapSeq))||Number(evento.lapSeq)<=0)
      throw new Error("El evento GPS recibido no tiene tipo o lapSeq válido.");
    var fecha=Number(evento.timestampGpsMs)||ahoraSrv(), item=null, mejorAntes=Infinity,cambioDatos=false;
    if(datos) item=Object.keys(sesiones).map(function(k){return sesiones[k];}).find(function(x){return x.datos===datos;})||null;
    if(!item)item=itemParaMuestra(null,fecha);
    var eventoPersistente=Object.assign({},evento);
    if(item)eventoPersistente.sesionGps={id:item.meta.id,inicio:Number(item.meta.inicio)||0,
      circuito:item.meta.circuito||circNom,categoria:item.categoria,vehiculoId:item.datos.vehiculoId,
      moto:item.meta.moto?{modelo:item.meta.moto.modelo||"",dorsal:item.meta.moto.dorsal||"1",disc:item.meta.moto.disc||item.categoria}:
        {modelo:vehiculo().modelo||"",dorsal:vehiculo().dorsal||"1",disc:item.categoria},
      setup_snapshot:item.meta.setup_snapshot||null,fin:Number(item.meta.fin)||0};
    var persistido=persistirEventoGps(eventoPersistente);
    if(confirmar!==false)confirmarEventoGps(evento);
    if(item) {
      mejorAntes=Number(item.datos.mejorVueltaGpsMs)||Infinity;
      if(!Array.isArray(item.datos.eventosGps))item.datos.eventosGps=[];
      if(!item.datos.eventosGps.some(function(e){return claveEventoGps(e)===persistido.clave;})) {
        item.datos.eventosGps.push(Object.assign({},evento,{buffered:!!buffered}));
        cambioDatos=true;
      }
      if(evento.kind==="lap") {
        if(!Array.isArray(item.datos.vueltasGPS))item.datos.vueltasGPS=[];
        var nuevaVueltaGps=!item.datos.vueltasGPS.some(function(e){return claveEventoGps(e)===persistido.clave;});
        if(nuevaVueltaGps) {
          item.datos.vueltasGPS.push(Object.assign({},evento,{ms:Number(evento.tiempoVueltaMs)||0,
            fin:fecha,inicio:fecha-(Number(evento.tiempoVueltaMs)||0),origen:"gps"}));
          cambioDatos=true;
        }
        var vuelta=Number(evento.tiempoVueltaMs);
        if(vuelta>0&&(!Number.isFinite(item.datos.mejorVueltaGpsMs)||vuelta<item.datos.mejorVueltaGpsMs)) {
          item.datos.mejorVueltaGpsMs=vuelta;cambioDatos=true;
        }
        if(nuevaVueltaGps&&vuelta>0&&Number.isFinite(Number(evento.gasFondoPct))) {
          var tiempoGps=Number(item.datos.gasFondoTiempoMs)||0;
          var gasGps=Number(item.datos.gasFondoAcumuladoMs)||0;
          item.datos.gasFondoAcumuladoMs=gasGps+vuelta*Math.max(0,Math.min(100,Number(evento.gasFondoPct)))/100;
          item.datos.gasFondoTiempoMs=tiempoGps+vuelta;
          item.datos.gasFondoGpsPct=item.datos.gasFondoAcumuladoMs*100/item.datos.gasFondoTiempoMs;
          cambioDatos=true;
        }
        [["velocidadMax",evento.vmaxKmh],["inclinacionIzqMax",evento.rollMaxIzq],
          ["inclinacionDerMax",evento.rollMaxDer]].forEach(function(pico){
          var valor=Number(pico[1]);
          if(Number.isFinite(valor)&&valor>Number(item.datos[pico[0]]||0)) {
            maximo(item.datos,pico[0],valor);cambioDatos=true;
          }
        });
        var inclinacion=Math.max(Number(item.datos.inclinacionIzqMax)||0,Number(item.datos.inclinacionDerMax)||0);
        if(inclinacion>Number(item.datos.inclinacionMax||0)) {
          item.datos.inclinacionMax=inclinacion;cambios=true;
        }
        var picoG=Math.max(Number(evento.frenadaMaxG)||0,Number(evento.acelMaxG)||0);
        if(picoG>Number(item.datos.frenadaAceleracionMaxG||0)) {
          item.datos.frenadaAceleracionMaxG=picoG;cambioDatos=true;
        }
        var inclinacion=Math.max(Number(item.datos.inclinacionIzqMax)||0,Number(item.datos.inclinacionDerMax)||0);
        if(inclinacion>Number(item.datos.inclinacionMax||0)) {
          item.datos.inclinacionMax=inclinacion;cambioDatos=true;
        }
      }
      if(cambioDatos){item.pendiente=true;programarGuardado();}
    }
    if(persistido.nuevo||cambioDatos)mxTrazadoGps.actualizarMapa(
      item&&item.datos.eventosGps||eventosGpsLocal,
      item&&Array.isArray(item.datos.muestrasCron)?item.datos.muestrasCron.slice(-5000).map(muestraMapa).filter(Boolean):[]);
    if(persistido.nuevo&&!buffered) {
      if(evento.kind==="sector")pitido(1200,60,0);
      if(evento.kind==="lap") {
        var record=Number(evento.tiempoVueltaMs)>0&&Number(evento.tiempoVueltaMs)<mejorAntes;
        pitidoMeta(record);
        var tiempoVuelta=Number(evento.tiempoVueltaMs)||0;
        if(tiempoVuelta>0)setTimeout(function(){
          vozEnRecta(textoVueltaGps(tiempoVuelta),ultimaMuestra||muestra);
        },300);
      }
      if(evento.kind==="lap"&&typeof registrarVuelta==="function"&&
        !modoDemo&&!_soloIndividual&&sesionOficialEnCurso()&&Number.isFinite(fecha)&&Date.now()-fecha>=-5000&&Date.now()-fecha<30000) {
        var tsCarrera=Math.round(fecha);
        if(tsCarrera-ultimoPasoGpsCarrera>=3000) {
          ultimoPasoGpsCarrera=tsCarrera;
          try {registrarVuelta(uid,tsCarrera,false,true);}
          catch(err){console.error("No se pudo publicar el paso GPS a la carrera:",err);aviso("Vuelta GPS local guardada, pero no se publicó a la manga: "+err.message);}
        }
      }
    }
    if(evento.kind==="lap") {
      var sectores=mxTrazadoGps.aprenderSectores(evento,fecha-(Number(evento.tiempoVueltaMs)||0),
        item&&item.datos.muestrasCron?item.datos.muestrasCron.map(muestraMapa).filter(Boolean):[]);
      if(sectores&&(confirmar!==false||wifiFirebase))enviarComandoDispositivo(sectores).then(function(){
        trackGpsSincronizado=true;trackReintentoAt=0;mxTrazadoGps.confirmarMeta();
      }).catch(function(err){
        trackGpsSincronizado=false;trackReintentoAt=Date.now()+5000;
        console.error("No se pudieron enviar los sectores GPS al ESP32:",err);
        aviso("Sectores aprendidos localmente; fallo al enviarlos al ESP32: "+err.message);
      });
      ultimaLapGpsSeq=Math.max(ultimaLapGpsSeq,Number(evento.lapSeq));
    }
    return item;
  }
  function muestraMapa(m) {
    if(!Array.isArray(m)||!Number.isFinite(m[7])||!Number.isFinite(m[8]))return null;
    return {ts:m[21]||m[0],gpsTs:m[21],lat:m[7],lon:m[8],spd:m[1],gas:m[2],g:m[2],freno:m[3],fb:m[3],roll:m[5]};
  }
  function rehidratarEventosGps() {
    leerEventosGps();
    var huboCambios=false;
    eventosGpsLocal.forEach(function(evento){
      var meta=evento.sesionGps;
      if(!meta||!meta.id||meta.vehiculoId!==vehiculo().mxVehiculoId)return;
      var item=Object.keys(sesiones).map(function(k){return sesiones[k];}).find(function(x){return x.meta.id===meta.id;});
      if(!item) {
        var tandaGuardada=null;
        mxGar._s.hist.forEach(function(d){(d.tandas||[]).forEach(function(t){
          if(t.id===meta.id&&t.circId===circId)tandaGuardada=t;
        });});
        item=datosSesion(tandaGuardada?{
          id:tandaGuardada.id,inicio:tandaGuardada.inicio,fin:tandaGuardada.fin,circuito:tandaGuardada.circuito,
          moto:tandaGuardada.moto,setup_snapshot:tandaGuardada.setup_snapshot,vueltas:[]
        }:{
          id:meta.id,inicio:meta.inicio,fin:meta.fin,circuito:meta.circuito,moto:meta.moto,
          setup_snapshot:meta.setup_snapshot,vueltas:[]
        });
      }
      var clave=claveEventoGps(evento), cambios=false;
      if(!Array.isArray(item.datos.eventosGps))item.datos.eventosGps=[];
      if(!item.datos.eventosGps.some(function(e){return claveEventoGps(e)===clave;})) {
        item.datos.eventosGps.push(Object.assign({},evento,{recuperadoLocalmente:true}));
        cambios=true;
      }
      if(evento.kind==="lap") {
        if(!Array.isArray(item.datos.vueltasGPS))item.datos.vueltasGPS=[];
        var nueva=!item.datos.vueltasGPS.some(function(e){return claveEventoGps(e)===clave;});
        if(nueva) {
          var vuelta=Number(evento.tiempoVueltaMs)||0, fecha=Number(evento.timestampGpsMs)||0;
          item.datos.vueltasGPS.push(Object.assign({},evento,{ms:vuelta,fin:fecha,
            inicio:fecha-vuelta,origen:"gps"}));
          if(vuelta>0&&(!Number.isFinite(item.datos.mejorVueltaGpsMs)||vuelta<item.datos.mejorVueltaGpsMs))
            item.datos.mejorVueltaGpsMs=vuelta;
          if(vuelta>0&&Number.isFinite(Number(evento.gasFondoPct))) {
            var lapMs=Number(item.datos.gasFondoTiempoMs)||0, fondoMs=Number(item.datos.gasFondoAcumuladoMs)||0;
            item.datos.gasFondoAcumuladoMs=fondoMs+vuelta*Math.max(0,Math.min(100,Number(evento.gasFondoPct)))/100;
            item.datos.gasFondoTiempoMs=lapMs+vuelta;
            item.datos.gasFondoGpsPct=item.datos.gasFondoAcumuladoMs*100/item.datos.gasFondoTiempoMs;
          }
          cambios=true;
        }
        [["velocidadMax",evento.vmaxKmh],["inclinacionIzqMax",evento.rollMaxIzq],
          ["inclinacionDerMax",evento.rollMaxDer]].forEach(function(pico){
          var valor=Number(pico[1]);
          if(Number.isFinite(valor)&&valor>Number(item.datos[pico[0]]||0)) {
            item.datos[pico[0]]=valor;cambios=true;
          }
        });
        var picoG=Math.max(Number(evento.frenadaMaxG)||0,Number(evento.acelMaxG)||0);
        if(picoG>Number(item.datos.frenadaAceleracionMaxG||0)) {
          item.datos.frenadaAceleracionMaxG=picoG;cambios=true;
        }
      }
      if(cambios){item.pendiente=true;huboCambios=true;}
    });
    if(huboCambios)programarGuardado();
    if(typeof mxTrazadoGps!=="undefined"&&mxTrazadoGps&&typeof mxTrazadoGps.actualizarMapa==="function")
      mxTrazadoGps.actualizarMapa(eventosGpsLocal,[]);
  }
  function sesionOficialEnCurso() {
    if(modoDemo || _soloIndividual)return true;
    var ctx=typeof radioContextoP==="function"?radioContextoP():null, sala=ctx && ctx.sala || {};
    return sala.estado==="EN_CURSO" || !!(sala.monitor && sala.monitor.estado==="ACTIVO");
  }
  function movimientoLibre(m) {
    if(Number.isFinite(m.spd) && m.spd>5)return true;
    var horizontal=Number.isFinite(m.gx)&&Number.isFinite(m.gy)?Math.hypot(m.gx,m.gy):0;
    return horizontal>=0.4 && (m.spd===null || m.spd>1 || Number.isFinite(m.g)&&m.g>8);
  }
  function resetearCandidatoRodadaLibre() {
    rodadaLibrePuntoInicio=null;rodadaLibreVelocidadDesde=0;rodadaLibreUltimaVelocidadTs=0;
  }
  function distanciaGpsMetros(a,b) {
    var rad=Math.PI/180,dLat=(b.lat-a.lat)*rad,dLon=(b.lon-a.lon)*rad;
    var h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2;
    return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
  }
  function cumpleInicioRodadaLibre(m,ts) {
    var sats=Number(m&&m.sats);
    var gpsValido=m&&Number.isFinite(m.lat)&&Number.isFinite(m.lon)&&
      m.lat!==0&&m.lon!==0&&Math.abs(m.lat)<=90&&Math.abs(m.lon)<=180&&
      Number.isSafeInteger(sats)&&sats>=5;
    if(!gpsValido) {
      resetearCandidatoRodadaLibre();
      return false;
    }
    var tiempo=Number(ts);
    if(!Number.isFinite(tiempo)) {
      resetearCandidatoRodadaLibre();
      return false;
    }
    if(!Number.isFinite(m.spd)) {
      rodadaLibreVelocidadDesde=0;rodadaLibreUltimaVelocidadTs=0;
      return false;
    }
    if(m.spd<=2) {
      rodadaLibrePuntoInicio={lat:m.lat,lon:m.lon};
      rodadaLibreVelocidadDesde=0;rodadaLibreUltimaVelocidadTs=0;
      return false;
    }
    if(m.spd<10||!rodadaLibrePuntoInicio) {
      rodadaLibreVelocidadDesde=0;rodadaLibreUltimaVelocidadTs=0;
      return false;
    }
    if(!rodadaLibreVelocidadDesde||tiempo<=rodadaLibreUltimaVelocidadTs||
      tiempo-rodadaLibreUltimaVelocidadTs>1500)rodadaLibreVelocidadDesde=tiempo;
    rodadaLibreUltimaVelocidadTs=tiempo;
    return tiempo-rodadaLibreVelocidadDesde>=3000&&
      distanciaGpsMetros(rodadaLibrePuntoInicio,{lat:m.lat,lon:m.lon})>=15;
  }
  function crearRodadaLibre(ts) {
    var moto=vehiculo(), inicio=Number(ts)||ahoraSrv()||Date.now(), marca=Date.now();
    rodadaLibre={id:"libre:"+String(uid)+":"+String(moto.mxVehiculoId||"vehiculo")+":"+String(Math.round(inicio)),
      inicio:inicio,circuito:circNom,libre:true,vueltas:[],moto:{modelo:moto.modelo||"",dorsal:moto.dorsal||"1",disc:moto.disc||"MX"},
      setup_snapshot:moto.setup?JSON.parse(JSON.stringify(moto.setup)):null};
    ultimaTandaBLE=rodadaLibre.id;
    ultimoMovimientoLibre=marca;paradaDesdeLibre=0;
    document.getElementById("bleRodadaLibreEstado").textContent="🏁 RODADA LIBRE · Grabando telemetría…";
    return rodadaLibre;
  }
  function sesionTelemetriaActiva() {
    var oficial=sesionActiva();
    return oficial || (rodadaLibre && !rodadaLibre.fin ? rodadaLibre : null);
  }
  function prepararRodadaLibre(m,ts,buffered) {
    var oficial=sesionActiva();
    if(oficial) {
      if(rodadaLibre)finalizarRodadaLibre("inicio de manga");
      resetearCandidatoRodadaLibre();
      return oficial;
    }
    if(sesionOficialEnCurso() || buffered) {
      resetearCandidatoRodadaLibre();
      return null;
    }
    if(!rodadaLibre&&cumpleInicioRodadaLibre(m,ts)) {
      crearRodadaLibre(ts);
      resetearCandidatoRodadaLibre();
    }
    if(!rodadaLibre)return null;
    var ahora=Date.now(), moviendo=movimientoLibre(m);
    rodadaLibre._ultimaMuestra=ahora;
    if(moviendo){ultimoMovimientoLibre=ahora;paradaDesdeLibre=0;}
    else if(!paradaDesdeLibre)paradaDesdeLibre=ahora;
    return rodadaLibre;
  }
  function actualizarPicos(datos,m,anunciar) {
    if(!datos)return;
    var inclinacionAnterior=m.roll<0?datos.inclinacionIzqMax:datos.inclinacionDerMax;
    if(m.spd!==null)maximo(datos,"velocidadMax",m.spd);
    if(m.roll!==null) {
      if(m.roll<0)maximo(datos,"inclinacionIzqMax",Math.abs(m.roll));
      else maximo(datos,"inclinacionDerMax",m.roll);
    }
    if(Number.isFinite(m.gx)&&Number.isFinite(m.gy))
      maximo(datos,"frenadaAceleracionMaxG",Math.hypot(m.gx,m.gy));
    datos.notaPicosG="G horizontal resultante de gx/gy; depende del montaje de la CC3D.";
    if(anunciar && m.roll<0 && Number.isFinite(inclinacionAnterior) && Math.abs(m.roll)>inclinacionAnterior+2)
      anunciarPico(datos,"izquierda",m);
    if(anunciar && m.roll>=0 && Number.isFinite(inclinacionAnterior) && m.roll>inclinacionAnterior+2)
      anunciarPico(datos,"derecha",m);
  }
  function anunciarPico(datos,tipo,muestra) {
    var ahora=Date.now(), clave=String(rodadaLibre&&rodadaLibre.id||ultimaTandaBLE||"sesion")+":"+tipo;
    var marcas=vozPicosAnunciados;
    if(ahora-Number(marcas[clave]||0)<12000)return;
    marcas[clave]=ahora;
    var texto="Récord nuevo de inclinación "+tipo;
    vozEnRecta(texto,muestra);
  }
  function pintarPicos(datos) {
    var resumen=document.getElementById("blePicosResumen"), estadoLibre=document.getElementById("bleRodadaLibreEstado");
    if(!resumen)return;
    if(!datos){resumen.textContent="PICOS DE SESIÓN · esperando muestras…";return;}
    resumen.textContent="PICOS · V-MAX "+form(datos.velocidadMax)+" km/h · IZQ "+
      form(datos.inclinacionIzqMax)+"° · DER "+form(datos.inclinacionDerMax)+"° · FRENO/ACEL "+
      form(datos.frenadaAceleracionMaxG)+" G";
    if(estadoLibre && rodadaLibre && !rodadaLibre.fin)estadoLibre.textContent="🏁 RODADA LIBRE · Grabando telemetría…";
  }
  function guardarTiempoMantenimiento(item) {
    var motos=mxGar._s.motos||[], moto=motos.find(function(m){return m.mxVehiculoId===item.datos.vehiculoId;});
    if(!moto)throw new Error("No se encontró la moto asociada para sumar el tiempo de mantenimiento.");
    var mantenimiento=moto.mantenimiento||(moto.mantenimiento={total:Number(moto.vtas)||0,componentes:{},sesiones:{}});
    var anterior=JSON.stringify(mantenimiento);
    if(!mantenimiento.sesionesTelemetria)mantenimiento.sesionesTelemetria={};
    if(Object.prototype.hasOwnProperty.call(mantenimiento.sesionesTelemetria,item.meta.id))return 0;
    var duracion=Math.max(0,Number(item.meta.fin)-Number(item.meta.inicio));
    mantenimiento.sesionesTelemetria[item.meta.id]=duracion;
    mantenimiento.tiempoRodadoMs=(Number(mantenimiento.tiempoRodadoMs)||0)+duracion;
    if(typeof mxGar._saveMotos!=="function" || !mxGar._saveMotos()) {
      moto.mantenimiento=JSON.parse(anterior);
      throw new Error("No se pudo guardar el tiempo de rodada en Mantenimiento.");
    }
    return duracion;
  }
  function textoBriefingLibre(datos,duracion) {
    var gasFondo=Number.isFinite(Number(datos.gasFondoGpsPct))?Number(datos.gasFondoGpsPct):
      Number(datos.gasFondoPct)||0;
    return "Rodada libre guardada. V-MAX "+form(datos.velocidadMax)+" km/h, inclinación izquierda "+
      form(datos.inclinacionIzqMax)+" grados, derecha "+form(datos.inclinacionDerMax)+
      ", G máxima "+form(datos.frenadaAceleracionMaxG)+", gas a fondo "+gasFondo.toFixed(0)+" por ciento"+
      (Number(datos.mejorVueltaGpsMs)>0?", mejor vuelta GPS "+fmtVoz(datos.mejorVueltaGpsMs):", sin vuelta GPS completa")+
      ". Uso de moto: "+(duracion/60000).toFixed(1)+" minutos.";
  }
  function finalizarRodadaLibre(motivo) {
    if(!rodadaLibre || rodadaLibre.fin)return;
    var final=Number(ahoraSrv())||Date.now(), duracion=final-Number(rodadaLibre.inicio);
    var item=Object.keys(sesiones).map(function(k){return sesiones[k];}).find(function(x){return x.meta.id===rodadaLibre.id;});
    rodadaLibre.fin=final;
    document.getElementById("bleRodadaLibreEstado").textContent=duracion>=15000?
      "💾 Rodada libre finalizada · guardando historial…":"Rodada libre descartada · menos de 15 s registrados.";
    if(item) {
      item.meta.fin=final;item.pendiente=true;item.rodadaLibre=true;item.motivoCierre=motivo;
      if(duracion>=15000) item.briefingPendiente=true;
      programarGuardado();
    }
    mxTrazadoGps.pasoLibre(null,rodadaLibre.id,final,true);
    rodadaLibre=null;paradaDesdeLibre=0;ultimoMovimientoLibre=0;
    resetearCandidatoRodadaLibre();
    if(duracion<15000)document.getElementById("blePicosResumen").textContent="Rodada no guardada: duración inferior a 15 segundos.";
  }
  function revisarVigencia() {
    var conectada=!!(dispositivo && dispositivo.gatt.connected && caracteristica);
    var ahora=Date.now(),edadWifi=ultimaMuestraWifiAt>0?ahora-ultimaMuestraWifiAt:Infinity,
      wifiFresca=ultimaMuestraWifiAt>0&&edadWifi<WIFI_TELEMETRIA_FRESCA_MS;
    var bleFresca=conectada&&ultimaMuestra&&ultimaMuestraTs>0&&ahora-ultimaMuestraTs<=3000;
    var fresca=bleFresca||wifiFresca;
    if(fresca) {
      if(!muestrasFrescas){muestrasFrescas=true;hablarEstadoTelemetria("Telemetría conectada");}
    } else if(wifiFirebase&&ultimaMuestraWifiAt>0&&edadWifi<WIFI_TELEMETRIA_GRACIA_MS) {
      var edadSegundos=Math.max(1,Math.round(edadWifi/1000));
      actualizarBotonWifi("⏳ ESPERANDO WI-FI...");
      estado("⌛ DATOS WI-FI ATRASADOS",true);
      estadoWifi("Último paquete hace "+edadSegundos+" s; conservando la telemetría mientras espero una muestra nueva.");
    } else if(conectada&&ahora-(ultimaMuestraTs||conexionDesde)>3000||
      ultimaMuestraWifiAt>0&&edadWifi>=WIFI_TELEMETRIA_GRACIA_MS) {
      if(!wifiFresca)actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
      if(muestrasFrescas) {
        muestrasFrescas=false;ultimaMuestra=null;ultimaCruda=null;ultimaMedicion=null;ultimaMuestraTs=0;
        wifiDispositivo=false;wifiFirebase=false;pintarEstadoWifi();
        mxTrazadoGps.perdida();
        var vacia={sats:null};Object.keys(rangos).forEach(function(k){vacia[k]=null;});
        pintar(vacia,null);estadoSinMuestras("🔴 DESCONECTADO");
        hablarEstadoTelemetria("Telemetría desconectada");
      } else estadoSinMuestras("🔴 DESCONECTADO");
    }
    if(rodadaLibre) {
      var ahora=Date.now();
      if(ahora-Number(rodadaLibre._ultimaMuestra||ultimoMovimientoLibre)>5000)finalizarRodadaLibre("pérdida BLE");
      else if(paradaDesdeLibre && ahora-paradaDesdeLibre>25000)finalizarRodadaLibre("parada en boxes");
    }
  }
  function limpiarDato(v,rango,aceptarMenosUno) {
    return typeof v==="number" && Number.isFinite(v) && (aceptarMenosUno || v!==-1) && v!==-999 && v>=rango[0] && v<=rango[1]?v:null;
  }
  function form(v) {return v===null?"--":String(Math.round(v*100)/100);}
  function pintarVmaxEstado(texto,error) {
    var estado=document.getElementById("bleVmaxEstado");
    if(!estado)return;
    estado.textContent=texto||"";
    if(error)estado.dataset.error="true";else delete estado.dataset.error;
  }
  function vmaxUrl() {return FB_ROOT+"/telemetriaTrazadas/vmaxRecords/"+encodeURIComponent(uid)+".json";}
  function vmaxJson(opciones) {
    return mxAuthAnonimo.fetch(vmaxUrl(),opciones).then(function(respuesta) {
      if(!respuesta.ok)throw new Error("Firebase HTTP "+respuesta.status);
      return respuesta.json();
    });
  }
  function vmaxValido(valor) {return typeof valor==="number"&&Number.isFinite(valor)&&valor>=0&&valor<=400;}
  function pintarVmax() {
    var record=document.getElementById("bleVmaxRecord"), sesion=document.getElementById("bleVmaxSession");
    if(record)record.textContent=vmaxValido(vmaxRecord)?vmaxRecord.toFixed(1):"--.-";
    if(sesion)sesion.textContent=vmaxValido(vmaxSesion)?vmaxSesion.toFixed(1):"--.-";
  }
  function leerVmaxLocal() {
    if(vmaxLocalLeido)return;
    vmaxLocalLeido=true;
    try {
      var guardado=localStorage.getItem("mxp_ble_vmax_"+encodeURIComponent(uid));
      var valorGuardado=guardado===null||guardado.trim()===""?NaN:Number(guardado);
      if(vmaxValido(valorGuardado))vmaxRecord=valorGuardado;
    } catch(err) {
      console.error("No se pudo leer el récord V-MAX local:",err);
      pintarVmaxEstado("No se pudo leer el récord local: "+err.message,true);
    }
    pintarVmax();
  }
  function guardarVmaxLocal(valor) {
    try {
      localStorage.setItem("mxp_ble_vmax_"+encodeURIComponent(uid),String(valor));
      return true;
    } catch(err) {
      console.error("No se pudo guardar el récord V-MAX local:",err);
      pintarVmaxEstado("No se pudo guardar el récord local: "+err.message,true);
      return false;
    }
  }
  function enviarVmaxRemoto() {
    if(!vmaxRemotoListo||!vmaxValido(vmaxRecord)||vmaxRecord<=Number(vmaxRemotoMax)||Date.now()-vmaxUltimoEnvio<5000||
       typeof modoDemo!=="undefined"&&modoDemo)return;
    var record=vmaxRecord;
    vmaxUltimoEnvio=Date.now();
    vmaxJson({
      method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(record),cache:"no-store"
    }).then(function() {
      vmaxRemotoMax=record;
      pintarVmaxEstado("Récord V-MAX sincronizado en Firebase.");
      if(vmaxRecord>record)enviarVmaxRemoto();
    }).catch(function(err) {
      console.error("No se pudo guardar el récord V-MAX en Firebase:",err);
      pintarVmaxEstado("Error al sincronizar V-MAX: "+err.message,true);
    });
  }
  function cargarVmaxRemoto() {
    if(vmaxRemotoListo||vmaxRemotoCargando||Date.now()<vmaxReintento||
       typeof modoDemo!=="undefined"&&modoDemo)return;
    vmaxRemotoCargando=true;
    vmaxJson({cache:"no-store"}).then(function(valorRemoto) {
      vmaxRemotoListo=true;
      vmaxRemotoCargando=false;
      vmaxRemotoMax=vmaxValido(valorRemoto)?valorRemoto:0;
      if(vmaxRemotoMax>Number(vmaxRecord||0)){
        vmaxRecord=vmaxRemotoMax;
        guardarVmaxLocal(vmaxRecord);
      }
      pintarVmax();
      enviarVmaxRemoto();
    }).catch(function(err) {
      vmaxRemotoCargando=false;
      vmaxReintento=Date.now()+60000;
      console.error("No se pudo consultar el récord V-MAX de Firebase:",err);
      pintarVmaxEstado("Firebase V-MAX no disponible: "+err.message,true);
    });
  }
  function actualizarVmax(m,datos) {
    leerVmaxLocal();
    var activa=sesionTelemetriaActiva(), idSesion=activa?String(activa.id):"";
    if(idSesion!==vmaxSesionId){
      vmaxSesionId=idSesion;
      vmaxSesion=datos&&vmaxValido(datos.velocidadMax)?datos.velocidadMax:null;
    }
    if(datos&&vmaxValido(datos.velocidadMax))vmaxSesion=Math.max(Number(vmaxSesion)||0,datos.velocidadMax);
    if(m&&vmaxValido(m.spd))vmaxSesion=Math.max(Number(vmaxSesion)||0,m.spd);
    var recordAnterior=Number(vmaxRecord)||0;
    if(vmaxValido(vmaxSesion)&&vmaxSesion>recordAnterior){
      vmaxRecord=vmaxSesion;
      guardarVmaxLocal(vmaxRecord);
      if(Date.now()-vmaxVozAt>=30000) {
        vmaxVozAt=Date.now();vozEnRecta("Nuevo récord de V-MAX",m);
      }
    }
    pintarVmax();
    cargarVmaxRemoto();
    enviarVmaxRemoto();
  }
  function claveTara() {
    var id=vehiculo().mxVehiculoId;
    if(!id || !uid)throw new Error("Selecciona un vehículo guardado para calibrar.");
    return "mxp_ble_tara_"+encodeURIComponent(uid)+"_"+encodeURIComponent(id);
  }
  function leerTaras() {
    var clave=claveTara();
    if(clave!==claveTaraLeida) {
      var guardado=localStorage.getItem(clave), datos=guardado?JSON.parse(guardado):[];
      if(!Array.isArray(datos) || datos.some(function(t){
        return !t || !Number.isFinite(t.desde) || ["roll","pitch","gx","gy"].some(function(k){return t[k]!==null && !Number.isFinite(t[k]);}) ||
          ["gz","rx","ry"].some(function(k){return t[k]!=null && !Number.isFinite(t[k]);}) ||
          (t.gz!=null && t.gzSigno!==1 && t.gzSigno!==-1);
      }))throw new Error("La calibración guardada no es válida.");
      historialTara=datos.slice().sort(function(a,b){return a.desde-b.desde;});
      claveTaraLeida=clave;
    }
    return historialTara;
  }
  function aplicarTara(cruda,ts) {
    var muestra=Object.assign({},cruda), tara=null;
    leerTaras().forEach(function(t){if(t.desde<=ts)tara=t;});
    if(tara)["roll","pitch","gx","gy","rx","ry"].forEach(function(k){
      if(muestra[k]!==null && tara[k]!=null)muestra[k]-=tara[k];
    });
    muestra.gzCalibrado=!!(tara && tara.gz!=null && muestra.gz!==null);
    if(muestra.gzCalibrado)muestra.gz=(muestra.gz-tara.gz)*tara.gzSigno+1;
    return muestra;
  }
  function avisoTara(texto) {
    var el=document.getElementById("bleTaraEstado");
    el.textContent=texto;
    if(timerTara)clearTimeout(timerTara);
    timerTara=setTimeout(function(){el.textContent="";timerTara=null;},4000);
  }
  function guardarTara(reiniciar) {
    try {
      var clave=claveTara(), taras=leerTaras().slice(), actual=ultimaCruda;
      if(!reiniciar && (!dispositivo || !dispositivo.gatt.connected || !caracteristica || vehiculoConectado!==vehiculo().mxVehiculoId || !actual || Date.now()-ultimaMuestraTs>3000))
        throw new Error("Conecta el módulo de este vehículo y espera una muestra reciente.");
      var campos=["roll","pitch","gx","gy","gz","rx","ry"], valores={};
      campos.forEach(function(k){valores[k]=!reiniciar && actual[k]!==null?actual[k]:null;});
      if(valores.gz!==null && (Math.abs(valores.gz)<0.6 || Math.abs(valores.gz)>1.4))valores.gz=null;
      valores.gzSigno=valores.gz===null?null:(valores.gz<0?-1:1);
      if(!reiniciar && campos.every(function(k){return valores[k]===null;}))throw new Error("No hay sensores de actitud o fuerzas G disponibles para calibrar.");
      var ahora=ahoraSrv();
      if(!Number.isFinite(ahora))throw new Error("No se pudo determinar la hora de calibración.");
      valores.desde=ahora;taras.push(valores);
      localStorage.setItem(clave,JSON.stringify(taras));
      historialTara=taras;claveTaraLeida=clave;maximaEnVivo=null;
      if(actual && vehiculoConectado===vehiculo().mxVehiculoId){
        ultimaMuestra=aplicarTara(actual,ahora);
        if(ultimaMuestra.roll!==null)maximaEnVivo=Math.abs(ultimaMuestra.roll);
        pintar(ultimaMuestra,ultimaMedicion);
      }
      var faltan=campos.filter(function(k){return valores[k]===null;});
      avisoTara(reiniciar?"↺ Tara reiniciada":faltan.length?"✅ Calibración parcial; sin sensor: "+faltan.join(", "):"✅ Calibrado a 0°");
    } catch(err) {
      console.error("No se pudo guardar la calibración BLE:",err);
      avisoTara("No se pudo calibrar: "+err.message);
    }
  }
  function calibrarMpu() {
    if(!dispositivo||!dispositivo.gatt.connected||!caracteristicaRx) {
      guardarTara(false);
      return;
    }
    enviarComandoDispositivo({cmd:"tara"}).then(function(){
      var muestraAnterior=ultimaMuestraTs, limite=Date.now()+4000;
      return new Promise(function(resolve,reject){
        function esperar(){
          if(ultimaMuestraTs>muestraAnterior&&ultimaCruda)return resolve();
          if(Date.now()>=limite)return reject(new Error("El ESP32 no emitió una muestra posterior a la tara."));
          setTimeout(esperar,40);
        }
        esperar();
      });
    }).then(function(){
      guardarTara(false);
    }).catch(function(err){
      console.error("No se pudo poner a cero el MPU del ESP32:",err);
      avisoTara("No se pudo poner a cero el MPU: "+err.message);
    });
  }
  function claveCeldas() {
    var moto=mxGar._s.motos[mxGar._s.idx]||{};
    return "mxp_ble_celdas_"+uid+"_"+String(moto.mxVehiculoId||moto.disc||"vehiculo");
  }
  function celdas() {
    var elegido=localStorage.getItem(claveCeldas())||"", moto=mxGar._s.motos[mxGar._s.idx]||{};
    if(["","2","3","4","6"].indexOf(elegido)<0)throw new Error("El número de celdas guardado no es válido.");
    var ficha=moto.setup && moto.setup.ficha || {}, coincidencia=String(ficha.bateria||"").match(/\b(2|3|4|6)\s*s\b/i);
    var numero=elegido?Number(elegido):(coincidencia?Number(coincidencia[1]):0);
    var selector=document.getElementById("bleCeldas");
    if(selector.value!==elegido)selector.value=elegido;
    document.getElementById("bleCeldasEstado").textContent=numero ? "Alerta: "+numero+"S · "+(numero*3.4).toFixed(1)+" V. Comprueba que coincide con el pack montado." :
      "Alerta de voltaje desactivada: indica 2S, 3S, 4S o 6S. El voltaje no permite identificar las celdas con seguridad.";
    return numero;
  }
  function dibujarTrazada(canvas,puntos) {
    if(!canvas)return;
    var cx=canvas.getContext("2d"), w=canvas.width, h=canvas.height;
    if(!cx)return;
    cx.clearRect(0,0,w,h);cx.fillStyle="#111b26";cx.fillRect(0,0,w,h);
    var lista=(Array.isArray(puntos)?puntos:[]).filter(function(p){return p && Number.isFinite(p.lat) && Number.isFinite(p.lon);});
    if(!lista.length){cx.fillStyle="#b5c8d4";cx.font="14px sans-serif";cx.fillText("Sin coordenadas GPS",12,24);return;}
    var lat0=lista.reduce(function(s,p){return s+p.lat;},0)/lista.length, cos=Math.max(0.01,Math.cos(lat0*Math.PI/180));
    var xs=lista.map(function(p){return p.lon*cos;}), ys=lista.map(function(p){return p.lat;});
    var limites=lista.reduce(function(b,p,i){return {minX:Math.min(b.minX,xs[i]),maxX:Math.max(b.maxX,xs[i]),minY:Math.min(b.minY,ys[i]),maxY:Math.max(b.maxY,ys[i])};},
      {minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity});
    var minX=limites.minX,maxX=limites.maxX,minY=limites.minY,maxY=limites.maxY;
    var escala=Math.min((w-24)/(maxX-minX||1e-8),(h-24)/(maxY-minY||1e-8));
    cx.strokeStyle="#39e6ac";cx.fillStyle="#39e6ac";cx.lineWidth=2;cx.beginPath();
    lista.forEach(function(p,i){var x=(w-(maxX-minX)*escala)/2+(xs[i]-minX)*escala,y=(h-(maxY-minY)*escala)/2+(maxY-ys[i])*escala;if(i)cx.lineTo(x,y);else cx.moveTo(x,y);});
    if(lista.length===1){cx.arc(w/2,h/2,3,0,Math.PI*2);cx.fill();}else cx.stroke();
  }
  function guardarPendientes() {
    var errorGuardado="", trabajos=[];
    Object.keys(sesiones).forEach(function(clave){
      var item=sesiones[clave];
      if(!item.pendiente || item.guardando)return;
      item.guardando=true;
      trabajos.push(Promise.resolve().then(function(){
        actualizarVueltas(item);
        if(Array.isArray(item.datos.muestrasCron))item.datos.trazadaCron=item.datos.muestrasCron.filter(function(m){return typeof m[7]==="number"&&typeof m[8]==="number";}).sort(function(a,b){return a[0]-b[0];}).map(function(m){return {lat:m[7],lon:m[8]};});
        return mxGar.guardarTelemetriaTanda(item.meta,item.datos,item.categoria);
      }).then(function(){
         var duracionRodada=null;
        if(item.rodadaLibre && item.briefingPendiente) {
           duracionRodada=guardarTiempoMantenimiento(item);
          item.briefingPendiente=false;
          document.getElementById("bleRodadaLibreEstado").textContent="✅ Rodada libre guardada · Mantenimiento +"+
             (duracionRodada/60000).toFixed(1)+" min";
           document.getElementById("blePicosResumen").textContent=textoBriefingLibre(item.datos,duracionRodada);
        }
         item.pendiente=false;
         publicarVueltas(item);
         if(duracionRodada!==null && typeof radioResponderP==="function")
           radioResponderP(textoBriefingLibre(item.datos,duracionRodada),1);
      }).catch(function(err){
        console.error("No se pudo guardar la telemetría BLE:",err);
        errorGuardado="No se pudo guardar la telemetría en el historial: "+err.message+". Se conservará pendiente para reintentar.";
      }).finally(function(){
        item.guardando=false;
        if(item.pendiente && !timerGuardado)timerGuardado=setTimeout(function(){timerGuardado=null;guardarPendientes();},10000);
      }));
    });
    Promise.all(trabajos).then(function(){
      ["bleGuardadoP","bleGuardadoGar"].forEach(function(id){var el=document.getElementById(id);if(el)el.textContent=errorGuardado;});
    });
  }
  function programarGuardado() {
    if(timerGuardado)return;
    timerGuardado=setTimeout(function(){timerGuardado=null;guardarPendientes();},2000);
  }
  function sesionActiva() {
    if(typeof modoDemo!=="undefined" && modoDemo)return null;
    var tanda=tandaActualParaCompartir();
    if(!tanda || !tanda.id || !tanda.inicio || tanda.fin)return null;
    if(_soloIndividual) {
      if(_soloIndividual.fase!=="en_curso" || _soloIndividual.pausado)return null;
    } else {
      var ctx=radioContextoP(), sala=ctx.sala||{}, p=ctx.piloto;
      if(!p || p.detencionTs || p.eliminado || p.situacion && p.situacion!=="ACTIVO")return null;
      if(sala.monitor) {
        if(sala.monitor.estado!=="ACTIVO" || ahoraSrv()<Number(sala.monitor.inicio))return null;
      } else if(sala.estado!=="EN_CURSO")return null;
    }
    return tanda;
  }
  function datosSesion(tanda) {
    var disc=String(tanda.moto && tanda.moto.disc || (mxGar._s.motos[mxGar._s.idx]||{}).disc || "");
    var clave=disc+"|"+circId+"|"+tanda.id, item=sesiones[clave];
    if(!item) {
      var anterior=null;
      mxGar._s.hist.forEach(function(d){(d.tandas||[]).forEach(function(t){if(t.id===tanda.id && t.circId===circId && t.telemetriaBLE)anterior=t.telemetriaBLE;});});
      item=sesiones[clave]={categoria:disc,meta:{id:tanda.id,inicio:tanda.inicio,circuito:tanda.circuito||circNom,moto:tanda.moto,setup_snapshot:tanda.setup_snapshot},datos:anterior?JSON.parse(JSON.stringify(anterior)):{trazada:[]},pendiente:false};
      if(!Array.isArray(item.datos.trazada))item.datos.trazada=[];
      if(!anterior)item.datos.vehiculoId=vehiculo().mxVehiculoId;
    }
    if(item.datos.vehiculoId!==vehiculo().mxVehiculoId)throw new Error("Esta tanda contiene datos de otro vehículo o no identifica el vehículo original; inicia otra tanda para no mezclar telemetrías.");
    if(tanda.fin && item.meta.fin!==Number(tanda.fin)){item.meta.fin=Number(tanda.fin);item.pendiente=true;programarGuardado();}
    if(!Array.isArray(item.datos.intervalosBLE))item.datos.intervalosBLE=[];
    (Array.isArray(tanda.vueltas)?tanda.vueltas:[]).forEach(function(v,i,lista){
      if(!v || typeof v!=="object" || v.manual || v.invalidada || v.fueraTiempo || !Number.isFinite(Number(v.ts)) || Number(v.ts)<=0 || !Number.isFinite(Number(v.ms)) || Number(v.ms)<=0)return;
      if(String(tanda.id).indexOf("amistosa:")===0 && i && lista[i-1] && lista[i-1].manual)return;
      agregarIntervalo(item,Number(v.ts)-Number(v.ms),Number(v.ts));
    });
    return item;
  }
  function agregarIntervalo(item,inicio,fin) {
    inicio=Math.round(inicio);fin=Math.round(fin);
    if(!Number.isFinite(inicio)||!Number.isFinite(fin)||fin<=inicio)return;
    var corregido=item.datos.intervalosBLE.find(function(v){return v.fin===fin;});
    if(corregido && corregido.inicio!==inicio){corregido.inicio=inicio;item.pendiente=true;programarGuardado();return;}
    if(!item.datos.intervalosBLE.some(function(v){return v.inicio===inicio && v.fin===fin;})){
      item.datos.intervalosBLE.push({inicio:inicio,fin:fin});item.pendiente=true;programarGuardado();
    }
  }
  function actualizarVueltas(item) {
    var muestras=Array.isArray(item.datos.muestrasCron)?item.datos.muestrasCron:[];
    var intervalos=(item.datos.intervalosBLE||[]).slice().sort(function(a,b){return a.inicio-b.inicio;}), grupos=intervalos.map(function(){return [];});
    muestras.forEach(function(m){
      var izquierda=0,derecha=intervalos.length-1,indice=-1;
      while(izquierda<=derecha){var medio=Math.floor((izquierda+derecha)/2);if(intervalos[medio].inicio<=m[0]){indice=medio;izquierda=medio+1;}else derecha=medio-1;}
      if(indice>=0 && m[0]<intervalos[indice].fin)grupos[indice].push(m);
    });
    item.datos.vueltasBLE=intervalos.map(function(v,i){
      if(!grupos[i].length)return null;
      grupos[i].sort(function(a,b){return a[0]-b[0];});
      return mxTelemetriaVueltas.crear(v,grupos[i]);
    }).filter(Boolean);
  }
  function publicarVueltas(item) {
    if(!publicar || typeof modoDemo!=="undefined" && modoDemo)return;
    var sessionKey=item.categoria+"|"+circId+"|"+item.meta.id, anterior=publicadasSesionesBLE[sessionKey]||{};
    var datosSesionPublica={velocidadMax:item.datos.velocidadMax,inclinacionMax:item.datos.inclinacionMax,
      inclinacionIzqMax:item.datos.inclinacionIzqMax,inclinacionDerMax:item.datos.inclinacionDerMax,
      frenadaAceleracionMaxG:item.datos.frenadaAceleracionMaxG,mejorVueltaGpsMs:item.datos.mejorVueltaGpsMs,
      gasFondoPct:item.datos.gasFondoGpsPct||item.datos.gasFondoPct,
      vueltasGPS:(item.datos.vueltasGPS||[]).slice(-50).map(function(v){
        return {origen:"gps",lapSeq:v.lapSeq,tiempoVueltaMs:v.tiempoVueltaMs,timestampGpsMs:v.timestampGpsMs,
          tSector1Ms:v.tSector1Ms,tSector2Ms:v.tSector2Ms,tSector3Ms:v.tSector3Ms,
          vmaxKmh:v.vmaxKmh,rollMaxIzq:v.rollMaxIzq,rollMaxDer:v.rollMaxDer,
          frenadaMaxG:v.frenadaMaxG,acelMaxG:v.acelMaxG,gasFondoPct:v.gasFondoPct,msFrenando:v.msFrenando};
      }),
      temperaturaMax:item.datos.temperaturaMax,
      muestrasGas:item.datos.muestrasGas,sumaGas:item.datos.sumaGas,sumaFrenoTras:item.datos.sumaFrenoTras,
      muestrasFrenoDel:item.datos.muestrasFrenoDel,sumaFrenoDel:item.datos.sumaFrenoDel};
    var firmaSesion=JSON.stringify([item.meta.fin||0,datosSesionPublica]);
    if(Date.now()-(anterior.ts||0)>=15000 || item.meta.fin && firmaSesion!==anterior.firma){
      publicadasSesionesBLE[sessionKey]={ts:Date.now(),firma:firmaSesion};
      var metaSesionPublica=Object.assign({},item.meta),revisionSesion=revisionPublicacion;
      publicacionCola=publicacionCola.catch(function(){}).then(function(){
        if(!publicar || revisionSesion!==revisionPublicacion){
          delete publicadasSesionesBLE[sessionKey];if(publicar){item.pendiente=true;programarGuardado();}return;
        }
        return mxTelemetriaVueltas.publicarSesion(uid,item.categoria,circId,miNom,metaSesionPublica,datosSesionPublica);
      }).catch(function(err){
        delete publicadasSesionesBLE[sessionKey];item.pendiente=true;
        console.error("No se pudo publicar el resumen de la tanda:",err);aviso("No se pudo publicar el resumen de la tanda: "+err.message);
        if(!timerGuardado)timerGuardado=setTimeout(function(){timerGuardado=null;guardarPendientes();},10000);
      });
    }
    (item.datos.vueltasBLE||[]).forEach(function(v){
      var clave=item.categoria+"|"+circId+"|"+item.meta.id+"|"+v.fin;
      var firma=JSON.stringify(v.muestras);
      if(publicadasBLE[clave]===firma)return;
      publicadasBLE[clave]=firma;
      var revision=revisionPublicacion;
      var copia=JSON.parse(JSON.stringify(v));
      publicacionCola=publicacionCola.catch(function(){}).then(function(){
        if(!publicar || revision!==revisionPublicacion){
          delete publicadasBLE[clave];if(publicar){item.pendiente=true;programarGuardado();}return;
        }
        return mxTelemetriaVueltas.publicar(uid,item.categoria,circId,item.meta.id,miNom,copia,!ocultarUbicacion);
      }).catch(function(err){
        delete publicadasBLE[clave];
        console.error("No se pudo publicar la vuelta con telemetría:",err);
        estadoPublicacion("No se pudo publicar la vuelta: "+err.message);
        aviso("No se pudo publicar la vuelta con telemetría: "+err.message);
        item.pendiente=true;
        if(!timerGuardado)timerGuardado=setTimeout(function(){timerGuardado=null;guardarPendientes();},10000);
      });
    });
  }
  function contextoTanda() {
    var tanda=tandaActualParaCompartir(), activa=sesionTelemetriaActiva();
    if(rodadaLibre && !rodadaLibre.fin)tanda=rodadaLibre;
    else if(sesionActiva())tanda=sesionActiva();
    if(tanda && tanda.id && tanda.inicio){
      var existe=Object.keys(sesiones).some(function(k){return sesiones[k].meta.id===tanda.id;});
      if(!activa && !existe)return null;
      var item=datosSesion(tanda);
      if(ultimaTandaBLE && ultimaTandaBLE!==tanda.id)Object.keys(sesiones).forEach(function(k){
        var anterior=sesiones[k];
        if(anterior.meta.id===ultimaTandaBLE && !anterior.meta.fin){anterior.meta.fin=Number(tanda.inicio);anterior.pendiente=true;programarGuardado();}
      });
      ultimaTandaBLE=tanda.id;
      if(item.pendiente)programarGuardado();
    }
    return activa;
  }
  function datosIncidentes(id) {
    var item=Object.keys(sesiones).map(function(k){return sesiones[k];}).find(function(x){return x.meta.id===id;});
    if(item)return item.datos;
    var datos=null;
    mxGar._s.hist.forEach(function(d){(d.tandas||[]).forEach(function(t){
      if(t.id===id && t.circId===circId && t.telemetriaBLE)datos=t.telemetriaBLE;
    });});
    return datos;
  }
  function resumenIncidentes(id) {
    var datos=datosIncidentes(id), lista=datos && datos.incidentesBLE;
    if(!Array.isArray(lista))return null;
    var segundos=0, incompletos=0, porVuelta={};
    lista.forEach(function(e){
      if(!e.cerrado || e.incompleto)incompletos++;
      (e.tramos||[]).forEach(function(t){
        if(!Number.isInteger(t.indice) || !Number.isFinite(t.inicio) || !Number.isFinite(t.fin) || t.fin<t.inicio)return;
        var duracion=(t.fin-t.inicio)/1000, vuelta=porVuelta[t.indice]||(porVuelta[t.indice]={vuelta:t.indice+1,tiempoPerdidoIncidenteSeg:0,incompleta:false});
        segundos+=duracion;vuelta.tiempoPerdidoIncidenteSeg+=duracion;
        if(!e.cerrado || e.incompleto)vuelta.incompleta=true;
      });
    });
    var vueltas=Object.keys(porVuelta).map(function(k){
      var v=porVuelta[k];v.tiempoPerdidoIncidenteSeg=Math.round(v.tiempoPerdidoIncidenteSeg*10)/10;return v;
    });
    return {cantidad:lista.length,tiempoObservadoSeg:Math.round(segundos*10)/10,incompletos:incompletos,porVuelta:vueltas};
  }
  function anotarVueltas(id,vueltas,datos) {
    var lista=(datos||datosIncidentes(id)||{}).incidentesBLE;
    if(!Array.isArray(lista))return vueltas;
    return (Array.isArray(vueltas)?vueltas:[]).map(function(v,i){
      var segundos=0, cantidad=0, incompleto=false;
      lista.forEach(function(e){
        var tramos=(e.tramos||[]).filter(function(t){return t.indice===i;});
        if(!tramos.length)return;
        cantidad++;if(!e.cerrado || e.incompleto)incompleto=true;
        tramos.forEach(function(t){if(Number.isFinite(t.inicio) && Number.isFinite(t.fin) && t.fin>=t.inicio)segundos+=(t.fin-t.inicio)/1000;});
      });
      if(!cantidad)return v;
      var resultado=typeof v==="object" && v?Object.assign({},v):{ms:Number(v)};
      resultado.incidentesBLE=cantidad;
      resultado.tiempoPerdidoIncidenteSeg=Math.round(segundos*10)/10;
      resultado.incidenteBLEIncompleto=incompleto;
      if(!incompleto && !resultado.incidente && Number.isFinite(resultado.ms))
        resultado.tiempoLimpioMs=Math.max(0,resultado.ms-Math.round(segundos*1000));
      return resultado;
    });
  }
  function estadoIncidente(texto) {
    var el=document.getElementById("bleIncidenteEstado");
    if(el){el.hidden=!texto;el.textContent=texto;}
  }
  function interrumpirIncidente(motivo) {
    var d=deteccionBLE;
    if(d.evento){
      d.evento.incompleto=true;d.evento.cerrado=false;
      d.item.pendiente=true;programarGuardado();
      estadoIncidente("⚠️ Incidente BLE: medición incompleta. "+motivo+".");
      d.evento=null;d.bloqueado=true;
    }
    d.candidatos={};d.ultimo=0;
  }
  function detectarIncidente(m,ts,tanda) {
    var d=deteccionBLE, ctx=radioContextoP(), piloto=ctx && ctx.piloto;
    if(document.visibilityState!=="visible" || !tanda || !tanda.vueltaActiva || !piloto || !Number.isFinite(ts) || Math.abs(ahoraSrv()-ts)>1500){
      if(d.evento)interrumpirIncidente(document.visibilityState!=="visible"?"Aplicación en segundo plano":!tanda || !tanda.vueltaActiva?"No hay vuelta activa":"Muestra sin hora reciente");
      else if(tanda && tanda.vueltaActiva && document.visibilityState==="visible")estadoIncidente("⚠️ Detección BLE suspendida: muestra sin hora reciente.");
      d.candidatos={};d.ultimo=0;return;
    }
    if(d.id!==tanda.id){
      if(d.evento)interrumpirIncidente("Cambio de tanda");
      d.id=tanda.id;d.item=datosSesion(tanda);d.evento=null;d.candidatos={};d.ultimo=0;d.bloqueado=false;
      if(!Array.isArray(d.item.datos.incidentesBLE)){d.item.datos.incidentesBLE=[];d.item.pendiente=true;programarGuardado();}
      d.item.datos.incidentesBLE.forEach(function(e){
        if(!e.cerrado){e.incompleto=true;d.bloqueado=true;d.item.pendiente=true;programarGuardado();}
      });
      estadoIncidente("");
    }
    if(d.ultimo && (ts<=d.ultimo || ts-d.ultimo>1500)){
      interrumpirIncidente("Faltan muestras continuas");
    }
    var indice=Array.isArray(piloto.tiempos)?piloto.tiempos.length:Number(piloto.vueltas)||0;
    var gps=Number.isFinite(m.lat) && Number.isFinite(m.lon) && Number.isFinite(m.spd);
    var recuperado=Number.isFinite(m.roll) && Math.abs(m.roll)<35 && m.gzCalibrado && Number.isFinite(m.gz) && m.gz>0.4 && gps && m.spd>6;
    if(d.bloqueado){
      if(recuperado){d.bloqueado=false;estadoIncidente("⚠️ Incidente anterior incompleto; vehículo recuperado.");}
      d.ultimo=ts;d.indice=indice;return;
    }
    if(d.evento){
      var tramo=d.evento.tramos[d.evento.tramos.length-1];
      if(indice!==d.indice){
        var limite=ctx.solo && Number.isFinite(performance.timeOrigin)?performance.timeOrigin+Number(piloto.ultimoPaso)+_offSrv:Number(piloto.tsUltimoPaso);
        if(indice!==d.indice+1 || !Number.isFinite(limite) || limite<d.ultimo || limite>ts){d.evento.incompleto=true;limite=ts;}
        tramo.fin=limite;
        tramo={indice:indice,inicio:limite,fin:ts};d.evento.tramos.push(tramo);
      } else tramo.fin=ts;
      if(!Number.isFinite(m.roll) || !m.gzCalibrado || !Number.isFinite(m.gz) || !gps)d.evento.incompleto=true;
      if(recuperado){
        d.evento.cerrado=true;d.evento.fin=ts;d.evento=null;d.candidatos={};
        if(ctx.solo && typeof pintarVueltasSoloP==="function")pintarVueltasSoloP();
      }
      d.item.pendiente=true;programarGuardado();
    } else {
      if(indice!==d.indice)d.candidatos={};
      var condiciones={caida:Number.isFinite(m.roll) && Math.abs(m.roll)>65,
        vuelco:m.gzCalibrado && Number.isFinite(m.gz) && m.gz< -0.3,
        enganche:ts-Number(tanda.inicio)>3000 && gps && m.spd<2.5};
      var umbrales={caida:1200,vuelco:1000,enganche:2000}, tipo=null;
      Object.keys(condiciones).forEach(function(k){
        if(!condiciones[k])delete d.candidatos[k];
        else {
          if(!d.candidatos[k])d.candidatos[k]={inicio:ts,completo:true};
          if(!Number.isFinite(m.roll) || !m.gzCalibrado || !Number.isFinite(m.gz) || !gps)d.candidatos[k].completo=false;
          if(!tipo && ts-d.candidatos[k].inicio>umbrales[k])tipo=k;
        }
      });
      if(tipo){
        var inicio=d.candidatos[tipo].inicio;
        d.evento={tipo:tipo,inicio:inicio,fin:ts,cerrado:false,incompleto:!d.candidatos[tipo].completo,
          tramos:[{indice:indice,inicio:inicio,fin:ts}]};
        d.item.datos.incidentesBLE.push(d.evento);d.item.pendiente=true;programarGuardado();d.candidatos={};
      }
    }
    d.ultimo=ts;d.indice=indice;
    var resumen=resumenIncidentes(d.id);
    if(resumen && resumen.cantidad){
      var vueltaActual=resumen.porVuelta.find(function(v){return v.vuelta===indice+1;});
      estadoIncidente((vueltaActual?"⚠️ Incidente · Tiempo perdido observado: "+vueltaActual.tiempoPerdidoIncidenteSeg.toFixed(1)+" s · ":"⚠️ ")+
        "Incidentes BLE: "+resumen.cantidad+" · Total observado: "+resumen.tiempoObservadoSeg.toFixed(1)+" s"+(resumen.incompletos?" · medición incompleta":"")+(d.evento?" · en curso":""));
    } else estadoIncidente(!Number.isFinite(m.roll) || !m.gzCalibrado || !gps?"⚠️ Detección BLE parcial: comprueba la IMU, la calibración Gz y el GPS.":"");
  }
  function itemParaMuestra(tanda,ts) {
    if(tanda)datosSesion(tanda);
    var candidatos=Object.keys(sesiones).map(function(k){return sesiones[k];}).filter(function(item){
      return item.datos.vehiculoId===vehiculo().mxVehiculoId && ts>=Number(item.meta.inicio) &&
        (item.meta.fin ? ts<Number(item.meta.fin) : !!tanda && item.meta.id===tanda.id);
    }).sort(function(a,b){return Number(b.meta.inicio)-Number(a.meta.inicio);});
    if(!candidatos.length){
      mxGar._s.hist.forEach(function(d){(d.tandas||[]).forEach(function(t){
        if(t.circId!==circId || !t.telemetriaBLE || t.telemetriaBLE.vehiculoId!==vehiculo().mxVehiculoId || !Number(t.fin) || ts<Number(t.inicio) || ts>=Number(t.fin))return;
        var item=datosSesion({id:t.id,inicio:t.inicio,fin:t.fin,circuito:t.circuito,moto:t.moto,setup_snapshot:t.setup_snapshot,vueltas:[]});
        candidatos.push(item);
      });});
      candidatos.sort(function(a,b){return Number(b.meta.inicio)-Number(a.meta.inicio);});
    }
    return candidatos[0]||null;
  }
  function maximo(datos,clave,valor) {
    if(valor!==null && (typeof datos[clave]!=="number" || valor>datos[clave]))datos[clave]=valor;
  }
  function registrar(muestra,tanda,ts,identificador) {
    var item=ts===null?(tanda?datosSesion(tanda):null):itemParaMuestra(tanda,ts);
    if(!item)return null;
    var datos=item.datos;
    if(ts!==null){
      if(!Array.isArray(datos.muestrasCron))datos.muestrasCron=[];
      if(!item.muestrasVistas)item.muestrasVistas=new Set(datos.muestrasCron.map(function(m){return m[12];}));
      if(item.muestrasVistas.has(identificador))return datos;
      item.muestrasVistas.add(identificador);
      datos.muestrasCron.push([ts,muestra.spd,muestra.g,muestra.fb,muestra.s,muestra.roll,muestra.pitch,muestra.lat,muestra.lon,muestra.t1,muestra.t2,muestra.t3,identificador,muestra.gx,muestra.gy,muestra.gz,muestra.rx,muestra.ry,muestra.yaw,muestra.gzCalibrado,muestra.v,
        muestra.gpsTs,muestra.hdop,muestra.sats,muestra.hdg]);
    }
    maximo(datos,"velocidadMax",muestra.spd);
    [muestra.t1,muestra.t2,muestra.t3].forEach(function(t){maximo(datos,"temperaturaMax",t);});
    maximo(datos,"temperaturaMotorMax",muestra.t1);
    maximo(datos,"temperaturaEscMax",muestra.t2);maximo(datos,"temperaturaLipoMax",muestra.t3);
    maximo(datos,"inclinacionMax",muestra.roll===null?null:Math.abs(muestra.roll));
    maximo(datos,"frenoDelMax",muestra.fb);maximo(datos,"frenoTrasMax",muestra.g===null?null:Math.max(0,-muestra.g));
    actualizarPicos(datos,muestra,true);
    if(muestra.v!==null && (typeof datos.voltajeMin!=="number" || muestra.v<datos.voltajeMin))datos.voltajeMin=muestra.v;
    if(muestra.g!==null){
      datos.muestrasGas=(Number(datos.muestrasGas)||0)+1;
      datos.sumaGas=(Number(datos.sumaGas)||0)+Math.max(0,muestra.g);
      datos.sumaFrenoTras=(Number(datos.sumaFrenoTras)||0)+Math.max(0,-muestra.g);
      if(muestra.g>85)datos.muestrasGasFondo=(Number(datos.muestrasGasFondo)||0)+1;
      datos.gasFondoPct=datos.muestrasGas?100*(Number(datos.muestrasGasFondo)||0)/datos.muestrasGas:0;
    }
    if(muestra.fb!==null){datos.muestrasFrenoDel=(Number(datos.muestrasFrenoDel)||0)+1;datos.sumaFrenoDel=(Number(datos.sumaFrenoDel)||0)+muestra.fb;}
    if(muestra.lat!==null && muestra.lon!==null)datos.trazada.push({lat:muestra.lat,lon:muestra.lon});
    item.pendiente=true;programarGuardado();
    return datos;
  }
  function pintar(m,datos) {
    function texto(id,valor){document.getElementById(id).textContent=valor;}
    texto("bleS",m.s===null?"--":m.s===0?"Centro 0 %":(m.s<0?"Izq ":"Der ")+form(Math.abs(m.s))+" %");
    texto("bleGas",m.g===null?"--":form(Math.max(0,m.g))+" %");
    texto("bleFrenoTras",m.g===null?"--":form(Math.max(0,-m.g))+" %");
    texto("bleFB",m.fb===null?"--":form(m.fb)+" %");
    [["bleSBar",m.s,100],["bleGasBar",m.g===null?null:Math.max(0,m.g),0],["bleFrenoTrasBar",m.g===null?null:Math.max(0,-m.g),0],["bleFBBar",m.fb,0]].forEach(function(x){
      var bar=document.getElementById(x[0]);bar.hidden=x[1]===null;if(x[1]!==null)bar.value=x[1]+x[2];
    });
    var direccion=document.getElementById("bleSFill");
    direccion.hidden=m.s===null;
    document.getElementById("bleSBar").setAttribute("aria-valuetext",document.getElementById("bleS").textContent);
    if(m.s!==null){direccion.style.left=(m.s<0?50+m.s/2:50)+"%";direccion.style.width=(Math.abs(m.s)/2)+"%";}
    texto("bleSPD",m.spd===null?"--":m.spd.toFixed(1));
    var gps=document.getElementById("bleGPS");
    var fijo=m.lat!==null && m.lon!==null;
    var estadoGPS=fijo?"fijado":m.sats===null?"sin-senal":"buscando";
    gps.className="ble-gps "+estadoGPS;
    gps.textContent=estadoGPS==="sin-senal"?"🛰️ Sin señal GPS":estadoGPS==="buscando"?"🛰️ Buscando ("+m.sats+" sats)":
      m.sats===null?"🛰️ GPS OK · satélites no disponibles":"🛰️ GPS OK · "+m.sats+" sats";
    var calidad=document.getElementById("bleGPSCalidad"),sats=Number(m.sats),hdop=Number(m.hdop);
    if(calidad) {
      var gpsOptimo=Number.isFinite(sats)&&sats>=7&&Number.isFinite(hdop)&&hdop<1.5;
      var gpsMedio=Number.isFinite(sats)&&sats>=5;
      calidad.className="ble-gps "+(gpsOptimo?"gps-optima":gpsMedio?"gps-media":"sin-senal");
      calidad.textContent=Number.isFinite(sats)?sats+" sats · HDOP "+(Number.isFinite(hdop)?hdop.toFixed(1):"--"):"Sin señal";
      if(gpsOptimo&&!gpsOptimoAnunciado) {
        gpsOptimoAnunciado=true;vozEnRecta("GPS listo, precisión óptima",m);
      } else if(!gpsOptimo)gpsOptimoAnunciado=false;
    }
    texto("bleGForce",form(m.gx)+" / "+form(m.gy)+" / "+form(m.gz));texto("bleTemps",form(m.t1)+" / "+form(m.t2)+" / "+form(m.t3));
    texto("bleTempMotor",form(m.t1));texto("bleTempEsc",form(m.t2));texto("bleTempLipo",form(m.t3));
    texto("bleGCal",m.gz===null?"":m.gzCalibrado?"Gz calibrada":"Gz sin calibrar");
    texto("bleV",form(m.v));
    actualizarVmax(m,datos);
    var motor=document.querySelector(".ble-sensor-motor"),esc=document.querySelector(".ble-sensor-esc");
    var bateria=document.querySelector(".ble-sensor-lipo"),voltaje=document.getElementById("bleV");
    var limiteMotor=typeof esNitroP==="function"&&esNitroP()?125:85, numeroCeldas=Number(celdas())||0;
    var alertaVoltaje=m.v!==null&&numeroCeldas>0&&m.v/numeroCeldas<3.4;
    if(motor)motor.dataset.alerta=String(m.t1!==null&&m.t1>limiteMotor);
    if(esc)esc.dataset.alerta=String(m.t2!==null&&m.t2>=85);
    if(bateria)bateria.dataset.alerta=String(m.t3!==null&&m.t3>=60||alertaVoltaje);
    if(voltaje&&voltaje.parentElement)voltaje.parentElement.dataset.alerta=String(alertaVoltaje);
    texto("bleMiniSPD",m.spd===null?"--":m.spd.toFixed(1));
    texto("bleMiniRoll",form(m.roll));texto("bleMiniMax",form(maximaEnVivo));
    texto("bleMiniSats",m.sats==null?"--":String(m.sats));
    var velocidadPista=document.getElementById("pistaLiveSpeedP");
    var frenadaPista=document.getElementById("pistaLiveBrakingP");
    var inclinacionPista=document.getElementById("pistaLiveLeanP");
    var ladoPista=document.getElementById("pistaLiveLeanSideP");
    if(velocidadPista)velocidadPista.textContent=m.spd===null?"0":String(Math.round(Math.max(0,m.spd)));
    if(frenadaPista){
      var fuerzaHorizontal=Number.isFinite(m.gx)&&Number.isFinite(m.gy)?Math.hypot(m.gx,m.gy):0;
      frenadaPista.textContent=(m.g!==null&&m.g<0?fuerzaHorizontal:0).toFixed(1);
    }
    if(inclinacionPista)inclinacionPista.textContent=(m.roll===null?0:Math.round(Math.abs(m.roll)))+"°";
    if(ladoPista)ladoPista.textContent=m.roll===null?"Izq / Der":m.roll<0?"Izq":"Der";
    var gas=m.g===null?null:Math.max(0,m.g), tras=m.g===null?null:Math.max(0,-m.g);
    texto("bleMiniGas",gas===null?"--":form(gas)+" %");
    texto("bleMiniFreno",(tras===null?"--":form(tras)+" %")+" / "+(m.fb===null?"--":form(m.fb)+" %"));
    var freno=tras===null?m.fb:m.fb===null?tras:Math.max(tras,m.fb);
    [["bleMiniGasBar",gas],["bleMiniFrenoBar",freno]].forEach(function(x){
      var el=document.getElementById(x[0]);el.hidden=x[1]===null;if(x[1]!==null)el.value=x[1];
    });
    if(typeof mxTelemetriaVisual!=="undefined")mxTelemetriaVisual.dibujar(document.getElementById("bleActitud"),m,vehiculo().disc,maximaEnVivo);
    vaciarVozRecta(m);
    var sesion=sesionTelemetriaActiva(), id=sesion?sesion.id:"";
    pintarPicos(datos);
    var canvas=document.getElementById("bleTrazada");
    if(canvas.parentElement.open && (id!==ultimaSesionTrazo || Date.now()-ultimoTrazo>=1000)){
      dibujarTrazada(canvas,datos && (datos.trazadaCron||datos.trazada) || []);
      ultimaSesionTrazo=id;ultimoTrazo=Date.now();
    }
  }
  function alertar(m) {
    var ahora=Date.now(), limite=typeof esNitroP==="function" && esNitroP()?125:85, numero=celdas();
    if(m.t1!==null && m.t1>limite && ahora-ultimaAlerta.motor>=45000){
      ultimaAlerta.motor=ahora;radioResponderP("¡Atención! Temperatura de motor en "+form(m.t1)+" grados, entra a revisar desarrollo.",1);
    }
    if(m.v!==null && numero && m.v<numero*3.4 && ahora-ultimaAlerta.voltaje>=45000){
      ultimaAlerta.voltaje=ahora;radioResponderP("¡Batería baja a "+form(m.v)+" voltios, última vuelta y a boxes!",1);
    }
  }
    function velocidadActual() {
      return dispositivo && dispositivo.gatt.connected && ultimaMuestra && Date.now()-ultimaMuestraTs<=3000 &&
        vehiculoConectado===vehiculo().mxVehiculoId && Number.isFinite(ultimaMuestra.spd) ? ultimaMuestra.spd : null;
    }
    function resumenIngeniero() {
      var idVehiculo=vehiculo().mxVehiculoId;
      if(!idVehiculo)return null;
      var estadoHardware=estadoHardwareEnVivo();
      var enVivo=!!estadoHardware;
      var activa=enVivo?sesionTelemetriaActiva():null;
      var datos=enVivo?(ultimaMedicion||{}):null, origen=enVivo?"en vivo":"", fecha=enVivo?ultimaMuestraTs:0,
        idResumen=enVivo && ultimaMedicion && activa?String(activa.id):"";
      if(!enVivo){
        mxGar._s.hist.forEach(function(d){(d.tandas||[]).forEach(function(t){
          var tiempo=Number(t.fin)||Number(t.inicio)||0;
          if(t.circId===circId && t.telemetriaBLE && t.telemetriaBLE.vehiculoId===idVehiculo &&
             tiempo>fecha && Date.now()-tiempo>=0 && Date.now()-tiempo<=86400000){datos=t.telemetriaBLE;fecha=tiempo;origen="última tanda guardada";idResumen=t.id;}
        });});
      }
      if(!enVivo && !datos)return null;
      var muestras=datos && Array.isArray(datos.muestrasCron)?datos.muestrasCron:[];
      if(!muestras.length && enVivo){
        var m=ultimaMuestra;
        muestras=[[ultimaMuestraTs,m.spd,m.g,m.fb,m.s,m.roll,m.pitch,m.lat,m.lon,m.t1,m.t2,m.t3,"",m.gx,m.gy,m.gz,m.rx,m.ry,m.yaw,m.gzCalibrado,m.v]];
      }
      if(!muestras.length)return null;
      function estadistica(indice,transformar,filtro){
        var valores=muestras.filter(function(x){return Array.isArray(x) && Number.isFinite(x[indice]) && (!filtro || filtro(x));}).map(function(x){return transformar?transformar(x[indice]):x[indice];});
        if(!valores.length)return null;
        var min=Infinity,max=-Infinity,suma=0;valores.forEach(function(n){min=Math.min(min,n);max=Math.max(max,n);suma+=n;});
        function r(n){return Math.round(n*100)/100;}
        return {min:r(min),max:r(max),media:r(suma/valores.length)};
      }
      var trazado=typeof mxTrazadoGps!=="undefined"?mxTrazadoGps.resumen():null;
      var tiempos=estadistica(0);
      return {origen:origen,fecha:fecha,sesionId:idResumen,desde:tiempos?tiempos.min:null,hasta:tiempos?tiempos.max:null,muestras:muestras.length,
        picos:{velocidadMax:datos.velocidadMax,inclinacionIzqMax:datos.inclinacionIzqMax,
          inclinacionDerMax:datos.inclinacionDerMax,frenadaAceleracionMaxG:datos.frenadaAceleracionMaxG},
        velocidad_kmh:estadistica(1),roll_grados:estadistica(5),pitch_grados:estadistica(6),
        gx_g:estadistica(13),gy_g:estadistica(14),gz_g_calibrada:estadistica(15,null,function(x){return x[19]===true;}),
        rx_grados_s:estadistica(16),ry_grados_s:estadistica(17),yaw_grados_s:estadistica(18),
        gas_pct:estadistica(2,function(x){return Math.max(0,x);}),
        freno_trasero_pct:estadistica(2,function(x){return Math.max(0,-x);}),
        freno_delantero_pct:estadistica(3),direccion_pct:estadistica(4,function(x){return Math.abs(x);}),
        motor_c:estadistica(9),esc_c:estadistica(10),lipo_c:estadistica(11),voltaje_v:estadistica(20),
        estadoHardware:estadoHardware,
        circuito:trazado,incidentesBLE:idResumen?resumenIncidentes(idResumen):null,
        nota:"Medias por muestra; signos de roll, pitch y G según el montaje. No se incluyen coordenadas. Gz solo calibrada; incidentes y tiempo observado son aproximados y no equivalen a pérdida competitiva exacta."};
    }
    function lecturaIngeniero() {
      var estadoHardware=estadoHardwareEnVivo();
      if(!estadoHardware)return null;
      return {v:ultimaMuestra.v,t1:ultimaMuestra.t1,t2:ultimaMuestra.t2,spd:ultimaMuestra.spd,
        t3:ultimaMuestra.t3,roll:ultimaMuestra.roll,pitch:ultimaMuestra.pitch,gx:ultimaMuestra.gx,
        gy:ultimaMuestra.gy,gz:ultimaMuestra.gz,hwOk:estadoHardware.hwOk,hwStatus:estadoHardware.hwStatus,
        sats:estadoHardware.sats,hdop:estadoHardware.hdop,hasTrack:estadoHardware.hasTrack,
        wifi:estadoHardware.wifi,ble:estadoHardware.ble,linkActive:estadoHardware.linkActive};
    }
    function avisarMetaGps(texto) {
      var el=document.getElementById("pistaMetaGpsAviso");
      if(el)el.textContent=texto;
      aviso(texto);
    }
    function normalizarRumboMetaGps(rumbo) {
      return (Number(rumbo)%360+360)%360;
    }
    function actualizarPrevisualizacionMetaGps() {
      if(!metaGpsBorrador)return Promise.resolve(false);
      var campoRumbo=document.getElementById("pistaMetaGpsRumbo");
      var campoAncho=document.getElementById("bleAnchoMetaGps");
      var rumboTexto=campoRumbo?campoRumbo.value.trim():"";
      var anchoTexto=campoAncho?campoAncho.value.trim():"";
      var rumbo=Number(rumboTexto),ancho=Number(anchoTexto);
      if(!rumboTexto || !Number.isFinite(rumbo) || rumbo<0 || rumbo>=360) {
        var avisoRumbo=document.getElementById("pistaMetaGpsAviso");
        if(avisoRumbo)avisoRumbo.textContent="El rumbo debe estar entre 0° y 359.9°.";
        return Promise.resolve(false);
      }
      if(!anchoTexto || !Number.isFinite(ancho) || ancho<0.5 || ancho>100) {
        var avisoAncho=document.getElementById("pistaMetaGpsAviso");
        if(avisoAncho)avisoAncho.textContent="El ancho de meta debe estar entre 0.5 y 100 metros.";
        return Promise.resolve(false);
      }
      metaGpsBorrador.rumbo=rumbo;metaGpsBorrador.anchoMetaMetros=ancho;
      var avisoValidacion=document.getElementById("pistaMetaGpsAviso");
      if(avisoValidacion)avisoValidacion.textContent="";
      return mxTrazadoGps.previsualizarMetaGps(metaGpsBorrador);
    }
    function cancelarBrujulaMetaGps() {
      metaGpsBrujulaGeneracion++;
      if(metaGpsBrujulaHandler) {
        window.removeEventListener("deviceorientation",metaGpsBrujulaHandler,true);
        window.removeEventListener("deviceorientationabsolute",metaGpsBrujulaHandler,true);
        metaGpsBrujulaHandler=null;
      }
      if(metaGpsBrujulaTimeout)clearTimeout(metaGpsBrujulaTimeout);
      metaGpsBrujulaTimeout=0;
    }
    function apuntarBrujulaMetaGps() {
      if(!metaGpsBorrador){avisarMetaGps("Primero captura una posición GPS válida.");return;}
      cancelarBrujulaMetaGps();
      var generacion=metaGpsBrujulaGeneracion,Sensor=window.DeviceOrientationEvent;
      if(!Sensor){avisarMetaGps("Este dispositivo no ofrece brújula del navegador; ajusta el rumbo manualmente.");return;}
      var permiso;
      try {
        permiso=typeof Sensor.requestPermission==="function"?Sensor.requestPermission():Promise.resolve("granted");
      } catch(err) {
        avisarMetaGps("No se pudo solicitar permiso de brújula: "+err.message);return;
      }
      Promise.resolve(permiso).then(function(resultado){
        if(generacion!==metaGpsBrujulaGeneracion)return;
        if(resultado!=="granted")throw new Error("Permiso de orientación denegado.");
        function recibirOrientacion(evento) {
          if(generacion!==metaGpsBrujulaGeneracion)return;
          var rumbo=null;
          if(Number.isFinite(evento.webkitCompassHeading))rumbo=evento.webkitCompassHeading;
          else if(evento.absolute===true && Number.isFinite(evento.alpha)) {
            var orientacionPantalla=window.screen&&window.screen.orientation&&
              Number.isFinite(window.screen.orientation.angle)?window.screen.orientation.angle:
              Number.isFinite(window.orientation)?window.orientation:0;
            rumbo=360-Number(evento.alpha)+orientacionPantalla;
          }
          if(!Number.isFinite(rumbo))return;
          cancelarBrujulaMetaGps();
          metaGpsBorrador.rumbo=normalizarRumboMetaGps(rumbo);
          var campoRumbo=document.getElementById("pistaMetaGpsRumbo");
          if(campoRumbo)campoRumbo.value=metaGpsBorrador.rumbo.toFixed(1);
          actualizarPrevisualizacionMetaGps();
          avisarMetaGps("Rumbo de brújula capturado: "+metaGpsBorrador.rumbo.toFixed(1)+"°.");
        }
        metaGpsBrujulaHandler=recibirOrientacion;
        window.addEventListener("deviceorientation",metaGpsBrujulaHandler,true);
        window.addEventListener("deviceorientationabsolute",metaGpsBrujulaHandler,true);
        metaGpsBrujulaTimeout=setTimeout(function(){
          if(generacion!==metaGpsBrujulaGeneracion)return;
          cancelarBrujulaMetaGps();
          avisarMetaGps("No llegó un rumbo absoluto de la brújula. Comprueba permisos o ajusta el rumbo manualmente.");
        },10000);
        avisarMetaGps("Mueve el móvil para obtener el rumbo absoluto de la brújula…");
      }).catch(function(err){
        if(generacion!==metaGpsBrujulaGeneracion)return;
        cancelarBrujulaMetaGps();
        console.error("No se pudo leer la brújula del móvil:",err);
        avisarMetaGps("No se pudo leer la brújula: "+err.message+" Ajusta el rumbo manualmente.");
      });
    }
  function procesarObjeto(obj,tanda) {
    if(!obj || typeof obj!=="object" || Array.isArray(obj))throw new Error("El paquete BLE no es un objeto JSON.");
    if(typeof obj.wifi==="boolean")wifiDispositivo=obj.wifi;
    if(typeof obj.firebase==="boolean")wifiFirebase=obj.wifi===true&&obj.firebase;
    if(Number.isSafeInteger(obj.firebaseHttpStatus))firebaseLiveHttpStatusBle=obj.firebaseHttpStatus;
    pintarEstadoWifi();
    var cruda={};Object.keys(rangos).forEach(function(k){
      var firmado=["s","g","roll","pitch","yaw","gx","gy","gz","rx","ry"].indexOf(k)>=0;
      cruda[k]=limpiarDato(obj[k],rangos[k],k==="gz" || k==="rx" || k==="ry" || firmado && Number.isSafeInteger(obj.boot));
    });
    cruda.sats=Number.isSafeInteger(obj.sats) && obj.sats>=0?obj.sats:null;
    cruda.gpsTs=Number.isSafeInteger(obj.gpsTs)&&obj.gpsTs>0?obj.gpsTs:null;
    cruda.gpsTimeValid=obj.gpsTimeValid===true;
    cruda.hwOk=typeof obj.hwOk==="boolean"?obj.hwOk:null;
    cruda.hwStatus=typeof obj.hwStatus==="string"?obj.hwStatus.slice(0,100):"";
    cruda.hasTrack=typeof obj.hasTrack==="boolean"?obj.hasTrack:null;
    cruda.wifi=typeof obj.wifi==="boolean"?obj.wifi:null;
    cruda.firebase=typeof obj.firebase==="boolean"?obj.firebase:null;
    cruda.wifiFirebase=obj.wifiFirebase===true||(obj.wifi===true&&obj.firebase===true);
    cruda.ble=obj.ble===true;
    cruda.linkActive=typeof obj.linkActive==="boolean"?obj.linkActive:null;
    if(obj.ts===undefined && obj.buf===undefined && obj.boot===undefined){
      var tiempoDirecto=ahoraSrv(),directa=aplicarTara(cruda,tiempoDirecto);
      var tandaDirecta=prepararRodadaLibre(directa,tiempoDirecto,false)||tanda;
      return {muestra:directa,cruda:cruda,datos:registrar(directa,tandaDirecta,tiempoDirecto,
        "direct:"+Math.round(tiempoDirecto)+":"+JSON.stringify(cruda)),retrasada:false,tiempo:tiempoDirecto};
    }
    if(!Number.isSafeInteger(obj.ts)||obj.ts<0 || !Number.isSafeInteger(obj.boot)||obj.boot<0 || (obj.buf!==0 && obj.buf!==1))
      throw new Error("El paquete BLE requiere ts y boot enteros no negativos y buf igual a 0 o 1.");
    var clave=String(dispositivo && dispositivo.id||"")+"|"+String(obj.boot), reloj=relojesBLE[clave];
    if(!reloj && obj.buf===1){esperaBLE.push({clave:clave,obj:obj});aviso("Búfer recibido: esperando una muestra directa del mismo arranque para sincronizarlo.");return null;}
    if(!reloj)reloj=relojesBLE[clave]={offset:ahoraSrv()-obj.ts,ultimoDirecto:obj.ts};
    if(obj.buf===0){
      if(obj.ts<reloj.ultimoDirecto)throw new Error("El reloj del ESP32 retrocedió sin cambiar boot; no se asignarán estas muestras.");
      reloj.ultimoDirecto=obj.ts;
      var pendientes=esperaBLE.filter(function(p){return p.clave===clave;});
      esperaBLE=esperaBLE.filter(function(p){return p.clave!==clave;});
      pendientes.forEach(function(p){
        try {procesarObjeto(p.obj,tanda);}
        catch(err){esperaBLE.push(p);console.error("No se pudo procesar una muestra del búfer:",err);aviso("No se pudo procesar una muestra del búfer: "+err.message);}
      });
    }
    var tiempo=obj.ts+reloj.offset;
    if(!Number.isFinite(tiempo) || tiempo>ahoraSrv()+5000)throw new Error("La marca de tiempo BLE está fuera del rango sincronizado.");
    var muestra=aplicarTara(cruda,tiempo);
    var tandaMuestra=prepararRodadaLibre(muestra,tiempo,obj.buf===1)||tanda;
    var datos=registrar(muestra,tandaMuestra,tiempo,clave+":"+obj.ts+":"+JSON.stringify(cruda));
    if(!datos && obj.buf===1)aviso("Una muestra del búfer no coincide con una tanda conocida y no se ha asignado.");
    return {muestra:muestra,cruda:cruda,datos:datos,retrasada:obj.buf===1,tiempo:tiempo};
  }
  function registrarPasoGpsLibre(procesada,configMetaGps) {
    if(!rodadaLibre || !procesada || !procesada.datos)return;
    if(configMetaGps&&caracteristicaRx||procesada.muestra.gpsTimeValid&&trackGpsSincronizado)return;
    var vuelta=mxTrazadoGps.pasoLibre(procesada.muestra,rodadaLibre.id,procesada.tiempo);
    if(!Number.isFinite(vuelta))return;
    var datos=procesada.datos;
    if(!Array.isArray(datos.vueltasGPS))datos.vueltasGPS=[];
    datos.vueltasGPS.push({ms:vuelta,fin:procesada.tiempo,inicio:procesada.tiempo-vuelta});
    if(!Number.isFinite(datos.mejorVueltaGpsMs) || vuelta<datos.mejorVueltaGpsMs)datos.mejorVueltaGpsMs=vuelta;
    rodadaLibre.vueltas=datos.vueltasGPS.slice();
    var item=Object.keys(sesiones).map(function(k){return sesiones[k];}).find(function(x){return x.meta.id===rodadaLibre.id;});
    if(item)item.pendiente=true;
    programarGuardado();
    vozEnRecta("Vuelta GPS, "+textoVueltaGps(vuelta),procesada.muestra);
  }
  function procesarMuestraEnPista(procesada,tanda) {
    var configMeta=mxTrazadoGps.muestra(procesada.muestra,procesada.tiempo);
    if(configMeta&&caracteristicaRx&&Date.now()>=trackReintentoAt)enviarComandoDispositivo(configMeta).then(function(){
      trackGpsSincronizado=true;trackReintentoAt=0;mxTrazadoGps.confirmarMeta();
      aviso("Meta GPS cercana sincronizada con el ESP32.");
    }).catch(function(err){
      trackGpsSincronizado=false;trackReintentoAt=Date.now()+5000;
      console.error("No se pudo sincronizar la meta GPS cercana:",err);
      aviso("Meta GPS guardada, pero no se pudo enviar al ESP32: "+err.message);
    });
    registrarPasoGpsLibre(procesada,configMeta);
    if(typeof mxIngeniero!=="undefined"&&typeof mxIngeniero.actualizarSensores==="function")
      mxIngeniero.actualizarSensores(procesada.muestra,procesada.tiempo);
    detectarIncidente(procesada.muestra,procesada.tiempo,tanda);
    if(Date.now()-ultimaActualizacionMapa>=1200) {
      ultimaActualizacionMapa=Date.now();
      var muestras=procesada.datos&&Array.isArray(procesada.datos.muestrasCron)?
        procesada.datos.muestrasCron.slice(-5000).map(muestraMapa).filter(Boolean):[];
      mxTrazadoGps.actualizarMapa(
        procesada.datos&&Array.isArray(procesada.datos.eventosGps)?procesada.datos.eventosGps:eventosGpsLocal,muestras);
    }
  }
  function procesarLinea(linea,tanda) {
    var obj=JSON.parse(linea);
    if(!obj||typeof obj!=="object"||Array.isArray(obj))
      throw new Error("La trama BLE no contiene un objeto JSON.");
    if(obj.blackboxStatus&&typeof obj.blackboxStatus==="object"&&!cajaNegraTransferenciaActiva) {
      estadoCajaNegra(obj.blackboxStatus.recording?"🔴 Grabando tanda en LittleFS · 10 Hz":
        obj.blackboxStatus.pending?"📦 Caja Negra lista · tandas pendientes de descarga":
          "✅ Caja Negra lista · sin tandas pendientes.");
    }
    if(obj.blackbox&&typeof obj.blackbox==="object") {
      procesarFrameCajaNegra(obj.blackbox).catch(function(err){
        console.error("No se pudo procesar una trama de Caja Negra BLE:",err);
        estadoCajaNegra("No se pudo procesar la Caja Negra: "+err.message);
      });
      return null;
    }
    var muestraPresente=
      ["spd","roll","pitch","t1","t2","t3","g","fb","gx","gy","gz"].some(function(k){
        return Object.prototype.hasOwnProperty.call(obj,k);
      }), procesada=null, errorMuestra=null;
    if(muestraPresente) {
      try {procesada=procesarObjeto(obj,tanda);}
      catch(err){errorMuestra=err;}
    }
    var evento=obj&&obj.event&&typeof obj.event==="object"?obj.event:
      obj&&["lap","sector","fall"].indexOf(obj.kind)>=0?obj:null;
    if(!muestraPresente&&!evento)throw new Error("La trama BLE no contiene muestras ni eventos GPS.");
    if(evento) {
      var timestampEvento=Number(evento.timestampGpsMs);
      var eventoAntiguo=obj.buf===1||!Number.isFinite(timestampEvento)||timestampEvento<=0||
        Math.abs(ahoraSrv()-timestampEvento)>3000;
      try {eventoEnDatos(evento,procesada&&procesada.muestra,procesada&&procesada.datos,eventoAntiguo);}
      catch(err){console.error("No se pudo guardar el evento GPS:",err);aviso(err.message);}
    }
    if(errorMuestra)throw errorMuestra;
    return procesada;
  }
  function recibir(evento) {
    var ultima=null,tanda;
    try {
      tanda=contextoTanda();
      buffer+=decoder.decode(evento.target.value,{stream:true});
      var pos;
      while((pos=buffer.indexOf("\n"))>=0){
        var linea=buffer.slice(0,pos).trim();buffer=buffer.slice(pos+1);
        if(!linea)continue;
        if(linea==="VINCULACION_OK"){confirmarAckVinculacionFirebase();estadoWifi("VINCULACION_OK: UID y deviceToken confirmados en NVS del ESP32.");continue;}
        if(linea==="WIFI_CONFIG_OK"){estadoWifi("WIFI_CONFIG_OK: SSID y contraseña confirmados en NVS del ESP32.");continue;}
        try {var procesada=procesarLinea(linea,tanda);if(procesada && !procesada.retrasada){ultima=procesada;procesarMuestraEnPista(procesada,tanda);}}catch(err){console.error("No se pudo procesar una línea BLE:",err);aviso("No se pudo procesar una línea BLE: "+err.message);}
      }
      if(buffer.trim()) {
        var completa=false;
        try {JSON.parse(buffer);completa=true;}catch(err){if(!(err instanceof SyntaxError))throw err;}
        if(completa){var paquete=buffer;buffer="";var procesadaFinal=procesarLinea(paquete,tanda);if(procesadaFinal && !procesadaFinal.retrasada){ultima=procesadaFinal;procesarMuestraEnPista(procesadaFinal,tanda);}}
      }
      if(buffer.length>65536){buffer="";decoder=new TextDecoder();throw new Error("Paquete BLE incompleto demasiado largo.");}
      if(ultima){var recuperada=!muestrasFrescas;ultimaMuestra=ultima.muestra;ultimaCruda=ultima.cruda;ultimaMedicion=ultima.datos;ultimaMuestraTs=Date.now();muestrasFrescas=true;
        if(ultima.muestra.roll!==null)maximaEnVivo=maximaEnVivo===null?Math.abs(ultima.muestra.roll):Math.max(maximaEnVivo,Math.abs(ultima.muestra.roll));
        estado("🟢 EN VIVO",true);
        document.querySelectorAll(".ble-acceso-estado").forEach(function(el){el.textContent="🟢 EN VIVO";});
        pintarAlias();pintar(ultima.muestra,ultima.datos);alertar(ultima.muestra);
        if(recuperada)hablarEstadoTelemetria("Telemetría conectada");}
    } catch(err){console.error("No se pudo procesar la telemetría BLE:",err);aviso("Error de telemetría: "+err.message);}
  }
  function servicioNotificaciones(server) {
    function buscar(indice) {
      if(indice>=2)throw new Error("El dispositivo no ofrece un servicio UART o FFE0 con notificaciones.");
      var servicio=indice===0?UART:FFE0, preferida=indice===0?UART_TX:FFE1;
      return server.getPrimaryService(servicio).then(function(s){
        function buscarCompatible(){
          return s.getCharacteristics().then(function(lista){
            var compatibles=lista.filter(function(c){return c.properties.notify || c.properties.indicate;});
            if(compatibles.length===1)return compatibles[0];
            if(compatibles.length>1)throw new Error("El servicio tiene varias características de notificación; especifica la UUID del firmware.");
            return buscar(indice+1);
          });
        }
        return s.getCharacteristic(preferida).then(function(c){
          return c.properties.notify || c.properties.indicate?c:buscarCompatible();
        }).catch(function(err){
          if(err.name!=="NotFoundError")throw err;
          return buscarCompatible();
        });
      }).catch(function(err){if(err.name==="NotFoundError")return buscar(indice+1);throw err;});
    }
    return buscar(0);
  }
  function servicioEscritura(server) {
    return server.getPrimaryService(UART).then(function(servicio){
      return servicio.getCharacteristic(UART_RX).then(function(rx){
        if(!rx.properties.write&&!rx.properties.writeWithoutResponse)
          throw new Error("La característica UART RX del ESP32 no permite escritura.");
        return rx;
      });
    }).catch(function(err){
      if(err.name==="NotFoundError")return null;
      throw err;
    });
  }
  function programarReconexion() {
    if(!reconectar || timerReconexion)return;
    estado("🔄 Reconectando...",false);
    timerReconexion=setTimeout(function(){timerReconexion=null;abrirConexion(generacion);},1500);
  }
  function conectarBLEManual() {
    if(typeof modoDemo!=="undefined"&&modoDemo) {
      aviso("La telemetría real no está disponible en modo demo. Entra con una cuenta real.");
      return Promise.resolve(false);
    }
    if(conectando||seleccionando) {
      aviso("Ya hay una conexión BLE en curso.");
      return Promise.resolve(false);
    }
    if(wifiEnVivo()) {
      marcarWifiEnVivo();
      aviso("La telemetría ya está activa por Wi-Fi; no hace falta abrir Bluetooth.");
      return Promise.resolve(true);
    }
    if(!window.isSecureContext||!navigator.bluetooth||
      typeof navigator.bluetooth.requestDevice!=="function") {
      estado("Sin conexión",false);
      aviso("No hay paquetes Wi-Fi recientes y Web Bluetooth no está disponible. Usa HTTPS o un navegador compatible.");
      return Promise.resolve(false);
    }
    var motoElegida=vehiculo(),solicitud;
    seleccionando=true;
    estado("Vinculando ESP32...",false);
    aviso("Selecciona el ESP32 para re-sincronizar UID/token Firebase.");
    try {
      solicitud=navigator.bluetooth.requestDevice({
        filters:[{services:[UART]},{services:[FFE0]},{namePrefix:"METROPOLITANO"},{namePrefix:"ESP32"}],
        optionalServices:[UART,FFE0]
      });
    } catch(err) {
      solicitud=Promise.reject(err);
    }
    return solicitud.then(function(elegido) {
      if(vehiculo()!==motoElegida)
        throw new Error("El vehículo cambió durante la selección; vuelve a seleccionar su módulo.");
      var anterior=motoElegida.bleDeviceId;
      motoElegida.bleDeviceId=elegido.id;
      if(!mxGar._saveMotos()) {
        motoElegida.bleDeviceId=anterior;
        throw new Error("No se pudo guardar la vinculación del módulo.");
      }
      desconectar();
      dispositivo=elegido;vehiculoConectado=motoElegida.mxVehiculoId;reconectar=true;
      dispositivo.addEventListener("gattserverdisconnected",perdida);
      estado("Conectando...",false);
      aviso("Conectando para sincronizar el UID/token Firebase del ESP32...");
      return abrirConexion(++generacion);
    }).catch(function(err) {
      console.error("No se pudo seleccionar el dispositivo BLE:",err);
      estado(dispositivo&&dispositivo.gatt&&dispositivo.gatt.connected?"🟢 En Vivo":"Sin conexión",
        !!(dispositivo&&dispositivo.gatt&&dispositivo.gatt.connected));
      aviso("No se completó la re-sincronización BLE: "+err.message);
      return false;
    }).finally(function(){seleccionando=false;});
  }
  function perdida() {
    var notificar=muestrasFrescas;
    muestrasFrescas=false;ultimaMuestraTs=0;conexionDesde=0;
    wifiDispositivo=false;wifiFirebase=false;pintarEstadoWifi();
    trackGpsSincronizado=false;trackReintentoAt=0;mxTrazadoGps.invalidarMeta();
    interrumpirIncidente("Conexión BLE perdida");
    mxTrazadoGps.perdida();
    if(caracteristica)caracteristica.removeEventListener("characteristicvaluechanged",recibir);
    caracteristica=null;caracteristicaRx=null;buffer="";decoder=new TextDecoder();ultimaMuestra=null;ultimaCruda=null;retirarPublicacion();guardarPendientes();
    var vacia={sats:null};Object.keys(rangos).forEach(function(k){vacia[k]=null;});ultimoTrazo=0;pintar(vacia,null);
    if(reconectar){aviso("Conexión BLE perdida; se intentará recuperar el mismo dispositivo.");programarReconexion();}
    else estado("Desconectado",false);
    if(notificar)hablarEstadoTelemetria("Telemetría desconectada");
  }
  function abrirConexion(turno) {
    if(!dispositivo || conectando || turno!==generacion)return;
    var actual=dispositivo, servidor=null;
    conectando=true;
    return actual.gatt.connect().then(function(server){
      if(turno!==generacion){if(actual.gatt.connected)actual.gatt.disconnect();throw new Error("Conexión cancelada.");}
      servidor=server;
      return servicioNotificaciones(server);
    }).then(function(c){
      if(turno!==generacion){if(actual.gatt.connected)actual.gatt.disconnect();throw new Error("Conexión cancelada.");}
      caracteristica=c;c.addEventListener("characteristicvaluechanged",recibir);
      return servicioEscritura(servidor).then(function(rx){
        if(turno!==generacion){if(actual.gatt.connected)actual.gatt.disconnect();return;}
        caracteristicaRx=rx;
        return c.startNotifications();
      });
    }).then(function(){
      if(turno!==generacion){if(actual.gatt.connected)actual.gatt.disconnect();return;}
      conexionDesde=Date.now();muestrasFrescas=false;
      estado("🟢 Conectado",true);aviso("Conectado · esperando datos.");
      celdas();
      sincronizarFirebaseConESP32().catch(function(err){
        console.error("No se pudo sincronizar Firebase con el ESP32:",err);
      });
    }).catch(function(err){
      if(turno!==generacion)return;
      console.error("No se pudo conectar la telemetría BLE:",err);
      aviso("No se pudo conectar la telemetría: "+err.message+". Se reintentará automáticamente.");
      if(dispositivo && dispositivo.gatt.connected)dispositivo.gatt.disconnect();
    }).finally(function(){
      conectando=false;
      if(reconectar && dispositivo && (!dispositivo.gatt.connected || !caracteristica))programarReconexion();
      else if(turno!==generacion && typeof _tabAct!=="undefined" && _tabAct==="sala")recuperar();
    });
  }
  function desconectar() {
    var notificar=muestrasFrescas;
    muestrasFrescas=false;ultimaMuestraTs=0;conexionDesde=0;
    wifiDispositivo=false;wifiFirebase=false;pintarEstadoWifi();
    trackGpsSincronizado=false;trackReintentoAt=0;mxTrazadoGps.invalidarMeta();
    interrumpirIncidente("Telemetría desconectada");
    mxTrazadoGps.perdida();
    reconectar=false;generacion++;if(timerReconexion)clearTimeout(timerReconexion);timerReconexion=null;
    retirarPublicacion();ultimaMuestra=null;ultimaCruda=null;maximaEnVivo=null;vehiculoConectado="";
    if(dispositivo) {
      dispositivo.removeEventListener("gattserverdisconnected",perdida);
      if(dispositivo.gatt.connected)dispositivo.gatt.disconnect();
    }
    if(caracteristica)caracteristica.removeEventListener("characteristicvaluechanged",recibir);
    dispositivo=null;caracteristica=null;caracteristicaRx=null;buffer="";decoder=new TextDecoder();guardarPendientes();
    var vacia={sats:null};Object.keys(rangos).forEach(function(k){vacia[k]=null;});pintar(vacia,null);
    estado("Desconectado",false);aviso("Telemetría desconectada.");
    if(notificar)hablarEstadoTelemetria("Telemetría desconectada");
  }
  function recuperar() {
    var m=vehiculo(), id=m.bleDeviceId, turno=generacion;
    if(!reconectar || !id || dispositivo || conectando || seleccionando || typeof modoDemo!=="undefined" && modoDemo)return;
    if(!navigator.bluetooth || typeof navigator.bluetooth.getDevices!=="function"){
      aviso("Este navegador no permite recuperar automáticamente el módulo. Pulsa TELEMETRÍA BLE y selecciónalo.");return;
    }
    navigator.bluetooth.getDevices().then(function(lista){
      if(turno!==generacion || vehiculo()!==m || dispositivo)return;
      var elegido=lista.find(function(d){return d.id===id;});
      if(!elegido){aviso("El permiso del módulo de este vehículo no está disponible. Pulsa TELEMETRÍA BLE y selecciónalo.");return;}
      dispositivo=elegido;vehiculoConectado=m.mxVehiculoId;reconectar=true;
      dispositivo.addEventListener("gattserverdisconnected",perdida);
      estado("Conectando...",false);return abrirConexion(++generacion);
    }).catch(function(err){console.error("No se pudo recuperar el módulo BLE:",err);aviso("No se pudo recuperar el módulo: "+err.message+". Selecciónalo manualmente.");});
  }
  document.getElementById("bleCompartir").checked=localStorage.getItem("mxp_ble_publicar_"+uid)==="1";
  document.getElementById("blePrivacidad").checked=localStorage.getItem("mxp_ble_privacidad_"+uid)!=="0";
  publicar=document.getElementById("bleCompartir").checked;ocultarUbicacion=document.getElementById("blePrivacidad").checked;
  if(ocultarUbicacion && localStorage.getItem("mxp_ble_retirar_gps_"+uid)==="1" && !(typeof modoDemo!=="undefined" && modoDemo))retirarGpsPublico();
  window.addEventListener("online",function(){if(ocultarUbicacion && localStorage.getItem("mxp_ble_retirar_gps_"+uid)==="1" && !(typeof modoDemo!=="undefined" && modoDemo))retirarGpsPublico();});
  ultimoVehiculoHUD=vehiculo().mxVehiculoId||"";
  rehidratarEventosGps();
  actualizarBotonWifi("📡 CONECTAR TELEMETRÍA");
  estadoWifi("Escucha Firebase iniciada automáticamente; buscando paquetes recientes del ESP32.");
  conectarEscuchaFirebaseWifi();
  pintarAlias();timerEmision=setInterval(emitir,1500);timerVigencia=setInterval(revisarVigencia,500);
  timerSesionWifi=setInterval(function(){
    if(!dispositivo||!dispositivo.gatt.connected||!caracteristicaRx)return;
    if(paginaSuspendida||document.visibilityState!=="visible")return;
    if(firebaseEnvioToken)return;
    if(firebaseTokenEnviadoAt&&Date.now()-firebaseTokenEnviadoAt>=45*60*1000) {
      sincronizarFirebaseConESP32().catch(function(err){
        console.error("No se pudo renovar el token Firebase del ESP32:",err);
      });
    } else enviarSesionWifi().catch(function(err){
      console.error("No se pudo renovar la sesión Wi-Fi del ESP32:",err);
    });
  },25000);
  document.addEventListener("visibilitychange",function(){
    paginaSuspendida=document.visibilityState!=="visible";
    if(paginaSuspendida){
      interrumpirIncidente("Aplicación en segundo plano");retirarPublicacion();
      if(caracteristicaRx&&dispositivo&&dispositivo.gatt.connected)
        enviarComandoBLE(payloadSesionWifi(false)).catch(function(err){
          console.error("No se pudo pausar la publicación Wi-Fi al ocultar la app:",err);
        });
    } else enviarSesionWifi().catch(function(err){
      console.error("No se pudo reanudar la sesión Wi-Fi del ESP32:",err);
    });
  });
  window.addEventListener("pagehide",function(){
    paginaSuspendida=true;
    cerrarEscuchaFirebaseWifi();
    if(caracteristicaRx&&dispositivo&&dispositivo.gatt.connected)
      enviarComandoBLE(payloadSesionWifi(false)).catch(function(err){
        console.error("No se pudo pausar la publicación Wi-Fi al cerrar la app:",err);
      });
    if(timerEmision)clearInterval(timerEmision);
    if(timerVigencia)clearInterval(timerVigencia);
    timerEmision=0;
    timerVigencia=0;
    guardarPendientes();retirarPublicacion();
  });
  window.addEventListener("pageshow",function(ev){
    if(!ev.persisted)return;
    paginaSuspendida=false;
    conectarEscuchaFirebaseWifi();
    if(!timerEmision)timerEmision=setInterval(emitir,1500);
    if(!timerVigencia)timerVigencia=setInterval(revisarVigencia,500);
  });
  return {
    abrir:function(){
      if(typeof devolverMapaTelemetriaP==="function")devolverMapaTelemetriaP();
      if(typeof cerrarMapaPistaP==="function")cerrarMapaPistaP();
      document.getElementById("departamentoTelemetria").style.display="flex";
      mxTrazadoGps.abrir();
      this.vista("vivo");
    },
    cerrar:function(){document.getElementById("departamentoTelemetria").style.display="none";},
    marcarMetaGps:function(){
      var modal=document.getElementById("pistaMetaGpsModal");
      var campoAncho=document.getElementById("bleAnchoMetaGps");
      var avisoAncho=document.getElementById("pistaMetaGpsAviso");
      var configuracion=mxTrazadoGps.configuracionMeta();
      if(!muestrasFrescas || !ultimaMuestra || Date.now()-ultimaMuestraTs>3000 ||
        !Number.isFinite(ultimaMuestra.lat) || !Number.isFinite(ultimaMuestra.lon) ||
        Math.abs(ultimaMuestra.lat)>90 || Math.abs(ultimaMuestra.lon)>180 ||
        !Number.isSafeInteger(Number(ultimaMuestra.sats)) || Number(ultimaMuestra.sats)<5) {
        avisarMetaGps("Para marcar la meta se necesita una posición GPS reciente con al menos 5 satélites.");
        return false;
      }
      cancelarBrujulaMetaGps();
      metaGpsBorrador={lat:Number(ultimaMuestra.lat),lon:Number(ultimaMuestra.lon),sats:Number(ultimaMuestra.sats),
        ts:ultimaMuestraTs,rumbo:configuracion&&Number.isFinite(Number(configuracion.rumboMeta))?
          Number(configuracion.rumboMeta):Number.isFinite(ultimaMuestra.hdg)?normalizarRumboMetaGps(ultimaMuestra.hdg):0,
        anchoMetaMetros:configuracion&&Number.isFinite(Number(configuracion.anchoMetaMetros))?
          Number(configuracion.anchoMetaMetros):2.5};
      if(campoAncho)campoAncho.value=String(metaGpsBorrador.anchoMetaMetros);
      var campoRumbo=document.getElementById("pistaMetaGpsRumbo");
      if(campoRumbo)campoRumbo.value=metaGpsBorrador.rumbo.toFixed(1);
      if(avisoAncho)avisoAncho.textContent="";
      if(!modal){metaGpsBorrador=null;avisarMetaGps("No se encontró el cuadro para confirmar la meta GPS.");return false;}
      modal.hidden=false;
      actualizarPrevisualizacionMetaGps();
      if(campoRumbo)campoRumbo.focus();else if(campoAncho)campoAncho.focus();
      return true;
    },
    actualizarPrevisualizacionMetaGps:actualizarPrevisualizacionMetaGps,
    ajustarRumboMetaGps:function(delta){
      if(!metaGpsBorrador)return;
      var campo=document.getElementById("pistaMetaGpsRumbo");
      var actual=campo&&campo.value.trim()!==""?Number(campo.value):metaGpsBorrador.rumbo;
      if(!Number.isFinite(actual)){avisarMetaGps("Introduce un rumbo válido entre 0° y 359.9°.");return;}
      metaGpsBorrador.rumbo=normalizarRumboMetaGps(actual+Number(delta));
      if(campo)campo.value=metaGpsBorrador.rumbo.toFixed(1);
      actualizarPrevisualizacionMetaGps();
    },
    apuntarBrujulaMetaGps:apuntarBrujulaMetaGps,
    cancelarMetaGps:function(){
      cancelarBrujulaMetaGps();metaGpsBorrador=null;
    },
    confirmarMetaGps:function(){
      try {
        if(!metaGpsBorrador)throw new Error("Vuelve a capturar una posición GPS antes de guardar la meta.");
        var campoRumbo=document.getElementById("pistaMetaGpsRumbo");
        var campoAncho=document.getElementById("bleAnchoMetaGps");
        if(!campoRumbo || !campoAncho)throw new Error("No se encontraron los campos de rumbo y ancho de meta.");
        var rumboTexto=campoRumbo.value.trim(),anchoTexto=campoAncho.value.trim();
        if(!rumboTexto || !anchoTexto)throw new Error("Introduce un rumbo y un ancho de meta válidos.");
        metaGpsBorrador.rumbo=Number(rumboTexto);metaGpsBorrador.anchoMetaMetros=Number(anchoTexto);
        mxTrazadoGps.marcarMetaGps(metaGpsBorrador,metaGpsBorrador.rumbo,metaGpsBorrador.anchoMetaMetros);
        var config=mxTrazadoGps.configuracionMeta();
        if(!config)throw new Error("La meta guardada no tiene una configuración BLE válida.");
        cerrarModalMetaGpsP();
        enviarComandoDispositivo(config).then(function(){
          trackGpsSincronizado=true;trackReintentoAt=0;mxTrazadoGps.confirmarMeta();
          aviso("📍 Meta GPS guardada y enviada al ESP32.");
        }).catch(function(err){
          trackGpsSincronizado=false;trackReintentoAt=Date.now()+5000;
          console.error("No se pudo enviar la meta GPS al ESP32:",err);aviso("Meta guardada localmente; no se pudo enviar al ESP32: "+err.message);
        });
        return true;
      } catch(err) {
        console.error("No se pudo marcar la meta GPS:",err);
        var avisoError=document.getElementById("pistaMetaGpsAviso");
        if(avisoError)avisoError.textContent=err.message;
        aviso("No se pudo marcar la meta GPS: "+err.message);
        return false;
      }
    },
    vista:function(nombre){
      var estudio=nombre==="estudio";
      document.getElementById("bleVistaVivo").hidden=estudio;
      document.getElementById("bleVistaEstudio").hidden=!estudio;
      document.getElementById("bleTabVivo").setAttribute("aria-pressed",String(!estudio));
      document.getElementById("bleTabEstudio").setAttribute("aria-pressed",String(estudio));
      if(estudio)mxTelemetriaVueltas.estudioActualizar();
    },
    conectarWifi:solicitarWifi,
    conectar:conectarBLEManual,
    sincronizarCajaNegra:sincronizarCajaNegra,
    alternarConexion:function(){
      if(dispositivo&&dispositivo.gatt&&dispositivo.gatt.connected)return desconectar();
      return this.conectar();
    },
    desconectar:desconectar,
    configurarWifi:function(){
      var ssidEl=document.getElementById("bleWifiSsid"),
        passwordEl=document.getElementById("bleWifiPassword"),
        ssid=ssidEl?ssidEl.value.trim():"",
        password=passwordEl?passwordEl.value:"";
      if(!ssid||ssid.length>32||password.length>63) {
        estadoWifi("Introduce un SSID válido (1-32 caracteres) y una contraseña de hasta 63.");
        return Promise.resolve(false);
      }
      return sincronizarFirebaseConESP32().then(function(){
        return enviarComandoBleSeguro({cmd:"wifi_config",ssid:ssid,password:password});
      }).then(function(){
        if(passwordEl)passwordEl.value="";
        estadoWifi("Credenciales enviadas; el ESP32 las guardará y conectará a Wi-Fi.");
      }).catch(function(err){
        estadoWifi("No se pudo guardar la configuración Wi-Fi: "+err.message);
        console.error("No se pudo guardar la configuración Wi-Fi del ESP32:",err);
        return false;
      });
    },
    conectado:function(){return !!(dispositivo && dispositivo.gatt.connected);},
    recuperar:recuperar,
    calibrar:calibrarMpu,
    reiniciarTara:function(){guardarTara(true);},
    alternarAjustes:function(boton){
      var cajon=document.getElementById("bleAjustes");
      cajon.hidden=!cajon.hidden;boton.setAttribute("aria-expanded",String(!cajon.hidden));
      if(!cajon.hidden)celdas();
    },
    cambiarVehiculo:function(){
      var id=vehiculo().mxVehiculoId||"";
      if(id!==ultimoVehiculoHUD){
        maximaEnVivo=null;claveTaraLeida="";ultimoVehiculoHUD=id;
        firebaseVinculoPromise=null;firebaseVinculoClave="";
        firebaseOwnerUid="";firebaseDeviceToken="";
        cerrarEscuchaFirebaseWifi();conectarEscuchaFirebaseWifi();
      }
      pintarAlias();
      if(vehiculoConectado && vehiculoConectado!==vehiculo().mxVehiculoId)desconectar();
    },
    etiquetar:function(){
      var m=vehiculo(), nombre=prompt("Etiqueta del módulo de este vehículo:",m.bleAlias||"");
      if(nombre===null)return;
      nombre=nombre.trim().slice(0,60);var anterior=m.bleAlias;m.bleAlias=nombre;
      if(!mxGar._saveMotos()){m.bleAlias=anterior;aviso("No se pudo guardar la etiqueta del módulo.");return;}
      pintarAlias();mxGar.sincronizarEtiquetaBLE(m);
    },
    cambiarPrivacidad:cambiarPrivacidad,
    desbloquearAudio:desbloquearAudio,
    resumenIngeniero:resumenIngeniero,
    lecturaIngeniero:lecturaIngeniero,
    sesionActual:function(){var activa=sesionTelemetriaActiva();return activa?String(activa.id):"";},
    velocidadMaximaTanda:function(){return vmaxValido(vmaxSesion)?vmaxSesion:null;},
    velocidadActual:velocidadActual,
    resumenIncidentes:resumenIncidentes,
    anotarVueltas:anotarVueltas,
    pasoIndividual:function(inicio,fin) {
      var tanda=sesionActiva();
      if(!tanda || !Number.isFinite(inicio) || !Number.isFinite(fin))return;
      var item=datosSesion(tanda);
      agregarIntervalo(item,inicio,fin);
    },
    cambiarCeldas:function(valor){
      if(["","2","3","4","6"].indexOf(valor)<0)throw new Error("Número de celdas no válido.");
      try {if(valor)localStorage.setItem(claveCeldas(),valor);else localStorage.removeItem(claveCeldas());celdas();}
      catch(err){console.error("No se pudo guardar el número de celdas:",err);aviso("No se pudo guardar el número de celdas: "+err.message);celdas();}
    },
    dibujarTrazada:dibujarTrazada
  };
})();
window.mxNombreIngenieroGeminiP = function() {
  return String(localStorage.getItem("mxp_nombre_ingeniero_"+uid) || localStorage.getItem("nombreIngeniero") || "").trim() || "Ingeniero de Pista";
};
window.mxInstruccionesAccionesGeminiP = " Solo cuando el piloto comunique un hecho propio o solicite expresamente una acción real, añade al final de respuesta las etiquetas correspondientes: [ACCION:PASO] si comunica que ha pasado por meta o pide registrar una vuelta; [ACCION:CAIDA] si comunica que se ha caído; [ACCION:LIPO] si comunica que cambia de batería LiPo; [ACCION:CLIMA] si solicita el parte meteorológico. No emitas etiquetas para preguntas hipotéticas, negaciones, consejos, datos del contexto o acciones de otras personas. No afirmes que la acción se ha realizado ni inventes el clima; la aplicación informará del resultado.";
window.mxContextoAccionGeminiP = function() {
  var ctx=radioContextoP(), piloto=ctx.piloto;
  return {id:ctx.id,solo:ctx.solo,paso:Number(piloto && (ctx.solo ? piloto.ultimoPaso : piloto.tsUltimoPaso))||0};
};
window.mxEjecutarAccionesGeminiP = function(respuesta, pregunta, contexto, vigente) {
  var original=String(respuesta||"").trim();
  var acciones=[], limpio=String(respuesta||"").replace(/\[ACCION:(PASO|CAIDA|LIPO|CLIMA)\]/g,function(_,accion){
    if(acciones.indexOf(accion)<0)acciones.push(accion);
    return "";
  }).replace(/\s+/g," ").trim();
  if(!acciones.length)return Promise.resolve(original);
  return acciones.reduce(function(cola,accion){
    return cola.then(function(){
      if(vigente && !vigente())return;
      if(accion==="PASO" || accion==="CAIDA") {
        var actual=window.mxContextoAccionGeminiP();
        if(!contexto || contexto.id!==actual.id || contexto.solo!==actual.solo || contexto.paso!==actual.paso)
          throw new Error("La sesión o la vuelta cambió durante la consulta; comprueba el estado en Pista.");
      }
      if(accion==="PASO") {
        sumarVueltaManual();
        return "Comprueba el estado del paso en Pista.";
      }
      if(accion==="CAIDA") {
        var ctx=radioContextoP();
        return Promise.resolve().then(function(){return radioMarcarIncidenteP(ctx,"caida");}).then(function(resultado){
          if(resultado && !resultado.cambiado)return "La caída ya estaba registrada.";
          var datos=resultado && resultado.resultado || {};
          _radioCaidasP[ctx.id]=ctx.solo ? Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length :
            Number(datos.caidas)||(_radioCaidasP[ctx.id]||0)+1;
          return "Caída anotada."+(datos.vidas!=null ? " Te quedan "+datos.vidas+" vidas." : "")+(datos.eliminado ? " Has quedado eliminado." : "");
        });
      }
      if(accion==="LIPO") {
        if(typeof esNitroP==="function" && esNitroP())return "El vehículo es Nitro; no se ha cambiado ninguna batería.";
        var frase=String(pregunta||"").trim();
        var nombres=[window.mxNombreIngenieroGeminiP(),nombreIngenieroP].concat(cargarAliasIngenieroP());
        nombres.some(function(nombre){
          if(!nombre)return false;
          var prefijo=new RegExp("^"+nombre.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?=$|[\\s,.:;!?])[\\s,.:;!?]*","i");
          if(!prefijo.test(frase))return false;
          frase=frase.replace(prefijo,"");return true;
        });
        var pack=mxRadio.identificarBateria(frase);
        if(!pack)return "Selecciona o confirma el pack de batería en Pista; no se ha reiniciado ningún contador.";
        if(!cambiarBateriaP(pack.id))throw new Error(document.getElementById("estadoLipoP").textContent || "No se pudo seleccionar la batería.");
        return document.getElementById("estadoLipoP").textContent;
      }
      return consultarClimaCircuitoP().then(function(datos){
        var actual=datos && datos.current;
        if(!actual || actual.temperature_2m==null || actual.wind_speed_10m==null)throw new Error("Datos meteorológicos actuales incompletos.");
        return "Clima del circuito: "+actual.temperature_2m+" grados"+
          (actual.relative_humidity_2m==null ? "" : ", humedad "+actual.relative_humidity_2m+" por ciento")+
          " y viento "+actual.wind_speed_10m+" kilómetros por hora.";
      });
    }).then(function(resultado){if(resultado)limpio+=(limpio?" ":"")+resultado;},function(err){
      console.error("No se pudo ejecutar la acción "+accion+":",err);
      limpio+=(limpio?" ":"")+"No se pudo ejecutar "+accion.toLowerCase()+": "+(err && err.message || "error desconocido")+".";
    });
  },Promise.resolve()).then(function(){return limpio;});
};
function identificarGuiaIngenieroP(texto) {
  var prefijado=mxRadio.analizar(texto,nombreIngenieroP);
  if(prefijado && prefijado.tipo==="guia_comandos")return prefijado;
  var t=String(texto||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[¡!¿?;:,.]/g," ").replace(/\s+/g," ").trim();
  return /^(?:comandos(?: de (?:pista|setup))?|que te puedo decir|que comandos tienes|ayuda de voz)(?:\s+por favor)?$/.test(t) ?
    mxRadio.analizar(nombreIngenieroP+" "+texto,nombreIngenieroP) : null;
}
var _radioFeedP = mxRadio.crearFeed(FB_ROOT + "/radio/" + encodeURIComponent(circId) + "/eventos", function(datos, nuevos) {
  _radioDatosP = datos;
  var estado=document.getElementById("estadoMicroRadioP");
  if(estado.textContent.indexOf("Radio sin sincronizar:")===0)estado.textContent="Radio sincronizada.";
  nuevos.forEach(radioRecibirP);
}, function(err) {
  console.error("Radio del piloto:", err);
  document.getElementById("estadoMicroRadioP").textContent = "Radio sin sincronizar: " + err.message;
});
function pintarBotonesMicroP(activo,escuchando) {
  var texto="🎙️ MICRO INGENIERO: "+(!activo?"OFF":escuchando?"ESCUCHANDO":"ON · PAUSADO");
  ["btnMicroRadioP","btnMicroPistaP"].forEach(function(id){
    var b=document.getElementById(id);
    if(b){b.textContent=texto;b.setAttribute("aria-pressed",String(activo));}
  });
}
function normalizarFoneticamenteWakeIngenieroP(texto) {
  return normalizarAliasIngenieroP(texto).replace(/g([ei])/g,"j$1");
}
function analizarWakeIngenieroP(texto) {
  var fuente=String(texto||""), palabras=[], re=/[a-zA-Z0-9ÁÉÍÓÚÜÑáéíóúüñ]+/g, match;
  while((match=re.exec(fuente)))palabras.push({texto:normalizarFoneticamenteWakeIngenieroP(match[0]),inicio:match.index,fin:re.lastIndex});
  var candidatos=[nombreIngenieroP].concat(cargarAliasIngenieroP());
  if(normalizarAliasIngenieroP(nombreIngenieroP)==="gigi")candidatos=candidatos.concat(["yiyi","llilli"]);
  candidatos=candidatos.map(function(nombre){return normalizarFoneticamenteWakeIngenieroP(nombre).split(/\s+/).filter(Boolean);})
    .filter(function(nombre){return nombre.length>0;});
  var atencion=["oye","hey","hola"];
  for(var c=0;c<candidatos.length;c++) {
    var nombre=candidatos[c];
    for(var i=0;i<=palabras.length-nombre.length;i++) {
      var coincide=true,diferencias=0;
      for(var j=0;j<nombre.length;j++) {
        var palabra=palabras[i+j].texto;
        if(palabra===nombre[j])continue;
        if(palabra.length<4||nombre[j].length<4||distanciaWakeP(palabra,nombre[j])>1||++diferencias>1){coincide=false;break;}
      }
      if(!coincide)continue;
      var inicio=palabras[i].inicio, fin=palabras[i+nombre.length-1].fin;
      if(i>0 && atencion.indexOf(palabras[i-1].texto)>=0)inicio=palabras[i-1].inicio;
      var consulta=(fuente.slice(0,inicio)+" "+fuente.slice(fin)).replace(/\s+/g," ").trim()
        .replace(/([,;:])\s*([!?])/g,"$2")
        .replace(/^[\s,.;:¿¡-]+|[\s,.;:-]+$/g,"").trim();
      return {consulta:consulta};
    }
  }
  return null;
}
function extraerConsultaWakeIngenieroP(texto) {
  var activacion=analizarWakeIngenieroP(texto);
  return activacion ? activacion.consulta : "";
}
var _radioWakeIngenieroHastaP=0;
function resolverConsultaWakeIngenieroP(transcripciones, ahora) {
  var candidatas=Array.isArray(transcripciones)?transcripciones:[transcripciones], activado=false;
  var tiempo=Number.isFinite(ahora)?ahora:Date.now();
  for(var i=0;i<candidatas.length;i++) {
    var activacion=analizarWakeIngenieroP(candidatas[i]);
    if(!activacion)continue;
    activado=true;
    if(activacion.consulta) {
      _radioWakeIngenieroHastaP=0;
      return {tipo:"consulta",texto:activacion.consulta};
    }
  }
  if(activado) {
    _radioWakeIngenieroHastaP=tiempo+8000;
    return {tipo:"activado"};
  }
  if(tiempo<=_radioWakeIngenieroHastaP) {
    for(var j=0;j<candidatas.length;j++) {
      var consulta=String(candidatas[j]||"").trim();
      if(consulta) {
        _radioWakeIngenieroHastaP=0;
        return {tipo:"consulta",texto:consulta};
      }
    }
  }
  return {tipo:"ignorado"};
}
function diagnosticoVozIngenieroP(transcripciones, resultado) {
  var candidatas=Array.isArray(transcripciones)?transcripciones:[transcripciones];
  var primaria=String(candidatas[0]||"").trim();
  var usada="";
  if(resultado.tipo==="consulta") {
    for(var i=0;i<candidatas.length;i++) {
      var activacion=analizarWakeIngenieroP(candidatas[i]);
      if(activacion && activacion.consulta===resultado.texto) {usada=String(candidatas[i]||"").trim();break;}
    }
    if(!usada) {
      for(var j=0;j<candidatas.length;j++) {
        var candidata=String(candidatas[j]||"").trim();
        if(candidata && candidata===resultado.texto) {usada=candidata;break;}
      }
    }
  }
  function acortar(texto) {
    texto=String(texto||"").replace(/\s+/g," ").trim();
    return texto.length>120?texto.slice(0,117)+"...":texto;
  }
  var mensaje="PRUEBA VOZ · Oído: «"+(acortar(primaria)||"(vacío)")+"»";
  var otras=candidatas.slice(1,5).map(acortar).filter(Boolean);
  if(otras.length)mensaje+=" · Otras opciones: «"+otras.join("» / «")+"»";
  if(resultado.tipo==="consulta") {
    if(usada)mensaje+=" · Frase usada: «"+acortar(usada)+"»";
    mensaje+=" · Consulta enviada: «"+acortar(resultado.texto)+"»";
  } else if(resultado.tipo==="activado") mensaje+=" · Nombre detectado; esperando la pregunta.";
  else mensaje+=" · No se detectó el nombre; no se envió consulta.";
  return mensaje;
}
function distanciaWakeP(a,b) {
  if(Math.abs(a.length-b.length)>1)return 2;
  var i=0,j=0,diferencias=0;
  while(i<a.length&&j<b.length) {
    if(a[i]===b[j]){i++;j++;continue;}
    if(++diferencias>1)return diferencias;
    if(a.length===b.length){i++;j++;}
    else if(a.length>b.length)i++;
    else j++;
  }
  if(i<a.length||j<b.length)diferencias++;
  return diferencias;
}
function crearCronometroVozIngenieroP() {
  var inicio=null, ultimaMeta=null, vueltas=0, ultimaVuelta=0;
  return {
    meta:function(ahora) {
      if(!Number.isFinite(ahora))return {tipo:"invalido"};
      if(inicio===null) {
        inicio=ahora;ultimaMeta=ahora;vueltas=0;ultimaVuelta=0;
        return {tipo:"iniciado",vueltas:vueltas};
      }
      if(ahora<ultimaMeta)return {tipo:"invalido"};
      ultimaVuelta=ahora-ultimaMeta;ultimaMeta=ahora;vueltas++;
      return {tipo:"vuelta",vueltas:vueltas,lapMs:ultimaVuelta};
    },
    estado:function(ahora) {
      return inicio===null?{activo:false,vueltas:vueltas,ultimaVueltaMs:ultimaVuelta}:
        {activo:true,vueltas:vueltas,totalMs:Math.max(0,ahora-inicio),
          lapActualMs:Math.max(0,ahora-ultimaMeta),ultimaVueltaMs:ultimaVuelta};
    },
    parar:function(ahora) {
      if(inicio===null)return {tipo:"inactivo"};
      var final={tipo:"detenido",vueltas:vueltas,totalMs:Math.max(0,ahora-inicio),ultimaVueltaMs:ultimaVuelta};
      inicio=null;ultimaMeta=null;vueltas=0;ultimaVuelta=0;
      return final;
    }
  };
}
function interpretarComandoCronoVozIngenieroP(texto) {
  var frase=normalizarAliasIngenieroP(texto).replace(/[,.]/g," ").replace(/\s+/g," ").trim();
  if(/^(?:meta|meta otra vez)$/.test(frase))return "meta";
  if(/^(?:para|parar|detener|stop)(?: el)? cronometro$/.test(frase))return "parar";
  return "";
}
function formatearTiempoCronoVozIngenieroP(ms) {
  var decimas=Math.floor(Math.max(0,Number(ms)||0)/100), segundos=Math.floor(decimas/10);
  var minutos=Math.floor(segundos/60), resto=segundos%60;
  return (minutos<10?"0":"")+minutos+":"+(resto<10?"0":"")+resto+"."+decimas%10;
}
var _tandasCronoVozIngenieroP=null, _errorTandasCronoVozIngenieroP=null, _sesionCronoVozIngenieroP=null;
function claveTandasCronoVozIngenieroP() {
  return "mxp_crono_individual_"+encodeURIComponent(String(typeof uid==="undefined"?"anon":uid||"anon"))+
    "_"+encodeURIComponent(String(typeof circId==="undefined"?"METROPOLITANO":circId||"METROPOLITANO"));
}
function cargarTandasCronoVozIngenieroP() {
  if(_tandasCronoVozIngenieroP)return _tandasCronoVozIngenieroP;
  try {
    var valor=localStorage.getItem(claveTandasCronoVozIngenieroP());
    var tandas=valor?JSON.parse(valor):[];
    if(!Array.isArray(tandas))throw new Error("El historial guardado no tiene un formato válido.");
    tandas.forEach(function(tanda) {
      if(!tanda||typeof tanda.id!=="string"||!Number.isFinite(tanda.inicioTs)||
        !["EN_CURSO","FINALIZADA","INTERRUMPIDA"].includes(tanda.estado)||
        !Number.isFinite(tanda.totalMs)||!Array.isArray(tanda.vueltas)||
        tanda.vueltas.some(function(ms){return !Number.isFinite(ms)||ms<0;})) {
        throw new Error("Una tanda guardada no tiene un formato válido.");
      }
    });
    var interrumpida=false;
    tandas.forEach(function(tanda) {
      if(tanda.estado==="EN_CURSO") {
        tanda.estado="INTERRUMPIDA";
        tanda.finTs=Date.now();
        interrumpida=true;
      }
    });
    _tandasCronoVozIngenieroP=tandas;
    if(interrumpida)guardarTandasCronoVozIngenieroP();
    return _tandasCronoVozIngenieroP;
  } catch(error) {
    _errorTandasCronoVozIngenieroP=error;
    throw error;
  }
}
function guardarTandasCronoVozIngenieroP() {
  localStorage.setItem(claveTandasCronoVozIngenieroP(),JSON.stringify(_tandasCronoVozIngenieroP));
  _errorTandasCronoVozIngenieroP=null;
}
function guardarTandaCronoVozIngenieroP(tanda) {
  var tandas=cargarTandasCronoVozIngenieroP(), indice=tandas.findIndex(function(item){return item.id===tanda.id;});
  if(indice<0)tandas.push(tanda);else tandas[indice]=tanda;
  tandas.sort(function(a,b){return a.inicioTs-b.inicioTs;});
  guardarTandasCronoVozIngenieroP();
}
function mostrarTandasCronoVozIngenieroP() {
  var contenedor=document.getElementById("listaTandasCronoVozIngenieroP");
  if(!contenedor)return;
  while(contenedor.firstChild)contenedor.removeChild(contenedor.firstChild);
  try {
    var tandas=cargarTandasCronoVozIngenieroP().slice().sort(function(a,b){return b.inicioTs-a.inicioTs;});
    if(!tandas.length) {
      contenedor.textContent="Aún no hay tandas individuales guardadas en este dispositivo.";
      return;
    }
    tandas.forEach(function(tanda) {
      var tarjeta=document.createElement("details"), resumen=document.createElement("summary");
      var fecha=new Date(tanda.inicioTs);
      resumen.textContent=fecha.toLocaleString("es-ES")+" · "+tanda.estado.replace("_"," ")+" · "+
        tanda.vueltas.length+" vueltas · total "+formatearTiempoCronoVozIngenieroP(tanda.totalMs);
      tarjeta.appendChild(resumen);
      if(tanda.vueltas.length) {
        var lista=document.createElement("ol");
        tanda.vueltas.forEach(function(ms,indice) {
          var vuelta=document.createElement("li");
          vuelta.textContent="Vuelta "+(indice+1)+": "+formatearTiempoCronoVozIngenieroP(ms);
          lista.appendChild(vuelta);
        });
        tarjeta.appendChild(lista);
      } else {
        var sinVueltas=document.createElement("p");
        sinVueltas.textContent="La tanda terminó sin vueltas registradas.";
        tarjeta.appendChild(sinVueltas);
      }
      contenedor.appendChild(tarjeta);
    });
  } catch(error) {
    console.error("No se pudieron leer las tandas del cronómetro individual:",error);
    contenedor.textContent="No se pudieron leer las tandas guardadas. Comprueba el almacenamiento local.";
  }
}
var _cronometroVozIngenieroP=crearCronometroVozIngenieroP(), _cronometroVozTimerP=null;
var _cronometroVozPanelP=null, _cronometroVozTextoP=null, _cronometroVozPararP=null;
function asegurarPanelCronoVozIngenieroP() {
  if(_cronometroVozPanelP)return;
  var panel=document.createElement("section"), texto=document.createElement("div"), parar=document.createElement("button");
  panel.id="panelCronometroVozIngenieroP";
  panel.style.cssText="position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom, 0px) + 10px);z-index:10000;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid #20c997;border-radius:10px;background:rgba(7,14,20,.96);color:#fff;font:700 14px/1.4 sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5)";
  texto.id="textoCronometroVozIngenieroP";
  texto.style.cssText="font-variant-numeric:tabular-nums";
  parar.type="button";parar.textContent="Parar crono";
  parar.style.cssText="flex:0 0 auto;padding:7px 10px;border:1px solid #ff6b6b;border-radius:7px;background:#401e23;color:#fff;font-weight:bold";
  parar.addEventListener("click",detenerCronometroVozIngenieroP);
  panel.appendChild(texto);panel.appendChild(parar);document.body.appendChild(panel);
  _cronometroVozPanelP=panel;_cronometroVozTextoP=texto;_cronometroVozPararP=parar;
}
function pintarCronometroVozIngenieroP() {
  if(!_cronometroVozPanelP)return;
  var ahora=performance.now(), estado=_cronometroVozIngenieroP.estado(ahora);
  if(!estado.activo)return;
  _cronometroVozTextoP.textContent="CRONO INDIVIDUAL · TOTAL "+formatearTiempoCronoVozIngenieroP(estado.totalMs)+
    " · VUELTAS "+estado.vueltas+" · "+(estado.vueltas?
      "VUELTA ACTUAL "+formatearTiempoCronoVozIngenieroP(estado.lapActualMs)+" · ÚLTIMA "+formatearTiempoCronoVozIngenieroP(estado.ultimaVueltaMs):
      "ESPERANDO PRIMERA META");
}
function iniciarORegistrarMetaCronometroVozIngenieroP() {
  var resultado=_cronometroVozIngenieroP.meta(performance.now());
  if(resultado.tipo==="invalido")return;
  if(resultado.tipo==="iniciado") {
    var inicioTs=Date.now();
    _sesionCronoVozIngenieroP={id:inicioTs.toString(36)+"-"+Math.random().toString(36).slice(2,8),
      inicioTs:inicioTs,finTs:null,estado:"EN_CURSO",totalMs:0,vueltas:[]};
  } else if(_sesionCronoVozIngenieroP) {
    _sesionCronoVozIngenieroP.vueltas.push(resultado.lapMs);
    _sesionCronoVozIngenieroP.totalMs=_cronometroVozIngenieroP.estado(performance.now()).totalMs;
  }
  if(_sesionCronoVozIngenieroP) {
    try { guardarTandaCronoVozIngenieroP(_sesionCronoVozIngenieroP); }
    catch(error) {
      _errorTandasCronoVozIngenieroP=error;
      console.error("No se pudo guardar la tanda del cronómetro individual:",error);
    }
  }
  asegurarPanelCronoVozIngenieroP();
  _cronometroVozPanelP.hidden=false;_cronometroVozPararP.hidden=false;
  if(!_cronometroVozTimerP)_cronometroVozTimerP=setInterval(pintarCronometroVozIngenieroP,100);
  pintarCronometroVozIngenieroP();
  var estado=document.getElementById("estadoMicroRadioP");
  if(resultado.tipo==="iniciado") {
    estado.textContent="Cronómetro individual iniciado; di «meta» en cada paso por meta."+
      (_errorTandasCronoVozIngenieroP?" No se pudo guardar la tanda en este dispositivo. Comprueba el almacenamiento local.":"");
  } else {
    estado.textContent="Vuelta "+resultado.vueltas+" registrada: "+formatearTiempoCronoVozIngenieroP(resultado.lapMs)+"."+
      (_errorTandasCronoVozIngenieroP?" No se pudo guardar la tanda en este dispositivo. Comprueba el almacenamiento local.":"");
    if(typeof vozP!=="undefined"&&vozP&&typeof hablarEnCola==="function"&&typeof fmtVoz==="function") {
      hablarEnCola("Vuelta "+resultado.vueltas+", "+fmtVoz(resultado.lapMs),2,{trato:"nunca"});
    }
  }
}
function detenerCronometroVozIngenieroP() {
  var resultado=_cronometroVozIngenieroP.parar(performance.now());
  if(resultado.tipo==="inactivo")return;
  if(_sesionCronoVozIngenieroP) {
    _sesionCronoVozIngenieroP.estado="FINALIZADA";
    _sesionCronoVozIngenieroP.finTs=Date.now();
    _sesionCronoVozIngenieroP.totalMs=resultado.totalMs;
    try { guardarTandaCronoVozIngenieroP(_sesionCronoVozIngenieroP); }
    catch(error) {
      _errorTandasCronoVozIngenieroP=error;
      console.error("No se pudo guardar la tanda del cronómetro individual:",error);
    }
    _sesionCronoVozIngenieroP=null;
  }
  if(_cronometroVozTimerP)clearInterval(_cronometroVozTimerP);
  _cronometroVozTimerP=null;
  asegurarPanelCronoVozIngenieroP();_cronometroVozPanelP.hidden=false;_cronometroVozPararP.hidden=true;
  _cronometroVozTextoP.textContent="CRONO DETENIDO · TOTAL "+formatearTiempoCronoVozIngenieroP(resultado.totalMs)+
    " · VUELTAS "+resultado.vueltas+(resultado.ultimaVueltaMs?" · ÚLTIMA "+formatearTiempoCronoVozIngenieroP(resultado.ultimaVueltaMs):"");
  document.getElementById("estadoMicroRadioP").textContent="Cronómetro individual detenido."+
    (_errorTandasCronoVozIngenieroP?" No se pudo guardar la tanda en este dispositivo. Comprueba el almacenamiento local.":"");
}
var _radioMicroP = mxRadio.crearMicrofono({
  cierreRapido:true,
  reinicioPersistente:true,
  maxAlternatives:5,
  consultaDirecta:function(texto,transcripciones){
    if(typeof mxIngeniero.preguntaCaidaPendiente==="function"&&mxIngeniero.preguntaCaidaPendiente()) {
      return Promise.resolve(_radioMicroP.taller(true)).then(function(){
        return mxIngeniero.responderCaidaPendiente(texto,vozP);
      }).finally(function(){return _radioMicroP.taller(false);});
    }
    var candidatas=transcripciones && transcripciones.length ? transcripciones : [texto];
    var estadoCronometro=_cronometroVozIngenieroP.estado(performance.now());
    var comandoSinWake=estadoCronometro.activo?interpretarComandoCronoVozIngenieroP(candidatas[0]):"";
    if(comandoSinWake==="meta") {
      iniciarORegistrarMetaCronometroVozIngenieroP();
      return Promise.resolve();
    }
    if(comandoSinWake==="parar") {
      detenerCronometroVozIngenieroP();
      return Promise.resolve();
    }
    var resultado=resolverConsultaWakeIngenieroP(candidatas);
    document.getElementById("estadoMicroRadioP").textContent=diagnosticoVozIngenieroP(candidatas,resultado);
    if(resultado.tipo==="activado") {
      return Promise.resolve();
    }
    if(resultado.tipo!=="consulta")return Promise.resolve();
    var comandoCronometro=interpretarComandoCronoVozIngenieroP(resultado.texto);
    if(comandoCronometro==="meta") {
      iniciarORegistrarMetaCronometroVozIngenieroP();
      return Promise.resolve();
    }
    if(comandoCronometro==="parar") {
      detenerCronometroVozIngenieroP();
      return Promise.resolve();
    }
    return Promise.resolve(_radioMicroP.taller(true)).then(function(){
      return mxIngeniero.procesarRadio(resultado.texto,vozP);
    }).finally(function(){return _radioMicroP.taller(false);});
  },
  estado:function(texto, activo) {
    document.getElementById("estadoMicroRadioP").textContent = texto;
  },
  estadoEscucha:pintarBotonesMicroP
});
pintarBotonesMicroP(false,false);
window.mxRadioPausarVoz = function(pausa,inmediato){ return _radioMicroP.voz(pausa,inmediato); };
window.mxRadioTallerCambio = function(pausa){ return _radioMicroP.taller(pausa); };
window.mxRadioMicroActivo = function(){ return _radioMicroP.escuchando(); };
function propulsionNitroRadioP() {
  var moto=mxGar._s.motos[mxGar._s.idx]||{}, disc=String(moto.disc||"").toUpperCase();
  if(disc!=="TT_1_8" && disc!=="GT_1_8")return false;
  var selector=document.getElementById("setup_propulsion");
  return (selector && selector.value || moto.setup && moto.setup.ficha && moto.setup.ficha.propulsion)==="NITRO";
}
window.mxRadioActualizarPropulsion=function(){
  if(propulsionNitroRadioP())_radioMicroP.apagar("Nitro: Wake Word desactivada para evitar activaciones por el escape. Pulsa el botón del Ingeniero para hablar manualmente, también en pista.");
};
if (_mxSpeechActive) _radioMicroP.voz(true);
window.mxRadioActualizarPropulsion();
window.addEventListener("pagehide", function(){ _radioFeedP.cerrar(); });

function toggleMicroRadioP() {
  if(propulsionNitroRadioP()){
    _radioMicroP.apagar("Nitro: Wake Word desactivada. Pulsa el botón del Ingeniero para hablar manualmente, también en pista.");
    return;
  }
  mxIngeniero.cancelarCharla(); desbloquearAudioP(false); _radioMicroP.alternar();
}
function radioContextoP() {
  if (_soloIndividual) return { solo:true, id:_soloIndividual.sessionId, piloto:_soloIndividual, sala:{} };
  var amistosa = usarSalaAmistosa(), sala = amistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var salaId = amistosa ? amistosaId : "oficial", monitor = !amistosa && sala.monitor;
  var pilotos = amistosa ? (amistosaCache.pilotos || {}) : (rootCache.pilotos || {});
  return { solo:false, sala:sala, salaId:salaId, id:mxRadio.sesion(sala,salaId), pilotos:pilotos,
    piloto:monitor ? (monitor.participantes || {})[uid] : pilotos[uid] };
}
function radioActualizarP(sala, amistosa) {
  if(typeof modoDemo!=="undefined" && modoDemo)return;
  var sesion=mxRadio.sesion(sala,amistosa ? amistosaId : "oficial");
  if(_radioSesionP!==sesion){
    _radioSesionP=sesion;
    if(_radioAvisoTimerP)clearTimeout(_radioAvisoTimerP);
    document.getElementById("avisoRadioP").style.display="none";
  }
  _radioFeedP.conectar(sesion);
}
function radioResponderP(texto, prioridad, textoVoz, trato, valido, esperarMicro) {
  if(typeof modoRally!=="undefined" && modoRally) {
    function adaptar(t){return mxTextoIncidenteRally(t).replace(/la moto/gi,"el coche");}
    texto=adaptar(texto); if(textoVoz)textoVoz=adaptar(textoVoz);
  }
  document.getElementById("estadoMicroRadioP").textContent = texto;
  if(typeof mostrarUltimaRespuestaIngenieroP==="function")mostrarUltimaRespuestaIngenieroP(texto);
  if (vozP && prioridad===1) hablarEnCola(textoVoz||texto,1,{trato:trato,inmediato:true,vozIngeniero:true,esperarMicro:!!esperarMicro});
  else if (vozP && vozConsultaIngenieroSegura()) hablarEnCola(textoVoz||texto,3,{inmediato:true,esperarMicro:!!esperarMicro,valido:function(){return vozConsultaIngenieroSegura() && (!valido || valido());},trato:trato});
}
function escucharComandosIngenieroP(categoria) {
  var guias = {
    general:"Puedes decir caída, paso, vuelta o batería sin nombrarme. Paso y vuelta registran un paso manual cuando la sesión lo permite. También puedes describir qué hace la moto para revisar el setup.",
    pista:"En pista puedes decir caída, paso, vuelta o batería sin nombrarme. Paso y vuelta registran un paso manual cuando la sesión lo permite.",
    setup:"Para revisar el setup dime, por ejemplo, rebota de atrás, se va de delante, hace tope o no gira en curva lenta. También puedes preguntar por neumáticos o reglajes."
  };
  var texto=guias[categoria] || guias.general;
  if(typeof modoRally!=="undefined" && modoRally) {
    var guiasRally={
      general:"Puedes decir salida de pista o vuelco, monto batería uno o dos, cómo voy de ritmo o de batería. También puedes contarme si el coche subvira, sobrevira, rebota en los saltos o pierde tracción.",
      pista:"Di salida de pista o vuelco para anotar el incidente, o pregunta por ritmo y batería.",
      setup:"Para revisar el coche dime si subvira, sobrevira, rebota en los saltos o pierde tracción. Comprueba los reglajes en boxes."
    };
    texto=guiasRally[categoria] || guiasRally.general;
  }
  desbloquearAudioP(false);
  radioResponderP(texto,3,undefined,"nunca");
  if (document.getElementById("ingenieroModal").style.display === "flex") document.getElementById("ingenieroRespuesta").textContent=texto;
  if (!vozP) document.getElementById("estadoMicroRadioP").textContent=texto+" Activa la voz para escucharla.";
  else if (!vozConsultaIngenieroSegura()) document.getElementById("estadoMicroRadioP").textContent=texto+" Voz omitida por seguridad en pista.";
  else if (!("speechSynthesis" in window)) document.getElementById("estadoMicroRadioP").textContent=texto+" La voz no está disponible en este navegador.";
}
function radioObjetivoTextoP(texto, lap) {
  if (!_radioObjetivoP || _radioObjetivoP.sesion !== radioContextoP().id || !(Number(lap) > 0)) return texto;
  var delta = Math.round(Number(lap) - _radioObjetivoP.ms);
  return texto + (delta === 0 ? ", objetivo exacto" : ", " + fmtVoz(Math.abs(delta)) + " " + (delta < 0 ? "por debajo" : "por encima") + " de objetivo");
}
function radioClasificacionP(ctx) {
  if (ctx.solo) return {lista:[], indice:-1};
  var garaje=ctx.solo?{}:(typeof usarSalaAmistosa==="function" && usarSalaAmistosa()?(amistosaCache.garaje||{}):(rootCache.garaje||{}));
  var todos=ordenarPilotos(ctx.pilotos,ctx.sala), propio=todos.find(function(p){return p.id===uid;});
  var categoria=mxCategoriaParticipante(propio || (mxGar._s.motos[mxGar._s.idx]||{}),garaje[uid]);
  var lista=todos.filter(function(p){return mxCategoriaParticipante(p,garaje[p.id])===categoria;}), indice = lista.findIndex(function(p){ return p.id === uid; });
  return {lista:lista,indice:indice};
}
function radioDiferenciaP(a,b) {
  if (!a || !b || Number(a.vueltas) !== Number(b.vueltas)) return null;
  var ta=Number(a.tsClasificacion || a.tsUltimoPaso), tb=Number(b.tsClasificacion || b.tsUltimoPaso);
  return ta && tb ? Math.abs(ta-tb) : null;
}
function radioResumenP(ctx, ambos) {
  var c=radioClasificacionP(ctx), i=c.indice, yo=c.lista[i];
  if (!yo) return "No tengo una clasificación disponible.";
  var delante=radioDiferenciaP(yo,c.lista[i-1]), detras=radioDiferenciaP(yo,c.lista[i+1]);
  var t="Vas en posición " + (i+1) + (yo.mejorMs ? ", mejor vuelta " + fmtVoz(yo.mejorMs) : ", sin mejor vuelta registrada");
  if (ambos) return t + ". En el último paso por meta, delante " + (delante!==null ? (fmtVoz(delante)||"cero segundos") : "sin dato") + ", detrás " + (detras!==null ? (fmtVoz(detras)||"cero segundos") : "sin dato") + ".";
  return t + (delante!==null ? ", en el último paso por meta estabas a " + (fmtVoz(delante)||"cero segundos") + " del piloto de delante." : ", diferencia con el de delante no disponible.");
}
function radioSuspenderConsejoP(id,paso) {
  var ctx=radioContextoP();
  if (!ctx.solo && ctx.id===id && mxRadio.enBoxes(_radioDatosP,uid,paso,ctx.salaId)) return true;
  if (_radioAtaqueP && _radioAtaqueP.sesion===id && _radioAtaqueP.restantes>0) { _radioAtaqueP.restantes--; return true; }
  if (_radioGestionP && _radioGestionP.sesion===id) {
    var c=radioClasificacionP(ctx), diferencia=radioDiferenciaP(c.lista[c.indice],c.lista[c.indice+1]);
    if (diferencia!==null && _radioGestionP.anterior!==null && diferencia<_radioGestionP.anterior)
      radioResponderP("En el último paso por meta tenías " + (fmtVoz(diferencia)||"cero segundos") + " de ventaja; el perseguidor recorta, mantén un ritmo seguro.");
    if (diferencia!==null) _radioGestionP.anterior=diferencia;
    return true;
  }
  return false;
}
function radioEnviarEventoP(c,ctx) {
  if(String(uid).length>80||ctx.id.length>120)throw new Error("El identificador del piloto o de la sesión es demasiado largo para la radio.");
  var p=ctx.piloto || {}, actual=tandaActualParaCompartir(), ev={tipo:c.tipo,texto:String(c.texto || "entro en boxes").slice(0,160),uid:String(uid),
    nombre:String(miNom).slice(0,40),dorsal:String(p.dorsal || "1").slice(0,20),ts:ahoraSrv(),sesion:ctx.id,
    sala:ctx.salaId,vuelta:actual&&actual.vueltaActiva?Math.min(100000,Math.max(0,Number(p.vueltas)||0)+1):0};
  return fetch(FB_ROOT+"/radio/"+encodeURIComponent(circId)+"/eventos.json",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(ev)
  }).then(function(r) {
    if(!r.ok)throw new Error("Firebase HTTP "+r.status+". Comprueba las reglas y el control de radio.");
    if(!c.bateria)radioResponderP(c.tipo==="revision"?"Incidencia anotada para revisión de Dirección.":c.tipo==="boxes"?"Marcado en boxes.":"Mensaje enviado.");
    if(c.tipo==="boxes" && typeof cerrarTandaIngeniero==="function") {
      var tanda=tandaActualParaCompartir();
      if(tanda)cerrarTandaIngeniero(tanda.id,tanda.vueltas,"boxes:"+ev.vuelta,undefined,c.sinGemini===true);
    }
  });
}
function consejoCaidasP(cantidad) {
  var n=Math.max(1,Number(cantidad)||1);
  if(typeof modoRally!=="undefined" && modoRally)return " Revisa el coche y los neumáticos cuando sea seguro.";
  var tanda=typeof tandaActualParaCompartir==="function"?tandaActualParaCompartir():null;
  var ble=tanda && mxTelemetriaBLE.resumenIncidentes(tanda.id);
  if(ble)return " Tiempo observado por BLE: "+ble.tiempoObservadoSeg.toFixed(1)+" segundos"+(ble.incompletos?", con mediciones incompletas":"")+". Las caídas manuales sin medición no tienen tiempo conocido.";
  return " Pérdida orientativa: "+(n*6)+" segundos, estimando 6 por caída; no se ha medido. Medio segundo de margen durante "+(n*12)+" vueltas equivale a ese tiempo."+
    (n>=2?" Dosifica el gas y revisa giroscopio y precarga en boxes.":"");
}
function confirmarIncidenteRadioP(ctx, incidente) {
  var mensaje="Anotado "+(incidente==="caida"?"caída":"tráfico")+" en esta vuelta.";
  if(typeof modoRally!=="undefined" && modoRally && modoDemo)mensaje="Incidente de ejemplo anotado en la última vuelta de la demostración.";
  if(incidente==="caida") {
    _radioCaidasP[ctx.id]=ctx.solo?Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length:(_radioCaidasP[ctx.id]||0)+1;
    if(typeof tonoEscuderiaP==="function")
      mensaje+=tonoEscuderiaP(" Revisa la moto cuando sea seguro."," Cuando sea seguro, revisa la moto: el box tiene herramientas, no una bola de cristal.");
    if(typeof consejoCaidasP==="function")mensaje+=consejoCaidasP(_radioCaidasP[ctx.id]);
  }
  radioResponderP(mensaje);
}
function pedirConfirmacionSalidaLipoVozP() {
  if(typeof esNitroP==="function" && esNitroP()){radioResponderP(iniciarSalidaIndividual(),1);return;}
  actualizarLipoP();
  if(_lipoP.ms<1000){radioResponderP(iniciarSalidaIndividual(),1);return;}
  _salidaVozLipoPendienteP=true;
  if(_salidaVozLipoTimerP)clearTimeout(_salidaVozLipoTimerP);
  _salidaVozLipoTimerP=setTimeout(function(){
    if(!_salidaVozLipoPendienteP)return;
    _salidaVozLipoPendienteP=false;_salidaVozLipoTimerP=null;
    radioResponderP("No recibí confirmación. No se ha iniciado la salida.",1);
  },30000);
  radioResponderP("La batería tiene "+formatearMinutosSegundos(_lipoP.ms).replace(/\.\d{3}$/,"")+" de uso. Di sí confirmo para ponerla a cero y salir, o no gracias para seguir con esta batería.",1);
}
function resolverConfirmacionSalidaLipoVozP(reiniciar) {
  if(!_salidaVozLipoPendienteP){radioResponderP("No hay una confirmación de batería pendiente.");return;}
  _salidaVozLipoPendienteP=false;
  if(_salidaVozLipoTimerP)clearTimeout(_salidaVozLipoTimerP);
  _salidaVozLipoTimerP=null;
  if(reiniciar&&!reiniciarLipoP(true)){radioResponderP("No pude reiniciar la batería; no se ha iniciado la salida.",1);return;}
  var inicio=iniciarSalidaIndividual();
  radioResponderP((reiniciar?"Batería reiniciada. ":"Entendido, seguimos con esta batería. ")+inicio,1);
}
window.mxSolicitarSalidaVozLiPoP=pedirConfirmacionSalidaLipoVozP;
window.mxConfirmarSalidaVozLiPoP=resolverConfirmacionSalidaLipoVozP;
function distanciaRadioP(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  var fila = Array.from({length:b.length + 1}, function(_, i){ return i; });
  for (var i = 1; i <= a.length; i++) {
    var previa = fila[0]; fila[0] = i;
    for (var j = 1; j <= b.length; j++) {
      var actual = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previa + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      previa = actual;
    }
  }
  return fila[b.length];
}
function resolverObjetivoCaidaP(ctx, texto) {
  var objetivo = mxRadio.normalizar(texto).replace(/^#/, "").trim(), candidatos = [];
  var pilotos = ordenarPilotos(ctx.pilotos || {}, ctx.sala || {}).filter(function(p){ return p.activo && !p.eliminado; });
  pilotos.forEach(function(p) {
    var alias = [p.nombre, p.apodo, p.alias, p.sobrenombre, p.nombreCorto, p.dorsal, p.numero].filter(Boolean).map(function(v){ return mxRadio.normalizar(v).replace(/^#/, "").trim(); });
    var exacto = alias.some(function(a){ return a === objetivo || (a.length > 2 && objetivo.indexOf(a) >= 0); });
    if (!exacto) {
      var tokens = objetivo.split(/\s+/);
      exacto = alias.some(function(a){ return a.length > 1 && (Math.abs(objetivo.length-a.length)<=1 && distanciaRadioP(objetivo,a)<=1 ||
        tokens.some(function(t){return Math.abs(t.length-a.length)<=1 && distanciaRadioP(t,a)<=1;})); });
    }
    if (exacto) candidatos.push(p);
  });
  if (candidatos.length !== 1) {
    if (candidatos.length > 1) throw new Error("Hay varios pilotos que coinciden; di su nombre o dorsal completo.");
    throw new Error("No encuentro un piloto activo con ese nombre o dorsal.");
  }
  return candidatos[0];
}
function radioReportarCaidaP(ctx, objetivo) {
  if (ctx.solo || !ctx.sala || !ctx.pilotos) throw new Error("Este comando solo funciona en una manga compartida.");
  var afectado = resolverObjetivoCaidaP(ctx, objetivo), promesa, monitor = ctx.sala.monitor;
  if (ctx.salaId === "oficial" && monitor && monitor.estado === "ACTIVO") {
    if(ahoraSrv()<Number(monitor.inicio)||mxMonitor.limite(monitor)&&ahoraSrv()>=mxMonitor.limite(monitor))throw new Error("La manga todavía no ha comenzado o ya terminó.");
    promesa = mxMonitor.marcarCaida(FB, monitor.id, afectado.id, ahoraSrv());
  } else {
    if(ctx.sala.estado!=="EN_CURSO")throw new Error("No hay una manga compartida en curso.");
    var base = ctx.salaId === "oficial" ? FB : rutaSalaAmistosa();
    promesa = mxMonitor.marcarCaidaPiloto(base, afectado.id, ctx.sala.modoJuego || "NORMAL", ahoraSrv());
  }
  return promesa.then(function(res) {
    if (!res || !res.cambiado) {
      radioResponderP("La caída ya se registró hace unos segundos o el piloto ya no está activo.", 1);
      return;
    }
    var datos = res.resultado || {}, mensaje = "Caída anotada para " + afectado.nombre;
    if (datos.vidas !== null && datos.vidas !== undefined) mensaje += ", le quedan " + datos.vidas + " vidas";
    if (datos.eliminado) mensaje += ". " + afectado.nombre + " queda eliminado de la manga";
    radioResponderP(mensaje + "."+(typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Precaución y revisión en boxes."," Precaución, que en boxes tenemos herramientas listas."):""), 1);
  });
}
function radioBanderaPropiaP(clave) {
  if(!Object.prototype.hasOwnProperty.call(_radioBanderasPropiasP,clave))return false;
  delete _radioBanderasPropiasP[clave];
  return true;
}
function radioMarcarIncidenteP(ctx, incidente) {
  if(typeof modoRally!=="undefined" && modoRally && modoDemo) {
    var vuelta=mxDemo.ultimaTanda.vueltas.length-1, dato=mxDemo.ultimaTanda.vueltas[vuelta];
    if(vuelta<0)throw new Error("No hay una vuelta de ejemplo disponible.");
    if(dato && typeof dato==="object" && dato.incidente)throw new Error("El incidente de ejemplo ya está anotado.");
    mxDemo.ultimaTanda.vueltas[vuelta]={ms:Number(dato && typeof dato==="object"?dato.ms:dato),incidente:incidente};
    var lista=document.getElementById("vueltasDemoP"), ultima=lista && lista.lastElementChild;
    if(ultima)ultima.textContent+=" · "+(incidente==="caida"?"salida de pista / vuelco de ejemplo":"tráfico de ejemplo");
    return Promise.resolve(null);
  }
  if(incidente==="caida" && !Object.prototype.hasOwnProperty.call(_radioCaidasP,ctx.id))
    _radioCaidasP[ctx.id]=Object.values(ctx.piloto && ctx.piloto.incidentesRadio || {}).filter(function(v){return v==="caida";}).length;
  var promesa;
  if(ctx.solo){
    if(ctx.piloto.fase!=="en_curso"||ctx.piloto.pausado||!ctx.piloto.ultimoPaso||ctx.piloto.vueltaInvalidada||
      (ctx.piloto.maxLapMs&&performance.now()-ctx.piloto.ultimoPaso>ctx.piloto.maxLapMs))throw new Error("No hay una vuelta válida en curso.");
    var marcas=ctx.piloto.incidentesRadio||(ctx.piloto.incidentesRadio={}), clave=String(ctx.piloto.vueltas), anterior=marcas[clave];
    if(incidente==="caida" && typeof registrarCaidasMantenimientoP==="function")
      registrarCaidasMantenimientoP(ctx.id,Object.keys(marcas).filter(function(k){return marcas[k]==="caida";}).length);
    marcas[clave]=incidente;
    if(!guardarResultadoIndividual(ctx.piloto)){if(anterior)marcas[clave]=anterior;else delete marcas[clave];throw new Error("No se pudo guardar el incidente.");}
    if(incidente==="caida" && typeof registrarCaidasMantenimientoP==="function")
      registrarCaidasMantenimientoP(ctx.id,Object.keys(marcas).filter(function(k){return marcas[k]==="caida";}).length);
    promesa=Promise.resolve();
  }else{
    var p=ctx.piloto,m=ctx.sala.monitor, paso=Number(p&&p.tsUltimoPaso)||0, actual=tandaActualParaCompartir();
    if(!p||!actual||!actual.vueltaActiva)throw new Error("No hay una vuelta válida en curso.");
    if(ctx.salaId==="oficial"&&m&&m.estado==="ACTIVO"){
      paso=paso||(m.esperarPrimerPaso?0:Number(m.inicioCrono||m.inicio));
      if(!paso)throw new Error("Espera al primer paso por meta.");
      promesa=mxMonitor.marcarIncidente(FB,m.id,uid,paso,incidente);
    }else if(ctx.salaId!=="oficial"&&ctx.sala.estado==="EN_CURSO"){
      if(!paso)throw new Error("Espera al primer paso por meta.");
      promesa=mxMonitor.marcarIncidenteAmistoso(rutaSalaAmistosa(),uid,paso,incidente);
    }else throw new Error("No se puede asociar el incidente de forma segura a esta sesión.");
  }
  return promesa.then(function() {
    if (incidente !== "caida" || ctx.solo) return null;
    var modo = ctx.sala.modoJuego || "NORMAL", monitor = ctx.sala.monitor;
    if (ctx.salaId === "oficial" && monitor && monitor.estado === "ACTIVO")
      return typeof mxMonitor.marcarCaida === "function" ? mxMonitor.marcarCaida(FB, monitor.id, uid, ahoraSrv()) : null;
    return typeof mxMonitor.marcarCaidaPiloto === "function" ?
      mxMonitor.marcarCaidaPiloto(ctx.salaId === "oficial" ? FB : rutaSalaAmistosa(), uid, modo, ahoraSrv()) : null;
  });
}
function registrarCaidaManualP() {
  var ctx = radioContextoP();
  try {
    radioMarcarIncidenteP(ctx, "caida").then(function(resultado) {
      if (resultado && !resultado.cambiado) {
        radioResponderP("La caída ya se registró hace unos segundos.",1);
        return;
      }
      var datos=resultado&&resultado.resultado||{}, texto=typeof modoRally!=="undefined" && modoRally && modoDemo?"Salida de pista / vuelco de ejemplo anotado en la última vuelta":"Caída anotada";
      if(datos.vidas!==null&&datos.vidas!==undefined)texto+=", te quedan "+datos.vidas+" vidas";
      if(datos.eliminado)texto+=". Has quedado eliminado";
      var cantidad=ctx.solo?Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length:Number(datos.caidas)||(_radioCaidasP[ctx.id]||0)+1;
      _radioCaidasP[ctx.id]=cantidad;
      radioResponderP(texto+"."+ (typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Revisa la moto cuando sea seguro."," Cuando sea seguro, revisa la moto: el box tiene herramientas, no una bola de cristal."):"")+
        (typeof consejoCaidasP==="function"?consejoCaidasP(cantidad):""),1);
    }).catch(function(err){ radioResponderP("No se pudo anotar la caída: "+err.message,1); });
  } catch(err) { radioResponderP("No se pudo anotar la caída: "+err.message,1); }
}
function radioEnviarBanderaP(c,ctx, silenciarPropia) {
  var base=ctx.salaId==="oficial"?FB:rutaSalaAmistosa();
  var parche={bandera:c.tipo==="amarilla"?"AMARILLA":"VERDE",banderaTs:ahoraSrv(),
    zonaBandera:c.tipo==="amarilla"?c.zona:null,
    reportadoPor:c.tipo==="amarilla"?"#"+String(ctx.piloto.dorsal||"1")+" "+miNom:null};
  var clave=ctx.salaId+":"+parche.bandera+":"+parche.banderaTs;
  if(silenciarPropia){
    _radioBanderasPropiasP[clave]=true;
    setTimeout(function(){delete _radioBanderasPropiasP[clave];},15000);
  }
  return fetch(base+"/sala.json",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(parche)})
    .then(function(r){if(!r.ok)throw new Error("No se pudo cambiar la bandera: HTTP "+r.status);})
    .catch(function(err){if(silenciarPropia)delete _radioBanderasPropiasP[clave];throw err;});
}
function radioCaidaDirectorP(c,ctx) {
  var incidente=Promise.resolve().then(function(){return radioMarcarIncidenteP(ctx,"caida");})
    .then(function(resultado){
      if(resultado && !resultado.cambiado)throw new Error("La caída ya estaba registrada.");
      _radioCaidasP[ctx.id]=ctx.solo?Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length:
        Number(resultado&&resultado.resultado&&resultado.resultado.caidas)||(_radioCaidasP[ctx.id]||0)+1;
    });
  if(ctx.solo)return incidente.then(function(){radioResponderP("Anotado caída en esta vuelta, "+getTratoPiloto()+"."+(typeof consejoCaidasP==="function"?consejoCaidasP(_radioCaidasP[ctx.id]):""));});
  var bandera=Promise.resolve().then(function(){
    if(!ctx.piloto)throw new Error("No hay una sala compartida disponible.");
    if(!rootCache.radioControl||rootCache.radioControl.permitir!==true)throw new Error("La radio compartida está bloqueada o no está configurada por Dirección.");
    return radioEnviarBanderaP(c,ctx,true);
  });
  function resultado(promesa, operacion) {
    return promesa.then(function(){return null;},function(err){console.error(operacion+":",err);return err;});
  }
  return Promise.all([resultado(bandera,"Bandera amarilla"),resultado(incidente,"Registro de caída")]).then(function(errores){
    var trato=getTratoPiloto(), mensaje;
    if(!errores[0]&&!errores[1]) mensaje=trato+", bandera amarilla lanzada en "+c.zona+" y caída anotada en tu vuelta.";
    else if(!errores[0]) mensaje=trato+", bandera amarilla lanzada en "+c.zona+", pero no se pudo anotar la caída: "+errores[1].message;
    else if(!errores[1]) mensaje=trato+", caída anotada en tu vuelta, pero no se pudo lanzar la bandera amarilla: "+errores[0].message;
    else mensaje=trato+", no se pudo lanzar la bandera amarilla: "+errores[0].message+" Tampoco se pudo anotar la caída: "+errores[1].message;
    if(!errores[1] && typeof consejoCaidasP==="function")mensaje+=consejoCaidasP(_radioCaidasP[ctx.id]);
    radioResponderP(mensaje,1);
  });
}
function radioComandoP(c) {
  mxIngeniero.cancelarCharla();
  if(c.tipo==="atajo") return mxAtajosP.ejecutar(c.accion);
  if(c.tipo==="guia_comandos") { escucharComandosIngenieroP(c.categoria); return; }
  var ctx=radioContextoP();
  if(c.tipo==="guardar_nota_voz") { radioResponderP(guardarNotaVozP(c.texto),1); return; }
  if(c.tipo==="leer_notas") { radioResponderP(leerNotasVozP(),undefined,undefined,"siempre",lecturaNotasPermitidaP()?lecturaNotasPermitidaP:null); return; }
  if(c.tipo==="prueba_radio") { radioResponderP("Te recibo alto y claro. Micrófono y audio operativos.",1); return; }
  if(typeof esNitroP==="function" && esNitroP() && (c.tipo==="bateria" || c.tipo==="reiniciar_bateria" || c.tipo==="cambiar_pack" || (c.tipo==="boxes" && c.bateria))){
    radioResponderP("El vehículo es Nitro. Usa el botón de repostaje para registrar combustible.",1);return;
  }
  if(c.tipo==="salida_solo") { pedirConfirmacionSalidaLipoVozP(); return; }
  if(c.tipo==="reiniciar_bateria") { if(typeof confirmarReinicioLipoP==="function")confirmarReinicioLipoP();else reiniciarLipoP(); return; }
  if(c.tipo==="cambiar_pack") {
    if(typeof cambiarBateriaP!=="function"){radioResponderP("El parque de baterías no está disponible.",1);return;}
    cambiarBateriaP(c.id);radioResponderP(document.getElementById("estadoLipoP").textContent,1);return;
  }
  if(c.tipo==="confirmacion_lipo") { resolverConfirmacionSalidaLipoVozP(c.reiniciar); return; }
  if(c.tipo==="boxes" && c.bateria) {
    if(!(typeof confirmarReinicioLipoP==="function"?confirmarReinicioLipoP():reiniciarLipoP())) return;
    marcarBoxesLipoP(ctx);
    if(ctx.solo || !ctx.piloto) return;
    if(!rootCache.radioControl || rootCache.radioControl.permitir!==true) {
      document.getElementById("estadoMicroRadioP").textContent="Batería reiniciada; no se notificó a la sala porque la radio está bloqueada.";
      return;
    }
    return radioEnviarEventoP(c,ctx);
  }
  if(c.tipo==="boxes") {
    marcarBoxesLipoP(ctx);
    if(ctx.solo || !ctx.piloto) { radioResponderP(typeof esNitroP==="function" && esNitroP()?"Marcado en boxes.":"En boxes, contador de batería pausado."); return; }
    if(!rootCache.radioControl || rootCache.radioControl.permitir!==true) {
      radioResponderP(typeof esNitroP==="function" && esNitroP()?"Marcado en boxes; la radio de sala está bloqueada.":"Contador de batería pausado; no se notificó a la sala porque la radio está bloqueada.");
      return;
    }
  }
  if(c.tipo==="finalizar_tanda"){return finalizarTandaPiloto();}
  if(c.tipo==="lider"){
    var clas=radioClasificacionP(ctx), yo=clas.lista[clas.indice], primero=clas.lista[0];
    var gap=radioDiferenciaP(yo,primero);
    radioResponderP(!yo?"No tengo clasificación disponible.":clas.indice===0?"Vas primero.":gap===null?"No hay diferencia en segundos disponible; los pilotos no están en la misma vuelta o faltan pasos.":"En el último paso por meta estabas a "+(fmtVoz(gap)||"cero segundos")+" del líder.",undefined,undefined,"siempre");return;
  }
  if(c.tipo==="ritmo"){
    var tanda=tandaActualParaCompartir(), valores=tanda&&tanda.vueltas||[];
    var laps=valores.map(function(v){return v&&typeof v==="object"?(v.manual||v.invalidada?NaN:Number(v.ms)):Number(v);}).filter(function(v){return Number.isFinite(v)&&v>0;});
    if(!laps.length){radioResponderP("No hay vueltas válidas registradas.",undefined,undefined,"siempre");return;}
    var mejor=Math.min.apply(null,laps), disc=String((mxGar._s.motos[mxGar._s.idx]||{}).disc||"MX").toUpperCase(), umbral=disc==="SM"?500:1000;
    var optimas=laps.filter(function(v){return v-mejor<=umbral;}).length;
    radioResponderP("Tu mejor vuelta es "+fmtVoz(mejor)+". El "+Math.round(optimas*100/laps.length)+" por ciento de tus vueltas está en ritmo óptimo.",undefined,undefined,"siempre");return;
  }
  if(c.tipo==="sintoma"){
    var discSintoma=String((mxGar._s.motos[mxGar._s.idx]||{}).disc||"MX").toUpperCase();
    if(discSintoma!=="MX" && discSintoma!=="SM")return mxIngeniero.procesarRadio(c.texto,vozP);
    if(!mxIngeniero.esConsultaMecanica(c.texto))return mxIngeniero.procesarRadio(c.texto,vozP);
    try { radioResponderP(mxIngeniero.diagnosticarSetupPorSintoma(c.texto),undefined,undefined,"siempre"); }
    catch(err){radioResponderP(err.message,1);}
    return;
  }
  if(c.tipo==="resumen"||c.tipo==="gaps"){radioResponderP(radioResumenP(ctx,c.tipo==="gaps"),undefined,undefined,"siempre");return;}
  if(c.tipo==="azul"){radioResponderP("No puedo determinar la posición real de las motos. Bandera azul automática no disponible.");return;}
  if(c.tipo==="bateria"){
    var m=ctx.sala.monitor, inicio=m?mxMonitor.inicioCrono(m):Number(ctx.sala.inicioCrono||ctx.sala.tsInicio), duracion=Number(m?m.duracionMin:ctx.sala.duracionMin);
    actualizarLipoP();
    var bateria="Tiempo registrado de batería: "+(fmtVoz(_lipoP.ms)||"cero minutos y cero segundos")+"; "+_lipoP.vueltas+" vueltas. Hasta el aviso orientativo de 12 minutos quedan "+(fmtVoz(Math.max(0,720000-_lipoP.ms))||"cero segundos")+". No mide la carga."+(typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Box preparado para revisarla."," El cargador espera en boxes, sin adivinar la carga."):"");
    radioResponderP((inicio&&duracion?"Quedan "+Math.ceil(Math.max(0,inicio+duracion*60000-ahoraSrv())/60000)+" minutos de manga. ":"")+bateria,undefined,undefined,"siempre");return;
  }
  if(c.tipo==="objetivo"){_radioObjetivoP={sesion:ctx.id,ms:c.ms};radioResponderP("Objetivo fijado en "+formatearMinutosSegundos(c.ms)+".",3,"Objetivo fijado en "+fmtVoz(c.ms)+".");return;}
  if(c.tipo==="ataque"){_radioAtaqueP={sesion:ctx.id,restantes:2};_radioGestionP=null;radioResponderP("Modo ataque activado durante dos vueltas.");return;}
  if(c.tipo==="gestionar"){_radioGestionP={sesion:ctx.id,anterior:null};_radioAtaqueP=null;radioResponderP("Modo gestión activado; mantén un ritmo seguro.");return;}
  if(c.tipo==="invalido"){radioResponderP(c.texto);return;}
  if(c.tipo==="consulta"){
    var accionIngeniero=mxIngeniero.analizar(c.texto).tipo;
    window.mxRespuestaDirectaRadioP=["campos","aplicar","mantenimiento","reiniciar_bateria"].indexOf(accionIngeniero)<0;
    try { mxIngeniero.procesarRadio(c.texto,vozP); }
    finally { window.mxRespuestaDirectaRadioP=false; }
    document.getElementById("estadoMicroRadioP").textContent=document.getElementById("ingenieroRespuesta").textContent;
    return;
  }
  if(c.tipo==="nota"){
    try { localStorage.setItem("mxp_nota_radio_"+uid,c.texto); document.getElementById("notaRadioP").textContent="Nota de boxes: "+c.texto; radioResponderP("Anotada falta de agarre para boxes."); }
    catch(e){throw new Error("No se pudo guardar la nota de boxes: "+e.message);}
    return;
  }
  if(c.tipo==="amarilla")return radioCaidaDirectorP(c,ctx);
  if(c.tipo==="incidente"){
    return radioMarcarIncidenteP(ctx,c.incidente).then(function(resultado){
      if(c.incidente==="caida"&&resultado&&resultado.resultado){
        if(!resultado.cambiado){radioResponderP("La caída ya se registró hace unos segundos.",1);return;}
        _radioCaidasP[ctx.id]=(_radioCaidasP[ctx.id]||0)+1;
        var caida=resultado.resultado, aviso="Caída anotada";
        if(caida.vidas!==null&&caida.vidas!==undefined)aviso+=", te quedan "+caida.vidas+" vidas";
        if(caida.eliminado)aviso+=". Has quedado eliminado";
        radioResponderP(aviso+"."+(typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Revisa la moto cuando sea seguro."," Cuando sea seguro, revisa la moto: el box tiene herramientas, no una bola de cristal."):"")+
          (typeof consejoCaidasP==="function"?consejoCaidasP(caida.caidas||_radioCaidasP[ctx.id]):""),1);
      }else confirmarIncidenteRadioP(ctx,c.incidente);
    });
  }
  if(c.tipo==="reporte_caida") {
    try { return radioReportarCaidaP(ctx,c.objetivo); }
    catch (err) { radioResponderP(err.message,1); return; }
  }
  if(c.tipo==="desconocido"){radioResponderP("No he entendido el comando. Repítelo, por favor.",3,undefined,"nunca",undefined,true);return;}
  if(ctx.solo||!ctx.piloto){radioResponderP("No hay una sala compartida disponible.");return;}
  if(!rootCache.radioControl||rootCache.radioControl.permitir!==true){radioResponderP("La radio compartida está bloqueada o no está configurada por Dirección.");return;}
  if(c.tipo==="pique"&&ctx.salaId==="oficial"){radioResponderP("El pique solo está disponible en salas amistosas.");return;}
  return c.tipo==="amarilla"||c.tipo==="verde"?radioEnviarBanderaP(c,ctx):radioEnviarEventoP(c,ctx);
}
function radioRecibirP(ev) {
  var ctx=radioContextoP(), edad=ahoraSrv()-Number(ev.ts);
  if(ctx.solo||ev.sala!==ctx.salaId||ev.sesion!==ctx.id||edad < -5000||edad>=15000)return;
  if(ev.tipo==="boxes"&&ev.uid===uid&&mxRadio.enBoxes(_radioDatosP,uid,ctx.piloto&&ctx.piloto.tsUltimoPaso,ctx.salaId)){mxCancelarIngeniero();}
  else if(ev.tipo==="aviso"){
    var banner=document.getElementById("avisoRadioP");
    banner.textContent="📢 AVISO DE PISTA: "+ev.texto;banner.style.display="block";
    if(_radioAvisoTimerP)clearTimeout(_radioAvisoTimerP);
    _radioAvisoTimerP=setTimeout(function(){banner.style.display="none";},Math.max(0,15000-edad));
    if(vozP)hablarEnCola("Algunos equipos comentan que "+ev.texto+", precaución.",1);
  }else if(ev.tipo==="pique"&&ev.uid!==uid&&ctx.salaId!=="oficial"){
    radioResponderP("Mensaje de radio de "+ev.nombre+": "+ev.texto);
  }
}
function seleccionarModoPistaP(modo, boton) {
  var oficial=document.getElementById("cardSalaOficial");
  var amistosa=document.getElementById("boxAmistosa");
  var cuerpo=document.getElementById("contenidoAmistoso");
  var menu=document.getElementById("menuAmistoso");
  var flecha=document.getElementById("flechaAmistosa");
  var clasificacion=document.getElementById("cardClasificacionOficial");
  var activo=modo==="amistosa"?"amistosa":modo==="oficial"?"oficial":"solo";
  document.querySelectorAll(".pista-mode-tab").forEach(function(tab){
    tab.setAttribute("aria-pressed",String(tab===boton));
  });
  ["solo","amistosa","oficial"].forEach(function(nombre){
    document.body.classList.toggle("pista-modo-"+nombre,activo===nombre);
  });
  var formato=document.getElementById("pistaFormatoSesionP");
  if(formato)formato.hidden=activo!=="solo";
  if(oficial)oficial.style.display=activo==="amistosa"?"none":"block";
  if(amistosa)amistosa.style.display=activo==="amistosa"?"block":"none";
  if(clasificacion)clasificacion.style.display=activo==="oficial"?"block":"none";
  if(cuerpo){
    cuerpo.style.display=activo==="amistosa"?"block":"none";
    if(menu)menu.setAttribute("aria-expanded",String(activo==="amistosa"));
    if(flecha)flecha.textContent=activo==="amistosa"?"▼":"▶";
  }
  if(activo==="solo"){
    var modoSolo=document.getElementById("selModoSolo");
    if(modoSolo){modoSolo.value="LIBRE";if(typeof actualizarDescripcionModoSoloP==="function")actualizarDescripcionModoSoloP();}
  }
}
function cerrarModalMetaGpsP() {
  var modal=document.getElementById("pistaMetaGpsModal");
  if(modal)modal.hidden=true;
  if(window.mxTelemetriaBLE && typeof window.mxTelemetriaBLE.cancelarMetaGps==="function")
    window.mxTelemetriaBLE.cancelarMetaGps();
}
function devolverMapaTelemetriaP() {
  if(!_mapaGpsCompartidoP||!_mapaGpsTelemetriaParentP)return;
  var siguiente=_mapaGpsTelemetriaNextP&&_mapaGpsTelemetriaNextP.parentNode===_mapaGpsTelemetriaParentP?
    _mapaGpsTelemetriaNextP:null;
  _mapaGpsTelemetriaParentP.insertBefore(_mapaGpsCompartidoP,siguiente);
}
function abrirMapaPistaP() {
  var panel=document.getElementById("pistaMapaModalP");
  if(!panel)return;
  panel.hidden=false;
  var destino=document.getElementById("pistaMapaContenidoP");
  if(_mapaGpsCompartidoP&&destino)destino.appendChild(_mapaGpsCompartidoP);
  document.body.classList.add("pista-mapa-abierto");
  mxTrazadoGps.abrir();
  mxTrazadoGps.capaMapa("satelite");
}
function cerrarMapaPistaP() {
  var panel=document.getElementById("pistaMapaModalP");
  if(panel)panel.hidden=true;
  devolverMapaTelemetriaP();
  document.body.classList.remove("pista-mapa-abierto");
}
function abrirVistaEnPistaP() {
  var pit=document.getElementById("pistaPitLaneP"), pista=document.getElementById("pistaEnPistaP");
  if(!pit||!pista)return;
  pit.hidden=true;pista.hidden=false;
  document.body.classList.add("vista-en-pista");
  var nombre=document.getElementById("pistaCircuitoLiveP"), fuente=document.getElementById("pistaCircuitoNombreP");
  if(nombre&&fuente)nombre.textContent=fuente.textContent;
  if(typeof mxTrazadoGps!=="undefined"&&mxTrazadoGps&&typeof mxTrazadoGps.redibujar==="function")mxTrazadoGps.redibujar();
  var reloj=document.getElementById("vivoReloj");
  if(reloj)reloj.textContent=reloj.textContent.replace(/(\d{1,2}:\d{2}\.\d{2})\d\b/,"$1");
}
function volverPistaLaneP() {
  var pit=document.getElementById("pistaPitLaneP"), pista=document.getElementById("pistaEnPistaP");
  if(pit)pit.hidden=false;
  if(pista)pista.hidden=true;
  document.body.classList.remove("vista-en-pista");
  cerrarMapaPistaP();
}
function observarEstadoUltimaP() {
  var estado=document.getElementById("lblDeltaVivo");
  if(!estado)return;
  function actualizar(){
    var texto=estado.textContent.trim().toLocaleLowerCase();
    estado.hidden=!texto||texto==="última: --"||texto==="ultima: --";
  }
  actualizar();
  if(typeof MutationObserver==="function")
    new MutationObserver(actualizar).observe(estado,{childList:true,subtree:true,characterData:true});
}
function compactarEstadoBarraP() {
  var antenas=document.getElementById("lblAntVivo");
  var manga=document.getElementById("lblEstadoSala");
  var panelBLE=document.getElementById("blePanelP");
  var estadoBLE=document.getElementById("pistaBleEstadoP");
  function actualizarBLE(){
    if(!estadoBLE)return;
    var conectado=!!panelBLE&&!panelBLE.hidden;
    estadoBLE.textContent=conectado?"BLE · ON":"BLE · OFF";
    estadoBLE.classList.toggle("is-on",conectado);
    estadoBLE.setAttribute("aria-label",conectado?"Telemetría BLE conectada":"Telemetría BLE desconectada");
  }
  function actualizarAntenas(){
    if(!antenas)return;
    var original=antenas.textContent.trim();
    if(original==="Activas"||original==="Off")return;
    antenas.title=original;
    antenas.setAttribute("aria-label",original);
    antenas.textContent=!/DESCONECTAD/i.test(original)&&/CONECTADA/i.test(original)?"Activas":"Off";
  }
  function actualizarManga(){
    if(!manga)return;
    var original=manga.textContent.trim();
    if(original==="EN CURSO"||original==="ESPERA")return;
    var estado=/EN CURSO|ACTIVO|WARM.?UP|CORRIENDO|SALIDA/i.test(original)?"EN CURSO":"ESPERA";
    manga.title=original;manga.setAttribute("aria-label",original);
    manga.textContent=estado;
  }
  actualizarAntenas();actualizarManga();actualizarBLE();
  if(typeof MutationObserver==="function"){
    if(antenas)new MutationObserver(actualizarAntenas).observe(antenas,{childList:true,subtree:true,characterData:true});
    if(manga)new MutationObserver(actualizarManga).observe(manga,{childList:true,subtree:true,characterData:true});
    if(panelBLE)new MutationObserver(actualizarBLE).observe(panelBLE,{attributes:true,attributeFilter:["hidden"]});
  }
}
function prepararMaquetacionPistaP() {
  var modoAmistoso=document.getElementById("pistaModoAmistosaP");
  var cajaAmistosa=document.getElementById("boxAmistosa");
  var opcionesCamara=document.getElementById("pistaOpcionesCamaraP");
  var controlesLegacy=document.getElementById("amLegacyControls");
  var opcionesSolo=document.getElementById("pistaModoSoloOpcionesP");
  var formatoSesion=document.getElementById("pistaFormatoSesionP");
  var showroom=document.getElementById("showroomEscena");
  var botonShowroom=document.querySelector(".showroom-go");
  var tarjetaSolo=document.getElementById("cardSalaOficial");
  var mapaPista=document.getElementById("pistaMapaContenidoP");
  var mapaTelemetria=document.querySelector("#departamentoTelemetria .ble-mapa-gps");
  var estadoTrazado=document.getElementById("bleTrazadoEstado");
  var destinoEstadoMapa=document.getElementById("pistaMapaEstadoTrazadoP");
  var nombreCircuito=document.getElementById("pistaCircuitoNombreP");
  var destinoTrazado=document.getElementById("pistaLiveTraceSlotP");
  var destinoMapa=document.getElementById("pistaLiveMapSlotP");
  var destinoSat=document.getElementById("pistaLiveSatelliteSlotP");
  var destinoCrono=document.getElementById("pistaLiveTimerSlotP");
  var destinoVueltas=document.getElementById("pistaLiveLapSlotP");
  var destinoInicio=document.getElementById("pistaLiveStartStopSlotP");
  var destinoCaida=document.getElementById("pistaLiveCrashSlotP");
  var destinoAudio=document.getElementById("pistaAudioOpcionesP");
  var botonInicio=document.getElementById("btnPrepararIndividual");
  var botonSalida=document.getElementById("btnSalidaIndividual");
  var botonParar=document.getElementById("btnFinalizarTandaP");
  var botonCaida=document.getElementById("btnCaidaManualP");
  var botonMapa=document.querySelector(".pista-acciones button[onclick*='abrirMapaPistaP']");
  var panelMapa=document.getElementById("pistaMapaModalP");
  var cronometro=document.querySelector(".pista-cronometro");
  var resumenVueltas=document.querySelector(".pista-ultimas");
  var trazado=document.getElementById("bleTrazadoCircuito");
  if(modoAmistoso&&cajaAmistosa)modoAmistoso.appendChild(cajaAmistosa);
  if(mapaTelemetria&&!_mapaGpsCompartidoP) {
    _mapaGpsCompartidoP=mapaTelemetria;
    _mapaGpsTelemetriaParentP=mapaTelemetria.parentNode;
    _mapaGpsTelemetriaNextP=mapaTelemetria.nextSibling;
  }
  if(mapaPista&&destinoEstadoMapa&&estadoTrazado)destinoEstadoMapa.appendChild(estadoTrazado);
  if(destinoTrazado&&trazado)destinoTrazado.appendChild(trazado);
  if(destinoMapa&&panelMapa)destinoMapa.appendChild(panelMapa);
  if(destinoSat&&botonMapa){botonMapa.textContent="🛰️ Satélite";destinoSat.appendChild(botonMapa);}
  if(destinoCrono&&cronometro)destinoCrono.appendChild(cronometro);
  if(destinoVueltas&&resumenVueltas)destinoVueltas.appendChild(resumenVueltas);
  if(destinoInicio){
    if(botonInicio)destinoInicio.appendChild(botonInicio);
    if(botonSalida)destinoInicio.appendChild(botonSalida);
    if(botonParar)destinoInicio.appendChild(botonParar);
  }
  if(destinoCaida&&botonCaida){botonCaida.textContent="💥 CAÍDA";destinoCaida.appendChild(botonCaida);}
  if(showroom&&botonShowroom)document.body.appendChild(botonShowroom);
  if(botonParar)botonParar.textContent="⏹️ PARAR";
  if(destinoAudio){
    ["btnUnlockAudioP","btnIngenieroP","btnMicroRadioP"].forEach(function(id){
      var elemento=document.getElementById(id);if(elemento)destinoAudio.appendChild(elemento);
    });
    var hablar=document.querySelector("#pistaPitLaneP .ingeniero-hablar");
    if(hablar)destinoAudio.appendChild(hablar);
  }
  if(nombreCircuito){
    var circuito=typeof circNom!=="undefined"&&circNom?circNom:(typeof circId!=="undefined"?circId:"--");
    nombreCircuito.textContent="Circuito · "+String(circuito);
    var nombreLive=document.getElementById("pistaCircuitoLiveP");
    if(nombreLive)nombreLive.textContent=nombreCircuito.textContent;
  }
  var calidadGPS=document.getElementById("bleGPSCalidad"),gpsLive=document.getElementById("pistaGpsLiveP");
  if(calidadGPS&&gpsLive){
    function actualizarGPSLive(){
      gpsLive.textContent="GPS · "+calidadGPS.textContent.trim();
      var semaforo=Array.from(calidadGPS.classList).filter(function(clase){
        return clase==="gps-optima"||clase==="gps-media"||clase==="sin-senal";
      });
      gpsLive.className="pista-live-gps-label "+semaforo.join(" ");
    }
    actualizarGPSLive();
    if(typeof MutationObserver==="function")
      new MutationObserver(actualizarGPSLive).observe(calidadGPS,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["class"]});
  }
  var relojPista=document.getElementById("vivoReloj");
  if(relojPista&&typeof MutationObserver==="function"){
    new MutationObserver(function(){
      if(!document.body.classList.contains("vista-en-pista"))return;
      var texto=relojPista.textContent;
      var compacto=texto.replace(/(\d{1,2}:\d{2}\.\d{2})\d\b/,"$1");
      if(compacto!==texto)relojPista.textContent=compacto;
    }).observe(relojPista,{childList:true,subtree:true,characterData:true});
  }
  if(opcionesSolo&&tarjetaSolo){
    var etiquetaModo=tarjetaSolo.querySelector('label[for="selModoSolo"]');
    var selectorModo=document.getElementById("selModoSolo");
    var ayudaModo=tarjetaSolo.querySelector(".pista-modo-ayuda");
    [etiquetaModo,selectorModo,ayudaModo].forEach(function(elemento){
      if(elemento)opcionesSolo.appendChild(elemento);
    });
    if(formatoSesion)formatoSesion.appendChild(opcionesSolo);
  }
  if(opcionesCamara&&controlesLegacy){
    var calibrar=document.getElementById("btnCalAmistosa");
    var valla=controlesLegacy.querySelector('button[onclick*="VALLA_MX"]');
    if(calibrar)opcionesCamara.appendChild(calibrar);
    if(valla)opcionesCamara.appendChild(valla);
  }
  if(typeof modoDemo!=="undefined"&&modoDemo){
    [botonInicio,botonSalida,botonParar].forEach(function(boton){if(boton)boton.disabled=true;});
    if(typeof modoRally==="undefined"||!modoRally)if(botonCaida)botonCaida.disabled=true;
  }
  var selector=document.querySelector('.pista-mode-tab[aria-pressed="true"]');
  seleccionarModoPistaP("solo",selector);
  observarEstadoUltimaP();
  compactarEstadoBarraP();
}
prepararMaquetacionPistaP();
radioActualizarP(usarSalaAmistosa()?amistosaCache.sala:rootCache.sala,usarSalaAmistosa());
try {
  var notaRadioGuardadaP=localStorage.getItem("mxp_nota_radio_"+uid);
  if(notaRadioGuardadaP)document.getElementById("notaRadioP").textContent="Nota de boxes: "+notaRadioGuardadaP;
} catch(e) { console.error("No se pudo leer la nota de boxes:",e); document.getElementById("notaRadioP").textContent="No se pudo leer la nota de boxes."; }
