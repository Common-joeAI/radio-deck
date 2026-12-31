'use strict';
// Both pages use the same audio transport. No mic inputs connect while waiting.
window.DeckLine=class DeckLine{
  static loaded=new WeakMap();
  static async prepare(ctx){
    if(!ctx?.audioWorklet)throw Error('Use a current browser over HTTPS to make a call.');
    await ctx.resume();
    if(!this.loaded.has(ctx))this.loaded.set(ctx,ctx.audioWorklet.addModule('/line-worklet.js'));
    try{await this.loaded.get(ctx);}
    catch{this.loaded.delete(ctx);throw Error('Could not load call audio. Please reload.');}
  }
  constructor({role,ctx,inputs,output,join,update,closed}){
    const ws=this.ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/line/'+role);
    this.ctx=ctx;
    this.inputs=inputs;
    this.output=output;
    this.closed=closed;
    this.id=0;
    ws.binaryType='arraybuffer';
    const timer=setTimeout(()=>this.close('No response from the studio. Try again.'),12000);
    ws.onopen=()=>{if(join)this.send(join);};
    ws.onclose=e=>{
      clearTimeout(timer);
      this.close(e.reason||(role==='host'?'Lines unavailable. Check your sign-in and other studio tabs.':'Call disconnected. Check the lines and try again.'));
    };
    ws.onmessage=({data})=>{
      if(this.done)return;
      clearTimeout(timer);
      if(data instanceof ArrayBuffer){
        if(this.node&&data.byteLength===964&&new DataView(data).getUint32(0,true)===this.id)
          this.node.port.postMessage(data,[data]);
        return;
      }
      const state=JSON.parse(data);
      const id=state.type==='live'?state.id:state.live?.id||0;
      if(this.id!==id){
        this.detach();
        if(id)try{this.connect(id);}catch{return this.close('Could not connect call audio. Try again.');}
      }
      update(state);
    };
  }
  send(event){
    if(!this.done&&this.ws.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify(event));
  }
  connect(id){
    const ctx=this.ctx;
    this.id=id;
    const node=this.node=new AudioWorkletNode(ctx,'deck-line',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1],processorOptions:{id}});
    node.onprocessorerror=()=>this.close('Call audio stopped. Try again.');
    node.port.onmessage=({data})=>{
      const ws=this.ws;
      if(node===this.node&&ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<6*964)ws.send(data);
    };
    // Filter before sending mono speech. The receive path is never an input.
    const filter=this.filter=ctx.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.value=10000;
    filter.Q.value=-3;
    for(const input of this.inputs)input.connect(filter);
    filter.connect(node);
    node.connect(this.output);
  }
  detach(){
    this.id=0;
    if(!this.node)return;
    this.node.disconnect();
    this.node.port.postMessage(null);
    this.node.port.onmessage=null;
    this.node=null;
    if(this.filter){
      this.filter.disconnect();
      for(const input of this.inputs)input.disconnect(this.filter);
      this.filter=null;
    }
  }
  close(reason){
    if(this.done)return;
    this.done=true;
    this.detach();
    this.ws.close();
    this.closed(reason);
  }
};
