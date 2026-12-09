class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export { ApiError };
export async function api<T>(path: string, payload?: unknown, signal?: AbortSignal): Promise<T> {
  let status:number;
  let body:unknown;
  try {
    if ('__TAURI_INTERNALS__' in window) {
      const {invoke}=await import('@tauri-apps/api/core');
      const reply=await invoke<{status:number;body:unknown}>('api_request',{path,payload:payload ?? null});
      status=reply.status;
      body=reply.body;
    } else {
      const result=await fetch('/api'+path,{
        signal, credentials:'same-origin',
        method:payload===undefined?'GET':'POST',
        headers:payload===undefined?undefined:{'Content-Type':'application/json'},
        body:payload===undefined?undefined:JSON.stringify(payload),
      });
      status=result.status;
      body=await result.json().catch(()=>null);
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('Mất kết nối với DotoApp. Kiểm tra mạng rồi thử lại.',0);
  }
  if (status<200 || status>=300 || body===null) {
    const error=body as {message?:string;fields?:string[]} | null;
    const base=error?.message || 'Phản hồi từ DotoApp không hợp lệ.';
    throw new ApiError(error?.fields?.length?base+' ('+error.fields.filter(Boolean).join(', ')+')':base,status);
  }
  return body as T;
}
