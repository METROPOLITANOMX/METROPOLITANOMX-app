var mxTelemetriaVisual = (function() {
  var threeUrl="https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js";
  var three=null, threePromise=null, threeFailed=false, vistas3D=[], raf3D=0, ultimoFrame3D=0;
  var observerVistas3D=null, observerEstado3D=null, observadoresListos3D=false;
  function valor(v,unidad) {
    return typeof v==="number" && Number.isFinite(v) ? (Math.round(v*100)/100)+" "+unidad : "--";
  }
  function coche(disc) {
    return ["RALLY","TT_1_8","TT_1_10","TT_1_10_TOURING","TT_1_10_CRAWLER","TT_1_8_GT","TT_1_10_DRIFT","1_10TOURING","1_10CRAWLER","1_8GT","1_10DRIFT"].indexOf(String(disc||"").toUpperCase())>=0;
  }
  function ruedaLateral(cx,cy) {
    var detalles="", perforaciones="";
    for(var a=0;a<360;a+=10){
      var r=a*Math.PI/180, x1=cx+Math.cos(r)*34, y1=cy+Math.sin(r)*34;
      var x2=cx+Math.cos(r)*39, y2=cy+Math.sin(r)*39;
      detalles+='<path d="M'+x1.toFixed(1)+' '+y1.toFixed(1)+' L'+x2.toFixed(1)+' '+y2.toFixed(1)+'" stroke="#d4dde0" stroke-width="2.2" stroke-linecap="square"/>';
    }
    for(var spoke=0;spoke<360;spoke+=30){
      var sr=spoke*Math.PI/180;
      detalles+='<path d="M'+(cx+Math.cos(sr)*8).toFixed(1)+' '+(cy+Math.sin(sr)*8).toFixed(1)+' L'+(cx+Math.cos(sr)*24).toFixed(1)+' '+(cy+Math.sin(sr)*24).toFixed(1)+'" stroke="#819098" stroke-width="1"/>';
    }
    for(var hole=0;hole<360;hole+=45){
      var hr=hole*Math.PI/180;
      perforaciones+='<circle cx="'+(cx+Math.cos(hr)*18).toFixed(1)+'" cy="'+(cy+Math.sin(hr)*18).toFixed(1)+'" r="1.5" fill="#d9e3e5"/>';
    }
    return '<g fill="none" stroke-linecap="round">'+detalles+
      '<circle cx="'+cx+'" cy="'+cy+'" r="22" stroke="#c7d2d6" stroke-width="2"/><circle cx="'+cx+'" cy="'+cy+'" r="16" stroke="#77868d" stroke-width="1.2"/>'+perforaciones+
      '<path d="M'+(cx+16)+' '+(cy-12)+' l7 1 4 8-5 5-7-2z" fill="#ff9b38" stroke="#f8c56d" stroke-width="1"/>'+
      '<circle cx="'+cx+'" cy="'+cy+'" r="13" stroke="#b4c0c4" stroke-width="1.5"/><circle cx="'+cx+'" cy="'+cy+'" r="5" stroke="#ffad3b" stroke-width="2"/></g>';
  }
  function svgMotoTrasera() {
    return '<svg class="ble-night-art ble-silueta-svg" viewBox="0 0 240 200" role="img" aria-label="Piloto sobre moto de motocross, vista trasera">'+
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
    return '<svg class="ble-night-art ble-silueta-svg" viewBox="0 0 260 190" role="img" aria-label="Piloto sobre moto de motocross, vista lateral">'+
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
  function material3D(T,color,metalness,roughness,emissive) {
    return new T.MeshStandardMaterial({color:color,metalness:metalness,roughness:roughness,emissive:emissive||0x000000,emissiveIntensity:emissive?0.35:0});
  }
  function modeloMoto3D(T,tipo) {
    var escena=new T.Scene(), pivote=new T.Group(), moto=new T.Group();
    escena.add(pivote);pivote.add(moto);pivote.position.y=1.15;moto.position.y=-1.15;
    escena.add(new T.HemisphereLight(0xc9f2ff,0x18212a,1.45));
    var luzPrincipal=new T.DirectionalLight(0xffffff,2.2);luzPrincipal.position.set(3,5,4);escena.add(luzPrincipal);
    var luzCian=new T.PointLight(0x00e5ff,1.6,7);luzCian.position.set(-1,1.7,2);escena.add(luzCian);
    var luzNaranja=new T.PointLight(0xff7629,1.2,6);luzNaranja.position.set(1.5,1.1,-2);escena.add(luzNaranja);
    var matNeumatico=material3D(T,0x11151a,0.08,0.92), matTaco=material3D(T,0x262d32,0.12,0.8);
    var matMetal=material3D(T,0xaab8c0,0.82,0.26), matAcero=material3D(T,0x59666e,0.75,0.32);
    var matNegro=material3D(T,0x171d22,0.38,0.48), matPlastico=material3D(T,0xff6a16,0.28,0.3,0x421200);
    var matPlasticoClaro=material3D(T,0xff9a35,0.22,0.27,0x4a1b00), matVerde=material3D(T,0x00e5ff,0.42,0.24,0x00cfee);
    var matCasco=material3D(T,0xe5edf0,0.28,0.25), matTraje=material3D(T,0x25313a,0.18,0.64);
    var matVisor=material3D(T,0x10232d,0.65,0.18,0x00b8d4), matGoma=material3D(T,0x090b0e,0.08,0.75);
    var brillo=new T.MeshStandardMaterial({color:0xffffff,metalness:0.25,roughness:0.32,emissive:0x00cfee,emissiveIntensity:0.75});
    var caja=function(parent,x,y,z,w,h,d,mat,rz){
      var obj=new T.Mesh(new T.BoxGeometry(w,h,d),mat);obj.position.set(x,y,z);if(rz)obj.rotation.z=rz;parent.add(obj);return obj;
    };
    var barra=function(parent,a,b,r,mat){
      var inicio=new T.Vector3(a[0],a[1],a[2]), fin=new T.Vector3(b[0],b[1],b[2]), delta=new T.Vector3().subVectors(fin,inicio);
      var obj=new T.Mesh(new T.CylinderGeometry(r,r,delta.length(),8),mat);
      obj.position.copy(inicio.add(fin).multiplyScalar(0.5));obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());parent.add(obj);return obj;
    };
    function rueda(x) {
      var g=new T.Group();g.position.set(x,0.55,0);moto.add(g);
      var cubierta=new T.Mesh(new T.TorusGeometry(0.43,0.115,10,36),matNeumatico);g.add(cubierta);
      for(var i=0;i<32;i++){
        var a=i*Math.PI*2/32, taco=new T.Mesh(new T.BoxGeometry(0.15,0.105,0.25),matTaco);
        taco.position.set(Math.cos(a)*0.51,Math.sin(a)*0.51,0);taco.rotation.z=a+Math.PI/2;g.add(taco);
      }
      for(var side=-1;side<=1;side+=2){
        var z=side*0.135, llanta=new T.Mesh(new T.TorusGeometry(0.305,0.018,7,32),matMetal);
        llanta.position.z=z;g.add(llanta);
        var disco=new T.Mesh(new T.CylinderGeometry(0.235,0.235,0.022,32),matAcero);
        disco.rotation.x=Math.PI/2;disco.position.z=side*0.12;g.add(disco);
        var bordeDisco=new T.Mesh(new T.TorusGeometry(0.205,0.012,6,24),matMetal);
        bordeDisco.position.z=side*0.137;g.add(bordeDisco);
        for(var s=0;s<10;s++){
          var aa=s*Math.PI*2/10+(side<0?0.12:0), p1=[Math.cos(aa)*0.075,Math.sin(aa)*0.075,side*0.15],
            p2=[Math.cos(aa+0.65)*0.29,Math.sin(aa+0.65)*0.29,side*0.15];
          barra(g,p1,p2,0.006,matMetal);
        }
      }
      var buje=new T.Mesh(new T.CylinderGeometry(0.075,0.075,0.34,16),matMetal);buje.rotation.x=Math.PI/2;g.add(buje);
      return g;
    }
    var ruedaTrasera=rueda(-0.96), ruedaDelantera=rueda(1.12);
    var sombra=new T.Mesh(new T.CircleGeometry(1.28,40),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.48,depthWrite:false}));
    sombra.rotation.x=-Math.PI/2;sombra.scale.set(1,0.34,1);sombra.position.set(0,0.018,0);escena.add(sombra);
    caja(moto,-0.05,0.79,0,0.52,0.42,0.42,matAcero,-0.08);
    caja(moto,-0.05,0.79,0.22,0.42,0.3,0.035,matMetal,-0.08);
    for(var fin=0;fin<5;fin++)caja(moto,-0.05,0.63+fin*0.065,0.245,0.39,0.018,0.045,matAcero,-0.08);
    barra(moto,[-0.96,0.55,0],[-0.22,0.78,0],0.035,matAcero);
    barra(moto,[-0.22,0.78,0],[0.2,0.75,0],0.035,matMetal);
    barra(moto,[0.2,0.75,0],[1.12,0.55,0],0.035,matAcero);
    barra(moto,[-0.86,0.95,0],[-0.42,1.38,0],0.027,matMetal);
    barra(moto,[-0.42,1.38,0],[0.42,1.4,0],0.025,matMetal);
    barra(moto,[0.42,1.4,0],[0.82,1.09,0],0.04,matMetal);
    barra(moto,[0.82,1.09,0],[1.12,0.55,0],0.035,matMetal);
    var horquilla=new T.Group();horquilla.position.set(0.58,1.36,0);moto.add(horquilla);
    barra(horquilla,[0,0.02,-0.17],[0.55,-0.81,-0.17],0.035,matMetal);
    barra(horquilla,[0,0.02,0.17],[0.55,-0.81,0.17],0.035,matMetal);
    barra(horquilla,[0.13,-0.2,-0.17],[0.44,-0.69,-0.17],0.052,matAcero);
    barra(horquilla,[0.13,-0.2,0.17],[0.44,-0.69,0.17],0.052,matAcero);
    var manillar=new T.Group();manillar.position.set(0.57,1.39,0);moto.add(manillar);
    var barraManillar=new T.Mesh(new T.CylinderGeometry(0.023,0.023,0.78,10),matMetal);barraManillar.rotation.x=Math.PI/2;manillar.add(barraManillar);
    caja(manillar,0,0,-0.37,0.14,0.055,0.13,matGoma);
    caja(manillar,0,0,0.37,0.14,0.055,0.13,matGoma);
    caja(moto,-0.51,1.39,0,0.62,0.16,0.34,matNegro,-0.04);
    caja(moto,-0.08,1.45,0,0.54,0.31,0.42,matPlastico,-0.14);
    caja(moto,0.08,1.57,0,0.33,0.13,0.37,matPlasticoClaro,-0.14);
    caja(moto,-1.01,1.11,0,0.6,0.12,0.4,matPlastico,-0.08);
    caja(moto,1.12,1.12,0,0.68,0.11,0.42,matPlasticoClaro,0.05);
    caja(moto,0.82,1.22,0,0.3,0.26,0.31,matPlastico,-0.2);
    caja(moto,0.91,1.22,0.17,0.11,0.12,0.035,brillo);
    caja(moto,0.91,1.22,-0.17,0.11,0.12,0.035,brillo);
    var tuboEscape=barra(moto,[-0.72,0.92,0.27],[-0.13,1.02,0.27],0.055,matMetal);
    tuboEscape.material=matMetal;
    var silenciador=new T.Mesh(new T.CylinderGeometry(0.075,0.07,0.46,12),matAcero);
    silenciador.rotation.z=Math.PI/2;silenciador.position.set(-0.67,1.02,0.27);moto.add(silenciador);
    caja(moto,-0.47,0.86,0.25,0.24,0.08,0.12,matNegro);
    var piloto=new T.Group();moto.add(piloto);
    var torso=new T.Mesh(new T.SphereGeometry(0.3,16,12),matTraje);torso.scale.set(0.78,1.25,0.8);torso.position.set(-0.05,1.84,0);torso.rotation.z=-0.32;piloto.add(torso);
    caja(piloto,0.03,1.8,0.2,0.23,0.37,0.1,matPlastico,-0.32);
    caja(piloto,0.03,1.8,-0.2,0.23,0.37,0.1,matPlastico,-0.32);
    barra(piloto,[-0.18,1.66,0.16],[0.19,1.22,0.18],0.105,matTraje);
    barra(piloto,[0.19,1.22,0.18],[-0.03,0.93,0.2],0.075,matNegro);
    barra(piloto,[-0.18,1.66,-0.16],[0.19,1.22,-0.18],0.105,matTraje);
    barra(piloto,[0.19,1.22,-0.18],[-0.03,0.93,-0.2],0.075,matNegro);
    barra(piloto,[0.08,1.88,0.2],[0.54,1.52,0.26],0.075,matTraje);
    barra(piloto,[0.54,1.52,0.26],[0.62,1.42,0.27],0.05,matNegro);
    barra(piloto,[0.08,1.88,-0.2],[0.54,1.52,-0.26],0.075,matTraje);
    barra(piloto,[0.54,1.52,-0.26],[0.62,1.42,-0.27],0.05,matNegro);
    var casco=new T.Mesh(new T.SphereGeometry(0.255,20,16),matCasco);casco.scale.set(1.08,0.92,0.96);casco.position.set(0.24,2.2,0);piloto.add(casco);
    caja(piloto,0.39,2.2,0,0.16,0.09,0.43,matVisor,-0.1);
    caja(piloto,0.41,2.13,0,0.2,0.035,0.37,matPlasticoClaro,-0.1);
    caja(piloto,0.43,2.2,0.22,0.11,0.055,0.035,matVerde,-0.1);
    caja(piloto,0.43,2.2,-0.22,0.11,0.055,0.035,matVerde,-0.1);
    caja(piloto,-0.1,1.57,0,0.32,0.13,0.42,matPlasticoClaro,-0.25);
    var camara=new T.PerspectiveCamera(34,1,0.1,30);
    if(tipo==="roll"){camara.position.set(-4.2,1.9,0.12);camara.lookAt(-0.12,1.17,0);}
    else{camara.position.set(0.12,1.65,5.1);camara.lookAt(0.08,1.2,0);}
    return {scene:escena,camera:camara,pivot:pivote,front:ruedaDelantera,rear:ruedaTrasera,steering:manillar,glow:brillo,roll:0,pitch:0,speed:0,wheelAngle:0};
  }
  function actualizarModelo3D(record,m) {
    var modelo=record.modelo;
    if(!modelo)return;
    modelo.roll=Number.isFinite(m.roll)?m.roll:0;
    modelo.pitch=Number.isFinite(m.pitch)?m.pitch:0;
    modelo.speed=Number.isFinite(m.spd)?Math.max(-120,Math.min(120,m.spd)):0;
    modelo.steering.rotation.y=Number.isFinite(m.s)?Math.max(-100,Math.min(100,m.s))*0.003:0;
    if(record.tipo==="roll"){modelo.pivot.rotation.set(modelo.roll*Math.PI/180,0,0);}
    else{modelo.pivot.rotation.set(0,0,-modelo.pitch*Math.PI/180);}
    var intensidad=Math.min(1,Math.max(Math.abs(modelo.roll)/60,Math.abs(modelo.pitch)/45));
    modelo.glow.emissive.setHex(intensidad>=0.85?0xff3048:intensidad>=0.6?0xff8a2c:0x00cfee);
  }
  function prepararRenderizador3D(record) {
    if(!three || record.renderer || record.error)return;
    try {
      var ancho=Math.max(1,record.vehicle.clientWidth), alto=Math.max(1,record.vehicle.clientHeight);
      var renderer=new three.WebGLRenderer({canvas:record.canvas,alpha:true,antialias:true,powerPreference:"low-power",preserveDrawingBuffer:false});
      record.renderer=renderer;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
      renderer.setClearColor(0x000000,0);renderer.setSize(ancho,alto,false);
      renderer.outputColorSpace=three.SRGBColorSpace;
      renderer.domElement.className="ble-telemetry-3d-canvas";renderer.domElement.setAttribute("aria-hidden","true");
      record.width=ancho;record.height=alto;
      record.modelo=modeloMoto3D(three,record.tipo);actualizarModelo3D(record,record.muestra||{});
    } catch(err) {
      if(record.renderer){record.renderer.dispose();record.renderer=null;}
      record.error=true;record.vehicle.classList.remove("ble-3d-active");
      console.error("No se pudo crear el visor 3D de telemetría; se mantiene el SVG:",err);
    }
  }
  function retirarVista3D(record) {
    if(observerVistas3D)observerVistas3D.unobserve(record.section);
    if(record.renderer){record.renderer.dispose();record.renderer=null;}
    record.vehicle.classList.remove("ble-3d-active");
    if(record.canvas&&record.canvas.parentNode)record.canvas.remove();
  }
  function retirarVistas3D(destino) {
    vistas3D=vistas3D.filter(function(record){
      if(destino.contains(record.section))return true;
      retirarVista3D(record);return false;
    });
    detenerFrame3D();
  }
  function instalarObservadores3D() {
    if(observadoresListos3D)return;
    var dialogo=document.getElementById("departamentoTelemetria");
    if(!dialogo)return;
    observadoresListos3D=true;
    if("IntersectionObserver" in window){
      observerVistas3D=new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          var record=vistas3D.find(function(item){return item.section===entry.target;});
          if(record)record.intersecta=entry.isIntersecting&&entry.intersectionRatio>0.02;
        });
        sincronizarVisibilidad3D();
      },{threshold:[0,0.02,0.1]});
      vistas3D.forEach(function(record){observerVistas3D.observe(record.section);});
    }
    if("MutationObserver" in window){
      observerEstado3D=new MutationObserver(sincronizarVisibilidad3D);
      observerEstado3D.observe(dialogo,{attributes:true,attributeFilter:["style","hidden"]});
      ["bleVistaVivo","blePanelP"].forEach(function(id){
        var elemento=document.getElementById(id);
        if(elemento)observerEstado3D.observe(elemento,{attributes:true,attributeFilter:["style","hidden"]});
      });
      document.querySelectorAll(".modal,.cam-modal,.ingeniero-modal").forEach(function(elemento){
        if(elemento!==dialogo)observerEstado3D.observe(elemento,{attributes:true,attributeFilter:["style","hidden"]});
      });
    }
    document.addEventListener("visibilitychange",sincronizarVisibilidad3D);
    window.addEventListener("pagehide",detenerFrame3D);
    window.addEventListener("pageshow",sincronizarVisibilidad3D);
    window.addEventListener("resize",sincronizarVisibilidad3D,{passive:true});
    window.addEventListener("scroll",sincronizarVisibilidad3D,{passive:true,capture:true});
  }
  function vistaTelemetriaVisible3D() {
    var dialogo=document.getElementById("departamentoTelemetria");
    var vivo=document.getElementById("bleVistaVivo"), panel=document.getElementById("blePanelP");
    if(document.visibilityState!=="visible" || !dialogo || getComputedStyle(dialogo).display==="none" ||
      !vivo || vivo.hidden || !panel || panel.hidden)return false;
    var otros=Array.prototype.slice.call(document.querySelectorAll(".modal,.cam-modal,.ingeniero-modal"));
    return !otros.some(function(elemento){return elemento!==dialogo && getComputedStyle(elemento).display!=="none";});
  }
  function visibleEnViewport3D(elemento) {
    var rect=elemento.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.right>0&&rect.top<window.innerHeight&&rect.left<window.innerWidth;
  }
  function detenerFrame3D() {
    if(raf3D){cancelAnimationFrame(raf3D);raf3D=0;}
    ultimoFrame3D=0;
  }
  function renderizarFrame3D(tiempo) {
    raf3D=0;
    if(!vistaTelemetriaVisible3D())return;
    var activos=vistas3D.filter(function(record){return record.renderer&&record.intersecta&&visibleEnViewport3D(record.section);});
    if(!activos.length)return;
    if(tiempo-ultimoFrame3D>=1000/30){
      var dt=ultimoFrame3D?Math.min(0.08,(tiempo-ultimoFrame3D)/1000):0;
      ultimoFrame3D=tiempo;
      activos.forEach(function(record){
        var ancho=Math.max(1,record.vehicle.clientWidth), alto=Math.max(1,record.vehicle.clientHeight);
        if(ancho!==record.width||alto!==record.height){
          record.width=ancho;record.height=alto;record.renderer.setSize(ancho,alto,false);
          record.modelo.camera.aspect=ancho/alto;record.modelo.camera.updateProjectionMatrix();
        }
        record.modelo.wheelAngle+=record.modelo.speed/3.6/0.54*dt;
        record.modelo.front.rotation.z=-record.modelo.wheelAngle;
        record.modelo.rear.rotation.z=-record.modelo.wheelAngle;
        try{record.renderer.render(record.modelo.scene,record.modelo.camera);}
        catch(err){
          record.error=true;retirarVista3D(record);
          console.error("Se detuvo el renderizado 3D de telemetría; se mantiene el SVG:",err);
        }
      });
    }
    if(vistas3D.some(function(record){return record.renderer&&record.intersecta;}))raf3D=requestAnimationFrame(renderizarFrame3D);
  }
  function cargarThree3D() {
    if(threePromise||threeFailed)return;
    threePromise=import(threeUrl).then(function(modulo){
      three=modulo;
      sincronizarVisibilidad3D();
    }).catch(function(err){
      threeFailed=true;
      console.error("No se pudo cargar Three.js; se conserva la ilustración vectorial SVG:",err);
    });
  }
  function sincronizarVisibilidad3D() {
    if(!observadoresListos3D)return;
    var activa=vistaTelemetriaVisible3D(), hayVisible=false;
    vistas3D.forEach(function(record){
      record.intersecta=observerVistas3D?
        record.intersecta&&visibleEnViewport3D(record.section):visibleEnViewport3D(record.section);
      var visible=activa&&record.intersecta;
      if(visible)hayVisible=true;
      if(visible&&!record.renderer&&!record.error&&three)prepararRenderizador3D(record);
      var usar3D=visible&&!!record.renderer;
      record.vehicle.classList.toggle("ble-3d-active",usar3D);
      record.vehicle.style.transform=usar3D?"none":
        "rotate("+(record.tipo==="roll"?record.muestra.roll:-record.muestra.pitch)+"deg)";
    });
    if(!activa||!hayVisible){detenerFrame3D();ultimoFrame3D=0;return;}
    if(!three&&!threeFailed)cargarThree3D();
    if(three&&vistas3D.some(function(record){return record.renderer&&record.intersecta;})&&!raf3D){
      raf3D=requestAnimationFrame(renderizarFrame3D);
    }
  }
  function sincronizarVistas3D(destino,esCoche,m) {
    if(esCoche)return;
    destino.querySelectorAll(".ble-night-view").forEach(function(section){
      var vehicle=section.querySelector(".ble-night-vehicle"), tipo=section.classList.contains("ble-night-roll")?"roll":"pitch";
      var record=vistas3D.find(function(item){return item.section===section;});
      if(!record){
        var canvas=document.createElement("canvas");
        canvas.className="ble-telemetry-3d-canvas";canvas.setAttribute("aria-hidden","true");
        vehicle.appendChild(canvas);
        record={section:section,vehicle:vehicle,tipo:tipo,canvas:canvas,intersecta:false,renderer:null,modelo:null,error:false,muestra:{}};
        vistas3D.push(record);
        if(observerVistas3D)observerVistas3D.observe(section);
      }
      record.muestra=m;
      actualizarModelo3D(record,m);
    });
    instalarObservadores3D();sincronizarVisibilidad3D();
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
      retirarVistas3D(destino);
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
    sincronizarVistas3D(destino,esCoche,m);
  }
  var peakHoldRoll=0, peakHoldPitch=0, maxRollAnterior=null;
  function arcoLed(escala) {
    function punto(angulo,radio) {
      var rad=angulo*Math.PI/180;
      return {x:130+Math.sin(rad)*radio,y:130-Math.cos(rad)*radio};
    }
    var segmentos="", marcas="";
    for(var a=-135;a<=135;a+=5) {
      var interior=punto(a,82), exterior=punto(a,94);
      segmentos+='<path class="ble-gauge-segment" data-angle="'+a+'" d="M'+interior.x.toFixed(1)+' '+interior.y.toFixed(1)+' L'+exterior.x.toFixed(1)+' '+exterior.y.toFixed(1)+'"/>';
      if(a%45===0) {
        var etiqueta=Math.round(a/135*escala), pos=punto(a,111);
        marcas+='<text x="'+pos.x.toFixed(1)+'" y="'+(pos.y+3).toFixed(1)+'" text-anchor="middle">'+(etiqueta>0?"+":"")+etiqueta+'°</text>';
      }
    }
    var inicio=punto(-135,88), fin=punto(135,88);
    return '<svg class="ble-night-arc ble-led-gauge" viewBox="0 0 260 260" role="img" aria-label="Arco LED graduado de actitud">'+
      '<path class="ble-gauge-track" d="M'+inicio.x.toFixed(1)+' '+inicio.y.toFixed(1)+' A88 88 0 1 1 '+fin.x.toFixed(1)+' '+fin.y.toFixed(1)+'"/>'+
      '<g class="ble-gauge-segments">'+segmentos+'</g><g class="ble-gauge-ticks">'+marcas+'</g>'+
      '<path class="ble-night-max-a ble-gauge-peak" d="M130 31 l-7 -16 h14z"/>'+
      '<path class="ble-night-current ble-gauge-current" d="M130 43 l-6 -13 h12z"/>'+
      '</svg>';
  }
  function dibujarArcosLed(destino,m,esCoche,maxRoll) {
    var plantilla="led-gauge-"+(esCoche?"coche":"moto");
    if(destino.dataset.plantilla!==plantilla) {
      destino.dataset.plantilla=plantilla;
      function visor(tipo,titulo,escala) {
        return '<section class="ble-night-view ble-night-'+tipo+'" aria-label="'+titulo+'">'+
          '<div class="ble-night-view-title">'+titulo+'</div>'+arcoLed(escala)+
          '<div class="ble-night-readout"><strong class="ble-gauge-value">--.-°</strong><span class="ble-gauge-direction">SIN DATOS</span></div>'+
          '<div class="ble-night-max"><span>PEAK HOLD</span><b>--.-°</b></div>'+
          (tipo==="roll"?'<span class="ble-night-transfer" aria-label="Transferencia de fuerzas G" hidden></span>':'<div class="ble-night-yaw"></div>')+
          '</section>';
      }
      destino.innerHTML=visor("roll","INCLINACIÓN · ROLL",60)+visor("pitch","CABECEO · PITCH",45);
    }
    if(!Number.isFinite(maxRoll)||(maxRollAnterior!==null&&maxRoll<maxRollAnterior)) {
      peakHoldRoll=0;
      peakHoldPitch=0;
    }
    maxRollAnterior=Number.isFinite(maxRoll)?maxRoll:null;
    if(Number.isFinite(m.roll)&&Math.abs(m.roll)>Math.abs(peakHoldRoll))peakHoldRoll=m.roll;
    if(Number.isFinite(m.pitch)&&Math.abs(m.pitch)>Math.abs(peakHoldPitch))peakHoldPitch=m.pitch;
    function firmado(v) {
      return Number.isFinite(v)?(v>0?"+":"")+v.toFixed(1)+"°":"--.-°";
    }
    function actualizar(tipo,v,escala,pico,negativo,positivo) {
      var vista=destino.querySelector(".ble-night-"+tipo), magnitud=Number.isFinite(v)?Math.abs(v):0;
      var angulo=Number.isFinite(v)?Math.max(-135,Math.min(135,v/escala*135)):0;
      var lectura=vista.querySelector(".ble-gauge-value");
      lectura.textContent=firmado(v);
      vista.querySelector(".ble-gauge-direction").textContent=Number.isFinite(v)?(v===0?"NIVEL":v<0?negativo:positivo):"SIN DATOS";
      vista.querySelector(".ble-night-current").style.display=Number.isFinite(v)?"":"none";
      vista.querySelector(".ble-night-current").setAttribute("transform","rotate("+angulo+" 130 130)");
      vista.querySelectorAll(".ble-gauge-segment").forEach(function(segmento) {
        var posicion=Number(segmento.dataset.angle), encendido=Number.isFinite(v)&&(angulo>0?posicion>=0&&posicion<=angulo:angulo<0?posicion<=0&&posicion>=angulo:false);
        var nivel=Math.abs(posicion)/135;
        var color=nivel>=.82?"#ff3048":nivel>=.55?"#ff922b":"#00e676";
        segmento.style.stroke=encendido?color:"#1a2a35";
        segmento.style.filter=encendido?"drop-shadow(0 0 4px "+color+")":"none";
      });
      var marca=vista.querySelector(".ble-gauge-peak");
      var anguloPico=Number.isFinite(pico)?Math.max(-135,Math.min(135,pico/escala*135)):0;
      marca.style.display=Number.isFinite(pico)&&Math.abs(pico)>.05?"":"none";
      marca.setAttribute("transform","rotate("+anguloPico+" 130 130)");
      vista.querySelector(".ble-night-max b").textContent=firmado(pico);
      vista.classList.toggle("ble-angle-warning",magnitud/escala>=.6&&magnitud/escala<.85);
      vista.classList.toggle("ble-angle-danger",magnitud/escala>=.85);
    }
    actualizar("roll",m.roll,60,peakHoldRoll,"IZQ","DER");
    actualizar("pitch",m.pitch,45,peakHoldPitch,"BAJADA","SUBIDA");
    var transferencia=destino.querySelector(".ble-night-transfer");
    transferencia.hidden=!esCoche||!Number.isFinite(m.gx)||!Number.isFinite(m.gy);
    if(!transferencia.hidden)transferencia.style.transform="translate("+Math.max(-20,Math.min(20,-m.gy*10))+"px,"+Math.max(-20,Math.min(20,m.gx*10))+"px)";
    var radar=destino.parentNode.querySelector(".ble-night-radar"), puntoRadar=radar&&radar.querySelector(".ble-night-radar-dot");
    if(puntoRadar) {
      var gx=Number.isFinite(m.gx)?m.gx:0, gy=Number.isFinite(m.gy)?m.gy:0;
      puntoRadar.style.transform="translate(-50%,-50%) translate("+Math.max(-48,Math.min(48,gy/3*48))+"px,"+Math.max(-48,Math.min(48,-gx/3*48))+"px)";
      puntoRadar.dataset.overload=String(Math.sqrt(gx*gx+gy*gy)>=3);
      puntoRadar.setAttribute("aria-label","Fuerza G longitudinal "+valor(m.gx,"G")+", lateral "+valor(m.gy,"G"));
    }
    destino.querySelector(".ble-night-yaw").textContent=esCoche?"GIRO "+valor(m.yaw,"°/s")+" · RUMBO "+valor(m.hdg,"°"):"";
  }
  function dibujar(destino,m,disc,maxRoll) {
    if(!destino)return;
    m=m||{};
    var esCoche=coche(disc), plantilla=esCoche?"coche":"moto";
    if(destino.id==="bleActitud"){dibujarArcosLed(destino,m,esCoche,maxRoll);return;}
    if(destino.dataset.plantilla!==plantilla){
      destino.dataset.plantilla=plantilla;
      var silueta=esCoche ?
        '<svg class="ble-silueta-svg" viewBox="0 0 180 110" aria-label="Coche RC"><path d="M24 80 L34 53 53 42 68 23 119 23 140 43 154 52 159 80Z" fill="#d7e4e6" stroke="#efffff" stroke-width="3"/><path d="M65 42 L73 28 114 28 129 42Z" fill="#183444"/><path d="M41 54 L137 54 148 72 32 72Z" fill="#15d4a0"/><path d="M41 61 L62 61 M120 61 L141 61" stroke="#e9fff8" stroke-width="5"/><g class="ble-rueda-izq"><rect x="19" y="67" width="20" height="28" rx="5" fill="#10151b" stroke="#809098"/></g><g class="ble-rueda-der"><rect x="142" y="67" width="20" height="28" rx="5" fill="#10151b" stroke="#809098"/></g></svg>' :
        svgMotoLateral();
      destino.innerHTML='<div class="ble-visual"><div class="ble-horizonte"></div><svg class="ble-arco" viewBox="0 0 320 150" aria-hidden="true"><path d="M52 119 A125 125 0 0 1 268 119" fill="none" stroke="#58707d" stroke-width="2"/><g fill="#a8bdc4" font-size="10" text-anchor="middle"><text x="44" y="135">−60°</text><text x="91" y="48">−30°</text><text x="160" y="23">0°</text><text x="229" y="48">+30°</text><text x="276" y="135">+60°</text></g><path d="M52 119 l9 -5 M96 42 l6 8 M160 30 v10 M224 42 l-6 8 M268 119 l-9 -5" stroke="#d7e7e9" stroke-width="2"/><path class="ble-max-a" d="M160 27 v12 M160 27 l-4 -5 h8z" fill="#ffc55e" stroke="#ffc55e" transform-origin="160 150"/><path class="ble-max-b" d="M160 27 v12 M160 27 l-4 -5 h8z" fill="#ffc55e" stroke="#ffc55e" transform-origin="160 150"/></svg><div class="ble-visual-chiffre"><small>INCLINACIÓN</small><strong class="ble-visual-roll">--</strong></div><div class="ble-visual-max"><small>MÁXIMA</small><strong class="ble-visual-maximum">--</strong></div><div class="ble-vehiculo"><div class="ble-vehiculo-pitch">'+silueta+'<span class="ble-transferencia" aria-label="Transferencia de fuerzas G" hidden></span></div></div><small class="ble-visual-dinamica"></small></div>';
      if(esCoche){
        var contenedor=destino.querySelector(".ble-vehiculo-pitch"), imagen=document.createElement("img");
        imagen.className="ble-silueta-imagen";imagen.alt="Coche RC";imagen.hidden=true;
        imagen.onload=function(){imagen.hidden=false;var svg=contenedor.querySelector(".ble-silueta-svg");if(svg)svg.hidden=true;};
        imagen.onerror=function(){imagen.remove();};
        contenedor.appendChild(imagen);imagen.src="assets/telemetria-coche.png";
      }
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
