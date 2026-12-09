// WebKit services Web Audio and WebGL in the same process. Keep one hardware
// destination across the menu, the mission and a graphics restart.
export class AudioOutput {
  constructor(){this.listeners=new Set();this.context=null;}

  open(){
    return this.context??=new (window.AudioContext||window.webkitAudioContext)();
  }

  setActive(owner,active){
    if(active)this.listeners.add(owner);
    else this.listeners.delete(owner);
    if(!this.context)return Promise.resolve();
    return this.listeners.size?this.context.resume():this.context.suspend();
  }

  dispose(){
    this.listeners.clear();
    const ctx=this.context;this.context=null;
    return ctx?.close().catch(()=>{});
  }
}
