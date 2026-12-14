export class GraphicsStartupError extends Error {
  constructor(message='Graphics were interrupted during startup.',options){
    super(message,options);
    this.name='GraphicsStartupError';
  }
}
export function checkStartupContext(renderer){
  if(renderer?.getContext?.()?.isContextLost?.())throw new GraphicsStartupError();
}

const STARTUP_MARKER='ktd-startup-pending';
export function interruptedStartup(){
  try{return sessionStorage.getItem(STARTUP_MARKER)==='1';}catch{return false;}
}
export function markPendingStartup(pending){
  try{
    if(pending)sessionStorage.setItem(STARTUP_MARKER,'1');
    else sessionStorage.removeItem(STARTUP_MARKER);
  }catch{}
}

// One owner for a start attempt. Every wait releases its timer and abort listener.
export function canceledStart(){const error=new Error('Assignment preparation canceled.');error.name='AbortError';return error;}
export function waitFor(promise,{signal,timeout=30000,message='Preparation took too long. Please try again.'}={}){
  return new Promise((resolve,reject)=>{
    let timer,done=false;
    const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(value);};
    const abort=()=>finish(reject,signal.reason||canceledStart());
    Promise.resolve(promise).then(value=>finish(resolve,value),error=>finish(reject,error));
    if(signal?.aborted){abort();return;}
    signal?.addEventListener('abort',abort,{once:true});
    if(timeout)timer=setTimeout(()=>finish(reject,new Error(message)),timeout);
  });
}
export function yieldToBrowser(signal){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted){reject(signal.reason||canceledStart());return;}
    const abort=()=>{clearTimeout(timer);reject(signal.reason||canceledStart());};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},16);
    signal?.addEventListener('abort',abort,{once:true});
  });
}
export class StartTask{
  constructor(report=()=>{},timeout=90000){this.controller=new AbortController();this.signal=this.controller.signal;this.report=report;this.started=performance.now();this.timer=setTimeout(()=>this.cancel(new Error('The hospital could not finish preparing. Try again with lighter graphics.')),timeout);}
  check(){if(this.signal.aborted)throw this.signal.reason||canceledStart();}
  async stage(label,progress,detail=''){this.check();this.report({label,progress,detail});await yieldToBrowser(this.signal);this.check();}
  wait(promise,options={}){return waitFor(promise,{...options,signal:this.signal});}
  cancel(reason=canceledStart()){if(!this.signal.aborted)this.controller.abort(reason);}
  dispose(){clearTimeout(this.timer);}
}
// Three r180's compileAsync polls forever and cannot be canceled. Use its same
// readiness check with our own bounded, abortable poll. Keep the adapter here
// because currentProgram is renderer-internal and must be checked on upgrades.
export async function compileForStart(renderer,scene,camera,task,targetScene=scene,{optionalWait}={}){
  task.check();checkStartupContext(renderer);const materials=renderer.compile(scene,camera,targetScene),programs=new Set(renderer.info?.programs||[]),started=performance.now();
  // Shared materials may have earlier instanced, skinned and ordinary variants.
  while(materials.size||programs.size){
    task.check();
    checkStartupContext(renderer);
    for(const material of materials){const program=renderer.properties.get(material).currentProgram;if(!program||program.isReady())materials.delete(material);}
    for(const program of programs)if(!program.isReady||program.isReady())programs.delete(program);
    if(materials.size||programs.size){
      const elapsed=performance.now()-started;
      if(optionalWait!==undefined&&elapsed>=optionalWait)return;
      if(elapsed>15000)throw new GraphicsStartupError('Graphics preparation took too long.');
      await yieldToBrowser(task.signal);
    }
  }
}
