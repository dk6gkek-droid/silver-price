/* V49.5: progressive enhancement; all destinations are native HTML links. */
(function(){
 const menu=document.querySelector(".st-menu");if(!menu)return;
 const toggle=menu.querySelector(".st-menu-toggle"),groups=Array.from(menu.querySelectorAll(".st-nav-group"));
 const desktop=window.matchMedia("(min-width:801px)");
 function closeGroups(except){for(const g of groups)if(g!==except)g.open=false}
 function sync(){closeGroups();menu.open=desktop.matches}
 sync();
 if(desktop.addEventListener)desktop.addEventListener("change",sync);else if(desktop.addListener)desktop.addListener(sync);
 for(const g of groups)g.addEventListener("toggle",()=>{if(g.open)closeGroups(g)});
 menu.addEventListener("toggle",()=>{if(!menu.open)closeGroups()});
 document.addEventListener("click",e=>{if(!menu.contains(e.target)){closeGroups();if(!desktop.matches)menu.open=false}});
 menu.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const g=groups.find(x=>x.open&&x.contains(document.activeElement))||groups.find(x=>x.open);if(g){g.open=false;g.querySelector("summary").focus()}else if(!desktop.matches&&menu.open){menu.open=false;toggle.focus()}else return;e.preventDefault();e.stopPropagation()});
 for(const a of menu.querySelectorAll("a[href]"))a.addEventListener("click",()=>{closeGroups();if(!desktop.matches)menu.open=false});
})();