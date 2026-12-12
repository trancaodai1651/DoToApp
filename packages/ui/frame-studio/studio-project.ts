import { useEffect,useMemo,useRef,useState } from 'react';
import { empty,type StudioData } from './studio-model.js';
import { openProject } from './studio-storage.js';

export function useStudioProject(account:string) {
  const storage=useMemo(()=>openProject(account),[account]);
  const [data,setData]=useState<StudioData>(empty);
  const [ready,setReady]=useState(false);
  const [status,setStatus]=useState('Đang mở phiên…');
  const [failed,setFailed]=useState(false);
  const current=useRef(empty);
  const persist=useRef<Promise<unknown>>(Promise.resolve());
  const version=useRef(0);
  const mounted=useRef(false);
  useEffect(()=>{
    mounted.current=true;
    void storage.load().then(saved=>{
      if (!mounted.current) return;
      current.current=saved??empty;
      setData(current.current);
      setReady(true);
      setStatus('Lưu trên thiết bị');
    }).catch(()=>{
      if (mounted.current) {
        setFailed(true);
        setStatus('Không mở được bộ nhớ cục bộ. Kiểm tra quyền lưu trữ của trình duyệt.');
      }
    });
    return ()=>{mounted.current=false;};
  },[storage]);
  function update(transform:(state:StudioData)=>StudioData) {
    const next=transform(current.current);
    if (next===current.current) return persist.current;
    current.current=next;
    if (mounted.current) {setData(next);setStatus('Đang lưu…');setFailed(false);}
    const generation=++version.current;
    const save=persist.current.catch(()=>undefined).then(()=>storage.save(next));
    persist.current=save;
    void save.then(()=>{
      if (mounted.current&&generation===version.current) setStatus('Đã lưu trên thiết bị');
    },()=>{
      if (mounted.current&&generation===version.current) {
        setFailed(true);
        setStatus('Chưa lưu được. Kiểm tra dung lượng thiết bị rồi thử lại.');
      }
    });
    return save;
  }
  return {storage,data,ready,status,failed,update};
}
