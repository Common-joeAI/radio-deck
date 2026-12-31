// Work on the audio thread so drawing the prompter doesn't set packet timing.
const samples=480, step=24000/sampleRate;
class DeckLine extends AudioWorkletProcessor{
  constructor({processorOptions:{id}}){
    super();
    this.id=id;
    this.buffer=new Float32Array(samples*10);
    this.read=this.write=this.available=this.phase=this.offset=0;
    this.playing=false;
    this.port.onmessage=({data})=>{
      if(!data){this.id=0;return;}
      const frame=new Int16Array(data,4);
      // A stall shouldn't leave the two speakers permanently out of sync.
      if(this.available>samples*8){
        this.available=samples*2;
        this.read=(this.write+this.buffer.length-this.available)%this.buffer.length;
      }
      for(const v of frame){
        this.buffer[this.write]=v/32768;
        this.write=(this.write+1)%this.buffer.length;
      }
      this.available+=frame.length;
    };
    this.begin();
  }
  begin(){
    const bytes=new ArrayBuffer(4+samples*2);
    new DataView(bytes).setUint32(0,this.id,true);
    this.out=new Int16Array(bytes,4);
    this.cursor=0;
  }
  process(inputs,outputs){
    if(!this.id)return false;
    const input=inputs[0][0],output=outputs[0][0];
    for(let i=0;i<output.length;i++){
      const x=input?.[i]||0;
      this.phase+=step;
      while(this.phase>=1){
        this.phase--;
        this.out[this.cursor++]=Math.max(-1,Math.min(1,x))*32767;
        if(this.cursor===samples){
          const packet=this.out.buffer;
          this.port.postMessage(packet,[packet]);
          this.begin();
        }
      }
      if(!this.playing&&this.available>=samples*3)this.playing=true;
      if(!this.playing)continue;
      const a=this.buffer[this.read],b=this.buffer[(this.read+1)%this.buffer.length];
      output[i]=a+(b-a)*this.offset;
      this.offset+=step;
      while(this.offset>=1){
        this.offset--;
        this.read=(this.read+1)%this.buffer.length;
        this.available--;
      }
      if(this.available<4){this.offset=0;this.playing=false;}
    }
    return true;
  }
}
registerProcessor('deck-line',DeckLine);
