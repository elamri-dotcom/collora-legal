(function(){
  // Phone menu
  var top=document.getElementById('top'),btn=top&&top.querySelector('.menu-btn');
  if(btn){
    var set=function(open){top.classList.toggle('open',open);btn.setAttribute('aria-expanded',open);btn.setAttribute('aria-label',open?'Close menu':'Open menu');};
    btn.addEventListener('click',function(){set(!top.classList.contains('open'));});
    top.querySelectorAll('.menu a').forEach(function(a){a.addEventListener('click',function(){set(false);});});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&top.classList.contains('open')){set(false);btn.focus();}});
  }
  // Sticky "Get" bar on phones: after the page head, hidden at the final call to action
  var bar=document.getElementById('bar'),head=document.querySelector('.head'),fin=document.querySelector('.final');
  if(!bar)return;
  var setBar=function(show){bar.classList.toggle('show',show);bar.inert=!show;};
  if(!('IntersectionObserver' in window)||!head||!fin){setBar(true);return;}
  var seen={head:true,fin:false};
  var io=new IntersectionObserver(function(es){
    es.forEach(function(e){seen[e.target===head?'head':'fin']=e.isIntersecting;});
    setBar(!seen.head&&!seen.fin);
  });
  io.observe(head);io.observe(fin);setBar(false);
})();
