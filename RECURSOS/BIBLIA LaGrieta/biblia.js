(function(){
var D,root,drawer,loco,lastFocus,onHash,onKey,handlers=[];
function e(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ul(a){return '<ul>'+(a||[]).map(function(x){return '<li>'+e(x)+'</li>'}).join('')+'</ul>'}
function q(s){return root.querySelector(s)}
function view(n){return q('[data-view='+n+']')}
function build(){
  var b=D.brochure;
  var tk=(b.ticker||[]).concat(b.ticker||[]).map(function(t){return '<span>'+e(t)+'</span>'}).join('');
  view('brochure').innerHTML='<div class="lgb-hero"><span class="lgb-stamp" aria-hidden="true">'+e(b.stamp||'')+'</span><h1 data-t="'+e(b.headline)+'">'+e(b.headline)+'</h1><p>'+e(b.subhead)+'</p><label class="lgb-salto"><span>'+e(b.sliderLabel||'')+'</span><input type="range" min="0" max="100" value="0" aria-label="Salto temporal"><output>ayer</output></label><button class="lgb-cta" data-go="pasillo" aria-label="Entrar al pasillo">'+e(b.ctaLabel)+'</button></div><div class="lgb-ticker" aria-hidden="true"><div>'+tk+'</div></div><details class="lgb-fine"><summary>Ver letra chica</summary><p>'+e(b.finePrint)+'</p></details>';
  var rg=q('.lgb-salto input'),ou=q('.lgb-salto output'),h1=q('.lgb-hero h1');
  if(rg){on(rg,'input',function(){var v=+rg.value;ou.textContent=v?('ayer −'+v):'ayer';if(h1){h1.style.setProperty('--g',(v/12)+'px');h1.classList.toggle('glitch',v>0)}})}
  var cards=D.nodos.map(function(n){return '<button role="listitem" class="lgb-card" data-nudo="'+n.id+'" aria-pressed="false" aria-label="Abrir nudo '+n.id+'"><span class="n">'+n.id+'</span><span><span class="t">'+e(n.title)+'</span><br><span class="e">'+e(n.epoch)+'</span></span></button>'});
  var locoCard='<button role="listitem" class="lgb-card loco" data-loco="1" aria-label="Abrir El Loco (Limbo)"><span class="n">&#9790;</span><span><span class="t">'+e(D.loco.title)+'</span><br><span class="e">Túnel entre eras</span></span></button>';
  var at=D.loco.afterNudo;cards.splice(at==null?cards.length:Math.min(at+1,cards.length),0,locoCard);
  view('pasillo').innerHTML='<h2>El pasillo</h2><p class="lgb-lede">Cada carta es una habitación de la historia. Tocás una, volvés, y el presente se corre un poco. La carta violeta —El Loco— no es un año: es el túnel entre años. Deslizá y abrí.</p><div class="lgb-rail" role="list" aria-label="Cartas del pasillo">'+cards.join('')+'</div>';
  view('contrato').innerHTML='<h2>Leer la biblia</h2><p class="lgb-lede">'+e(D.meta.subtitle)+'</p>'+D.contratos.map(function(c){return '<div class="lgb-acc" data-c="'+c.id+'"><button aria-expanded="false" data-toggle="'+c.id+'">'+e(c.title)+'<span aria-hidden="true">+</span></button><div>'+c.body.map(function(p){return '<p>'+e(p)+'</p>'}).join('')+ul(c.bullets)+'</div></div>'}).join('');
  var B=window.LA_GRIETA_BRUTOS||{};
  var keys=['esencia','archivo'];
  view('mas').innerHTML='<h2>Leer más…</h2><p class="lgb-lede">Material de taller: más denso, más largo, sin maquillar. Embebido acá para que funcione con doble click (sin servidor). Si tenés los <code>.md</code> al lado, también podés abrirlos como archivo.</p>'+
    keys.map(function(k){var x=B[k];if(!x)return '<p class="lgb-lede">Falta <code>biblia-brutos.js</code> ('+k+').</p>';
      return '<div class="lgb-acc lgb-bruto-acc" data-c="bruto-'+k+'"><button aria-expanded="false" data-toggle="bruto-'+k+'">'+e(x.title)+'<span aria-hidden="true">+</span></button><div><p class="lgb-lede">'+e(x.blurb)+'</p>'+
        (x.filename?'<p><a class="lgb-file" href="'+e(x.filename)+'" download="'+e(x.filename)+'">Abrir / bajar <code>'+e(x.filename)+'</code></a></p>':'')+
        '<pre class="lgb-bruto" tabindex="0">'+e(x.text)+'</pre></div></div>';
    }).join('');
  q('[data-slot=footer]').textContent=D.meta.toneNote;
  loco.innerHTML='<div><button class="lgb-x" data-close="1" aria-label="Cerrar">Cerrar</button><h2>'+e(D.loco.title)+'</h2><p>'+e(D.loco.oneLiner)+'</p>'+ul(D.loco.bullets)+'</div>';
}
function sel(n){[].forEach.call(root.querySelectorAll('.lgb-card[data-nudo]'),function(c){c.setAttribute('aria-pressed',String(c.getAttribute('data-nudo')===String(n)))})}
function openNudo(i){
  var n=D.nodos[i];if(!n)return;sel(i);
  drawer.innerHTML='<button class="lgb-x" data-close="1" aria-label="Cerrar panel">Cerrar</button><h2>'+e(n.title)+'</h2><h3>Época blanda</h3><p>'+e(n.epoch)+'</p><h3>Una frase</h3><p>'+e(n.oneLiner)+'</p><h3>Minicontrato</h3>'+ul(n.contract)+(n.factionEcho?'<h3>Eco faccional</h3><p>'+e(n.factionEcho)+'</p>':'')+(n.fogNote?'<h3>Nota arcilla / niebla</h3><p>'+e(n.fogNote)+'</p>':'');
  drawer.classList.add('on');drawer.focus();
}
function closeAll(){drawer.classList.remove('on');loco.classList.remove('on');sel(-1);
  if(/^#(nudo|loco)/.test(location.hash))history.replaceState(null,'','#pasillo');if(lastFocus&&lastFocus.focus)lastFocus.focus()}
function route(){
  var h=(location.hash||'#brochure').slice(1).split('/'),k=h[0],a=h[1],v=k;
  if(k==='nudo'||k==='loco')v='pasillo';if(['brochure','pasillo','contrato','mas'].indexOf(v)<0)v='brochure';
  [].forEach.call(root.querySelectorAll('.lgb-view'),function(s){s.classList.toggle('on',s.getAttribute('data-view')===v)});
  [].forEach.call(root.querySelectorAll('.lgb-nav a'),function(l){var dv=l.getAttribute('data-v');var cur=(k==='nudo'||k==='loco')?'pasillo':k;dv===cur?l.setAttribute('aria-current','page'):l.removeAttribute('aria-current')});
  drawer.classList.remove('on');loco.classList.remove('on');
  if(k==='nudo')openNudo(+a);
  if(k==='loco'){loco.classList.add('on');loco.querySelector('button').focus()}
  if(k==='contrato'&&a){var el=q('[data-c='+a+']');if(el){setOpen(el,true);el.scrollIntoView({block:'center'})}}
  if(k==='mas'&&a){var el2=q('[data-c=bruto-'+a+']');if(el2){setOpen(el2,true);el2.scrollIntoView({block:'center'})}}
}
function setOpen(el,o){el.classList.toggle('open',o);el.firstChild.setAttribute('aria-expanded',String(o));el.firstChild.lastChild.textContent=o?'−':'+'}
function on(t,ev,fn){t.addEventListener(ev,fn);handlers.push([t,ev,fn])}
window.LaGrietaBiblia={
  init:function(el){
    D=window.LA_GRIETA_BIBLIA;if(!D){console.error('Falta biblia-data.js');return}this.destroy();root=el||document.getElementById('lagrieta-biblia-root');if(!root)return;
    drawer=q('.lgb-drawer');loco=q('.lgb-loco');build();
    on(root,'click',function(ev){var t=ev.target.closest('[data-nudo],[data-loco],[data-close],[data-toggle],[data-go]');if(!t)return;
      if(t.hasAttribute('data-nudo')){lastFocus=t;location.hash='#nudo/'+t.getAttribute('data-nudo')}
      else if(t.hasAttribute('data-loco')){lastFocus=t;location.hash='#loco'}
      else if(t.hasAttribute('data-close'))closeAll();
      else if(t.hasAttribute('data-go'))location.hash='#'+t.getAttribute('data-go');
      else{var a=t.parentNode;setOpen(a,!a.classList.contains('open'))}});
    on(document,'keydown',function(ev){if(ev.key==='Escape')closeAll()});
    on(window,'hashchange',route);route();
  },
  destroy:function(){handlers.forEach(function(h){h[0].removeEventListener(h[1],h[2])});handlers=[];if(root)root.querySelectorAll('.lgb-view').forEach(function(s){s.innerHTML=''})}
};
})();
