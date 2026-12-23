// Presentation only. Existing controllers, storage, timers and game messages stay untouched.
const get=id=>document.getElementById(id);

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-password-toggle]');
  if(!button)return;
  const input=button.closest('.password-field')?.querySelector('input');
  if(!input)return;
  const revealed=input.type==='password';
  input.type=revealed?'text':'password';
  button.textContent=revealed?'Ẩn':'Hiện';
  button.setAttribute('aria-pressed',String(revealed));
  button.setAttribute('aria-label',revealed?'Ẩn mật khẩu':'Hiện mật khẩu');
});
document.addEventListener('reset',event=>{
  for(const button of event.target.querySelectorAll('[data-password-toggle]')){
    button.closest('.password-field').querySelector('input').type='password';
    button.textContent='Hiện';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Hiện mật khẩu');
  }
});

if(document.body.dataset.interface==='control'){
  const tabs=[...document.querySelectorAll('[data-view]')],panels=[...document.querySelectorAll('.workspace-page')];
  const mobile=matchMedia('(max-width:700px)');
  const orientation=()=>document.querySelector('[role="tablist"]').setAttribute('aria-orientation',mobile.matches?'horizontal':'vertical');
  mobile.addEventListener('change',orientation);orientation();
  const copy={overview:['Tổng quan','NHÂN VẬT & ĐIỀU KHIỂN','Theo dõi trạng thái, thao tác tại một nơi.'],map:['Mini map','VỊ TRÍ & MỤC TIÊU','Xem vị trí, chọn mục tiêu và điều hướng.'],travel:['Dịch chuyển','BẢN ĐỒ & KHU','Xem số người trong khu trước khi di chuyển.'],quests:['Nhiệm vụ','NPC & NHẬT KÝ','Nhận, theo dõi và trả nhiệm vụ.'],boss:['Săn Boss','THEO DÕI & MỤC TIÊU','Theo dõi boss, khu xuất hiện, HP và điều hướng.']};
  let view='overview',centeredFor=null;
  function activate(next,focus=false){
    if(!copy[next])return;view=next;
    get('ui-notice').hidden=true;
    for(const tab of tabs){const selected=tab.dataset.view===next;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;if(selected&&focus)tab.focus();}
    for(const panel of panels)panel.hidden=panel.id!=='ui-page-'+next;
    const [title,caption,hint]=copy[next];get('ui-view-title').textContent=title;get('ui-view-caption').textContent=caption;get('ui-view-hint').textContent=hint;
    // Let the existing canvas resize handler draw at its newly visible dimensions.
    requestAnimationFrame(()=>{
      window.dispatchEvent(new Event('resize'));
      const selected=get('sessions').querySelector('[aria-pressed="true"]');
      if(next==='travel'&&selected!==centeredFor&&!get('atlas-home').disabled){get('atlas-home').click();centeredFor=selected;}
    });
  }
  for(const tab of tabs){
    tab.addEventListener('click',()=>activate(tab.dataset.view));
    tab.addEventListener('keydown',event=>{
      const index=tabs.indexOf(tab);let next;
      if(['ArrowRight','ArrowDown'].includes(event.key))next=(index+1)%tabs.length;
      if(['ArrowLeft','ArrowUp'].includes(event.key))next=(index+tabs.length-1)%tabs.length;
      if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;
      if(next===undefined)return;event.preventDefault();if(!tabs[next].disabled)activate(tabs[next].dataset.view,true);
    });
  }
  function reflect(){
    const hidden=get('details').hidden;
    for(const tab of tabs)tab.disabled=hidden;
    get('details').setAttribute('aria-busy',String(get('session-state').textContent==='Đang xử lý'));
    if(hidden)get('ui-notice').hidden=true;
  }
  new MutationObserver(reflect).observe(get('details'),{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(reflect).observe(get('session-state'),{childList:true,characterData:true,subtree:true});
  new MutationObserver(()=>{get('ui-notice').hidden=true;}).observe(get('feedback'),{childList:true,characterData:true,subtree:true});
  reflect();activate(view);
  const battleTone=()=>{
    const status=get('battle-state'),text=status.textContent;
    status.dataset.tone=text.startsWith('Đã bật')?'running':text.startsWith('Đã tắt')?'stopped':text.startsWith('Chưa xác nhận:')?'error':'pending';
  };
  new MutationObserver(battleTone).observe(get('battle-state'),{childList:true,characterData:true,subtree:true});battleTone();

}
