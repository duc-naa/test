export class WeaponPanel {
  constructor(get,active,run){
    this.get=get;
    this.active=active;
    get('read-weapons').onclick=()=>run('weapons');
    get('weapon-seconds').oninput=()=>{active().weaponSeconds=get('weapon-seconds').value;this.render(active());};
    get('weapon-start').onclick=()=>run('weaponStart',{keys:active().weaponKeys||[],seconds:Number(get('weapon-seconds').value)});
    get('weapon-stop').onclick=()=>run('weaponStop');
  }
  render(record){
    const get=this.get,data=record.weaponData,rows=data?.weapons||[],cycle=data?.cycle;
    const busy=record.busy||record.battleReading||record.actionWaiting;
    const keys=record.weaponKeys??=[];
    const state=JSON.stringify([rows,keys,busy,cycle?.running]);
    if(this.record!==record||this.state!==state){
      const sameRecord=this.record===record;
      this.record=record;this.state=state;
      const list=get('weapon-list');
      const opened=sameRecord?new Set([...list.querySelectorAll('details[open]')].map(item=>item.dataset.key)):new Set();
      list.replaceChildren();
      if(!data){list.textContent='Đang chờ đọc vũ khí.';}
      else if(!rows.length){list.textContent='Chưa có vũ khí trong hành trang hoặc đang trang bị.';}
      for(const row of rows){
        const article=document.createElement('article'),label=document.createElement('label');
        const box=document.createElement('input'),text=document.createElement('span');
        label.className='check';box.type='checkbox';box.checked=keys.includes(row.key);
        const ambiguous=rows.filter(item=>item.key===row.key).length!==1;
        box.disabled=busy||Boolean(cycle?.running)||ambiguous;
        text.textContent=row.name+(row.worn?' · Đang trang bị':'')+(ambiguous?' · Trùng thuộc tính':'');
        box.onchange=()=>{
          record.weaponKeys=box.checked?[...keys,row.key]:keys.filter(key=>key!==row.key);
          this.render(record);
        };
        label.append(box,text);
        const details=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('pre');
        details.dataset.key=row.key;details.open=opened.has(row.key);
        summary.textContent='Chi tiết';body.textContent=row.description||'Game chưa cung cấp mô tả trang bị.';
        details.append(summary,body);article.append(label,details);list.append(article);
      }
    }
    if(document.activeElement!==get('weapon-seconds'))get('weapon-seconds').value=record.weaponSeconds??'3';
    const seconds=Number(get('weapon-seconds').value);
    const missing=keys.some(key=>rows.filter(row=>row.key===key).length!==1);
    get('weapon-order').textContent=keys.length?'Thứ tự lặp · '+keys.map(key=>rows.find(row=>row.key===key)?.name||'Món đã thay đổi').join(' → '):'';
    get('weapon-start').disabled=busy||Boolean(cycle?.running)||missing||keys.length<2||!Number.isFinite(seconds)||seconds<0.1||seconds>86400;
    get('weapon-stop').disabled=busy||!cycle?.running;
    get('read-weapons').disabled=busy;
    get('weapon-status').textContent=cycle?.error?'Đã dừng · '+cycle.error:cycle?.running?
      'Đang lặp · '+cycle.seconds+' giây giữa các lần đổi · Đã xác nhận '+cycle.changes+' lần':
      'Đã dừng. Thời gian được tính sau khi game xác nhận trang bị.';
  }
}
