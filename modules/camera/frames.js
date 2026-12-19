export const frameTtl=6000
export function currentFrame(frame,now) {
  return !!frame && Number.isSafeInteger(frame.at) && frame.at>0 && frame.at<=now+1000 && now-frame.at<frameTtl
}
export function acceptFrame(wantedUntil,old,bytes,at,now){
  return wantedUntil>now && currentFrame({at},now) && (!old||at>old.at)
    && bytes.length>=4 && bytes.length<=2097152
    && bytes[0]===255 && bytes[1]===216 && bytes[bytes.length-2]===255 && bytes[bytes.length-1]===217
}
