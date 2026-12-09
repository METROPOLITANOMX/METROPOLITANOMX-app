var _radioDatosVista = {}, _radioAvisoVistaTimer = null, _radioSesionVista = "";
var _radioFeedVista = mxRadio.crearFeed(FB_ROOT + "/radio/" + encodeURIComponent(circId) + "/eventos", function(datos,nuevos) {
  _radioDatosVista=datos;
  document.getElementById("estadoRadioVista").style.display="none";
  nuevos.forEach(function(ev) {
    var edad=ahoraSrv()-Number(ev.ts), el=document.getElementById("avisoRadioVista");
    if(ev.sala!=="oficial"||ev.tipo!=="aviso"||edad < -5000||edad>=15000)return;
    el.textContent="📢 AVISO DE PISTA: "+ev.texto;el.style.display="block";
    if(_radioAvisoVistaTimer)clearTimeout(_radioAvisoVistaTimer);
    _radioAvisoVistaTimer=setTimeout(function(){el.style.display="none";},Math.max(0,15000-edad));
  });
  var revisiones=document.getElementById("revisionesRadioDir");
  if(revisiones){
    var lista=Object.keys(datos).map(function(k){return datos[k];}).filter(function(e){return e.sala==="oficial"&&e.tipo==="revision";})
      .sort(function(a,b){return Number(b.ts)-Number(a.ts);});
    revisiones.style.display=lista.length?"block":"none";
    revisiones.innerHTML=lista.length?"<b>📋 Incidencias / revisiones pendientes</b>"+lista.map(function(e){
      return '<div> #'+esc(e.dorsal)+' '+esc(e.nombre)+' · vuelta '+esc(e.vuelta)+' · '+esc(e.texto)+' · '+esc(new Date(Number(e.ts)).toLocaleTimeString("es-ES"))+'</div>';
    }).join(""):"";
  }
  if(typeof _lastPilSig!=="undefined"){_lastPilSig="";pintarDirUI();}
  else if(typeof _lastVivoSig!=="undefined"){_lastVivoSig="";pintarVivo();}
},function(err){
  console.error("Radio en la vista:",err);
  var el=document.getElementById("estadoRadioVista"); el.textContent="Radio sin sincronizar: "+err.message;el.style.display="block";
});
function radioActualizarVista(sala){
  var sesion=mxRadio.sesion(sala,"oficial");
  if(_radioSesionVista!==sesion){
    _radioSesionVista=sesion;
    if(_radioAvisoVistaTimer)clearTimeout(_radioAvisoVistaTimer);
    document.getElementById("avisoRadioVista").style.display="none";
  }
  _radioFeedVista.conectar(sesion);
}
function radioEnBoxesVista(p){return mxRadio.enBoxes(_radioDatosVista,p.id,p.tsUltimoPaso,"oficial");}
window.addEventListener("pagehide",function(){_radioFeedVista.cerrar();});
radioActualizarVista(rootCache.sala);
