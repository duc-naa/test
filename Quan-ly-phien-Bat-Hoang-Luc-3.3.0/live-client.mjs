export class LiveClient{
  constructor(runtime,receive,status,{setTimer=(...args)=>setTimeout(...args),clearTimer=id=>clearTimeout(id)}={}){
    Object.assign(this,{runtime,receive,status,setTimer,clearTimer});this.queries={};this.delay=500;this.open();
  }
  open(){
    if(this.closed)return;
    try{
      const port=this.runtime.connect({name:'game-live-v1'});this.port=port;this.status('connecting');
      port.onMessage.addListener(message=>{if(this.port!==port)return;this.delay=500;this.receive(message);});
      port.onDisconnect.addListener(()=>{if(this.port!==port)return;void this.runtime.lastError;this.port=null;this.status('disconnected');this.retry();});
      port.postMessage({type:'watch',queries:this.queries});
    }catch{this.port=null;this.status('disconnected');this.retry();}
  }
  retry(){if(this.closed||this.timer)return;this.timer=this.setTimer(()=>{this.timer=null;this.open();},this.delay);this.delay=Math.min(this.delay*2,10000);}
  watch(queries){if(JSON.stringify(queries)===JSON.stringify(this.queries))return;this.queries=queries;this.send({type:'watch',queries});}
  refresh(id){this.send({type:'refresh',id});}
  send(message){try{this.port?.postMessage(message);}catch{}}
  close(){this.closed=true;if(this.timer)this.clearTimer(this.timer);const port=this.port;this.port=null;port?.disconnect();}
}
