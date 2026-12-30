import {readFiles} from './save.ts'

onmessage=async({data:{files,dex}}:MessageEvent<{files:File[];dex:import('./types.ts').Dex}>)=>{
  try {
    const groups=await readFiles(files,dex,async(bytes,size)=>{
      const {decompressUnsafe}=await import('/ooz/index.js')
      return decompressUnsafe(bytes,size)
    },index=>postMessage({index}))
    postMessage({groups})
  }catch(cause){
    const error=cause instanceof Error?cause:new Error()
    postMessage({error:/[一-龥]/.test(error.message)?error.message:'存档解压或解析失败，请检查文件完整性和游戏版本。'})
  }
}
