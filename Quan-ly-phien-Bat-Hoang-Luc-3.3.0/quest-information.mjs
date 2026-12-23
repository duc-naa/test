export function questInfoKey(quest) {
  if(!quest)return '';
  return Number.isInteger(quest.id)?'id:'+quest.id:'name:'+quest.category+'|'+quest.name;
}

export function questInformation(quest,directory=[]) {
  if(!quest)return null;
  const matches=Number.isInteger(quest.id)?directory.filter(item=>item.id===quest.id):directory.filter(item=>item.name===quest.name&&item.category===quest.category);
  const definition=matches.length===1?matches[0]:null;
  const text=value=>typeof value==='string'?value.trim():'';
  const live=text(quest.description),fallback=text(definition?.description);
  const lines=Array.isArray(quest.lines)?quest.lines.filter(line=>typeof line==='string'&&line.trim()):[];
  return {
    title:quest.name,category:quest.category,description:live||fallback,
    descriptionSource:live?'Dữ liệu game':fallback?'Theo Bách khoa':'',
    objectives:lines.length?lines:Array.isArray(definition?.objectives)?definition.objectives:[],
    objectivesSource:lines.length?'Mục tiêu và tiến độ đã đọc từ game':'Mục tiêu theo Bách khoa',
    giver:text(quest.giver)||text(definition?.giver),turnIn:text(quest.npc)||text(definition?.turnIn),
    rank:text(definition?.rankName),blocker:text(quest.blocker),rewardText:text(definition?.rewardText)
  };
}

export function renderQuestInformation(target,info) {
  const signature=JSON.stringify(info);if(target._questInfo===signature)return;target._questInfo=signature;
  target.replaceChildren();
  if(!info){const empty=document.createElement('p');empty.className='quiet';empty.textContent='Chọn nhiệm vụ hoặc bấm Thông tin để đọc nội dung.';target.append(empty);return;}
  const paragraph=(value,className='')=>{const p=document.createElement('p');p.textContent=value;if(className)p.className=className;target.append(p);};
  paragraph(info.title,'quest-info-title');
  if(info.category)paragraph(info.category,'quiet');
  paragraph(info.description||'Chưa đọc được phần mô tả của nhiệm vụ này. Bạn vẫn có thể xem mục tiêu hiện có bên dưới.','preformatted quest-description');
  if(info.descriptionSource)paragraph(info.descriptionSource,'quiet quest-info-source');
  if(info.objectives.length){
    paragraph(info.objectivesSource,'quest-info-label');const list=document.createElement('ul');
    for(const line of info.objectives){const li=document.createElement('li');li.textContent=line;list.append(li);}target.append(list);
  }
  const entries=[['NPC giao',info.giver],['NPC trả',info.turnIn],['Cảnh giới theo Bách khoa',info.rank]].filter(([,value])=>value);
  if(entries.length){const dl=document.createElement('dl');dl.className='quest-info-meta';for(const [label,value]of entries){const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;div.append(dt,dd);dl.append(div);}target.append(dl);}
  if(info.blocker)paragraph('Điều kiện hiện tại: '+info.blocker,'quest-info-blocker');
  if(info.rewardText){paragraph('Phần thưởng theo Bách khoa','quest-info-label');paragraph(info.rewardText,'preformatted');}
}
