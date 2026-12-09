var mxTelemetriaVisual = (function() {
  function valor(v,unidad) {
    return typeof v==="number" && Number.isFinite(v) ? (Math.round(v*100)/100)+" "+unidad : "--";
  }
  function coche(disc) {
    return ["RALLY","TT_1_8","TT_1_10","TT_1_10_TOURING","TT_1_10_CRAWLER","TT_1_8_GT","TT_1_10_DRIFT","1_10TOURING","1_10CRAWLER","1_8GT","1_10DRIFT"].indexOf(String(disc||"").toUpperCase())>=0;
  }
  function ruedaLateral(cx,cy) {
    var detalles="";
    for(var a=0;a<360;a+=10){
      var r=a*Math.PI/180, x1=cx+Math.cos(r)*34, y1=cy+Math.sin(r)*34;
      var x2=cx+Math.cos(r)*39, y2=cy+Math.sin(r)*39;
      detalles+='<path d="M'+x1.toFixed(1)+' '+y1.toFixed(1)+' L'+x2.toFixed(1)+' '+y2.toFixed(1)+'" stroke="#d4dde0" stroke-width="2.2" stroke-linecap="square"/>';
    }
    for(var spoke=0;spoke<360;spoke+=30){
      var sr=spoke*Math.PI/180;
      detalles+='<path d="M'+(cx+Math.cos(sr)*8).toFixed(1)+' '+(cy+Math.sin(sr)*8).toFixed(1)+' L'+(cx+Math.cos(sr)*24).toFixed(1)+' '+(cy+Math.sin(sr)*24).toFixed(1)+'" stroke="#819098" stroke-width="1"/>';
    }
    return '<g fill="none" stroke-linecap="round">'+detalles+'<circle cx="'+cx+'" cy="'+cy+'" r="13" stroke="#b4c0c4" stroke-width="1.5"/><circle cx="'+cx+'" cy="'+cy+'" r="5" stroke="#ffad3b" stroke-width="2"/></g>';
  }
  function svgMotoTrasera() {
    return '<svg class="ble-night-art" viewBox="0 0 240 200" role="img" aria-label="Piloto sobre moto de motocross, vista trasera">'+
      '<ellipse cx="120" cy="184" rx="54" ry="8" fill="#020406" opacity=".8"/>'+
      '<ellipse cx="120" cy="151" rx="22" ry="43" fill="#080b0f" stroke="#3b4851" stroke-width="8"/><ellipse cx="120" cy="151" rx="13" ry="35" fill="none" stroke="#77848c" stroke-width="2"/>'+
      '<path d="M94 118 Q120 106 146 118 M95 125 Q120 118 145 125" fill="none" stroke="#e1e8e9" stroke-width="2"/>'+
      '<path d="M94 124h7m-7 11h7m-7 11h7m-7 11h7m-7 11h7m-7 11h7m-7 11h7M139 124h7m-7 11h7m-7 11h7m-7 11h7m-7 11h7m-7 11h7m-7 11h7" stroke="#829097" stroke-width="2"/>'+
      '<path d="M101 127h38M100 139h40M99 151h42M101 163h38M105 175h30" stroke="#56636b" stroke-width="2"/><path d="M120 117v68" stroke="#98a5aa" stroke-width="2"/>'+
      '<path d="M91 92 79 120l20 18 21-24 21 24 20-18-12-28" fill="none" stroke="#d7dee0" stroke-width="7" stroke-linecap="round"/>'+
      '<path d="m109 109 11 8 11-8m-21 7 10 8 10-8m-10 0v15" fill="none" stroke="#ffb24d" stroke-width="2"/>'+
      '<path d="m103 107 17 10 17-10 8 25-25 16-25-16z" fill="#121a20" stroke="#85949a" stroke-width="3"/>'+
      '<path d="m103 113 17 9 17-9 5 17-22 13-22-13z" fill="#d64c18" stroke="#ff9b35" stroke-width="2"/><path d="m111 118 9 5 9-5v12l-9 6-9-6z" fill="#1b2b35"/>'+
      '<path d="m115 121 5 3 5-3v8l-5 3-5-3z" fill="#e9f1f1"/><path d="M116 123h8" stroke="#26353d" stroke-width="1.5"/>'+
      '<path d="m115 143-15 14 8 19 10-1-2-18 4-5 4 5-2 18 10 1 8-19-15-14" fill="#242d34" stroke="#9eaaae" stroke-width="3"/>'+
      '<path d="m106 159 8 2m12 0 8-2m-26 8 8 2m12 0 8-2" stroke="#ffb24d" stroke-width="2"/>'+
      '<path d="m105 170-9 4 2 9 17 1 1-7-6-5M135 170l9 4-2 9-17 1-1-7 6-5" fill="#d8dfe0" stroke="#59676d" stroke-width="2"/>'+
      '<path d="m93 81-19-8-20 8-12-5M147 81l19-8 20 8 12-5" fill="none" stroke="#d6e0e2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="m93 73-16 7-10 13 9 7 19-9M147 73l16 7 10 13-9 7-19-9" fill="#18232b" stroke="#aab6bb" stroke-width="2"/>'+
      '<path d="m59 83-7 4 3 7 12-2m121-9 7 4-3 7-12-2" fill="#d8e0e2" stroke="#52616a" stroke-width="2"/>'+
      '<path d="m83 61 10-17 27-9 27 9 10 17-8 32-16 19h-26L91 93z" fill="#202c34" stroke="#d7e0e1" stroke-width="3"/>'+
      '<path d="m91 61 14-13 15-5 15 5 14 13-7 22-22 11-22-11z" fill="#273c48" stroke="#596a72" stroke-width="2"/>'+
      '<path d="m96 67 11-11 13-5 13 5 11 11-7 18-17 8-17-8z" fill="#d54a18"/><path d="m105 59 15-7 15 7-4 9h-22z" fill="#ff8b27"/>'+
      '<path d="m103 79 17 8 17-8-3 12-14 8-14-8z" fill="#111a20"/><path d="m112 71h16v3h-16z" fill="#68eaff"/>'+
      '<path d="M103 88h34m-29 5h24" stroke="#ffcf70" stroke-width="1.5"/>'+
      '<path d="m105 43-7-10 4-16 9-9 15 1 11 10 2 13-8 11-13 5z" fill="#cbd3d5" stroke="#eff4f4" stroke-width="3"/>'+
      '<path d="m105 18 10-8 14 3 8 9-1 7-10-4-10 3-12-3z" fill="#344750"/><path d="m105 29 13 2 12-3 8 5-6 10-13 5-13-5-5-8z" fill="#172831" stroke="#ff9e38" stroke-width="2"/>'+
      '<path d="m111 34 15-2" stroke="#55eaff" stroke-width="3" stroke-linecap="round"/><path d="m107 23 5-5 5 2m7-2 6 3" fill="none" stroke="#87999f" stroke-width="1.5"/><path d="m113 119 7 4 7-4" fill="none" stroke="#68eaff" stroke-width="2"/>'+
      '<path d="m105 151 15 6 15-6" fill="none" stroke="#ffc45c" stroke-width="2"/>'+
      '</svg>';
  }
  function svgMotoLateral() {
    return '<svg class="ble-night-art" viewBox="0 0 260 190" role="img" aria-label="Piloto sobre moto de motocross, vista lateral">'+
      '<ellipse cx="130" cy="170" rx="112" ry="9" fill="#020406" opacity=".8"/>'+
      '<g fill="#080b0f" stroke="#9aa7ad" stroke-width="4"><circle cx="55" cy="137" r="34"/><circle cx="206" cy="137" r="34"/></g>'+
      ruedaLateral(55,137)+ruedaLateral(206,137)+
      '<g fill="none" stroke="#53616a" stroke-width="2"><circle cx="55" cy="137" r="25"/><circle cx="206" cy="137" r="25"/><path d="m55 105v64m-32-32h64m-54-22 44 44m0-44-44 44m173-54v64m-32-32h64m-54-22 44 44m0-44-44 44"/></g>'+
      '<circle cx="55" cy="137" r="8" fill="#ffad3b"/><circle cx="206" cy="137" r="8" fill="#c7d1d4"/>'+
      '<path d="m55 137 42-46 39 46H55m81 0 34-56 36 56m-109-46 75-10m-75 10 4 46m33-46-17 46" fill="none" stroke="#b8c5c9" stroke-width="5" stroke-linejoin="round"/>'+
      '<path d="m63 122 32-30m-31 38 32-30m-32 38 32-30" fill="none" stroke="#f08c31" stroke-width="1.5"/>'+
      '<path d="M96 91q8 6 4 13t6 11" fill="none" stroke="#ffb24d" stroke-width="3"/>'+
      '<path d="m80 92 15-18 35-5 22 17-18 16-47 1z" fill="#cf4c18" stroke="#ff9c36" stroke-width="3"/>'+
      '<path d="m94 78 22-5 17 6-4 12-19-2-12 5z" fill="#f3a332" stroke="#ffe0a2" stroke-width="1.5"/><path d="m105 78 16-2 8 4-2 7-18-1z" fill="#23343c"/>'+
      '<path d="m90 91 44 4-12 33-27-4-15-19z" fill="#252f36" stroke="#9aa7ad" stroke-width="3"/><path d="m98 99 21 2-7 20-16-2-8-10z" fill="#d4dadd"/>'+
      '<path d="m98 103 14 1-3 12-10-1-5-6z" fill="#cf4c18"/><path d="m102 106 6 1-1 5-5-1z" fill="#e9f0f0"/>'+
      '<path d="m96 125 40 0 10 6-4 7H88z" fill="#cbd4d6" stroke="#6b787e" stroke-width="2"/>'+
      '<path d="m137 104 29-52 7 4-17 72-13 13-8-5 12-30z" fill="#d3dcde" stroke="#75838a" stroke-width="3"/><path d="m151 82 12 4-9 42-10-3z" fill="#73848b"/><path d="m148 123 12 4-7 9-9-4z" fill="#c9d3d5"/>'+
      '<path d="m163 56 24 13 19 68-8 4-34-63-8-13z" fill="#25323a" stroke="#c0cbcf" stroke-width="3"/>'+
      '<path d="m179 67 30-4 8 5-29 8" fill="#d8dfe1" stroke="#7f8e93" stroke-width="2"/>'+
      '<path d="m92 91-25 24-9 16 8 5 17-13 28-17m20-8 28-33 24 2" fill="none" stroke="#242e35" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="m67 119 9 5m86-60 12 4" stroke="#e1e7e8" stroke-width="5" stroke-linecap="round"/>'+
      '<path d="m68 128 11 6 18-16m-24 13 6 4m114-70 8 6" fill="none" stroke="#ffb24d" stroke-width="2"/>'+
      '<path d="m107 96 24 21-13 21-21-3-7-9 16-15-17-13" fill="none" stroke="#dce2e3" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'+
      '<path d="m110 113 16 10-9 15-18-3-7-7 14-9" fill="none" stroke="#c74a19" stroke-width="8" stroke-linecap="round"/>'+
      '<path d="m108 121 12 7m-21 6 12 2m30-2 8 4" stroke="#f4c66d" stroke-width="2"/>'+
      '<path d="m99 132-10 5 1 8 19 2 6-5-5-8m18-2 9 5 7 8-3 5-17-3-4-7" fill="#d8dfe0" stroke="#59676e" stroke-width="2"/>'+
      '<path d="m94 139 13 2m24 1 8 4" stroke="#46555d" stroke-width="2"/>'+
      '<path d="m110 63 17-12 20 4 13 13-4 18-17 16-24-5-12-15z" fill="#202b32" stroke="#d6dee0" stroke-width="3"/>'+
      '<path d="m116 67 18-9 17 5 8 11-8 16-17 9-20-7-5-13z" fill="#d34d18"/><path d="m119 69 16-8 13 5 7 9-16 2-13-3z" fill="#ff9a30"/>'+
      '<path d="m123 84 19 6-8 8-13-4z" fill="#f3c15e"/><path d="m129 87 8 3-4 4-6-2z" fill="#23353e"/>'+
      '<path d="m128 78 17 3 9 12-8 5-18-12-11 8-7-6z" fill="#18262e"/>'+
      '<path d="m113 58-3-14 8-17 14-8 17 5 10 12-1 14-10 12-17 4z" fill="#cbd4d6" stroke="#eef3f3" stroke-width="3"/>'+
      '<path d="m118 31 12-10 16 4 10 10-2 8-10-5-11 2-15-3z" fill="#344650"/><path d="m118 43 14 2 13-3 10 6-7 10-15 5-14-7-5-7z" fill="#17272f" stroke="#ff9c38" stroke-width="2"/>'+
      '<path d="m131 48 16-2" stroke="#54eaff" stroke-width="3" stroke-linecap="round"/>'+
      '<path d="m81 93 13-10 23 3m39-16 18-7" fill="none" stroke="#ffbd50" stroke-width="2"/><path d="m120 28 8-6 9 1m-15 7 17 2" fill="none" stroke="#82969c" stroke-width="1.5"/>'+
      '</svg>';
  }
  function arcoGraduado(escala) {
    var marcas="";
    for(var a=-90;a<=90;a+=15){
      var r=a*Math.PI/180, mayor=a%45===0, radio=95;
      var x=120+Math.sin(r)*radio, y=128-Math.cos(r)*radio;
      var x2=120+Math.sin(r)*(radio-(mayor?9:4)), y2=128-Math.cos(r)*(radio-(mayor?9:4));
      marcas+='<path d="M'+x.toFixed(1)+' '+y.toFixed(1)+' L'+x2.toFixed(1)+' '+y2.toFixed(1)+'" stroke="'+(mayor?"#9defff":"#47747f")+'" stroke-width="'+(mayor?1.8:1)+'"/>';
      if(mayor){
        var etiqueta=Math.round(a/90*escala), tx=120+Math.sin(r)*108, ty=128-Math.cos(r)*108;
        marcas+='<text x="'+tx.toFixed(1)+'" y="'+(ty+3).toFixed(1)+'" fill="#b9dbe0" font-size="8" font-weight="bold" text-anchor="middle">'+(etiqueta>0?"+":"")+(etiqueta===0?"0":etiqueta)+'°</text>';
      }
    }
    return '<svg class="ble-night-arc" viewBox="0 0 240 160" aria-hidden="true"><path d="M25 128 A95 95 0 0 1 215 128" fill="none" stroke="#56dff2" stroke-width="2"/><path d="M36 128 A84 84 0 0 1 204 128" fill="none" stroke="#ff9a38" stroke-opacity=".62" stroke-width="1"/>'+marcas+
      '<path class="ble-night-current" d="M120 32 l-4 -9 h8z" fill="#5cf1ff"/><path class="ble-night-max-a" d="M120 31 l-4 -9 h8z" fill="#ffb24d"/><path class="ble-night-max-b" d="M120 31 l-4 -9 h8z" fill="#ffb24d"/></svg>';
  }
  function dibujarPanoramico(destino,m,esCoche,maxRoll) {
    var plantilla=esCoche?"night-coche":"night-moto";
    if(destino.dataset.plantilla!==plantilla){
      destino.dataset.plantilla=plantilla;
      var trasera=esCoche?
        '<svg viewBox="0 0 220 160" aria-label="Coche visto desde atrás"><path d="M25 111 33 72 56 58 72 33 148 33 166 58 187 72 195 111 185 128 35 128Z" fill="#222c35" stroke="#d6e2e8" stroke-width="3"/><path d="M67 61 78 39 143 39 155 61Z" fill="#0c2532" stroke="#00d4ff" stroke-width="2"/><path d="M37 76 H183 L188 105 H32Z" fill="#ff7b00"/><path d="M38 85 H69 M151 85 H182" stroke="#ffb703" stroke-width="6"/><path d="M85 113 H135" stroke="#f4f8fa" stroke-width="3"/><rect class="ble-night-wheel" x="22" y="106" width="23" height="38" rx="6" fill="#080a0d" stroke="#73818b" stroke-width="3"/><rect class="ble-night-wheel" x="175" y="106" width="23" height="38" rx="6" fill="#080a0d" stroke="#73818b" stroke-width="3"/></svg>':
        '<svg viewBox="0 0 220 160" aria-label="Moto y piloto vistos desde atrás"><path d="M84 67 57 77 42 71 M136 67 163 77 178 71" fill="none" stroke="#d9e3e7" stroke-width="9" stroke-linecap="round"/><path d="M78 80 67 108 80 117 98 99 M142 80 153 108 140 117 122 99" fill="#242c35" stroke="#b9c9d0" stroke-width="3"/><path d="M89 51 Q110 43 131 51 L143 72 133 105 87 105 77 72Z" fill="#ff7b00" stroke="#f2f5f6" stroke-width="3"/><path d="M98 55 H122 L128 86 H92Z" fill="#15242c"/><path d="M99 35 Q110 20 121 35 L124 48 Q110 56 96 48Z" fill="#e7eef0" stroke="#ffb703" stroke-width="3"/><path d="M101 40 H119" stroke="#00d4ff" stroke-width="4"/><path d="M94 105 H126 L121 127 H99Z" fill="#d3dadd"/><rect x="101" y="113" width="18" height="39" rx="8" fill="#090b0e" stroke="#87959e" stroke-width="3"/><path d="M105 118 V147 M115 118 V147" stroke="#46525b" stroke-width="2"/></svg>';
      var lateral=esCoche?
        '<svg viewBox="0 0 220 160" aria-label="Coche visto de perfil"><path d="M18 105 30 88 60 81 78 59 135 57 158 80 194 87 204 103 199 119 H22Z" fill="#ff7b00" stroke="#e8eef0" stroke-width="3"/><path d="M70 80 83 63 132 62 148 80Z" fill="#112a39" stroke="#00d4ff" stroke-width="2"/><path d="M104 62 V80 M38 92 H181" stroke="#ffb703" stroke-width="3"/><circle cx="55" cy="117" r="19" fill="#0a0c10" stroke="#a9b5b9" stroke-width="3"/><circle cx="55" cy="117" r="8" fill="#46535c"/><circle cx="166" cy="117" r="19" fill="#0a0c10" stroke="#a9b5b9" stroke-width="3"/><circle cx="166" cy="117" r="8" fill="#46535c"/></svg>':
        '<svg viewBox="0 0 220 160" aria-label="Moto y piloto vistos de perfil"><circle cx="49" cy="119" r="28" fill="#0a0c10" stroke="#b3c1c6" stroke-width="4"/><circle cx="171" cy="119" r="28" fill="#0a0c10" stroke="#b3c1c6" stroke-width="4"/><circle cx="49" cy="119" r="7" fill="#ffb703"/><circle cx="171" cy="119" r="7" fill="#ffb703"/><path d="M49 119 83 82 116 118 49 119 M116 118 145 77 171 119 M83 82 145 77" fill="none" stroke="#d6e1e4" stroke-width="5"/><path d="M76 78 119 75 136 89 108 95 81 90Z" fill="#ff7b00" stroke="#ffb703" stroke-width="2"/><path d="M130 94 157 55 171 119 M151 55 H168" fill="none" stroke="#dce8e9" stroke-width="5" stroke-linecap="round"/><path d="M102 74 93 55 110 42 128 50 135 68 152 58" fill="none" stroke="#f2f5f6" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M104 76 120 93 111 110 97 108" fill="none" stroke="#ff7b00" stroke-width="9" stroke-linecap="round"/><path d="M96 37 Q103 20 119 27 L124 38 114 47 99 46Z" fill="#e7edf0" stroke="#ffb703" stroke-width="3"/><path d="M109 34 121 35" stroke="#00d4ff" stroke-width="4"/><path d="M148 76 183 75 190 82 159 84" fill="#ff7b00" stroke="#f5f7f8" stroke-width="2"/></svg>';
      if(!esCoche){trasera=svgMotoTrasera();lateral=svgMotoLateral();}
      function visor(tipo,titulo,escala,silueta) {
        return '<section class="ble-night-view ble-night-'+tipo+'" aria-label="'+titulo+'"><div class="ble-night-view-title">'+titulo+'</div>'+
          arcoGraduado(escala)+
          '<div class="ble-night-horizon"></div><div class="ble-night-vehicle">'+silueta+(tipo==="roll"?'<span class="ble-night-transfer" aria-label="Transferencia de fuerzas G" hidden></span>':'')+'</div><div class="ble-night-readout"></div>'+
          (tipo==="roll"?'<div class="ble-night-max">MÁX INCLINACIÓN · PEAK HOLD <b>--</b></div>':'<div class="ble-night-yaw"></div>')+'</section>';
      }
      destino.innerHTML=visor("roll","INCLINACIÓN · VISTA TRASERA",60,trasera)+visor("pitch","CABECEO · VISTA LATERAL",45,lateral);
      ["roll","pitch"].forEach(function(tipo){
        if(!esCoche)return;
        var contenedor=destino.querySelector(".ble-night-"+tipo+" .ble-night-vehicle"), imagen=document.createElement("img");
        var base=esCoche?"coche":"moto", intentos=["assets/telemetria-"+base+"-"+(tipo==="roll"?"trasera":"lateral")+".png"];
        if(tipo==="roll")intentos.push("assets/telemetria-"+base+".png");
        imagen.alt=esCoche?"Coche RC":"Moto RC";imagen.hidden=true;
        imagen.onload=function(){imagen.hidden=false;var svg=contenedor.querySelector("svg");if(svg)svg.setAttribute("hidden","");};
        imagen.onerror=function(){intentos.shift();if(intentos.length)imagen.src=intentos[0];else imagen.remove();};
        contenedor.appendChild(imagen);imagen.src=intentos[0];
      });
    }
    function lectura(v,eje,negativo,positivo){
      if(!Number.isFinite(v))return eje+": --";
      return eje+": "+(Math.round(v*100)/100)+"°"+(v===0?"":v<0?" ("+negativo+")":" ("+positivo+")");
    }
    destino.querySelector(".ble-night-roll .ble-night-readout").textContent=lectura(m.roll,"ROLL","I","D");
    destino.querySelector(".ble-night-pitch .ble-night-readout").textContent=lectura(m.pitch,"PITCH","B","S");
    destino.querySelector(".ble-night-max b").textContent=valor(maxRoll,"°");
    var anguloRoll=Number.isFinite(m.roll)?Math.max(-90,Math.min(90,m.roll/60*90)):0;
    var anguloPitch=Number.isFinite(m.pitch)?Math.max(-90,Math.min(90,m.pitch/45*90)):0;
    destino.querySelectorAll(".ble-night-current").forEach(function(marcador){
      var seccion=marcador.closest(".ble-night-view"), angulo=seccion.classList.contains("ble-night-roll")?anguloRoll:anguloPitch;
      marcador.setAttribute("transform","rotate("+angulo+" 120 128)");
    });
    destino.querySelectorAll(".ble-night-max-a,.ble-night-max-b").forEach(function(marcador,i){
      marcador.style.display=Number.isFinite(maxRoll)?"":"none";
      if(Number.isFinite(maxRoll))marcador.setAttribute("transform","rotate("+((i?1:-1)*Math.min(90,Math.abs(maxRoll)/60*90))+" 120 128)");
    });
    var rollVista=destino.querySelector(".ble-night-roll"), pitchVista=destino.querySelector(".ble-night-pitch");
    var rollMoto=rollVista.querySelector(".ble-night-vehicle"), pitchMoto=pitchVista.querySelector(".ble-night-vehicle");
    rollMoto.style.transform="rotate("+(Number.isFinite(m.roll)?m.roll:0)+"deg)";
    pitchMoto.style.transform="rotate("+(Number.isFinite(m.pitch)?-m.pitch:0)+"deg)";
    [ [rollVista,rollMoto,m.roll,60],[pitchVista,pitchMoto,m.pitch,45] ].forEach(function(item){
      var angulo=Number.isFinite(item[2])?Math.min(1,Math.abs(item[2])/item[3]):0;
      var color=angulo>=.85?"#ff4655":angulo>=.6?"#ff9b38":"#4deaff";
      item[0].classList.toggle("ble-angle-warning",angulo>=.6 && angulo<.85);
      item[0].classList.toggle("ble-angle-danger",angulo>=.85);
      item[1].style.setProperty("--ble-angle-glow",color+Math.round(30+angulo*70).toString(16).padStart(2,"0"));
    });
    destino.querySelectorAll(".ble-night-wheel").forEach(function(rueda){rueda.style.transform="rotate("+(Number.isFinite(m.s)?m.s*0.25:0)+"deg)";});
    var transferencia=destino.querySelector(".ble-night-transfer");
    transferencia.hidden=!esCoche || !Number.isFinite(m.gx) || !Number.isFinite(m.gy);
    if(!transferencia.hidden)transferencia.style.transform="translate("+Math.max(-20,Math.min(20,-m.gy*10))+"px,"+Math.max(-20,Math.min(20,m.gx*10))+"px)";
    var radar=destino.parentNode.querySelector(".ble-night-radar"), punto=radar&&radar.querySelector(".ble-night-radar-dot");
    if(punto){
      var gx=Number.isFinite(m.gx)?m.gx:0, gy=Number.isFinite(m.gy)?m.gy:0;
      punto.style.transform="translate(-50%,-50%) translate("+Math.max(-48,Math.min(48,gy/3*48))+"px,"+Math.max(-48,Math.min(48,-gx/3*48))+"px)";
      punto.dataset.overload=String(Math.sqrt(gx*gx+gy*gy)>=3);
      punto.setAttribute("aria-label","Fuerza G longitudinal "+valor(m.gx,"G")+", lateral "+valor(m.gy,"G"));
    }
    destino.querySelector(".ble-night-yaw").textContent=esCoche?"GIRO "+valor(m.yaw,"°/s")+" · RUMBO "+valor(m.hdg,"°"):"";
  }
  function dibujar(destino,m,disc,maxRoll) {
    if(!destino)return;
    m=m||{};
    var esCoche=coche(disc), plantilla=esCoche?"coche":"moto";
    if(destino.id==="bleActitud"){dibujarPanoramico(destino,m,esCoche,maxRoll);return;}
    if(destino.dataset.plantilla!==plantilla){
      destino.dataset.plantilla=plantilla;
      var silueta=esCoche ?
        '<svg class="ble-silueta-svg" viewBox="0 0 180 110" aria-label="Coche RC"><path d="M24 80 L34 53 53 42 68 23 119 23 140 43 154 52 159 80Z" fill="#d7e4e6" stroke="#efffff" stroke-width="3"/><path d="M65 42 L73 28 114 28 129 42Z" fill="#183444"/><path d="M41 54 L137 54 148 72 32 72Z" fill="#15d4a0"/><path d="M41 61 L62 61 M120 61 L141 61" stroke="#e9fff8" stroke-width="5"/><g class="ble-rueda-izq"><rect x="19" y="67" width="20" height="28" rx="5" fill="#10151b" stroke="#809098"/></g><g class="ble-rueda-der"><rect x="142" y="67" width="20" height="28" rx="5" fill="#10151b" stroke="#809098"/></g></svg>' :
        '<svg class="ble-silueta-svg" viewBox="0 0 180 110" aria-label="Moto de motocross RC"><path d="M81 91 L77 59 68 43 79 32 82 18 98 18 101 32 112 43 103 59 99 91Z" fill="#dae7e8" stroke="#f4ffff" stroke-width="2"/><path d="M80 57 L72 44 82 37 98 37 108 44 100 57 97 76 83 76Z" fill="#19d3a0"/><path d="M82 22 Q90 10 98 22 L99 31 81 31Z" fill="#253b49"/><path d="M70 43 L50 39 M110 43 L130 39" stroke="#e7f4f2" stroke-width="5" stroke-linecap="round"/><rect x="83" y="75" width="14" height="31" rx="7" fill="#11161b" stroke="#9eadae" stroke-width="2"/><path d="M86 46 H94" stroke="#fff" stroke-width="3"/></svg>';
      destino.innerHTML='<div class="ble-visual"><div class="ble-horizonte"></div><svg class="ble-arco" viewBox="0 0 320 150" aria-hidden="true"><path d="M52 119 A125 125 0 0 1 268 119" fill="none" stroke="#58707d" stroke-width="2"/><g fill="#a8bdc4" font-size="10" text-anchor="middle"><text x="44" y="135">−60°</text><text x="91" y="48">−30°</text><text x="160" y="23">0°</text><text x="229" y="48">+30°</text><text x="276" y="135">+60°</text></g><path d="M52 119 l9 -5 M96 42 l6 8 M160 30 v10 M224 42 l-6 8 M268 119 l-9 -5" stroke="#d7e7e9" stroke-width="2"/><path class="ble-max-a" d="M160 27 v12 M160 27 l-4 -5 h8z" fill="#ffc55e" stroke="#ffc55e" transform-origin="160 150"/><path class="ble-max-b" d="M160 27 v12 M160 27 l-4 -5 h8z" fill="#ffc55e" stroke="#ffc55e" transform-origin="160 150"/></svg><div class="ble-visual-chiffre"><small>INCLINACIÓN</small><strong class="ble-visual-roll">--</strong></div><div class="ble-visual-max"><small>MÁXIMA</small><strong class="ble-visual-maximum">--</strong></div><div class="ble-vehiculo"><div class="ble-vehiculo-pitch">'+silueta+'<span class="ble-transferencia" aria-label="Transferencia de fuerzas G" hidden></span></div></div><small class="ble-visual-dinamica"></small></div>';
      var contenedor=destino.querySelector(".ble-vehiculo-pitch"), imagen=document.createElement("img");
      imagen.className="ble-silueta-imagen";imagen.alt=esCoche?"Coche RC":"Moto RC";imagen.hidden=true;
      imagen.onload=function(){imagen.hidden=false;var svg=contenedor.querySelector(".ble-silueta-svg");if(svg)svg.hidden=true;};
      imagen.onerror=function(){imagen.remove();};
      contenedor.appendChild(imagen);imagen.src=esCoche?"assets/telemetria-coche.png":"assets/telemetria-moto.png";
    }
    function rotar(selector,angulo) {
      var el=destino.querySelector(selector);
      if(el)el.style.transform="rotate("+(typeof angulo==="number" && Number.isFinite(angulo)?angulo:0)+"deg)";
    }
    rotar(".ble-vehiculo",m.roll);
    var pitch=typeof m.pitch==="number" && Number.isFinite(m.pitch)?Math.max(-45,Math.min(45,m.pitch)):0;
    destino.querySelector(".ble-vehiculo-pitch").style.transform="rotateX("+(-pitch)+"deg)";
    rotar(".ble-rueda-izq",typeof m.s==="number"?m.s*0.25:null);
    rotar(".ble-rueda-der",typeof m.s==="number"?m.s*0.25:null);
    rotar(".ble-max-a",typeof maxRoll==="number"?Math.min(60,maxRoll):null);
    rotar(".ble-max-b",typeof maxRoll==="number"?-Math.min(60,maxRoll):null);
    destino.querySelectorAll(".ble-max-a,.ble-max-b").forEach(function(el){el.style.display=typeof maxRoll==="number"?"":"none";});
    destino.querySelector(".ble-visual-roll").textContent=valor(m.roll,"°");
    destino.querySelector(".ble-visual-maximum").textContent=valor(maxRoll,"°");
    var transferencia=destino.querySelector(".ble-transferencia");
    transferencia.hidden=!esCoche || !Number.isFinite(m.gx) || !Number.isFinite(m.gy);
    if(!transferencia.hidden)transferencia.style.transform="translate("+Math.max(-20,Math.min(20,-m.gy*10))+"px,"+Math.max(-20,Math.min(20,m.gx*10))+"px)";
    destino.querySelector(".ble-visual-dinamica").textContent=esCoche?"GIRO "+valor(m.yaw,"°/s")+" · RUMBO "+valor(m.hdg,"°"):"";
  }
  return {dibujar:dibujar};
})();

