import { randomUUID } from 'node:crypto';
import { copyFile, link, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import ffmpeg from 'ffmpeg-static';
import { parseSupportedMediaSource } from './mediaSource';
import { resolveVimeoSource } from './vimeoSource';
import { runYtDlp, mediaError } from './mediaEngine';
import { compatibleSourceSelector, prepareCompatibleVideo } from './mediaCompatibility';
import { nativeM4aSelector, nativeMp3Selector, prepareM4a, prepareMp3 } from './audioExport';
import { downloadWithProgress } from './mediaProcess';
import { downloadMeter } from './downloadProgress';

export const downloadRoot = join(tmpdir(),'abodid-media-downloads');
export const jobLifetime = 24 * 60 * 60 * 1000;
const infoCacheLifetime = 5 * 60 * 1000;
const infoCacheMaxEntries = 25;
export const validJobId = (id: string) => /^[a-f0-9-]{36}$/.test(id);
export type DownloadExt = 'mp4' | 'mp3' | 'm4a';
export type DownloadBitrate = 128 | 192 | 320;
export type DownloadJob = { id: string; type: 'video'|'audio'; ext?: DownloadExt; url: string; state: 'working'|'ready'|'failed'|'cancelled'; phase: string;
  percent: number; indeterminate: boolean; speed: number; bytes: number; updatedAt: number;
  filename?: string; downloadUrl?: string; savedToDownloads?: boolean; error?: string; size?: number; conversion?: unknown };
type CachedMediaInfo = { info: Record<string, any>; vimeo: Awaited<ReturnType<typeof resolveVimeoSource>> | null; cachedAt: number };
const runtime=globalThis as typeof globalThis & {
  __abodidMediaJobs?: Map<string,DownloadJob>;
  __abodidMediaControllers?: Map<string,AbortController>;
  __abodidMediaInfoCache?: Map<string,CachedMediaInfo>;
};
const jobs=runtime.__abodidMediaJobs ||= new Map();
const controllers=runtime.__abodidMediaControllers ||= new Map();
const infoCache=runtime.__abodidMediaInfoCache ||= new Map();

export function cacheMediaInfo(sourceUrl: string, info: Record<string, any>, vimeo: CachedMediaInfo['vimeo'] = null) {
  const now = Date.now();
  for (const [key, entry] of infoCache) {
    if (now - entry.cachedAt > infoCacheLifetime) infoCache.delete(key);
  }
  if (infoCache.size >= infoCacheMaxEntries) {
    const oldest = infoCache.keys().next().value;
    if (oldest) infoCache.delete(oldest);
  }
  infoCache.set(sourceUrl, { info, vimeo, cachedAt: now });
}

export function getCachedMediaInfo(sourceUrl: string): CachedMediaInfo | null {
  const entry = infoCache.get(sourceUrl);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > infoCacheLifetime) {
    infoCache.delete(sourceUrl);
    return null;
  }
  return entry;
}

export async function cancelDownloadJob(id: string) {
  if (!validJobId(id)) return false;
  const controller = controllers.get(id);
  const job = jobs.get(id);
  if (!controller || !job || job.state !== 'working') return false;
  controller.abort();
  return true;
}

/** Publish a complete file atomically, without overwriting anything in Downloads. */
export async function saveToDownloads(file: string, filename: string, destination=join(homedir(),'Downloads')) {
  await mkdir(destination,{recursive:true});
  const temporary=join(destination,`.abodid-${randomUUID()}.part`);
  try {
    await copyFile(file,temporary);
    const dot=filename.lastIndexOf('.'), base=filename.slice(0,dot), extension=filename.slice(dot);
    for(let suffix=0;suffix<10000;suffix++) {
      const name=suffix?`${base} (${suffix})${extension}`:filename;
      try { await link(temporary,join(destination,name)); return name; }
      catch(error) { if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error; }
    }
    throw new Error('Could not choose a unique download filename.');
  } finally { await rm(temporary,{force:true}); }
}

export async function readDownloadJob(id: string) {
  if(!validJobId(id))return null;
  if(jobs.has(id))return jobs.get(id)!;
  try {
    const job: DownloadJob=JSON.parse(await readFile(join(downloadRoot,id,'job.json'),'utf8'));
    if(Date.now()-job.updatedAt>jobLifetime)return null;
    if(job.state==='working')return {...job,state:'failed',error:'The download server restarted. Please try this download again.'} as DownloadJob;
    return job;
  } catch {return null;}
}

