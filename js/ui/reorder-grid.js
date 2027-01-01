/* Local pointer drag/drop component. Touch uses a grip so lists can still scroll. */
G.ReorderGrid=(()=>{
  function bind(root,{enabled=()=>true,onDrop=()=>{}}={}){
    let pending=null,ghost=null,target=null,blockClickUntil=0,raf=0,cursor=null,dirty=false;
    let halfW=0,halfH=0,panes=[],zones=[],useRects=false;
    function cacheGeometry(rect){
      halfW=rect.width/2;halfH=rect.height/2;
      panes=[...root.querySelectorAll('.squad-battle-scroll,.squad-warehouse-strip')].map(el=>({
        el,rect:el.getBoundingClientRect(),scroll0:el.scrollTop,scroll0X:el.scrollLeft
      }));
      // Reversed DOM order puts nested targets (unit) ahead of outer slots/containers, matching elementFromPoint().closest().
      zones=[...root.querySelectorAll('[data-squad-drop]')].reverse().map(el=>({
        el,drop:el.dataset.squadDrop,rect:el.getBoundingClientRect(),pane:panes.find(p=>p.el.contains(el))||null
      }));
      useRects=zones.some(z=>z.rect.width>0&&z.rect.height>0);
    }
    function dropAt(x,y){
      if(useRects){
        for(const z of zones){
          const p=z.pane;
          if(p&&(x<p.rect.left||x>p.rect.right||y<p.rect.top||y>p.rect.bottom))continue;
          const dx=p?p.el.scrollLeft-p.scroll0X:0,dy=p?p.el.scrollTop-p.scroll0:0;
          const r=z.rect;
          if(x>=r.left-dx&&x<=r.right-dx&&y>=r.top-dy&&y<=r.bottom-dy)return z.drop!=='locked'?z.el:null;
        }
        return null;
      }
      const hit=document.elementFromPoint(x,y)?.closest('[data-squad-drop]');
      return hit&&root.contains(hit)&&hit.dataset.squadDrop!=='locked'?hit:null;
    }
    function positionGhost(x,y){
      ghost.style.transform=`translate3d(${Math.round(x-halfW)}px,${Math.round(y-halfH)}px,0) rotate(-4deg)`;
    }
    function syncTarget(x,y){
      const next=dropAt(x,y);
      if(next!==target){target?.classList.remove('drop-target');target=next;target?.classList.add('drop-target');}
    }
    function step(){
      raf=0;if(!ghost||!cursor)return;
      if(dirty){dirty=false;positionGhost(cursor.x,cursor.y);}
      let scrolling=false;
      for(const p of panes){
        const r=p.rect;
        if(cursor.x>=r.left&&cursor.x<=r.right&&cursor.y>=r.top&&cursor.y<=r.bottom){
          const dy=cursor.y<r.top+36?-10:cursor.y>r.bottom-36?10:0;
          if(dy){const prev=p.el.scrollTop;p.el.scrollTop=prev+dy;scrolling=p.el.scrollTop!==prev;}
          break;
        }
      }
      syncTarget(cursor.x,cursor.y);
      if(scrolling)raf=requestAnimationFrame(step);
    }
    function clear(){
      cancelAnimationFrame(raf);raf=0;cursor=null;dirty=false;halfW=0;halfH=0;panes=[];zones=[];useRects=false;
      pending?.element.classList.remove('dragging');target?.classList.remove('drop-target');ghost?.remove();
      pending=null;ghost=null;target=null;document.body.classList.remove('squad-drag-active');
    }
    function down(e){
      if(e.button>0||!enabled())return;const item=e.target.closest('[data-drag-key]');
      if(!item||!root.contains(item)||e.pointerType==='touch'&&!e.target.closest('.squad-drag-handle'))return;
      pending={key:item.dataset.dragKey,element:item,x:e.clientX,y:e.clientY,pointer:e.pointerId};
    }
    function move(e){
      if(!pending||e.pointerId!==pending.pointer)return;
      if(!enabled()){clear();return;}
      if(!ghost&&Math.hypot(e.clientX-pending.x,e.clientY-pending.y)<7)return;
      e.preventDefault();
      if(!ghost){
        const rect=pending.element.getBoundingClientRect();
        cacheGeometry(rect);
        ghost=pending.element.cloneNode(true);ghost.classList.add('squad-drag-ghost');
        const originals=pending.element.querySelectorAll('canvas');ghost.querySelectorAll('canvas').forEach((cv,i)=>{cv.getContext('2d').drawImage(originals[i],0,0);});
        ghost.style.width=rect.width+'px';ghost.style.height=rect.height+'px';
        positionGhost(e.clientX,e.clientY);
        document.body.append(ghost);pending.element.classList.add('dragging');document.body.classList.add('squad-drag-active');
        cursor={x:e.clientX,y:e.clientY};dirty=false;syncTarget(e.clientX,e.clientY);
        raf=requestAnimationFrame(step);return;
      }
      cursor={x:e.clientX,y:e.clientY};dirty=true;
      if(!raf)raf=requestAnimationFrame(step);
    }
    function up(e){
      if(!pending||e.pointerId!==pending.pointer)return;
      const key=pending.key,dragged=!!ghost;
      const drop=dragged?dropAt(e.clientX,e.clientY)?.dataset.squadDrop:null;
      if(dragged){e.preventDefault();blockClickUntil=performance.now()+250;}clear();
      if(dragged&&drop&&enabled())onDrop(key,drop);
    }
    function cancel(){clear();}
    function click(e){if(performance.now()<blockClickUntil){e.preventDefault();e.stopImmediatePropagation();}}
    function key(e){if(e.key==='Escape'&&pending){e.preventDefault();e.stopImmediatePropagation();clear();}}
    root.addEventListener('pointerdown',down);root.addEventListener('click',click,true);
    window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);window.addEventListener('keydown',key,true);
    return {cancel,destroy(){clear();root.removeEventListener('pointerdown',down);root.removeEventListener('click',click,true);window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',cancel);window.removeEventListener('keydown',key,true);}};
  }
  return {bind};
})();
