import { createContext, useContext } from 'react';

/** Mở ngăn chi tiết task từ bất kỳ màn hình nào (Task Manager, AI Manager, Phê duyệt, File...). */
export const TaskDrawerContext = createContext<{ openTask: (id: string) => void }>({ openTask: () => undefined });

export function useOpenTask(): (id: string) => void {
  return useContext(TaskDrawerContext).openTask;
}