export async function startDownloadJob(
  input: {url:string;type:'video'|'audio';ext?:DownloadExt;height?:number;bitrate?:DownloadBitrate;includeAudio?:boolean},
  saveLocally: boolean,
) {
  if(!ffmpeg)throw new Error('The media conversion engine is unavailable.');
  const ext: DownloadExt = input.type === 'video' ? 'mp4' : (input.ext === 'm4a' ? 'm4a' : 'mp3');
  const id=randomUUID(),directory=join(downloadRoot,id);
  await mkdir(directory,{recursive:true,mode:0o700});
  const controller=new AbortController();
  controllers.set(id,controller);
  const job: DownloadJob={id,type:input.type,ext,url:input.url,state:'working',phase:'Checking source',percent:0,indeterminate:true,speed:0,bytes:0,updatedAt:Date.now()};
  let writes=Promise.resolve();
  const persist=()=>{
    const snapshot=JSON.stringify(job);
    writes=writes.catch(()=>{}).then(async()=>{const pending=join(directory,'job.pending');await writeFile(pending,snapshot);await rename(pending,join(directory,'job.json'));});
    return writes;
  };
  let lastWrite=0;
  const update=(values: Partial<DownloadJob>)=>{
    const previous=job.percent;
    Object.assign(job,values,{updatedAt:Date.now()});
    job.percent=Math.max(previous,Math.min(job.state==='ready'?100:99,job.percent));
    if(Date.now()-lastWrite>500){lastWrite=Date.now();void persist().catch(()=>{});}
  };
  await persist();jobs.set(id,job);
  const runDownload=async(
    engineSource: string,
    info: Record<string, any>,
    infoJsonPath: string | null,
  )=>{
    if(info.is_live)throw new Error('Live video is not available for download.');
    const formats=info.formats||[];
    const selection=input.type==='video'
      ?compatibleSourceSelector(formats,input.height||8640,input.includeAudio!==false)
      :ext==='m4a'
        ?String(nativeM4aSelector(formats)||'ba/b')
        :String(nativeMp3Selector(formats)||'ba/b');
    const selected=selection.split('+').map(formatId=>formats.find((f: Record<string,any>)=>String(f.format_id)===formatId)).filter(Boolean);
    const meter=downloadMeter(selected.length?selected.map((f: Record<string,any>)=>Number(f.filesize||f.filesize_approx||Number(f.tbr||0)*1000/8*Number(info.duration||0))):[0]);
    update({phase:'Downloading',percent:5});
    const sourceArgs=infoJsonPath?['--load-info-json',infoJsonPath]:['--',engineSource];
    await downloadWithProgress(['--match-filter','!is_live','--retries','3','--fragment-retries','3',
      '--ffmpeg-location',ffmpeg!,'--merge-output-format','mkv','--format',selection,'--format-sort','res,vcodec:h264',
      '--output',join(directory,'source.%(ext)s'),...sourceArgs],value=>{
        const progress=meter(value);
        update({phase:progress.finished?'Combining streams':'Downloading',percent:5+80*progress.fraction,
          indeterminate:!progress.known,speed:progress.speed,bytes:progress.bytes});
      },controller.signal);
  };
  const work=async()=>{
    let infoJsonPath: string | null = null;
    try {
      const source=parseSupportedMediaSource(input.url);
      if(!source?.videoId)throw new Error('Invalid video URL');
      const cached=getCachedMediaInfo(source.sourceUrl);
      let vimeo=cached?.vimeo ?? null;
      let info: Record<string, any>;
      let engineSource: string;
      if(cached){
        engineSource=vimeo?.url||source.sourceUrl;
        info=cached.info;
        infoJsonPath=join(directory,'info.json');
        await writeFile(infoJsonPath,JSON.stringify(info));
        update({phase:'Using preview info',percent:4,indeterminate:true});
      }else{
        vimeo=source.provider==='vimeo'?await resolveVimeoSource(source):null;
        engineSource=vimeo?.url||source.sourceUrl;
        const {stdout}=await runYtDlp(['-j','--no-warnings','--',engineSource],{signal:controller.signal});
        info=JSON.parse(stdout);
        cacheMediaInfo(source.sourceUrl,info,vimeo);
      }
      if(controller.signal.aborted)throw Object.assign(new Error('Cancelled'),{name:'AbortError'});
      try{
        await runDownload(engineSource,info,infoJsonPath);
      }catch(error){
        if(!infoJsonPath||controller.signal.aborted)throw error;
        // Cached signed URLs can expire quickly; retry once with a fresh lookup.
        for(const name of await readdir(directory).catch(()=>[]))if(name.startsWith('source.'))await rm(join(directory,name),{force:true});
        await rm(infoJsonPath,{force:true});infoJsonPath=null;
        update({phase:'Refreshing source',percent:5,indeterminate:true,speed:0});
        vimeo=source.provider==='vimeo'?await resolveVimeoSource(source):null;
        engineSource=vimeo?.url||source.sourceUrl;
        const {stdout}=await runYtDlp(['-j','--no-warnings','--',engineSource],{signal:controller.signal});
        info=JSON.parse(stdout);
        cacheMediaInfo(source.sourceUrl,info,vimeo);
        await runDownload(engineSource,info,null);
      }
      if(infoJsonPath){await rm(infoJsonPath,{force:true});infoJsonPath=null;}
      const filename=(await readdir(directory)).find(name=>/^source\.[a-z0-9]+$/.test(name));
      if(!filename)throw new Error('Download did not produce a file');
      const file=join(directory,`download.${ext}`);
      const prepLabel=input.type==='video'?'Preparing compatible MP4':ext==='m4a'?'Preparing M4A':'Preparing MP3';
      update({phase:prepLabel,percent:86,indeterminate:false,speed:0});
      const progress=(fraction:number)=>update({percent:86+11*Math.min(1,fraction),indeterminate:false});
      const conversion=input.type==='video'
        ?await prepareCompatibleVideo(ffmpeg!,join(directory,filename),file,input.includeAudio!==false,controller.signal,true,progress)
        :ext==='m4a'
          ?await prepareM4a(ffmpeg!,join(directory,filename),file,progress,controller.signal)
          :await prepareMp3(ffmpeg!,join(directory,filename),file,progress,controller.signal,input.bitrate);
      update({phase:'Verifying file',percent:98});
      const size=(await stat(file)).size;
      if(!size)throw new Error('The prepared file is empty.');
      const title=String(vimeo?.title||info.title||'download').replace(/[\x00-\x1f\x7f/\\?%*:|"<>]/g,'-').slice(0,160).trim()||'download';
      const outputName=`${title}.${ext}`;
      await writeFile(join(directory,'meta.json'),JSON.stringify({ext,filename:outputName}));
      let savedName: string|undefined;
      if(saveLocally){
        update({phase:'Saving to Downloads',percent:99});
        try {savedName=await saveToDownloads(file,outputName);} catch { /* Browser attachment remains available if local writes are unavailable. */ }
      }
      await rm(join(directory,filename),{force:true});
      update({state:'ready',phase:savedName?'Saved to Downloads':'Ready to save',percent:100,indeterminate:false,
        filename:savedName||outputName,downloadUrl:`/api/tools/yt-download?id=${id}`,savedToDownloads:!!savedName,size,conversion});
    }catch(error){
      if(controller.signal.aborted||(error as Error)?.name==='AbortError'){
        update({state:'cancelled',phase:'Cancelled',indeterminate:false,speed:0});
      }else{
        update({state:'failed',phase:'Download failed',indeterminate:false,speed:0,error:mediaError(error,input.url.includes('vimeo')?'Vimeo video':'YouTube video')});
      }
      for(const file of await readdir(directory).catch(()=>[]))if(file.startsWith('source.')||file.startsWith('download.')||file==='info.json')await rm(join(directory,file),{force:true});
    }finally{
      if(infoJsonPath)await rm(infoJsonPath,{force:true}).catch(()=>{});
      controllers.delete(id);
    }
    await persist();jobs.delete(id);
    const expiry=setTimeout(()=>{void rm(directory,{recursive:true,force:true});},jobLifetime);expiry.unref();
  };
  // The task deliberately outlives the request and browser tab on this local Node server.
  void work().catch(error=>console.error('[media-job]',error));
  // Clean stale scratch files; completed copies in Downloads are never removed.
  void readdir(downloadRoot).then(entries=>Promise.all(entries.filter(validJobId).filter(key=>!jobs.has(key)).map(async key=>{
    const path=join(downloadRoot,key);try{if(Date.now()-(await stat(path)).mtimeMs>jobLifetime)await rm(path,{recursive:true,force:true});}catch{/* Concurrent cleanup. */}
  }))).catch(()=>{});
  return job;
}