var mxTelemetriaPublica = (function() {
  var datos={}, feed=null, seleccionado="", callback=null, firma="", timer=null, conectado=false;
  function vigente(item) {return conectado && item && item.circuito===circId && Number(item.ts)>0 && Math.abs(ahoraSrv()-Number(item.ts))<7000;}
  function disponible(id) {return vigente(datos[id]);}
  function actualizar() {
    var nueva=Object.keys(datos).filter(disponible).sort().join("|");
    if(nueva!==firma){firma=nueva;if(callback)callback();}
    var box=document.getElementById("mxTelemetriaPublica");
    if(!box || !seleccionado)return;
    var item=datos[seleccionado];
    if(!vigente(item)){box.querySelector(".ble-publica-datos").textContent="Telemetría no disponible o conexión perdida.";box.querySelector(".ble-publica-actitud").replaceChildren();box.querySelector(".ble-publica-actitud").removeAttribute("data-plantilla");box.querySelectorAll("progress").forEach(function(p){p.hidden=true;});return;}
    var m=item.muestra||{}, v=function(n,u){return typeof n==="number"&&Number.isFinite(n)?Math.round(n*100)/100+" "+u:"--";};
    box.querySelector(".ble-publica-titulo").textContent="📡 "+String(item.nombre||"Piloto")+" · "+String(item.disc||"");
    box.querySelector(".ble-publica-datos").textContent="Dirección: "+v(m.s,"%")+" · Gas / freno trasero: "+v(m.g,"%")+" · Freno delantero: "+v(m.fb,"%")+
      " · Velocidad: "+v(m.spd,"km/h")+" · Inclinación: "+v(m.roll,"°")+" · Motor / ESC / LiPo: "+v(m.t1,"°C")+" / "+v(m.t2,"°C")+" / "+v(m.t3,"°C")+
      " · G longitudinal / lateral: "+v(m.gx,"G")+" / "+v(m.gy,"G")+
      " · GPS: "+(typeof m.lat==="number"&&typeof m.lon==="number"?m.lat.toFixed(6)+" / "+m.lon.toFixed(6):"oculto o no disponible");
    [["s",100],["g",100],["fb",0]].forEach(function(par){var barra=box.querySelector('[data-canal="'+par[0]+'"]');barra.hidden=typeof m[par[0]]!=="number";if(!barra.hidden)barra.value=m[par[0]]+par[1];});
    mxTelemetriaVisual.dibujar(box.querySelector(".ble-publica-actitud"),m,item.disc,item.inclinacionMax);
  }
  function iniciar(alCambiar) {
    callback=alCambiar;
  }
  function cerrarFeed() {
    if(feed)feed.close();feed=null;conectado=false;datos={};
    if(timer)clearInterval(timer);timer=null;
  }
  function conectar() {
    cerrarFeed();
    if(!seleccionado || document.visibilityState!=="visible" || typeof EventSource==="undefined" || typeof FB_ROOT!=="string")return;
    var id=seleccionado, abierto=new EventSource(FB_ROOT+"/telemetriaEnVivo/"+encodeURIComponent(id)+".json");
    feed=abierto;
    function aviso(texto){var el=document.getElementById("estadoTelemetriaPublica");if(el)el.textContent=texto;}
    abierto.onopen=function(){if(feed!==abierto)return;conectado=true;aviso("");actualizar();};
    ["put","patch"].forEach(function(tipo){abierto.addEventListener(tipo,function(evento){
      if(feed!==abierto)return;
      try {
        var mensaje=JSON.parse(evento.data);
        if(mensaje.path==="/" && tipo==="put")datos[id]=mensaje.data;
        else {if(!datos[id])datos[id]={};applySsePatch(datos[id],mensaje.path,mensaje.data,tipo==="put");}
        actualizar();
      } catch(err){console.error("No se pudo actualizar la telemetría pública:",err);}
    });});
    abierto.onerror=function(){if(feed!==abierto)return;conectado=false;actualizar();aviso("Telemetría pública desconectada; intentando reconectar.");};
    abierto.addEventListener("cancel",function(evento){if(feed!==abierto)return;conectado=false;actualizar();aviso("Firebase denegó la lectura de telemetría pública; revisa las reglas desplegadas.");console.error("Firebase denegó la lectura de telemetría pública:",evento.data);});
    timer=setInterval(actualizar,2000);
  }
  function abrir(id) {
    seleccionado=id;
    var box=document.getElementById("mxTelemetriaPublica");
    if(!box){
      box=document.createElement("div");box.id="mxTelemetriaPublica";box.className="modal";
      box.innerHTML='<div class="modal-box"><b class="ble-publica-titulo">📡 Telemetría</b><div class="ble-publica-actitud"></div><p class="ble-publica-datos"></p><label>Dirección <progress data-canal="s" max="200"></progress></label><label>Gas / freno trasero <progress data-canal="g" max="200"></progress></label><label>Freno delantero <progress data-canal="fb" max="100"></progress></label><button type="button" class="ble-publica-cerrar">CERRAR</button></div>';
      box.querySelector(".ble-publica-cerrar").onclick=function(){box.style.display="none";seleccionado="";cerrarFeed();};
      document.body.appendChild(box);
    }
    box.style.display="flex";conectar();actualizar();
  }
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")conectar();else{cerrarFeed();actualizar();}});
  window.addEventListener("pagehide",cerrarFeed);
  window.addEventListener("pageshow",function(ev){if(ev.persisted)conectar();});
  return {iniciar:iniciar,disponible:disponible,abrir:abrir};
})();
